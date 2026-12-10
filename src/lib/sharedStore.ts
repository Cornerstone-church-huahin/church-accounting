import { useCallback, useEffect, useRef, useState } from 'react'
import { blocked, canWriteQuiet, MEMBERS_KEY, myRole, STORE_EVENT, whoAmI, type Perm } from './access'
import { noteFresh, noteSync } from './syncStatus'
import { quotaBlockedUntil } from './syncMeter'
import { canSkipPull, currentHead, FRESH_MS, getSync, mergeItems, noteActivity, pollGapMs, pullFile, pushFile, remoteWins, SYNC_EVENT, type SharedItem, type SyncStatus } from './sync'

const POLL = Symbol('poll')

/**
 * ที่เก็บข้อมูลที่ใช้ร่วมกัน: บันทึกในเครื่องทันที แล้วซิงก์ขึ้น GitHub (repo ส่วนตัว) อัตโนมัติ
 * ทุกเครื่องที่ใส่รหัสเข้าใช้ร่วมจะเห็นข้อมูลชุดเดียวกัน (ใหม่กว่าชนะ รายการที่ลบถูกจำไว้)
 * หน้าที่ใช้ข้อมูลรายปีต้องใส่ key={ปี} ที่คอมโพเนนต์ เพื่อให้เปลี่ยนไฟล์ได้ถูกต้อง
 */
