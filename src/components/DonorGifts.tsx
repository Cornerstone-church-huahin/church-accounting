import { useMemo, useRef, useState } from 'react'
import MemberAvatar from './MemberAvatar'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import StoredImage from './StoredImage'
import PdfTools from './PdfTools'
import { ThanksPaper, thanksDefaults, defaultCfg, DEFAULT_PURPOSES, DEFAULT_PREFIXES, type ReceiptLang } from './InviteLetter'
import { translateLines } from '../lib/translate'
import { knownThaiToEn, hasThai } from '../lib/receiptEn'
import { buildPagesPdf, buildPageImage, saveBlob, shareBlob } from '../lib/pdf'
import { loadAttachment } from '../lib/imageExport'
import { getSync, putBinary } from '../lib/sync'
import { cacheImage } from '../lib/imageCache'
import DonorReport from './DonorReport'
import DonorBoard from './DonorBoard'
import { can } from '../lib/access'
import { useLetterSettings, useChurchMembers, useDonorExts, useDonorGifts, useFoodSlots, useIncome, useIncomeBridged, useIncomeTypes, useLoans, inYearWindow } from '../lib/data'
import { IncomeRowEditor } from './RowEditors'
import { compressImage } from '../lib/image'
import { useDonorDirectory } from './DonorPicker'
import { GIFT_KINDS, checkImport, parseImportText, giftId, projectTotals, guessKind, isMonthlyGiver, kindInfo, missingMonths, missingWeeks, parseGiftLines } from '../lib/donorGifts'
import { useRole } from '../lib/members'
import { be, fmtBaht, fmtDate, monthName, todayISO, weekRange } from '../lib/money'
import type { DonorExt, DonorGift, GiftKind } from '../lib/types'

const NAVY = '#14264a'
/** เรียงใหม่ → เก่า */
const byNewest = (a: DonorGift, b: DonorGift) => `${b.date} ${b.time ?? ''}`.localeCompare(`${a.date} ${a.time ?? ''}`)

