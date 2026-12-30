import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import StoredImage from './StoredImage'
import { useExpenseCats, useExpensesBridged, useIncome, useRegionPays, useRounds } from '../lib/data'
import PersonField from './PersonField'
import { compressImage } from '../lib/image'
import { cacheImage } from '../lib/imageCache'
import { getSync, putBinary } from '../lib/sync'
import { parseRegionText, type ParsedRegion } from '../lib/regionPay'
import { be, fmtBaht, fmtDate, newId, sheetSunday, todayISO } from '../lib/money'
import { inYearWindow } from '../lib/data'
import type { RegionPay } from '../lib/types'
import { buildR7Expense, buildTitheRows, monthsLabel, regionShare } from '../lib/titheView'

const TITHE = 'tt1'
const CFG = 'region7-cfg'
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
/** ส่งภาค = 10% ของสิบลดที่รับ (ปัดเศษสตางค์ขึ้นเป็นสตางค์เต็ม) */
export { regionShare }
const ymLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`
/** 4 คอลัมน์: เดือน · รับ · ส่งภาค · คงเหลือ */
const G3: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1.15fr 1fr 1fr 1fr', columnGap: 6, alignItems: 'baseline' }
const isPaid = (p?: RegionPay) => !!p && (p.slips.length > 0 || !!p.legacyPaid)
/** จำนวนเดือนที่วันชำระห่างจากเดือนที่ส่ง */
const lagMonths = (ym: string, paid: string) => (Number(paid.slice(0, 4)) - Number(ym.slice(0, 4))) * 12 + Number(paid.slice(5, 7)) - Number(ym.slice(5, 7))
const payKey = (ym: string) => `region7-${ym}`

async function uploadSlip(file: File): Promise<string> {
  const { data, ext } = await compressImage(file, 1200, 0.8)
  const path = `attachments/region7/r7-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`
  const cfg = getSync()
  if (cfg) await putBinary(cfg, path, data, 'สลิปส่งสิบลดภาค 7')
  await cacheImage(path, data)
  return path
}

/** สิบลด + ส่งภาค 7: แท็บ 1 ยอดสิบลดรายเดือน · แท็บ 2 ยอดที่ต้องส่งภาค (10%) พร้อมสถานะจ่ายแล้ว (ต้องมีสลิป) + ประวัติการส่งย้อนหลัง · เก็บติดตามอย่างเดียว ไม่กระทบยอดเงิน */
export default function TitheRegion({ year, onBack }: { year: number; onBack: () => void }) {
  // ดึงข้อมูลจริงทุกปีที่มีในระบบ (ปีเริ่มใช้งาน 2025 ถึงปีหน้า) ไม่ผูกกับปีที่เลือก
  const i1 = useIncome(2025), i2 = useIncome(2026), i3 = useIncome(2027)
  const r1 = useRounds(2025), r2 = useRounds(2026), r3 = useRounds(2027)
  const pays = useRegionPays()
  const expY = Number(todayISO().slice(0, 4))
  const exp = useExpensesBridged(expY)
  const cats = useExpenseCats()
  /** ผูกกับรายจ่ายที่สร้างไว้: ลบรายจ่ายแล้ว → เดือนนั้นกลับเป็นยังไม่ส่ง */
  const liveExp = useMemo(() => new Set(exp.items.filter((x) => !x.deleted).map((x) => x.id)), [exp.items])
  const paidOf = (p?: RegionPay) => isPaid(p) && (!p?.expId || liveExp.has(p.expId))
  const [pf, setPf] = useState<{ yms: Record<string, boolean>; total: string | null; date: string; adv: string; files: File[] } | null>(null)
  const [tab, setTab] = useState<'tithe' | 'r7'>('tithe')
  const [open, setOpen] = useState<string | null>(null) // ym ของเดือนที่เปิดแนบสลิป
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [imp, setImp] = useState<{ text: string; r: ParsedRegion | null; paid: Record<string, boolean> } | null>(null)
  const [cfgEdit, setCfgEdit] = useState(false)

  const { months, weeks } = useMemo(() => {
    const m = new Map<string, { n: number; amt: number }>()
    const wk = new Map<string, Map<string, { n: number; amt: number }>>() // เดือน → สัปดาห์ (วันอาทิตย์ของใบ) → ยอด
    const add = (date: string, amt: number, n: number) => {
      if (!(amt > 0)) return
      const ym = date.slice(0, 7); const t = m.get(ym) ?? { n: 0, amt: 0 }; t.amt += amt; t.n += n; m.set(ym, t)
      const s = sheetSunday(date); const w = wk.get(ym) ?? new Map(); const x = w.get(s) ?? { n: 0, amt: 0 }; x.n += n; x.amt += amt; w.set(s, x); wk.set(ym, w)
    }
    // ไฟล์รายปีมีรายการซ้อนกัน (รายการเดียวกันอยู่ได้หลายไฟล์) จึงรวมตาม id ก่อนนับ ไม่งั้นยอดซ้ำ
    const uniq = <T extends { id: string; updated: number }>(l: T[]) => { const o = new Map<string, T>(); for (const x of l) { const p = o.get(x.id); if (!p || x.updated >= p.updated) o.set(x.id, x) } return [...o.values()] }
    for (const x of uniq([...i1.items, ...i2.items, ...i3.items])) if (!x.deleted && !x.roundId && x.typeId === TITHE && !x.unknown) add(x.date, x.amount, x.count ?? 1)
    for (const r of uniq([...r1.items, ...r2.items, ...r3.items])) if (!r.deleted) add(r.date, r.lines[TITHE] ?? 0, r.envelopes?.[TITHE] ?? 1)
    return { months: m, weeks: wk }
  }, [i1.items, i2.items, i3.items, r1.items, r2.items, r3.items])
  const [openM, setOpenM] = useState<Record<string, boolean>>({})
  const all = useMemo(() => pays.items.filter((p) => !p.deleted && p.id !== CFG), [pays.items])
  const cfg = pays.items.find((p) => !p.deleted && p.id === CFG)
  const byYm = (ym: string) => all.find((p) => p.id === payKey(ym))
  const total = [...months.values()].reduce((a, x) => a + x.amt, 0)
  const countAll = [...months.values()].reduce((a, x) => a + x.n, 0)
  /** เดือนล่าสุดที่จ่ายแล้วจากทุกปี (รวมประวัติเดิม) */
  const lastPaid = all.filter((p) => paidOf(p)).reduce((l, p) => { const e = p.toYm ?? p.ym; return e > l ? e : l }, '')
  const tRows = useMemo(() => buildTitheRows(new Map([...months].map(([k, v]) => [k, v.amt])), all), [months, all])
  const r7Rows = [...tRows].reverse().map((r) => ({ ...r, pay: byYm(r.ym) }))
  /** จัดกลุ่มตามปี (ใหม่สุดอยู่บน) พร้อมยอดรวมต่อปี */
  const years = useMemo(() => {
    const g = new Map<string, typeof r7Rows>()
    for (const r of r7Rows) { const y = r.ym.slice(0, 4); g.set(y, [...(g.get(y) ?? []), r]) }
    return [...g.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([y, rows]) => ({ y, rows, tithe: rows.reduce((a, r) => a + r.tithe, 0), share: rows.reduce((a, r) => a + r.share, 0), paid: rows.filter((r) => paidOf(r.pay)).length }))
  }, [r7Rows])
  const unpaid = r7Rows.filter((r) => r.tithe > 0 && !r.derived && !paidOf(r.pay) && r.ym < todayISO().slice(0, 7)).map((r) => ymLabel(r.ym))
  const history = [...all].sort((a, b) => b.ym.localeCompare(a.ym))
  const sel = open ? { ym: open, pay: byYm(open), tithe: months.get(open)?.amt ?? 0, derived: !months.get(open) } : null

  /** เดือนที่รับจริงและยังไม่ส่ง — เลือกจ่ายรวมครั้งเดียวได้หลายเดือน */
  const dueRows = r7Rows.filter((r) => !r.derived && r.tithe > 0 && !paidOf(r.pay)).sort((a, b) => a.ym.localeCompare(b.ym))
  const openSel = (ym: string) => { setOpen(ym); setPf({ yms: { [ym]: true }, total: null, date: todayISO(), adv: '', files: [] }) }
  const pfSum = pf ? dueRows.filter((r) => pf.yms[r.ym]).reduce((a, r) => a + r.share, 0) : 0
  const pfTotal = pf ? (pf.total == null ? pfSum : Math.round(parseFloat(pf.total.replace(/,/g, '')) * 100) || 0) : 0
  const submitPay = async () => {
    if (!pf) return
    const yms = dueRows.filter((r) => pf.yms[r.ym]).map((r) => r.ym)
    if (!yms.length) return setMsg('เลือกเดือนที่จ่ายก่อน')
    if (!(pfTotal > 0)) return setMsg('ใส่ยอดที่จ่ายก่อน')
    if (!inYearWindow(pf.date, expY)) return setMsg(`วันที่จ่ายต้องอยู่ในปี ${be(expY)} (หรือปลายปีก่อนหน้า)`)
    if (!pf.files.length) return setMsg('แนบสลิปการโอนก่อน (อย่างน้อย 1 รูป)')
    setBusy(true)
    try {
      const paths: string[] = []
      for (const f of pf.files) paths.push(await uploadSlip(f))
      const catId = cats.list.find((c) => c.kind === 'group' && c.active && /^สิบลด/.test(c.name.trim()))?.id
      const entry = buildR7Expense({ id: newId('ex'), yms, total: pfTotal, date: pf.date, advBy: pf.adv, payee: 'ภาคคริสตจักรที่ 7', ...(catId ? { catId } : {}), files: paths.map((path, i) => ({ path, name: pf.files[i]!.name })) })
      if (!exp.put([entry])) { setBusy(false); return setMsg('บันทึกรายจ่ายไม่ได้ (ไม่มีสิทธิ์)') }
      const items = yms.map((ym) => { const old = byYm(ym); const r = r7Rows.find((x) => x.ym === ym)!; return { ...(old ?? { slips: [] }), id: payKey(ym), updated: 0, ym, slips: [...(old?.slips ?? []), ...paths], paidDate: pf.date, amount: r.share, expId: entry.id, ...(pf.adv ? { advBy: pf.adv } : {}) } as RegionPay })
      pays.put(items)
      setMsg(`บันทึกจ่ายแล้ว ${monthsLabel(yms)} · ${fmtBaht(pfTotal)} บาท · ขึ้นในรายจ่ายแล้ว${pf.adv ? ` และรอเบิกคืน ${pf.adv}` : ''}`)
      setOpen(null); setPf(null)
    } catch (x) { setMsg(x instanceof Error ? x.message : 'บันทึกไม่สำเร็จ') }
    setBusy(false)
  }
  const savePay = (ym: string, patch: Partial<RegionPay>) => {
    const old = byYm(ym)
    const ok = pays.put([{ ...(old ?? { slips: [] }), id: payKey(ym), updated: 0, ym, slips: old?.slips ?? [], ...patch } as RegionPay])
    if (!ok) setMsg('บันทึกไม่ได้ (ไม่มีสิทธิ์)')
    return ok
  }
  const setSlips = (ym: string, slips: string[]) => savePay(ym, { slips, ...(slips.length ? { paidDate: byYm(ym)?.paidDate ?? todayISO() } : {}) })
  const attach = (ym: string, files: File[]) => {
    if (!files.length) return
    setBusy(true)
    ;(async () => { const ps: string[] = []; for (const f of files) ps.push(await uploadSlip(f)); setSlips(ym, [...(byYm(ym)?.slips ?? []), ...ps]); setMsg(`แนบสลิป ${ps.length} รูปแล้ว`) })().catch((x: Error) => setMsg(x.message || 'แนบสลิปไม่สำเร็จ')).finally(() => setBusy(false))
  }
  const readImport = () => { if (imp) { const r = parseRegionText(imp.text); setImp({ ...imp, r, paid: Object.fromEntries(r.rows.map((x) => [x.ym, true])) }) } }
  const saveImport = () => {
    if (!imp?.r) return
    const items: RegionPay[] = []
    for (const x of imp.r.rows) {
      const old = byYm(x.ym)
      items.push({ ...(old ?? { slips: [] }), id: payKey(x.ym), updated: 0, ym: x.ym, slips: old?.slips ?? [], amount: x.amount, ...(x.paidDate ? { paidDate: x.paidDate } : {}), legacyPaid: !!imp.paid[x.ym] } as RegionPay)
    }
    for (const l of imp.r.lumps) items.push({ id: `region7-lump-${l.from}`, updated: 0, ym: l.from, toYm: l.to, slips: [], amount: l.amount, legacyPaid: true, note: 'ยอดรวมช่วง (ไม่แยกรายเดือน)' })
    const a = imp.r.account
    if (a.no || a.name || a.bank) items.push({ ...(cfg ?? { slips: [] }), id: CFG, updated: 0, ym: 'cfg', slips: [], ...(a.bank ? { bank: a.bank } : {}), ...(a.name ? { accName: a.name } : {}), ...(a.no ? { accNo: a.no } : {}) } as RegionPay)
    if (!items.length) return setMsg('ไม่มีรายการให้บันทึก')
    if (pays.put(items)) { setMsg(`นำเข้าประวัติแล้ว ${imp.r.rows.length} เดือน${imp.r.lumps.length ? ` + ยอดรวมช่วง ${imp.r.lumps.length}` : ''}`); setImp(null) } else setMsg('นำเข้าไม่ได้ (ไม่มีสิทธิ์)')
  }
  const seg = (k: 'tithe' | 'r7', t: string) => <button type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>
  const tag = (p: RegionPay) => (p.slips.length ? { t: '✓ มีสลิป', c: '#166534' } : p.legacyPaid ? { t: '✓ ประวัติเดิม · ไม่มีสลิป', c: '#0e7490' } : { t: p.amount ? 'มียอดนำส่ง · ไม่ระบุว่าจ่ายแล้ว' : '☐ ยังไม่จ่าย', c: '#b45309' })
  return (
    <section className="card" aria-label="สิบลดและส่งภาค 7">
      <button type="button" className="mini no-print" onClick={onBack}>‹ กลับ</button>
      <h2 style={{ margin: '4px 0' }}>🕊️ สิบลด · ส่งภาค 7 <small className="muted">ปี {be(year)}</small></h2>
      <div className="seg seg--2 no-print" role="tablist" aria-label="สิบลด / ส่งภาค 7" style={{ marginBottom: 8 }}>{seg('tithe', 'สิบลด')}{seg('r7', 'ส่งภาค 7')}</div>
      {msg && <p className="note" role="status" onClick={() => setMsg('')}>{msg}</p>}
      {tab === 'tithe' && (
        <>
          <p className="small muted" style={{ margin: '2px 0 6px' }}>ยอดสิบลดที่รับจากสมาชิก (ตู้ถวาย เงินสด และโอน) ทุกเดือนที่มีข้อมูล เดือนล่าสุดอยู่บน · แตะเดือนเพื่อดูรายสัปดาห์ (แตะอีกครั้งเพื่อซ่อน) · ดูอย่างเดียว</p>
          {years.length > 0 && <div style={{ ...G3, padding: '2px 12px', fontSize: 13, fontWeight: 800 }} aria-hidden="true"><span>เดือน</span><span style={{ textAlign: 'right' }}>รับ</span><span style={{ textAlign: 'right', color: '#0e7490' }}>ส่งภาค 10%</span><span style={{ textAlign: 'right', color: '#166534' }}>คงเหลือ 90%</span></div>}
          {years.map((yr) => (
            <div key={yr.y} style={{ border: '1px solid var(--line)', borderRadius: 12, margin: '0 0 12px', overflow: 'hidden' }}>
              <div style={{ ...G3, background: '#14264a', color: '#fff', padding: '8px 12px', fontSize: 14 }}>
                <b style={{ fontSize: 17 }}>ปี {Number(yr.y) + 543}</b>
                <b style={{ textAlign: 'right' }}>{fmtBaht(yr.tithe)}</b><b style={{ textAlign: 'right' }}>{fmtBaht(yr.share)}</b><b style={{ textAlign: 'right' }}>{fmtBaht(yr.tithe - yr.share)}</b>
              </div>
              <ul className="list" style={{ margin: 0 }}>
                {yr.rows.map((r) => {
                  const ws = [...(weeks.get(r.ym) ?? new Map()).entries()].sort((a, b) => b[0].localeCompare(a[0])), o = !!openM[r.ym], m = months.get(r.ym), paid = paidOf(r.pay)
                  return (
                    <li key={r.ym} style={{ borderTop: '1px solid var(--line)' }}>
                      <button type="button" className="item" style={{ width: '100%', textAlign: 'left', display: 'block', padding: '8px 12px' }} disabled={!m} aria-expanded={o} onClick={() => setOpenM({ ...openM, [r.ym]: !o })}>
                        <span style={{ ...G3, fontSize: 14 }}>
                          <b>{m ? (o ? '▼ ' : '▶ ') : ''}{ymLabel(r.ym)}</b>
                          <b style={{ textAlign: 'right' }}>{fmtBaht(r.tithe)}</b>
                          <b style={{ textAlign: 'right', color: '#0e7490' }}>{fmtBaht(r.share)}</b>
                          <b style={{ textAlign: 'right', color: '#166534' }}>{fmtBaht(r.tithe - r.share)}</b>
                        </span>
                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12 }}>
                          <span className="muted" style={{ flex: 1 }}>{m ? `${m.n} ครั้ง · ${ws.length} สัปดาห์` : 'คำนวณย้อนหลัง (ส่งภาค × 10)'}</span>
                          <span style={{ fontWeight: 800, color: paid ? '#166534' : '#b45309' }}>{paid ? '✅ ส่งแล้ว' : '⏳ ยังไม่ส่ง'}</span>
                        </span>
                      </button>
                      {o && <ul className="list" style={{ margin: '0 0 6px 14px' }}>{ws.map(([d, w]) => <li key={d} style={{ display: 'flex', gap: 8, padding: '4px 0', fontSize: 14 }}><span style={{ flex: 1 }}>สัปดาห์ {fmtDate(d)} <span className="muted small">· {w.n} ครั้ง</span></span><b>{fmtBaht(w.amt)}</b></li>)}</ul>}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {total === 0 && <p className="muted">ยังไม่มียอดสิบลด</p>}
          {years.length > 0 && (
            <div style={{ border: '2px solid #14264a', borderRadius: 10, padding: '8px 12px', marginTop: 6 }}>
              <div style={{ ...G3, fontSize: 14 }}>
                <b>รวมทุกปี</b>
                <b style={{ textAlign: 'right' }}>{fmtBaht(tRows.reduce((a, r) => a + r.tithe, 0))}</b>
                <b style={{ textAlign: 'right', color: '#0e7490' }}>{fmtBaht(tRows.reduce((a, r) => a + r.share, 0))}</b>
                <b style={{ textAlign: 'right', color: '#166534' }}>{fmtBaht(tRows.reduce((a, r) => a + r.tithe - r.share, 0))}</b>
              </div>
              <div className="small muted" style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 4 }}>รวม {tRows.length} เดือน (รวมปีเก่าที่คำนวณย้อนหลัง) · ที่บันทึกจริงในแอป ({countAll} ครั้ง) = <b>{fmtBaht(total)}</b> · ปีเก่าคำนวณจากส่งภาค × 10 แสดงผลอย่างเดียว ไม่นับเป็นรายรับและไม่กระทบยอดเงินใด ๆ</div>
            </div>
          )}
        </>
      )}
      {tab === 'r7' && (
        <>
          <div style={{ border: '2px solid #0e7490', background: '#ecfeff', borderRadius: 10, padding: '8px 10px', margin: '0 0 8px' }}>
            <div style={{ fontWeight: 800 }}>{lastPaid ? `✓ จ่ายแล้วถึงเดือน ${ymLabel(lastPaid)}` : 'ยังไม่มีเดือนที่จ่ายแล้ว'}</div>
            {unpaid.length > 0 && <div className="small" style={{ color: '#b45309', fontWeight: 700 }}>ค้างจ่าย: {unpaid.join(' · ')}</div>}
            <div className="small muted">ส่งภาค 7 = 10% ของสิบลดที่รับในเดือนนั้น · แตะเดือนเพื่อแนบสลิป (มีสลิป = จ่ายแล้ว) · แสดงผลอย่างเดียว ยังไม่คำนวณกับยอดเงินส่วนอื่น</div>
          </div>
          <div className="small" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px', margin: '0 0 8px' }}>
            🏦 บัญชีภาค 7: {cfg?.accNo ? <b>{cfg.bank ? `${cfg.bank} · ` : ''}{cfg.accNo}{cfg.accName ? ` · ${cfg.accName}` : ''}</b> : <span className="muted">ยังไม่ได้ใส่</span>} <button type="button" className="mini" onClick={() => setCfgEdit(true)}>แก้ไข</button>
          </div>
          <div className="row" style={{ gap: 6, margin: '0 0 8px' }}><button type="button" className="btn" onClick={() => setImp({ text: '', r: null, paid: {} })}>📋 วางข้อมูลเดิม (ย้อนหลัง)</button></div>
          <b className="small">รายเดือนทุกปี (ใหม่สุดอยู่บน)</b>
          {years.map((yr) => (
            <div key={yr.y} style={{ border: '1px solid var(--line)', borderRadius: 12, margin: '0 0 12px', overflow: 'hidden' }}>
              <div style={{ background: '#0e7490', color: '#fff', padding: '8px 12px' }}>
                <div style={{ fontSize: 18, fontWeight: 800 }}>ปี {Number(yr.y) + 543}</div>
                <div style={{ fontSize: 13, opacity: 0.95 }}>ส่งภาค 7 รวม <b>{fmtBaht(yr.share)}</b> · ส่งแล้ว {yr.paid}/{yr.rows.length} เดือน</div>
              </div>
              <ul className="list" style={{ margin: 0 }}>
                {yr.rows.map(({ ym, tithe, share, derived, pay }) => {
                  const paid = paidOf(pay)
                  return (
                    <li key={ym} style={{ borderTop: '1px solid var(--line)' }}>
                      <button type="button" className="item" style={{ width: '100%', textAlign: 'left', display: 'block' }} onClick={() => openSel(ym)}>
                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                          <b style={{ flex: 1, fontSize: 16 }}>{ymLabel(ym)}</b>
                          <b style={{ fontSize: 17 }}>ส่ง {fmtBaht(share)}</b>
                        </span>
                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 13 }}>
                          <span className="muted" style={{ flex: 1 }}>สิบลด {fmtBaht(tithe)}{derived ? ' (คำนวณย้อนหลัง)' : ''}{pay?.paidDate ? ` · จ่าย ${fmtDate(pay.paidDate)}` : ''}</span>
                          <span style={{ fontWeight: 800, color: paid ? '#166534' : '#b45309' }}>{paid ? '✅ ส่งแล้ว' : '⏳ ยังไม่ส่ง'}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {r7Rows.length === 0 && <p className="muted">ยังไม่มียอดสิบลดหรือประวัติ</p>}
          <b className="small">ประวัติการส่งย้อนหลังทั้งหมด ({history.length} รายการ)</b>
          {history.length === 0 && <p className="muted small">ยังไม่มี — กด “วางข้อมูลเดิม” เพื่อนำเข้า</p>}
          <ul className="list">
            {history.map((p) => { const t = tag(p); return <li key={p.id} className="item"><span className="grow"><b>{p.toYm ? `${ymLabel(p.ym)} – ${ymLabel(p.toYm)} (รวม)` : ymLabel(p.ym)}</b><br /><span className="small" style={{ color: t.c, fontWeight: 700 }}>{t.t}</span>{p.paidDate && <span className="small muted"> · ชำระ {fmtDate(p.paidDate)}</span>}</span><b>{p.amount ? fmtBaht(p.amount) : ''}</b></li> })}
          </ul>
        </>
      )}
      {sel && (
        <Sheet title={`ส่งภาค 7 · ${ymLabel(sel.ym)}`} onClose={() => setOpen(null)}>
          {sel.tithe > 0 && <p>ต้องส่ง <b>{fmtBaht(regionShare(sel.tithe))}</b> บาท (10% ของสิบลด {fmtBaht(sel.tithe)})</p>}
          {sel.derived && !sel.tithe && sel.pay?.amount ? <p className="small muted">ปีเก่า: สิบลดที่รับคำนวณย้อนหลัง = ยอดส่งภาค × 10 = {fmtBaht(sel.pay.amount * 10)} บาท (แสดงผลอย่างเดียว)</p> : null}
          {sel.pay?.amount ? <p>จ่ายจริง (ตามประวัติ) <b>{fmtBaht(sel.pay.amount)}</b> บาท{sel.pay.paidDate ? ` · ${fmtDate(sel.pay.paidDate)}` : ''}</p> : null}
          <p style={{ fontWeight: 800, color: paidOf(sel.pay) ? '#166534' : '#b45309' }}>{paidOf(sel.pay) ? `✓ จ่ายแล้ว${sel.pay?.slips.length ? '' : ' (ประวัติเดิม · ไม่มีสลิป)'}` : '☐ ยังไม่จ่าย — แนบสลิปโอนเพื่อเปลี่ยนเป็นจ่ายแล้ว'}</p>
          {pf && !paidOf(sel.pay) && !sel.derived ? (
            <div style={{ border: '2px solid #0e7490', borderRadius: 10, padding: 8 }}>
              <b>บันทึกว่าจ่ายแล้ว</b>
              <div className="small muted" style={{ margin: '2px 0 4px' }}>เลือกเดือนที่จ่ายในครั้งนี้ (หลายเดือนได้ — รวมเป็นรายจ่ายรายการเดียว)</div>
              {dueRows.map((r) => <label key={r.ym} className="row" style={{ gap: 8, alignItems: 'center', padding: '3px 0' }}><input type="checkbox" style={{ width: 22, height: 22 }} checked={!!pf.yms[r.ym]} onChange={(e) => setPf({ ...pf, yms: { ...pf.yms, [r.ym]: e.target.checked }, total: null })} /><span style={{ flex: 1 }}>{ymLabel(r.ym)}</span><b>{fmtBaht(r.share)}</b></label>)}
              <div className="field"><label htmlFor="r7-total">ยอดที่จ่ายรวม (บาท) — แก้ได้ถ้าไม่ตรง 10%</label><input id="r7-total" className="input" inputMode="decimal" value={pf.total ?? (pfSum / 100).toFixed(2)} onChange={(e) => setPf({ ...pf, total: e.target.value })} /></div>
              <div className="field"><label htmlFor="r7-date">วันที่จ่าย</label><input id="r7-date" className="input" type="date" value={pf.date} onChange={(e) => setPf({ ...pf, date: e.target.value })} /></div>
              <PersonField id="r7-adv" label="ผู้สำรองจ่าย (ไม่เลือก = จ่ายจากบัญชีโบสถ์)" value={pf.adv} onChange={(v) => setPf((q) => q && { ...q, adv: v })} />
              <div className="field"><label htmlFor="r7-slip2">สลิปการโอน (เลือกได้หลายรูป)</label><input id="r7-slip2" className="input" type="file" accept="image/*" multiple onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; setPf((q) => q && { ...q, files: [...q.files, ...fs] }) }} />{pf.files.length > 0 && <span className="small">แนบแล้ว {pf.files.length} รูป · <button type="button" className="mini" onClick={() => setPf({ ...pf, files: [] })}>ล้าง</button></span>}</div>
              <button type="button" className="btn btn--gold btn--block" disabled={busy} onClick={() => void submitPay()}>{busy ? 'กำลังบันทึก…' : '💾 บันทึกว่าจ่ายแล้ว + ขึ้นรายจ่าย'}</button>
            </div>
          ) : (
            <>
              {sel.pay?.advBy && <p className="small">ผู้สำรองจ่าย: <b>{sel.pay.advBy}</b></p>}
              {sel.pay?.expId && <p className="small muted">บันทึกในหน้ารายจ่ายแล้ว (ลบรายจ่ายนั้น เดือนนี้จะกลับเป็นยังไม่ส่ง)</p>}
          <div className="field"><label htmlFor="r7-slip">สลิปการโอน (เลือกได้หลายรูป)</label>
            <input id="r7-slip" className="input" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; attach(sel.ym, fs) }} />
            {busy && <span className="small muted">กำลังอัปโหลด…</span>}
            {sel.pay?.slips.map((p) => <div key={p} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, marginTop: 6 }}><StoredImage path={p} alt="สลิปส่งภาค 7" /><button type="button" className="mini" onClick={() => { if (confirm('ลบสลิปนี้? ถ้าไม่เหลือสลิปและไม่ใช่ประวัติเดิม เดือนนี้จะกลับเป็นยังไม่จ่าย')) setSlips(sel.ym, (sel.pay?.slips ?? []).filter((x) => x !== p)) }}>ลบสลิปนี้</button></div>)}
          </div>
            </>
          )}
        </Sheet>
      )}
      {imp && (
        <Sheet title="วางข้อมูลเดิม · ส่งสิบลดภาค 7" onClose={() => setImp(null)}>
          <p className="small muted">วางข้อความจากโน้ต (เดือน · วันที่ชำระ · ยอด · เลขบัญชีภาค 7) แล้วกด “อ่านข้อมูล” ตรวจปีและยอดก่อนบันทึก · ปีที่ไม่ได้เขียนไว้นับต่อเนื่องจากเดือนก่อนหน้า</p>
          <textarea className="input" rows={7} value={imp.text} onChange={(e) => setImp({ ...imp, text: e.target.value, r: null })} placeholder={'ประจำปี 2566\nของเดือน ก.พ ชำระวันที่ 28 กพ 3,292\n...'} aria-label="ข้อความประวัติ" />
          <button type="button" className="btn btn--gold" disabled={!imp.text.trim()} onClick={readImport}>อ่านข้อมูล</button>
          {imp.r && (
            <>
              <p className="small" style={{ marginTop: 8 }}>อ่านได้ {imp.r.rows.length} เดือน{imp.r.lumps.length ? ` + ยอดรวมช่วง ${imp.r.lumps.length}` : ''}{imp.r.account.no ? ` · บัญชี ${imp.r.account.no}` : ''}{imp.r.skipped.length ? ` · ข้าม ${imp.r.skipped.length} บรรทัด` : ''}</p>
              <ul className="list">
                {imp.r.lumps.map((l) => <li key={l.from} className="item"><span className="grow"><b>{ymLabel(l.from)} – {ymLabel(l.to)}</b><br /><span className="small muted">ยอดรวมช่วง (ไม่แยกรายเดือน)</span></span><b>{fmtBaht(l.amount)}</b></li>)}
                {imp.r.rows.map((x) => <li key={x.ym} className="item"><label className="row" style={{ gap: 8, alignItems: 'center', width: '100%' }}><input type="checkbox" style={{ width: 22, height: 22 }} checked={!!imp.paid[x.ym]} onChange={(e) => setImp({ ...imp, paid: { ...imp.paid, [x.ym]: e.target.checked } })} /><span className="grow"><b>{ymLabel(x.ym)}</b><br /><span className="small muted">{x.paidDate ? `ชำระ ${fmtDate(x.paidDate)}` : 'ไม่ระบุวันที่ชำระ'}</span>{x.paidDate && lagMonths(x.ym, x.paidDate) > 4 && <span className="small" style={{ color: '#b45309', fontWeight: 700 }}> ⚠ ชำระห่างจากเดือนนี้ {lagMonths(x.ym, x.paidDate)} เดือน ตรวจวันที่อีกครั้ง</span>}</span><b>{fmtBaht(x.amount)}</b></label></li>)}
              </ul>
              <p className="small muted">ติ๊ก = จ่ายแล้ว (ประวัติเดิม · ไม่มีสลิป) · ติ๊กให้ทุกเดือนแล้ว เอาออกเฉพาะเดือนที่ยังไม่ได้จ่าย · ถ้าปีผิด ให้แก้ข้อความแล้วอ่านใหม่</p>
              {imp.r.skipped.length > 0 && <details><summary className="small muted">บรรทัดที่ข้าม ({imp.r.skipped.length})</summary>{imp.r.skipped.map((s, i) => <div key={i} className="small muted">{s}</div>)}</details>}
              <button type="button" className="btn btn--gold btn--block" onClick={saveImport}>บันทึกประวัติ</button>
            </>
          )}
        </Sheet>
      )}
      {cfgEdit && <CfgSheet cfg={cfg} onClose={() => setCfgEdit(false)} onSave={(v) => { if (pays.put([{ ...(cfg ?? { slips: [] }), id: CFG, updated: 0, ym: 'cfg', slips: [], ...v } as RegionPay])) setCfgEdit(false); else setMsg('บันทึกไม่ได้ (ไม่มีสิทธิ์)') }} />}
    </section>
  )
}

function CfgSheet({ cfg, onClose, onSave }: { cfg?: RegionPay; onClose: () => void; onSave: (v: { bank: string; accName: string; accNo: string }) => void }) {
  const [bank, setBank] = useState(cfg?.bank ?? ''), [accName, setAccName] = useState(cfg?.accName ?? ''), [accNo, setAccNo] = useState(cfg?.accNo ?? '')
  return (
    <Sheet title="บัญชีรับสิบลดภาค 7" onClose={onClose}>
      <div className="field"><label htmlFor="c-bank">ธนาคาร</label><input id="c-bank" className="input" value={bank} onChange={(e) => setBank(e.target.value)} /></div>
      <div className="field"><label htmlFor="c-name">ชื่อบัญชี</label><input id="c-name" className="input" value={accName} onChange={(e) => setAccName(e.target.value)} /></div>
      <div className="field"><label htmlFor="c-no">เลขบัญชี</label><input id="c-no" className="input" inputMode="numeric" value={accNo} onChange={(e) => setAccNo(e.target.value)} /></div>
      <button type="button" className="btn btn--gold" onClick={() => onSave({ bank: bank.trim(), accName: accName.trim(), accNo: accNo.trim() })}>บันทึก</button>
    </Sheet>
  )
}