export function useSharedStore<T extends SharedItem>(opts: {
  localKey: string
  file: string
  label: string
  seed?: () => T[]
  /** members = รายชื่อผู้ใช้ร่วม (ซิงก์ได้แม้ยังรออนุมัติ) · shared = ข้อมูลบัญชี */
  scope?: 'shared' | 'members'
  /** สิทธิ์ที่ต้องมีเพื่อเขียน (ค่าเริ่มต้น: ไม่ตรวจ) */
  write?: Perm
  /** ตรวจสิทธิ์เขียนแบบกำหนดเอง (ใช้แทน write) — คืน false = ถูกกัน */
  writeCheck?: () => boolean
  /** ซิงก์ซ้ำทุกนาที (ค่าเริ่มต้นใช่) · false = ซิงก์เฉพาะตอนเปิดและตอนกลับมาที่แอป (ข้อมูลเก่าที่แทบไม่เปลี่ยน) */
  poll?: boolean
  /** ช่วงซิงก์ซ้ำ (มิลลิวินาที · ค่าเริ่มต้น 60000) — ใช้ถี่ขึ้นเฉพาะหน้าที่หลายคนแก้ร่วมกันแบบสด */
  pollMs?: number
}) {
  const { localKey, file, label } = opts
  const epochKey = `${localKey}.epoch`
  const headKey = `${localKey}.head` // commit ล่าสุดของ repo ที่ไฟล์นี้เคยซิงก์ถึง
  const dirtyKey = `${localKey}.dirty` // มีการแก้ในเครื่องที่ยังไม่ได้ส่งขึ้นออนไลน์ (ต้องส่งก่อนข้ามการดึง)
  const getKey = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
  const setKey = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* ignore */ } }
  const getEpoch = () => { try { return Number(localStorage.getItem(epochKey) ?? 0) } catch { return 0 } }
  const setEpoch = (n: number) => { try { localStorage.setItem(epochKey, String(n)) } catch { /* ignore */ } }
  const scope = opts.scope ?? 'shared'
  const read = (): T[] | null => {
    try {
      const v = JSON.parse(localStorage.getItem(localKey) ?? 'null')
      return Array.isArray(v) ? v : null
    } catch {
      return null
    }
  }
  const [all, setAll] = useState<T[]>(() => read() ?? opts.seed?.() ?? [])
  const [sync, setSync] = useState<SyncStatus>(getSync() ? { state: 'idle' } : { state: 'off' })
  const syncNowRef = useRef<() => void>(() => undefined)
  const latest = useRef(all)
  const busy = useRef(false) // ระหว่างลบถาวร/ล้างข้อมูล ห้ามซิงก์แทรก (กันข้อมูลเก่ารวมกลับมา)
  latest.current = all
  const timer = useRef<number | undefined>(undefined)
  const [me] = useState(() => Symbol('store'))

  const setLocal = useCallback(
    (next: T[]) => {
      latest.current = next
      setAll(next)
      try { localStorage.setItem(localKey, JSON.stringify(next)) } catch { /* ignore */ }
      // ส่วนอื่นของแอปที่ใช้ข้อมูลชุดเดียวกันอัปเดตตามทันที
      window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key: localKey, from: me } }))
    },
    [localKey, me],
  )
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ key: string; from: symbol }>).detail
      if (scope !== 'members' && d.key === MEMBERS_KEY) { syncNowRef.current(); return } // รายชื่อ/สิทธิ์เปลี่ยน: ซิงก์ทันที
      if (d.key !== localKey || d.from === me) return
      const v = read()
      if (v) { latest.current = v; setAll(v) }
    }
    window.addEventListener(STORE_EVENT, on)
    return () => window.removeEventListener(STORE_EVENT, on)
  }, [localKey, me]) // eslint-disable-line react-hooks/exhaustive-deps

  const syncNow = useCallback(async (arg?: unknown) => {
    const report = (st: SyncStatus) => { setSync(st); noteSync(localKey, st) }
    const polling = arg === POLL
    const cfg = getSync()
    if (busy.current) return
    if (!cfg) return report({ state: 'off' })
    // โควตา GitHub เต็ม: ไม่ถามอัตโนมัติซ้ำเติมจนกว่าจะถึงเวลารีเซ็ต (การบันทึกยังลองส่งตามปกติ)
    if (polling && quotaBlockedUntil()) return
    // ยังไม่รู้สิทธิ์ (รายชื่อผู้ใช้ร่วมยังไม่เคยซิงก์) หรือรออนุมัติ: ยังไม่ดึง/ส่งข้อมูลบัญชี
    if (scope !== 'members' && (localStorage.getItem(MEMBERS_KEY) === null || myRole() === 'pending' || myRole() === 'paused')) return report({ state: 'idle' })
    // ตรวจครั้งเดียวว่า repo มี commit ใหม่ไหม: ไม่มี + ไม่มีของค้างส่ง = ไม่ต้องดึงไฟล์นี้ (ประหยัดโควตา)
    const head = await currentHead(cfg, polling ? Math.max(FRESH_MS, pollGapMs()) : FRESH_MS)
    if (head && canSkipPull() && getKey(dirtyKey) !== '1' && read() !== null && getKey(headKey) === head) {
      setSync({ state: 'ok', at: Date.now() }); noteFresh(localKey)
      return
    }
    report({ state: 'syncing' })
    try {
      const remote = await pullFile<T>(cfg, file)
      if (remoteWins(getEpoch(), remote.epoch)) {
        // ไฟล์ออนไลน์ถูกลบถาวร/ล้างข้อมูลหลังซิงก์ครั้งล่าสุดของเครื่องนี้: ใช้ของออนไลน์ ทิ้งของเก่าในเครื่อง (กันข้อมูลที่ลบแล้วผุดกลับ)
        setLocal(remote.items)
        setEpoch(remote.epoch ?? 0)
        setKey(dirtyKey, null); if (head) setKey(headKey, head)
        return report({ state: 'ok', at: Date.now() })
      }
      const merged = mergeItems(latest.current, remote.items)
      setLocal(merged)
      const localNewer = merged.some((x) => {
        const r = remote.items.find((y) => y.id === x.id)
        return !r || x.updated > r.updated
      })
      // เครื่องที่ไม่มีสิทธิ์เขียน (เช่น ผู้ดูอย่างเดียว/ผู้ช่วย) ดึงข้อมูลได้อย่างเดียว ห้ามส่งไฟล์ขึ้นออนไลน์ (กันข้อมูลการเงินเพี้ยนจากสำเนาในเครื่อง)
      const mayPush = !opts.write || canWriteQuiet(opts.write)
      if (localNewer && mayPush) await pushFile(cfg, file, label, merged, remote.sha, true, remote.epoch)
      setKey(dirtyKey, null); if (head) setKey(headKey, head)
      report({ state: 'ok', at: Date.now() })
    } catch (e) {
      report({ state: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }, [file, label, setLocal, scope, localKey])

  syncNowRef.current = syncNow
  useEffect(() => {
    syncNow()
    const onVis = () => { if (document.visibilityState === 'visible') { noteActivity(); syncNow() } }
    document.addEventListener('visibilitychange', onVis)
    const onCfg = () => { syncNow() }
    window.addEventListener(SYNC_EVENT, onCfg)
    const t = opts.poll === false ? undefined : window.setInterval(() => { if (document.visibilityState === 'visible') syncNow(POLL) }, opts.pollMs ?? 60_000) // เครื่องที่พับจอ/อยู่เบื้องหลังไม่ดึงทุกนาที ประหยัดโควตา GitHub ที่ทุกเครื่องใช้ร่วมกัน
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener(SYNC_EVENT, onCfg)
      if (t !== undefined) window.clearInterval(t)
    }
  }, [syncNow])

  /** บันทึกรายการ (เพิ่ม/แก้ไข) แล้วส่งขึ้นออนไลน์ทันที · คืน false ถ้าสิทธิ์ไม่พอ */
  const put = useCallback(
    (items: T[]): boolean => {
      if (opts.writeCheck ? !opts.writeCheck() : opts.write && blocked(opts.write)) return false
      const by = getSync() ? whoAmI().name : undefined
      const now = Date.now()
      const stamped = items.map((x, i) => ({ ...x, updated: now + i, by: by ?? x.by }))
      const ids = new Set(stamped.map((x) => x.id))
      setLocal([...latest.current.filter((x) => !ids.has(x.id)), ...stamped])
      if (getSync()) {
        setKey(dirtyKey, '1'); noteActivity()
        setSync({ state: 'syncing' })
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(syncNow, 600)
      }
      return true
    },
    [setLocal, syncNow, opts.write, opts.writeCheck],
  )

  /**
   * ลบถาวร: เอารายการที่ keep() ไม่ผ่านออกจากไฟล์จริง (ในเครื่องและออนไลน์) แล้วประทับ epoch ใหม่
   * เครื่องอื่นจะรับไฟล์ออนไลน์เป็นหลักตอนซิงก์ครั้งถัดไป → ของที่ลบแล้วไม่ผุดกลับ (งานที่ยังไม่ซิงก์ในเครื่องอื่นจะหาย)
   */
  const rewrite = useCallback(
    async (keep: (x: T) => boolean): Promise<boolean> => {
      if (blocked('settings')) return false // เฉพาะแอดมิน
      busy.current = true
      try {
      const next = latest.current.filter(keep)
      const epoch = Date.now()
      setEpoch(epoch)
      setLocal(next)
      const cfg = getSync()
      if (!cfg) return true
      setKey(dirtyKey, '1'); noteActivity()
      try {
        const remote = await pullFile<T>(cfg, file)
        await pushFile(cfg, file, label, next, remote.sha, true, epoch, true)
        setKey(dirtyKey, null)
        setSync({ state: 'ok', at: Date.now() })
        return true
      } catch (e) {
        setSync({ state: 'error', message: e instanceof Error ? e.message : String(e) })
        return false
      }
      } finally { busy.current = false }
    },
    [file, label, setLocal], // eslint-disable-line react-hooks/exhaustive-deps
  )

  return {
    purge: (pred: (x: T) => boolean) => rewrite((x) => !pred(x)),
    /** เอารายการที่ "ลบแล้ว" ออกจากไฟล์จริงทั้งหมด */
    purgeDeleted: () => rewrite((x) => !x.deleted),
    /** ล้างทั้งไฟล์ให้ว่าง */
    resetAll: () => rewrite(() => false),
    deletedCount: all.filter((x) => x.deleted).length,
    items: all.filter((x) => !x.deleted),
    all,
    sync,
    syncNow,
    put,
    remove: (id: string) => {
      const x = latest.current.find((y) => y.id === id)
      return x ? put([{ ...x, deleted: true }]) : false
    },
  }
}