/** รายงานการโอนถวายรายบุคคล (เห็นเฉพาะแอดมิน): รวบรวมสลิปโอนถวายของสมาชิกทีละคน ย้อนหลัง · เก็บเป็นประวัติแยกจากบัญชีรายรับ ไม่เปลี่ยนยอดบัญชี */
export default function DonorGifts({ year, onBack }: { year: number; onBack: () => void }) {
  const role = useRole()
  const isAdmin = can(role, 'settings')
  const store = useDonorGifts()
  const members = useChurchMembers()
  const exts = useDonorExts()
  const [addExt, setAddExt] = useState(false)
  const [pasteImp, setPasteImp] = useState(false)
  const [tab, setTab] = useState<'rec' | 'mem' | 'rep'>('mem')
  const [editExt, setEditExt] = useState(false)
  const income = useIncome(year)
  const incW = useIncomeBridged(year)
  const incTypes = useIncomeTypes()
  const [addInc, setAddInc] = useState(false)
  const incPrev = useIncome(year - 1), incNext = useIncome(year + 1)
  const food = useFoodSlots()
  const dir = useDonorDirectory()
  const loans = useLoans()
  const [code, setCode] = useState('')
  const [codeText, setCodeText] = useState('')
  const [edit, setEdit] = useState<DonorGift | 'new' | null>(null)
  const [paste, setPaste] = useState(false)
  const [msg, setMsg] = useState('')
  const [view, setView] = useState<DonorGift | null>(null)
  const [thanks, setThanks] = useState<DonorGift | null>(null)
  const [tx, setTx] = useState({ occasion: '', occasionEn: '', message: '', messageEn: '' })
  const letterCfg = useLetterSettings('invite')
  const cfgNow = { ...defaultCfg('invite'), ...(letterCfg.items.find((x) => x.id === 'settings') ?? {}) }
  const purposes = cfgNow.purposes?.length ? cfgNow.purposes : DEFAULT_PURPOSES
  const prefixes = cfgNow.prefixes?.length ? cfgNow.prefixes : DEFAULT_PREFIXES
  const [pfPick, setPfPick] = useState('')
  const [dn, setDn] = useState('')
  const [pfset, setPfset] = useState<{ th: string; en: string }[] | null>(null)
  const [savedDef, setSavedDef] = useState(false)
  const [rcBusy, setRcBusy] = useState(false)
  const [, setNoTick] = useState(0)
  const [pfText, setPfText] = useState('')
  /** ชื่อบนใบ: คำนำหน้า (พิมพ์เอง > เลือกจากรายการ) + เว้นวรรค + ชื่อ */
  const donorText = () => {
    const pre = pfText.trim() ? pfText.trim() : pfPick !== '' ? (txLang === 'en' ? prefixes[Number(pfPick)]?.en || prefixes[Number(pfPick)]?.th : prefixes[Number(pfPick)]?.th) ?? '' : ''
    return `${pre} ${dn}`.trim()
  }
  const [rcDone, setRcDone] = useState('')
  const [pick, setPick] = useState('')
  const [pset, setPset] = useState<{ th: string; en: string }[] | null>(null)
  const [sg, setSg] = useState({ name: '', role: '', contact: '' })
  const [txLang, setTxLang] = useState<ReceiptLang>('both')
  const [txBusy, setTxBusy] = useState(false)
  const [txMsg, setTxMsg] = useState('')
  /** รหัสผู้ถวายจริงของรายการ: สมาชิกที่ยังไม่มีรหัส → สร้างให้อัตโนมัติ (เลขถัดจากสูงสุดที่ใช้อยู่ · ไม่ซ้ำ) แล้วบันทึกติดตัวสมาชิกถาวร */
  const ensureCode = (c: string): string => {
    if (!c.startsWith('M:')) return c
    const m = members.items.find((x) => !x.deleted && x.id === c.slice(2))
    if (!m) return c
    const have = (m.code ?? '').trim()
    if (have) return have
    const used = [...members.items.map((x) => (x.code ?? '').trim()), ...store.items.map((x) => x.code)].filter((x) => /^\d+$/.test(x)).map(Number)
    const next = String((used.length ? Math.max(...used) : 1000) + 1)
    return members.put([{ ...m, code: next, updated: 0 }]) ? next : c
  }
  /** เลขที่ใบที่เพิ่งออก (ยังไม่ขึ้นใน store) */
  const localNo = useRef('')
  /** ออกเลขที่ใบตอนแชร์/ดาวน์โหลด/พิมพ์/บันทึกจริงเท่านั้น (เปิดดูเฉยๆ ไม่เสียเลข) · รอให้ใบวาดเลขที่ก่อนสร้างไฟล์ */
  const issueNo = async () => {
    const g = thanks
    if (!g) return
    if (rnoOf(g) || localNo.current) return
    const yr = g.date.slice(0, 4), part = g.code.replace(/^[A-Z]:/, '').slice(-6)
    const seq = rcpts.filter((r) => r.code === g.code && r.date.slice(0, 4) === yr).length + 1
    const rno = `DR-${Number(yr) + 543}-${part}-${String(seq).padStart(3, '0')}`
    localNo.current = rno
    store.put([{ id: `rcpt-${g.id}`, updated: 0, code: g.code, date: g.date, amount: 0, kind: g.kind, src: 'rcpt', rno }])
    setNoTick((n) => n + 1)
    await new Promise((r) => setTimeout(r, 250))
  }
  /** บันทึกว่าส่งใบโมทนาแล้ว (วัน-เวลา + วิธี) — ส่งซ้ำได้ ประวัติสะสม */
  const logSent = (how: string) => {
    const g = thanks
    if (!g) return
    const ex = rcpts.find((r) => r.id === `rcpt-${g.id}`)
    const base: DonorGift = ex ?? { id: `rcpt-${g.id}`, updated: 0, code: g.code, date: g.date, amount: 0, kind: g.kind, src: 'rcpt', rno: localNo.current }
    store.put([{ ...base, sent: [...(base.sent ?? []), { at: Date.now(), how }], updated: 0 }])
    setRcDone(`✅ บันทึกแล้วว่าส่งใบโมทนา (${how}) · ใบเลขที่ ${base.rno ?? localNo.current}`)
  }
  /** ทำใบเป็น PDF + รูป เก็บใน repo ข้อมูลส่วนตัว แล้วผูกกับรายการถวาย (เปิดดูได้ในหน้ารายละเอียดการถวาย) */
  const saveReceipt = async () => {
    const g = thanks
    if (!g) return
    setRcBusy(true); setRcDone('')
    try {
      await issueNo()
      const el = thanksRef.current
      const rec = rcpts.find((r) => r.id === `rcpt-${g.id}`) ?? { id: `rcpt-${g.id}`, updated: 0, code: g.code, date: g.date, amount: 0, kind: g.kind, src: 'rcpt' as const, rno: localNo.current }
      if (!el) throw new Error('ไม่พบใบ')
      const pdf = await buildPagesPdf([{ el, landscape: true }])
      if (!pdf) throw new Error('สร้างไฟล์ PDF ไม่สำเร็จ')
      const pdfBuf = await (pdf.output('blob') as Blob).arrayBuffer()
      const imgBuf = await (await buildPageImage(el, 1123)).arrayBuffer()
      const base = `attachments/receipts/${rec.rno ?? g.id}-${Date.now().toString(36)}`
      const cfg = getSync()
      if (cfg) { await putBinary(cfg, `${base}.pdf`, pdfBuf, 'ใบสำคัญรับเงินถวาย'); await putBinary(cfg, `${base}.png`, imgBuf, 'ใบสำคัญรับเงินถวาย') }
      await cacheImage(`${base}.png`, imgBuf, 'image/png'); await cacheImage(`${base}.pdf`, pdfBuf, 'application/pdf')
      if (!store.put([{ ...rec, rfiles: { pdf: `${base}.pdf`, img: `${base}.png`, at: Date.now() }, updated: 0 }])) throw new Error('ไม่มีสิทธิ์บันทึก')
      setRcDone('✅ บันทึกใบนี้ไว้กับรายการถวายแล้ว — เปิดดู/ดาวน์โหลด/แชร์ได้ที่หน้ารายละเอียดการถวาย')
    } catch (e) { setRcDone(`บันทึกไม่สำเร็จ: ${e instanceof Error ? e.message : 'ลองใหม่'}`) } finally { setRcBusy(false) }
  }
  const openThanks = (g0: DonorGift) => {
    let g = g0
    const real = ensureCode(g0.code)
    if (real !== g0.code) { g = { ...g0, code: real }; if (code === g0.code) setCode(real); setMsg(`สร้างรหัสผู้ถวายให้อัตโนมัติ: ${real}`) }
    const kuIdx = prefixes.findIndex((x) => x.th.trim() === 'คุณ')
    const det = (g.detail ?? '').trim(), byKind: Record<string, string> = { tithe: 'ถวายสิบลด', weekly: 'ถวายประจำสัปดาห์', building: 'ถวายสร้างอาคาร', thanks: 'ถวายขอบพระคุณ' }
    const pi = det ? purposes.findIndex((x) => x.th === det || x.th === `ถวาย${det}`) : purposes.findIndex((x) => x.th === byKind[g.kind])
    setTx({ ...thanksDefaults(g.kind, kindInfo(g.kind).short, g.kind === 'project' ? g.project : undefined), ...(det && pi < 0 ? { occasion: det } : {}) }); localNo.current = ''; setSg({ name: cfgNow.signNameEn || knownThaiToEn(cfgNow.signName), role: cfgNow.signRoleEn || knownThaiToEn(cfgNow.signRole), contact: cfgNow.contactEn || knownThaiToEn(cfgNow.contact) }); setRcDone(''); setPick(pi >= 0 ? String(pi) : ''); setPfText(''); setPfPick(kuIdx >= 0 ? String(kuIdx) : ''); setDn(nameOf(real)); setTxMsg(''); setThanks(g0.id === g.id ? { ...g } : g)
  }
  /** แปลหัวข้อ/ข้อความไทยเป็นอังกฤษ (ในเครื่องก่อน · ถ้าไม่ได้จะถามก่อนส่งบริการแปลออนไลน์) */
  const translateTx = async () => {
    setTxBusy(true); setTxMsg('กำลังแปล…')
    try {
      const need = [sg.name, sg.role, sg.contact]
      const r = await translateLines([tx.occasion, tx.message, ...need.map((t) => (hasThai(t) ? t : ''))], () => window.confirm('ข้อความที่จะแปล (หัวข้อ ข้อความขอบพระคุณ และชื่อ/ตำแหน่ง/ข้อมูลติดต่อที่ยังเป็นไทย) จะถูกส่งไปบริการแปลออนไลน์ฟรี เพราะเครื่องนี้แปลในเครื่องไม่ได้ ไม่มีชื่อผู้ถวายหรือยอดเงินในข้อความที่ส่ง ส่งไปแปลหรือไม่?'))
      if (!r) { setTxMsg('ยกเลิกการแปล'); return }
      setTx((t) => ({ ...t, occasionEn: r.out[0] ?? t.occasionEn, messageEn: r.out[1] ?? t.messageEn }))
      setSg((s0) => ({ name: need[0] && hasThai(need[0]) ? (r.out[2] || s0.name) : s0.name, role: need[1] && hasThai(need[1]) ? (r.out[3] || s0.role) : s0.role, contact: need[2] && hasThai(need[2]) ? (r.out[4] || s0.contact) : s0.contact }))
      setTxMsg('แปลแล้ว — ตรวจและแก้คำอังกฤษได้ในช่องด้านล่าง (ชื่อคนควรพิมพ์ให้ถูกเอง)')
    } catch (e) { setTxMsg(e instanceof Error ? e.message : 'แปลไม่สำเร็จ') } finally { setTxBusy(false) }
  }
  const thanksRef = useRef<HTMLDivElement>(null)

  const old = useMemo(() => store.items.filter((g) => !g.deleted && g.src !== 'rcpt'), [store.items])
  /** เลขที่ใบรับเงินถวายที่ออกแล้ว (รายการ rcpt ไม่นับเป็นเงินถวาย) */
  const rcpts = useMemo(() => store.items.filter((g) => !g.deleted && g.src === 'rcpt'), [store.items])
  const rnoOf = (g: DonorGift) => rcpts.find((r) => r.id === `rcpt-${g.id}`)?.rno
  /** รายรับจริงที่เลือกชื่อผู้ถวาย + ถวายอาหารเงินสดที่จ่ายแล้ว → แสดงต่อท้ายประวัติเดิมในหน้านี้ (รายรับจริงนับในยอดที่หน้ารายรับอยู่แล้ว · หน้านี้ไม่คำนวณเอง) */
  const live = useMemo(() => {
    const codeOf = (id: string) => { const p = dir.list.find((x) => x.id === id); return p?.code ?? `${p?.from === 'donor' ? 'D' : 'M'}:${id}` }
    const refs = new Set(old.map((g) => g.ref).filter(Boolean) as string[])
    const out: DonorGift[] = []
    const kindOfType = (t: string): GiftKind => (t === 'tt1' ? 'tithe' : t === 'tt2' ? 'weekly' : t === 'tt3' ? 'thanks' : t === 'tt7' ? 'building' : 'other')
    for (const x of [...incPrev.items, ...income.items, ...incNext.items]) {
      if (x.deleted || !x.donorId || (x.ref && refs.has(x.ref))) continue
      out.push({ id: `live-${x.id}`, updated: x.updated, code: codeOf(x.donorId), date: x.date, amount: x.amount, kind: kindOfType(x.typeId), ...(x.ref ? { ref: x.ref } : {}), note: `${x.method === 'transfer' ? 'โอน' : x.hand ? 'เงินสด' : 'ตู้ถวาย'}${x.note ? ` · ${x.note}` : ''}`, src: 'live', ...(x.note?.trim() ? { detail: x.note.trim() } : {}), ...(x.photos?.length ? { photos: x.photos } : {}) })
    }
    for (const x of food.items) {
      if (x.deleted || !x.donorId || x.status !== 'paid' || x.way === 'transfer' || !(x.amount ?? 0)) continue // แบบโอนมีรายรับอยู่แล้ว ไม่นับซ้ำ
      out.push({ id: `live-fs-${x.id}`, updated: x.updated, code: codeOf(x.donorId), date: x.date, amount: x.amount as number, kind: 'other', note: `ถวายอาหาร เงินสด${x.occasion ? ` · ${x.occasion}` : ''}`, src: 'food' })
    }
    return out
  }, [old, incPrev.items, income.items, incNext.items, food.items, dir.list])
  const all = useMemo(() => [...old, ...live], [old, live])
  const people = useMemo(() => {
    const m = new Map<string, { code: string; n: number; total: number }>()
    for (const g of all) { const e = m.get(g.code) ?? { code: g.code, n: 0, total: 0 }; e.n++; if (g.kind !== 'loan') e.total += g.amount; m.set(g.code, e) }
    for (const x of exts.items) if (!x.deleted && !m.has(x.code)) m.set(x.code, { code: x.code, n: 0, total: 0 })
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
  }, [all, exts.items])
  const extOf = (c: string) => exts.items.find((x) => !x.deleted && x.code === c)
  const nameOf = (c: string) => memberOf(c)?.name ?? extOf(c)?.name ?? ((/^[DM]:/.test(c) ? dir.nameOf(c.slice(2)) : '') || `สมาชิก ${c}`)
  const newExtCode = () => { let n = 1; const used = new Set([...exts.items.map((x) => x.code), ...store.items.map((g) => g.code)]); const fmt = (i: number) => `X${String(i).padStart(3, '0')}`; while (used.has(fmt(n))) n++; return fmt(n) }
  const importFile = async (f: File) => {
    let j: unknown
    try { j = JSON.parse(await f.text()) } catch { return setMsg('อ่านไฟล์ไม่ได้ (ไม่ใช่ JSON)') }
    runImport(checkImport(j))
  }
  const runImport = (r: ReturnType<typeof checkImport>) => {
    if (!r.ok) return setMsg(r.error)
    const have = new Set(store.items.filter((g) => !g.deleted).map((g) => g.id))
    const fresh = r.data.gifts.filter((g) => !have.has(g.id))
    const takenExt = new Set(exts.items.filter((x) => !x.deleted).map((x) => x.code))
    const newExts = r.data.exts.filter((x) => !takenExt.has(x.code))
    const clash = r.data.exts.filter((x) => takenExt.has(x.code) && exts.items.find((y) => y.code === x.code)?.name !== x.name)
    const total = fresh.reduce((a, g) => a + g.amount, 0)
    const warn = clash.length ? `\n\n⚠ รหัสต่อไปนี้มีชื่ออื่นอยู่แล้วในระบบ จะใช้ชื่อเดิม: ${clash.map((x) => `${x.code}=${x.name}`).join(', ')}` : ''
    if (!fresh.length) return setMsg('ไม่มีรายการใหม่ (มีอยู่แล้วทั้งหมด)')
    if (!confirm(`นำเข้า ${fresh.length} รายการ รวม ${fmtBaht(total)} บาท (ข้ามที่ซ้ำ ${r.data.gifts.length - fresh.length}) และผู้ถวายภายนอกใหม่ ${newExts.length} ราย\nเป็นประวัติ/รายงานเท่านั้น ไม่กระทบยอดเงินจริง${warn}\n\nยืนยัน?`)) return
    const ok = store.put(fresh.map((g) => ({ ...g, updated: 0 }))) && (newExts.length === 0 || exts.put(newExts.map((x) => ({ ...x, updated: 0 }))))
    setMsg(ok ? `นำเข้าแล้ว ${fresh.length} รายการ รวม ${fmtBaht(total)} บาท` : 'นำเข้าไม่ได้ (ไม่มีสิทธิ์)')
  }
  const moveCode = (from: string) => {
    const to = prompt(`ย้ายรายการทั้งหมดของ “${nameOf(from)}” ไปเป็นรหัสสมาชิก (เช่น 1357)`)?.trim()
    if (!to || to === from) return
    if (!confirm(`ย้ายประวัติทั้งหมดจากรหัส ${from} ไปรหัส ${to} ?`)) return
    store.put(store.items.filter((g) => g.code === from && !g.deleted).map((g) => ({ ...g, code: to, updated: 0 })))
    const x = extOf(from); if (x) exts.put([{ ...x, deleted: true, updated: 0 }])
    setCode(to); setMsg(`ย้ายไปรหัส ${to} แล้ว`)
  }
  function memberOf(c: string) { return members.items.find((x) => !x.deleted && x.code === c) }

  if (!isAdmin) return <section className="card"><button type="button" className="mini" onClick={onBack}>‹ กลับ</button><p className="empty">หน้านี้สำหรับแอดมินเท่านั้น</p></section>

  const mine = all.filter((g) => g.code === code).sort(byNewest)
  const gifts = mine.filter((g) => g.kind !== 'loan')
  const lent = mine.filter((g) => g.kind === 'loan')
  const sum = (xs: DonorGift[]) => xs.reduce((s, x) => s + x.amount, 0)
  const m = code ? memberOf(code) : undefined
  const monthly = code ? isMonthlyGiver(mine) : false
  const miss = code ? (monthly ? missingMonths(mine) : missingWeeks(mine)) : []
  const refs = new Set(income.items.filter((x) => !x.deleted && x.ref).map((x) => x.ref as string))
  const inLedger = (g: DonorGift) => (g.kind === 'loan'
    ? loans.items.some((l) => !l.deleted && l.lender.kind === 'person' && l.principal === g.amount && l.date === g.date)
    : !!g.ref && refs.has(g.ref))
  const byMonth = new Map<string, number>()
  for (const g of gifts) { const ym = g.date.slice(0, 7); byMonth.set(ym, (byMonth.get(ym) ?? 0) + g.amount) }
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]))

  const save = (g: DonorGift) => { if (store.put([{ ...g, updated: 0 }])) { setEdit(null); setMsg('บันทึกแล้ว') } else setMsg('บันทึกไม่ได้ (ไม่มีสิทธิ์)') }
  const del = (g: DonorGift) => { if (confirm(`ลบรายการ ${fmtDate(g.date)} ${fmtBaht(g.amount)} บาท ?`)) { store.put([{ ...g, deleted: true, updated: 0 }]); setEdit(null) } }

  return (
    <section className="card" aria-label="รายงานการโอนถวายรายบุคคล">
      <div className="row row--between no-print"><button type="button" className="mini" onClick={code ? () => setCode('') : onBack}>‹ {code ? 'รายชื่อผู้ถวาย' : 'กลับ'}</button><span className="small muted">🔒 เห็นเฉพาะแอดมิน</span></div>
      <h2>🙏 รายงานการโอนถวายรายบุคคล</h2>
      <p className="small muted" style={{ margin: '2px 0' }}>📊 หน้านี้เก็บประวัติ ไม่คำนวณยอดเอง · ประวัติเดิมไม่กระทบยอดเงิน · แถวป้าย “รายรับจริง” (ตั้งแต่สัปดาห์ 21 ธ.ค. 2569) มาจากหน้ารายรับซึ่งนับในเงินหมุนเวียนอยู่แล้ว</p>
      {msg && <p className="note" role="status" onClick={() => setMsg('')}>{msg}</p>}

      {!code && (
        <div className="seg seg--3 no-print" role="tablist" aria-label="หน้ารายงานโอนถวาย" style={{ marginBottom: 8 }}>
          <button type="button" role="tab" aria-selected={tab === 'rec'} className={tab === 'rec' ? 'on' : ''} onClick={() => setTab('rec')}>✍️ บันทึก</button>
          <button type="button" role="tab" aria-selected={tab === 'mem'} className={tab === 'mem' ? 'on' : ''} onClick={() => setTab('mem')}>👥 สมาชิก</button>
          <button type="button" role="tab" aria-selected={tab === 'rep'} className={tab === 'rep' ? 'on' : ''} onClick={() => setTab('rep')}>📊 รายงาน</button>
        </div>
      )}
      {can(role, 'income') && tab !== 'rec' && <button type="button" className="btn btn--gold btn--block no-print" style={{ margin: '0 0 8px' }} onClick={() => setAddInc(true)}>＋ เพิ่มรายการโอนถวาย</button>}
      {addInc && <IncomeRowEditor entry={null} types={incTypes.list} defaultMethod="transfer" defaultTypeId="tt1" {...(code && dir.byCode(code) ? { defaultDonor: { id: dir.byCode(code)!.id, name: dir.byCode(code)!.name } } : {})} defaultDate={todayISO()} onClose={() => setAddInc(false)}
        onUpload={async (file) => { const { data, ext } = await compressImage(file); const path = `attachments/${year}/in-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`; const cfg = getSync(); if (cfg) await putBinary(cfg, path, data, 'รูปหลักฐานรายรับ'); void cacheImage(path, data); return { path, name: file.name } }}
        onSave={(e) => { if (!inYearWindow(e.date, year)) return `วันที่ต้องอยู่ในปี ${be(year)} (เปลี่ยนปีบัญชีที่มุมขวาบนก่อน)`; if (!e.donorId) return 'เลือกชื่อผู้ถวายก่อน เพื่อให้ขึ้นในประวัติโอนถวายของคนนั้น'; if (!incW.put([e])) return 'สิทธิ์ของท่านบันทึกไม่ได้'; setMsg('บันทึกแล้ว — ขึ้นในรายรับ และในประวัติโอนถวายของผู้ถวาย (ยอดเดียว)'); return null }} />}
      {!code && tab === 'mem' && <DonorBoard gifts={all} members={members.items} nameOf={nameOf} onOpen={(c) => setCode(c)} />}
      {!code && tab === 'rep' && <DonorReport gifts={all} nameOf={nameOf} isExt={(c) => !memberOf(c)} />}

      {!code && tab === 'rec' && (
        <>
          <p className="small muted">เก็บเป็นประวัติการถวายของสมาชิกแต่ละคน (อ่านจากสลิป) แยกจากบัญชีรายรับ ไม่เปลี่ยนยอดบัญชีของคริสตจักร · ใส่รหัสสมาชิกเพื่อเริ่ม</p>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" inputMode="numeric" aria-label="รหัสสมาชิก" placeholder="รหัสสมาชิก เช่น 1357" value={codeText} onChange={(e) => setCodeText(e.target.value.trim())} />
            <button type="button" className="btn btn--gold" disabled={!codeText} onClick={() => { setCode(codeText); setCodeText('') }}>เปิด</button>
          </div>
          <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => setAddExt(true)}>＋ ผู้ถวายภายนอก (ไม่มีรหัส · บุคคล/กลุ่ม)</button>
          <label className="btn" style={{ marginTop: 8, display: 'inline-flex' }}>📥 นำเข้าไฟล์ประวัติการถวาย (.json)
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
          </label>
          <button type="button" className="btn" style={{ marginTop: 6 }} onClick={() => setPasteImp(true)}>📋 วางข้อมูลนำเข้า (คัดลอกจากแชต)</button>
          <p className="small muted">นำเข้าเป็นประวัติ/รายงานเท่านั้น ไม่เปลี่ยนยอดเงินหมุนเวียน กองทุน หรือเงินยืม · รายการที่มีอยู่แล้วจะถูกข้าม</p>
          <h3 style={{ marginTop: 12 }}>ผู้ถวายที่มีประวัติแล้ว ({people.length})</h3>
          {people.length === 0 && <p className="empty">ยังไม่มีข้อมูล — ใส่รหัสสมาชิกแล้วเพิ่มรายการหรือวางข้อมูลได้เลย</p>}
          {people.map((p) => {
            const mm = memberOf(p.code)
            return (
              <button key={p.code} type="button" className="card" style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', margin: '6px 0' }} onClick={() => setCode(p.code)}>
                <MemberAvatar path={mm?.photoPath} name={nameOf(p.code)} size={44} />
                <span style={{ flex: 1 }}><b>{nameOf(p.code)}</b>{extOf(p.code) && <small className="muted"> · ผู้ถวายภายนอก{extOf(p.code)?.group ? ' (กลุ่ม)' : ''}</small>}<br /><small className="muted">รหัส {p.code} · {p.n} รายการ</small></span>
                <b className="num">{fmtBaht(p.total)}</b>
              </button>
            )
          })}
        </>
      )}

      {code && (
        <>
          <div className="row" style={{ gap: 10, alignItems: 'center', margin: '6px 0' }}>
            <MemberAvatar path={m?.photoPath} name={nameOf(code)} size={52} />
            <div><b style={{ fontSize: '1.1rem' }}>{nameOf(code)}</b>{m?.nick ? ` (${m.nick})` : ''}<br /><small className="muted">รหัส {code}{m ? '' : extOf(code) ? ` · ผู้ถวายภายนอก${extOf(code)?.group ? ' (กลุ่ม)' : ''}` : ' · ไม่พบในทะเบียน'}</small>{!m && <><br /><button type="button" className="mini no-print" onClick={() => setEditExt(true)}>✎ แก้ชื่อ/รหัส</button> <button type="button" className="mini no-print" onClick={() => moveCode(code)}>🔁 ย้ายเป็นรหัสสมาชิก…</button></>}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
            {[['🙏 ยอดถวายรวม', fmtBaht(sum(gifts)), '#e3f4ea'], ['🔢 จำนวนครั้ง', String(gifts.length), '#e6eefc'], ['🤝 ให้ยืม', fmtBaht(sum(lent)), '#efe6f9']].map(([l, v, c]) => (
              <div key={l} style={{ flex: '1 1 30%', minWidth: 96, background: c, color: NAVY, borderRadius: 12, padding: '6px 8px', textAlign: 'center' }}><small>{l}</small><div style={{ fontWeight: 800, fontSize: '1.15rem' }}>{v}</div></div>
            ))}
          </div>
          <div className="row no-print" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
            <button type="button" className="btn btn--gold" onClick={() => setEdit('new')}>＋ เพิ่มรายการ</button>
            <button type="button" className="btn" onClick={() => setPaste(true)}>📋 วางข้อมูลหลายรายการ</button>
          </div>

          <h3>🙏 การถวาย ({gifts.length})</h3>
          {gifts.length === 0 && <p className="empty">ยังไม่มีรายการ</p>}
          {gifts.map((g) => <GiftRow key={g.id} g={g} rno={rnoOf(g)} sent={rcpts.find((r) => r.id === `rcpt-${g.id}`)?.sent} ok={inLedger(g)} onThanks={() => openThanks(g)} onClick={() => (g.src === 'live' || g.src === 'food' ? setView(g) : setEdit(g))} />)}

          <h3 style={{ marginTop: 12, color: '#7a3fb0' }}>🤝 ให้คริสตจักรยืม ({lent.length}) · {fmtBaht(sum(lent))}</h3>
          {lent.length === 0 && <p className="empty">ไม่มีรายการให้ยืม</p>}
          {lent.map((g) => <GiftRow key={g.id} g={g} ok={inLedger(g)} onClick={() => setEdit(g)} />)}
          {lent.length > 0 && <p className="small muted">“ยังไม่อยู่ในหนี้ภายนอก” = ยังไม่ได้บันทึกเป็นเงินยืมในหน้าหนี้สิน (รายงานนี้เป็นประวัติเท่านั้น)</p>}

          {projectTotals(mine).length > 0 && (
            <>
              <h3 style={{ marginTop: 12, color: '#8a6a00' }}>🏗 ยอดถวายแยกตามโครงการ</h3>
              {projectTotals(mine).map((p) => <div key={p.project} className="row row--between small" style={{ padding: '3px 0', borderBottom: '1px solid #e3e7ef' }}><span>{p.project} · {p.n} ครั้ง</span><b className="num">{fmtBaht(p.total)}</b></div>)}
            </>
          )}

          {months.length > 0 && (
            <>
              <h3 style={{ marginTop: 12 }}>📅 ยอดถวายรายเดือน</h3>
              {months.map(([ym, v]) => <div key={ym} className="row row--between small" style={{ padding: '3px 0', borderBottom: '1px solid #e3e7ef' }}><span>{monthName(Number(ym.slice(5)))} {be(Number(ym.slice(0, 4)))}</span><b className="num">{fmtBaht(v)}</b></div>)}
            </>
          )}

          {miss.length > 0 && (
            <>
              <h3 style={{ marginTop: 12, color: '#c4332a' }}>⚠ {monthly ? 'เดือน' : 'สัปดาห์'}ที่ไม่พบสลิปถวายประจำ (ประจำสัปดาห์/สิบลด) ({miss.length})</h3>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{[...miss].reverse().map((d) => <span key={d} className="small" style={{ background: '#fdecea', color: '#a1281f', borderRadius: 999, padding: '2px 10px' }}>{monthly ? `${monthName(Number(d.slice(5)))} ${be(Number(d.slice(0, 4)))}` : weekRange(d)}</span>)}</div>
              <p className="small muted">อาจถวายเงินสดหรือยังไม่ได้ส่งสลิปมา</p>
            </>
          )}
        </>
      )}

      {pasteImp && <ImportPaste onClose={() => setPasteImp(false)} onRun={(r) => { setPasteImp(false); runImport(r) }} />}
      {addExt && <ExtForm code={newExtCode()} taken={new Set([...exts.items.filter((x) => !x.deleted).map((x) => x.code), ...store.items.filter((g) => !g.deleted).map((g) => g.code)])} onClose={() => setAddExt(false)} onSave={(x) => { exts.put([x]); setAddExt(false); setCode(x.code) }} />}
      {editExt && code && <ExtForm edit code={code} name={extOf(code)?.name ?? (code.startsWith('X') && !/^X\d+$/.test(code) ? code : '')} group={!!extOf(code)?.group} taken={new Set([...exts.items.filter((x) => !x.deleted).map((x) => x.code), ...store.items.filter((g) => !g.deleted).map((g) => g.code)])} onClose={() => setEditExt(false)} onSave={(x) => {
        if (x.code !== code) { store.put(store.items.filter((g) => g.code === code && !g.deleted).map((g) => ({ ...g, code: x.code, updated: 0 }))); const o = extOf(code); if (o) exts.put([{ ...o, deleted: true, updated: 0 }]) }
        exts.put([{ ...x, id: `dx:${x.code}` }]); setEditExt(false); setCode(x.code); setMsg('แก้ไขแล้ว')
      }} />}
      {view && (
        <Sheet title="รายละเอียดการถวาย" onClose={() => setView(null)}>
          <p style={{ margin: '0 0 6px' }}><b>{nameOf(view.code)}</b><br />{fmtDate(view.date)}{view.time ? ` · ${view.time}` : ''} · <span style={{ background: kindInfo(view.kind).color, color: '#fff', borderRadius: 999, padding: '1px 8px' }}>{view.kind === 'project' && view.project ? view.project : kindInfo(view.kind).short}</span></p>
          <p style={{ fontSize: '1.3rem', margin: '4px 0' }}><b>{fmtBaht(view.amount)} บาท</b></p>
          {view.note && <p className="small muted" style={{ margin: '2px 0' }}>{view.note}</p>}
          {view.src === 'live' && <p className="small" style={{ color: '#166534', fontWeight: 700 }}>✓ รายรับจริง · นับในยอดเงินแล้ว (แก้ที่หน้ารายรับ)</p>}
          <h4 style={{ margin: '8px 0 4px' }}>🧾 สลิป / หลักฐาน</h4>
          {view.photos?.length ? view.photos.map((p) => <div key={p.path} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, marginBottom: 6 }}><StoredImage path={p.path} alt={`สลิป ${p.name}`} /></div>) : <p className="empty">ไม่มีรูปแนบ (แนบได้ที่หน้ารายรับ แตะแถวนั้นในใบบันทึกการถวาย)</p>}
          {(() => { const rec = rcpts.find((r) => r.id === `rcpt-${view.id}`); return rec?.rfiles && rec.rno ? <><h4 style={{ margin: '8px 0 4px' }}>🧾 ใบสำคัญรับเงินถวายที่บันทึกไว้ · {rec.rno}</h4><ReceiptFiles rno={rec.rno} files={rec.rfiles} /></> : null })()}
          {(() => { const sl = rcpts.find((r) => r.id === `rcpt-${view.id}`)?.sent; return sl?.length ? <><h4 style={{ margin: '8px 0 4px' }}>📨 ประวัติส่งใบโมทนา</h4>{sl.map((x, i) => <p key={i} className="small" style={{ margin: '2px 0' }}>{fmtDate(new Date(x.at).toISOString().slice(0, 10))} {new Date(x.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. · {x.how}</p>)}</> : <p className="small muted">ยังไม่ได้ส่งใบโมทนา</p> })()}
          {view.kind !== 'loan' && <button type="button" className="btn btn--gold" onClick={() => { openThanks(view); setView(null) }}>🧾 ใบสำคัญรับเงินถวาย (PDF)</button>}
        </Sheet>
      )}
      {thanks && (
        <Sheet title="🧾 ใบสำคัญรับเงินถวาย (Donation Receipt)" onClose={() => setThanks(null)}>
          <div className="seg" role="group" aria-label="ภาษาของใบ" style={{ margin: '0 0 6px' }}>
            {([['both', 'ไทย + English'], ['th', 'ไทย'], ['en', 'English']] as const).map(([k, t]) => <button key={k} type="button" className={txLang === k ? 'on' : ''} onClick={() => setTxLang(k)}>{t}</button>)}
          </div>
          <div className="compactform">
            <div className="field"><label htmlFor="tx-pf">ผู้ถวาย — คำนำหน้า และชื่อ</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select id="tx-pf" className="input" style={{ flex: 1 }} value={pfPick} disabled={!!pfText.trim()} onChange={(e) => setPfPick(e.target.value)}>
                  <option value="">— ไม่ใส่คำนำหน้า —</option>
                  {prefixes.map((x, i) => <option key={i} value={String(i)}>{x.th}</option>)}
                </select>
                {isAdmin && <button type="button" className="btn btn--ghost" aria-label="ตั้งค่าคำนำหน้า" title="ตั้งค่าคำนำหน้า" onClick={() => setPfset(prefixes.map((x) => ({ ...x })))}>⚙️</button>}
              </div>
              <input id="tx-pft" className="input" aria-label="พิมพ์คำนำหน้าเอง" placeholder="หรือพิมพ์คำนำหน้าเอง เช่น ดร. / คุณครู" style={{ marginTop: 4 }} value={pfText} onChange={(e) => setPfText(e.target.value)} />
              <input id="tx-dn" className="input" aria-label="ชื่อผู้ถวายบนใบ (แก้ได้)" style={{ marginTop: 4 }} value={dn} onChange={(e) => setDn(e.target.value)} /></div>
            <div className="field"><label htmlFor="tx-pick">หัวข้อวัตถุประสงค์</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select id="tx-pick" className="input" style={{ flex: 1 }} value={pick} disabled={!!tx.occasion.trim()} onChange={(e) => setPick(e.target.value)}>
                  <option value="">— ไม่ใส่หัวข้อ —</option>
                  {purposes.map((x, i) => <option key={i} value={String(i)}>{x.th}</option>)}
                </select>
                {isAdmin && <button type="button" className="btn btn--ghost" aria-label="ตั้งค่าหัวข้อสำเร็จรูป" title="ตั้งค่าหัวข้อสำเร็จรูป" onClick={() => setPset(purposes.map((x) => ({ ...x })))}>⚙️</button>}
              </div></div>
            <div className="field"><label htmlFor="tx-occ">หรือพิมพ์หัวข้อเอง (ไทย)</label><input id="tx-occ" className="input" value={tx.occasion} onChange={(e) => setTx({ ...tx, occasion: e.target.value })} /></div>
            <div className="field"><label htmlFor="tx-msg">ข้อความขอบพระคุณ (ไทย) — แก้ได้</label><textarea id="tx-msg" className="input" rows={3} value={tx.message} onChange={(e) => setTx({ ...tx, message: e.target.value })} /></div>
            <button type="button" className="btn" disabled={txBusy} onClick={() => void translateTx()}>🌐 แปลสองช่องข้างบนเป็นอังกฤษ</button>
            {txMsg && <p className="small" role="status" style={{ margin: '2px 0' }}>{txMsg}</p>}
            <div className="field"><label htmlFor="tx-occe">Purpose (English) — ใช้เมื่อพิมพ์หัวข้อเอง</label><input id="tx-occe" className="input" value={tx.occasionEn} onChange={(e) => setTx({ ...tx, occasionEn: e.target.value })} /></div>
            <div className="field"><label htmlFor="tx-msge">Thank-you message (English) — แก้ได้</label><textarea id="tx-msge" className="input" rows={3} value={tx.messageEn} onChange={(e) => setTx({ ...tx, messageEn: e.target.value })} /></div>
            <div className="field"><label htmlFor="tx-sgn">ผู้ลงนาม — ชื่ออังกฤษ (พิมพ์ชื่อให้ถูกเอง)</label><input id="tx-sgn" className="input" value={sg.name} onChange={(e) => setSg({ ...sg, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="tx-sgr">ผู้ลงนาม — ตำแหน่งอังกฤษ</label><input id="tx-sgr" className="input" value={sg.role} onChange={(e) => setSg({ ...sg, role: e.target.value })} /></div>
            <div className="field"><label htmlFor="tx-sgc">ข้อมูลติดต่อ — อังกฤษ</label><textarea id="tx-sgc" className="input" rows={3} value={sg.contact} onChange={(e) => setSg({ ...sg, contact: e.target.value })} /></div>
            {[sg.name, sg.role, sg.contact].some(hasThai) && <p className="small" style={{ color: '#a4262c', margin: '2px 0' }}>ยังมีตัวอักษรไทยในช่องอังกฤษของผู้ลงนาม/ติดต่อ — กดแปล หรือพิมพ์ภาษาอังกฤษเอง</p>}
            <button type="button" className={savedDef ? "btn btn--ok" : "btn"} style={savedDef ? { background: "#1b7a3a", color: "#fff" } : undefined} onClick={() => { const ok = letterCfg.put([{ ...cfgNow, id: 'settings', updated: Date.now(), signNameEn: sg.name, signRoleEn: sg.role, contactEn: sg.contact }]); setTxMsg(ok ? '' : 'ไม่มีสิทธิ์บันทึกค่าตั้งต้น'); if (ok) { setSavedDef(true); setTimeout(() => setSavedDef(false), 3000) } }}>{savedDef ? '✅ บันทึกเรียบร้อยแล้ว — ใบต่อไปใช้ค่านี้' : '💾 จำเป็นค่าตั้งต้น (ใช้กับใบต่อไป)'}</button>
            {savedDef && <p className="small" role="status" style={{ margin: '2px 0', color: '#1b7a3a', fontWeight: 700 }}>✓ บันทึกชื่อ/ตำแหน่ง/ข้อมูลติดต่อภาษาอังกฤษเป็นค่าตั้งต้นแล้ว</p>}
          </div>
          <p className="small muted" style={{ margin: '4px 0' }}>แก้ข้อความไทยแล้ว อย่าลืมกด “แปล” เพื่ออัปเดตภาษาอังกฤษ · หัวกระดาษ โลโก้ ลายเซ็นใช้ชุดเดียวกับหนังสือเชิญ · แนวนอน A4</p>
          {pfset && <Sheet title="⚙️ คำนำหน้าชื่อ" onClose={() => setPfset(null)}>
            <p className="small muted">ช่องซ้ายภาษาไทย ช่องขวาภาษาอังกฤษ</p>
            {pfset.map((x, i) => <div key={i} style={{ display: 'flex', gap: 4, margin: '4px 0' }}>
              <input className="input" aria-label={`คำนำหน้า ${i + 1} ไทย`} value={x.th} onChange={(e) => setPfset(pfset.map((y, j) => (j === i ? { ...y, th: e.target.value } : y)))} />
              <input className="input" aria-label={`คำนำหน้า ${i + 1} English`} value={x.en} onChange={(e) => setPfset(pfset.map((y, j) => (j === i ? { ...y, en: e.target.value } : y)))} />
              <button type="button" className="btn btn--ghost" aria-label="ลบ" onClick={() => setPfset(pfset.filter((_, j) => j !== i))}>🗑</button>
            </div>)}
            <button type="button" className="btn btn--ghost" onClick={() => setPfset([...pfset, { th: '', en: '' }])}>＋ เพิ่มคำนำหน้า</button>
            <button type="button" className="btn btn--block" onClick={() => { const list = pfset.filter((x) => x.th.trim()); if (letterCfg.put([{ ...cfgNow, id: 'settings', updated: Date.now(), prefixes: list }])) { setPfPick(''); setPfset(null) } }}>บันทึก</button>
          </Sheet>}
          {pset && <Sheet title="⚙️ หัวข้อวัตถุประสงค์สำเร็จรูป" onClose={() => setPset(null)}>
            <p className="small muted">ตั้งครั้งเดียว ใช้กับใบรับเงินถวายทุกใบ — ช่องซ้ายภาษาไทย ช่องขวาภาษาอังกฤษ</p>
            {pset.map((x, i) => <div key={i} style={{ display: 'flex', gap: 4, margin: '4px 0' }}>
              <input className="input" aria-label={`หัวข้อ ${i + 1} ไทย`} value={x.th} onChange={(e) => setPset(pset.map((y, j) => (j === i ? { ...y, th: e.target.value } : y)))} />
              <input className="input" aria-label={`หัวข้อ ${i + 1} English`} value={x.en} onChange={(e) => setPset(pset.map((y, j) => (j === i ? { ...y, en: e.target.value } : y)))} />
              <button type="button" className="btn btn--ghost" aria-label="ลบหัวข้อ" onClick={() => setPset(pset.filter((_, j) => j !== i))}>🗑</button>
            </div>)}
            <button type="button" className="btn btn--ghost" onClick={() => setPset([...pset, { th: '', en: '' }])}>＋ เพิ่มหัวข้อ</button>
            <button type="button" className="btn btn--block" onClick={() => { const list = pset.filter((x) => x.th.trim()); if (letterCfg.put([{ ...cfgNow, id: 'settings', updated: Date.now(), purposes: list }])) { setPick(''); setPset(null) } }}>บันทึก</button>
          </Sheet>}
          <button type="button" className="btn btn--gold btn--block" disabled={rcBusy} onClick={() => void saveReceipt()}>{rcBusy ? 'กำลังบันทึก…' : '💾 บันทึกใบนี้ไว้กับรายการถวาย'}</button>
          {rcDone && <p className="small" role="status" style={{ margin: '2px 0', fontWeight: 700, color: rcDone.startsWith('✅') ? '#1b7a3a' : '#a4262c' }}>{rcDone}</p>}
          <PdfTools before={issueNo} after={(k) => logSent(k === 'pdf' ? 'แชร์ PDF' : k === 'img' ? 'แชร์รูป' : k === 'dl' ? 'ดาวน์โหลด' : 'พิมพ์')} els={() => (thanksRef.current ? [thanksRef.current] : [])} file={`ใบสำคัญรับเงินถวาย-${nameOf(thanks.code)}-${thanks.date}`} title="ใบสำคัญรับเงินถวาย" label="ใบสำคัญรับเงินถวาย" mode="landscape" />
          <div style={{ overflowX: 'auto', margin: '6px 0' }}><ThanksPaper paperRef={thanksRef} lang={txLang} signEn={sg} donor={donorText()} amount={thanks.amount} date={thanks.date} {...((rnoOf(thanks) || localNo.current) ? { refNo: (rnoOf(thanks) || localNo.current) as string } : {})} occasion={tx.occasion.trim() ? tx.occasion : (pick !== '' ? purposes[Number(pick)]?.th ?? '' : '')} occasionEn={tx.occasion.trim() ? tx.occasionEn : (pick !== '' ? purposes[Number(pick)]?.en ?? '' : '')} message={tx.message} messageEn={tx.messageEn} /></div>
        </Sheet>
      )}
      {edit && <GiftForm g={edit === 'new' ? null : edit} code={code} onClose={() => setEdit(null)} onSave={save} onDelete={del} />}
      {paste && <PasteSheet code={code} existing={store.items} onClose={() => setPaste(false)} onSave={(rows) => { const ok = store.put(rows); setPaste(false); setMsg(ok ? `เพิ่ม ${rows.length} รายการแล้ว` : 'บันทึกไม่ได้ (ไม่มีสิทธิ์)') }} />}
    </section>
  )
}

function GiftRow({ g, ok, onClick, onThanks, rno, sent }: { /** ประวัติการส่งใบโมทนา */ sent?: { at: number; how: string }[]; /** เลขที่ใบรับเงินถวายที่ออกแล้ว */ rno?: string; g: DonorGift; ok: boolean; onClick: () => void; /** ออกใบโมทนาขอบพระคุณ (เฉพาะเงินถวาย ไม่ใช่เงินยืม) */ onThanks?: () => void }) {
  const k = kindInfo(g.kind)
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: 4 }}>
    <button type="button" onClick={onClick} style={{ flex: 1, minWidth: 0, display: 'flex', width: '100%', textAlign: 'left', gap: 8, alignItems: 'center', background: k.soft, borderLeft: `6px solid ${k.color}`, borderRadius: 10, padding: '6px 10px', margin: '4px 0', border: 0, borderLeftStyle: 'solid', borderLeftWidth: 6, borderLeftColor: k.color }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{fmtDate(g.date)}{g.time ? ` · ${g.time}` : ''}</b> <span className="small" style={{ background: k.color, color: '#fff', borderRadius: 999, padding: '1px 8px' }}>{g.kind === 'project' && g.project ? g.project : k.short}</span>{g.src === 'xlsx' && <span className="small muted"> · จากไฟล์เดิม</span>}
        {rno && <><br /><small style={{ fontWeight: 700, color: '#14264a' }}>🧾 ใบรับเงินถวายเลขที่ {rno}{sent?.length ? ` · ส่งแล้ว ${fmtDate(new Date(sent[sent.length - 1].at).toISOString().slice(0, 10))}${sent.length > 1 ? ` (${sent.length} ครั้ง)` : ''}` : ''}</small></>}{!rno && g.src === 'live' && <><br /><small className="muted">ยังไม่ได้ส่งใบโมทนา</small></>}<br /><small className="muted">{g.ref ? `เลขที่ ${g.ref}` : g.src === 'xlsx' ? 'บันทึกเดิม (ไม่มีเลขที่รายการ)' : 'ไม่มีเลขที่รายการ'}{g.note ? ` · ${g.note}` : ''}</small>
        {(g.src === 'live' || g.src === 'food') && <><br /><small style={{ fontWeight: 700, color: g.src === 'live' ? '#166534' : '#4b5563' }}>{g.src === 'live' ? '✓ รายรับจริง · นับในยอดเงินแล้ว (ที่หน้ารายรับ)' : 'รายงานอย่างเดียว · ไม่เข้ารายรับ'}</small></>}
        {g.src !== 'xlsx' && g.src !== 'live' && g.src !== 'food' && <><br /><small style={{ color: ok ? '#1b6b3a' : '#8a6a00' }}>{ok ? (g.kind === 'loan' ? '✓ อยู่ในหนี้ภายนอกแล้ว' : '✓ อยู่ในบัญชีรายรับแล้ว') : (g.kind === 'loan' ? 'ยังไม่อยู่ในหนี้ภายนอก' : 'ยังไม่พบในบัญชีรายรับ')}</small></>}
      </span>
      <b className="num" style={{ fontSize: '1.05rem' }}>{fmtBaht(g.amount)}</b>
    </button>
    {onThanks && g.kind !== 'loan' && <button type="button" className="mini" aria-label="ใบสำคัญรับเงินถวาย (PDF)" title="ใบสำคัญรับเงินถวาย / Donation Receipt" onClick={onThanks} style={{ fontSize: 22, minWidth: 44 }}>🧾</button>}
    </div>
  )
}

