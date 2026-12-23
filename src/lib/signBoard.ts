import { useMemo } from 'react'
import { useSharedStore } from './sharedStore'
import { useMembers } from './members'
import type { SharedItem } from './sync'

/** เซ็น/ติดบอร์ด: ข้อมูลใช้ร่วมกันทุกเครื่อง (sign-board.json ในที่เก็บข้อมูลส่วนตัว) — รายชื่อ/ตำแหน่ง · ลายเซ็น · สิทธิ์ที่ส่งลิงก์ให้ */
export type Slot = { id: string; label: string }
export type Signer = { id: string; name: string; mid?: string }
export type Sig = { by: string; name: string; img: string; at: number; first?: number }
export type Store = { grants?: Record<string, Record<string, string[]>>; signers: Signer[]; slots: Slot[]; signs: Record<string, Record<string, Sig>> }
type Item = SharedItem & { k: 'cfg' | 'sig' | 'grant'; week?: string; slot?: string; signerId?: string; signers?: Signer[]; slots?: Slot[]; sig?: Sig }

export const DEFAULT_SLOTS: Slot[] = [
  { id: 'count', label: 'ผู้นับเงิน' }, { id: 'deposit', label: 'ผู้นำฝาก' }, { id: 'wd1', label: 'ผู้ถอนเงิน คนที่ 1' },
  { id: 'wd2', label: 'ผู้ถอนและนำจ่าย' }, { id: 'treas', label: 'เหรัญญิก (ผู้บันทึก)' }, { id: 'appr', label: 'ผู้อนุมัติตรวจสอบ' },
]
export const DEFAULT_SIGNERS: Signer[] = Array.from({ length: 8 }, (_, i) => ({ id: `s${i + 1}`, name: `ผู้มีอำนาจ ${i + 1}` }))

/** รายชื่อผู้ลงนามทั้งหมด = รายชื่อที่แอดมินพิมพ์เอง + สมาชิกที่เปิด “ผู้เซ็น” ในหน้าตั้งค่า (ผูกกับบัญชีสมาชิกโดยตรง) */
export function useSigners(manual: Signer[]): Signer[] {
  const mem = useMembers()
  return useMemo(() => {
    const fromMembers: Signer[] = mem.members.filter((x) => x.signer && !x.deleted).map((x) => ({ id: `m:${x.id}`, name: x.name, mid: x.id }))
    return [...manual.filter((x) => !x.mid || !fromMembers.some((m) => m.mid === x.mid)), ...fromMembers]
  }, [manual, mem.members])
}

export function useSignBoard(pollMs = 8_000) {
  const s = useSharedStore<Item>({ localKey: 'acct.signboard.v1', file: 'sign-board.json', label: 'เซ็น/ติดบอร์ด', writeCheck: () => true, pollMs })
  const st: Store = useMemo(() => {
    const cfg = s.items.find((x) => x.id === 'cfg')
    const out: Store = { signers: cfg?.signers ?? DEFAULT_SIGNERS, slots: cfg?.slots ?? DEFAULT_SLOTS, signs: {}, grants: {} }
    for (const x of s.items) {
      if (x.k === 'sig' && x.week && x.slot && x.sig) (out.signs[x.week] ??= {})[x.slot] = x.sig
      if (x.k === 'grant' && x.week && x.slot && x.signerId) { const g = (out.grants![x.week] ??= {}); (g[x.signerId] ??= []).push(x.slot) }
    }
    return out
  }, [s.items])
  const sigId = (w: string, slot: string) => `s|${w}|${slot}`
  const grantId = (w: string, slot: string, sid: string) => `g|${w}|${slot}|${sid}`
  /** บันทึกสถานะใหม่ทั้งก้อน → เขียนเฉพาะรายการที่เปลี่ยน (ลบ = tombstone) */
  const commit = (next: Store): boolean => {
    const out: Item[] = []
    if (JSON.stringify([next.signers, next.slots]) !== JSON.stringify([st.signers, st.slots])) out.push({ id: 'cfg', k: 'cfg', updated: 0, signers: next.signers, slots: next.slots })
    const weeks = new Set([...Object.keys(st.signs), ...Object.keys(next.signs)])
    for (const w of weeks) {
      const a = st.signs[w] ?? {}, b = next.signs[w] ?? {}
      for (const slot of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (b[slot] && JSON.stringify(a[slot]) !== JSON.stringify(b[slot])) out.push({ id: sigId(w, slot), k: 'sig', updated: 0, week: w, slot, sig: b[slot] })
        else if (!b[slot] && a[slot]) out.push({ id: sigId(w, slot), k: 'sig', updated: 0, week: w, slot, deleted: true })
      }
    }
    const gw = new Set([...Object.keys(st.grants ?? {}), ...Object.keys(next.grants ?? {})])
    for (const w of gw) {
      const a = st.grants?.[w] ?? {}, b = next.grants?.[w] ?? {}
      for (const sid of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const A = new Set(a[sid] ?? []), B = new Set(b[sid] ?? [])
        for (const slot of B) if (!A.has(slot)) out.push({ id: grantId(w, slot, sid), k: 'grant', updated: 0, week: w, slot, signerId: sid })
        for (const slot of A) if (!B.has(slot)) out.push({ id: grantId(w, slot, sid), k: 'grant', updated: 0, week: w, slot, signerId: sid, deleted: true })
      }
    }
    return out.length ? s.put(out) : true
  }
  return { st, commit, sync: s.sync, syncNow: s.syncNow }
}