function GiftForm({ g, code, onClose, onSave, onDelete }: { g: DonorGift | null; code: string; onClose: () => void; onSave: (g: DonorGift) => void; onDelete: (g: DonorGift) => void }) {
  const [date, setDate] = useState(g?.date ?? todayISO())
  const [time, setTime] = useState(g?.time ?? '')
  const [amount, setAmount] = useState<number | null>(g?.amount ?? null)
  const [kind, setKind] = useState<GiftKind>(g?.kind ?? 'weekly')
  const [ref, setRef] = useState(g?.ref ?? '')
  const [note, setNote] = useState(g?.note ?? '')
  const [project, setProject] = useState(g?.project ?? '')
  const [err, setErr] = useState('')
  const go = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('ใส่วันที่')
    if (!amount || amount <= 0) return setErr('ใส่จำนวนเงิน')
    const base = { code, date, ...(time ? { time } : {}), amount, kind, ...(ref.trim() ? { ref: ref.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}), ...(kind === 'project' && project.trim() ? { project: project.trim() } : {}), ...(g?.src ? { src: g.src } : {}) }
    onSave({ ...base, id: g?.id ?? giftId(code, base), updated: 0 })
  }
  return (
    <Sheet title={g ? 'แก้รายการถวาย' : 'เพิ่มรายการถวาย'} onClose={onClose}>
      <div className="field"><label htmlFor="dg-date">วันที่ (ตามสลิป)</label><input id="dg-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="field"><label htmlFor="dg-time">เวลา</label><input id="dg-time" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
      <div className="field"><label htmlFor="dg-amt">จำนวนเงิน (บาท)</label><MoneyInput id="dg-amt" value={amount} onChange={(v) => { setAmount(v); if (!g && v) setKind(guessKind(v)) }} /></div>
      <div className="field"><label htmlFor="dg-kind">ประเภท</label>
        <select id="dg-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as GiftKind)}>{GIFT_KINDS.map((x) => <option key={x.k} value={x.k}>{x.label}</option>)}</select></div>
      {kind === 'project' && <div className="field"><label htmlFor="dg-proj">ชื่อโครงการ/งานพิเศษ</label><input id="dg-proj" className="input" list="dg-projs" value={project} onChange={(e) => setProject(e.target.value)} placeholder="เช่น งานขอบคุณพระเจ้า · คริสต์มาส · ค่าแอร์" /><datalist id="dg-projs">{['งานขอบคุณพระเจ้า', 'คริสต์มาส', 'ค่าแอร์', 'ตกแต่งสถานที่', 'ค่าอาหาร'].map((x) => <option key={x} value={x} />)}</datalist></div>}
      <div className="field"><label htmlFor="dg-ref">เลขที่รายการในสลิป</label><input id="dg-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
      <div className="field"><label htmlFor="dg-note">หมายเหตุ</label><input id="dg-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      {err && <p className="note" role="alert">{err}</p>}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn--gold" onClick={go}>บันทึก</button>
        {g && <button type="button" className="btn btn--ghost" onClick={() => onDelete(g)}>🗑 ลบ</button>}
      </div>
    </Sheet>
  )
}

const EXAMPLE = `2030-01-06 10:05 300 weekly 0123456789AB
2030-01-13 09:30 5000 thanks 0123456789CD
2030-01-20 11:00 50000 building`

function PasteSheet({ code, existing, onClose, onSave }: { code: string; existing: DonorGift[]; onClose: () => void; onSave: (rows: DonorGift[]) => void }) {
  const [text, setText] = useState('')
  const { rows, errors } = useMemo(() => parseGiftLines(text, code), [text, code])
  const live = existing.filter((g) => !g.deleted)
  const known = new Set(live.map((g) => g.id))
  const knownRef = new Set(live.filter((g) => g.ref).map((g) => g.ref as string))
  const fresh = rows.map((r) => ({ ...r, id: giftId(code, r), updated: 0 }) as DonorGift).filter((r) => !known.has(r.id) && !(r.ref && knownRef.has(r.ref)))
  return (
    <Sheet title="วางข้อมูลหลายรายการ" onClose={onClose}>
      <p className="small muted">หนึ่งบรรทัดต่อหนึ่งรายการ: วันที่(ปี ค.ศ.) เวลา จำนวน ประเภท [เลขที่รายการ] [หมายเหตุ] · ประเภท = weekly / tithe / thanks / building / welfare / loan / other</p>
      <textarea className="input" rows={8} aria-label="ข้อมูลที่วาง" placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() && <p className="small">อ่านได้ {rows.length} รายการ · ใหม่ {fresh.length}{rows.length - fresh.length > 0 ? ` · ซ้ำกับที่มีอยู่ ${rows.length - fresh.length} (ข้าม)` : ''}{errors.length ? ` · ผิดรูปแบบ ${errors.length}` : ''}</p>}
      {errors.map((e) => <p key={e} className="note small" role="alert">{e}</p>)}
      <button type="button" className="btn btn--gold" disabled={!fresh.length} onClick={() => onSave(fresh)}>เพิ่ม {fresh.length} รายการ</button>
    </Sheet>
  )
}

function ExtForm({ code: code0, name: name0 = '', group: group0 = false, edit, taken, onClose, onSave }: { code: string; name?: string; group?: boolean; /** true = แก้ของเดิม */ edit?: boolean; taken: Set<string>; onClose: () => void; onSave: (x: DonorExt) => void }) {
  const [code, setCode] = useState(code0)
  const [name, setName] = useState(name0)
  const [group, setGroup] = useState(group0)
  return (
    <Sheet title={edit ? 'แก้ชื่อ/รหัสผู้ถวายภายนอก' : 'เพิ่มผู้ถวายภายนอก'} onClose={onClose}>
      <p className="small muted">สำหรับคนหรือกลุ่มที่ยังไม่มีรหัสสมาชิก ระบบให้รหัสภายในเรียงตามลำดับ X001, X002, … (แก้เองได้ด้านล่าง) ไปก่อน ภายหลังกด “ย้ายเป็นรหัสสมาชิก” ได้ ประวัติย้ายตามทั้งหมด</p>
      <div className="field"><label htmlFor="ex-code">รหัสภายใน</label><input id="ex-code" className="input" value={code} onChange={(e) => setCode(e.target.value.trim().toUpperCase())} />{code !== code0 && taken.has(code) && <small className="note">รหัสนี้ถูกใช้แล้ว</small>}</div>
      <div className="field"><label htmlFor="ex-name">ชื่อ (ตามสลิปหรือชื่อกลุ่ม)</label><input id="ex-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="เช่น นาง ลภัสดา ว. หรือ กลุ่มอนุชน" /></div>
      <label className="small"><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} /> เป็นกลุ่ม/โครงการ (ไม่ใช่บุคคล)</label>
      <div style={{ marginTop: 8 }}><button type="button" className="btn btn--gold" disabled={!name.trim() || !/^X\d+$/.test(code) || (code !== code0 && taken.has(code))} onClick={() => onSave({ id: `dx:${code}`, updated: 0, code, name: name.trim(), ...(group ? { group: true } : {}) })}>{edit ? 'บันทึก' : 'เพิ่ม'}</button></div>
    </Sheet>
  )
}

function ImportPaste({ onClose, onRun }: { onClose: () => void; onRun: (r: ReturnType<typeof checkImport>) => void }) {
  const [text, setText] = useState('')
  const r = useMemo(() => (text.trim() ? parseImportText(text) : null), [text])
  return (
    <Sheet title="วางข้อมูลนำเข้า" onClose={onClose}>
      <p className="small muted">วางข้อความที่คัดลอกจากแชตได้ทีละชุด (วางต่อกันหลายครั้งได้ ระบบข้ามรายการที่ซ้ำ)</p>
      <textarea className="input" rows={8} aria-label="ข้อมูลนำเข้า" value={text} onChange={(e) => setText(e.target.value)} />
      {r && (r.ok ? <p className="small">อ่านได้ {r.data.gifts.length} รายการ รวม {fmtBaht(r.data.gifts.reduce((a, g) => a + g.amount, 0))} บาท · ผู้ถวายภายนอก {r.data.exts.length}</p> : <p className="note" role="alert">{r.error}</p>)}
      <button type="button" className="btn btn--gold" disabled={!r || !r.ok} onClick={() => r && onRun(r)}>ตรวจและนำเข้า…</button>
    </Sheet>
  )
}

/** ไฟล์ใบสำคัญรับเงินถวายที่บันทึกไว้ — ดูรูป เปิด PDF ดาวน์โหลด แชร์ */
function ReceiptFiles({ rno, files }: { rno: string; files: { pdf: string; img: string } }) {
  const [msg, setMsg] = useState('')
  const act = async (kind: 'pdf' | 'img', what: 'open' | 'dl' | 'share') => {
    try {
      const b = await loadAttachment(kind === 'pdf' ? files.pdf : files.img)
      const blob = new Blob([b], { type: kind === 'pdf' ? 'application/pdf' : 'image/png' })
      const name = `${rno}.${kind === 'pdf' ? 'pdf' : 'png'}`
      if (what === 'dl') saveBlob(blob, name)
      else if (what === 'open') { const u = URL.createObjectURL(blob); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000) }
      else if ((await shareBlob(blob, name, `ใบสำคัญรับเงินถวาย ${rno}`)) === 'unsupported') { saveBlob(blob, name); setMsg('เครื่องนี้แชร์ไฟล์โดยตรงไม่ได้ — ดาวน์โหลดให้แทนแล้ว') }
    } catch (e) { setMsg(e instanceof Error ? e.message : 'เปิดไฟล์ไม่สำเร็จ') }
  }
  const B = ({ k, w, t }: { k: 'pdf' | 'img'; w: 'open' | 'dl' | 'share'; t: string }) => <button type="button" className="btn btn--ghost" onClick={() => void act(k, w)}>{t}</button>
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, margin: '6px 0' }}>
      <StoredImage path={files.img} alt={`ใบสำคัญรับเงินถวาย ${rno}`} />
      <p className="small" style={{ margin: '4px 0' }}>ไฟล์ PDF: <B k="pdf" w="open" t="เปิด" /> <B k="pdf" w="dl" t="ดาวน์โหลด" /> <B k="pdf" w="share" t="แชร์" /></p>
      <p className="small" style={{ margin: '4px 0' }}>รูปภาพ: <B k="img" w="open" t="เปิด" /> <B k="img" w="dl" t="ดาวน์โหลด" /> <B k="img" w="share" t="แชร์" /></p>
      {msg && <p className="small" role="status" style={{ color: '#a4262c' }}>{msg}</p>}
    </div>
  )
}
