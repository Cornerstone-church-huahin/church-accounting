import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import StoredImage from './StoredImage'
import { useIncome, useRegionPays, useRounds } from '../lib/data'
import { compressImage } from '../lib/image'
import { cacheImage } from '../lib/imageCache'
import { getSync, putBinary } from '../lib/sync'
import { be, fmtBaht, todayISO } from '../lib/money'

const TITHE = 'tt1'
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
/** ส่งภาค = 10% ของสิบลดที่รับ (ปัดเศษสตางค์ขึ้นเป็นสตางค์เต็ม) */
export const regionShare = (satang: number) => Math.round(satang * 0.1)

async function uploadSlip(file: File): Promise<string> {
  const { data, ext } = await compressImage(file, 1200, 0.8)
  const path = `attachments/region7/r7-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`
  const cfg = getSync()
  if (cfg) await putBinary(cfg, path, data, 'สลิปส่งสิบลดภาค 7')
  await cacheImage(path, data)
  return path
}

/** สิบลด + ส่งภาค 7: แท็บ 1 ยอดสิบลดรายเดือน · แท็บ 2 ยอดที่ต้องส่งภาค (10%) พร้อมสถานะจ่ายแล้ว (ต้องมีสลิป) · เก็บติดตามอย่างเดียว ไม่กระทบยอดเงิน */
export default function TitheRegion({ year, onBack }: { year: number; onBack: () => void }) {
  const inc = useIncome(year)
  const rounds = useRounds(year)
  const pays = useRegionPays()
  const [tab, setTab] = useState<'tithe' | 'r7'>('tithe')
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const months = useMemo(() => {
    const m = Array.from({ length: 12 }, () => ({ n: 0, amt: 0 }))
    const add = (date: string, amt: number, n: number) => { if (Number(date.slice(0, 4)) !== year || !(amt > 0)) return; const i = Number(date.slice(5, 7)) - 1; m[i].amt += amt; m[i].n += n }
    for (const x of inc.items) if (!x.deleted && !x.roundId && x.typeId === TITHE && !x.unknown) add(x.date, x.amount, x.count ?? 1)
    for (const r of rounds.items) if (!r.deleted) add(r.date, r.lines[TITHE] ?? 0, r.envelopes?.[TITHE] ?? 1)
    return m
  }, [inc.items, rounds.items, year])
  const payOf = (i: number) => pays.items.find((p) => !p.deleted && p.id === `region7-${year}-${String(i + 1).padStart(2, '0')}`)
  const paidCount = months.filter((_, i) => (payOf(i)?.slips.length ?? 0) > 0).length
  const total = months.reduce((s, x) => s + x.amt, 0)
  const isPaid = (i: number) => (payOf(i)?.slips.length ?? 0) > 0
  const lastPaid = months.reduce((l, _, i) => (isPaid(i) ? i : l), -1)
  /** เดือนที่มียอดสิบลดแต่ยังไม่จ่าย และอยู่ก่อนเดือนปัจจุบัน (หรือเดือนที่ผ่านมาแล้ว) */
  const unpaid = months.map((m, i) => (m.amt > 0 && !isPaid(i) ? i : -1)).filter((i) => i >= 0)
  const sel = open != null ? { i: open, due: regionShare(months[open].amt), pay: payOf(open) } : null

  const save = (i: number, slips: string[]) => {
    const id = `region7-${year}-${String(i + 1).padStart(2, '0')}`
    const old = payOf(i)
    const ok = pays.put([{ id, updated: 0, ym: `${year}-${String(i + 1).padStart(2, '0')}`, slips, ...(slips.length ? { paidDate: old?.paidDate ?? todayISO() } : {}) }])
    if (!ok) setMsg('บันทึกไม่ได้ (ไม่มีสิทธิ์)')
  }
  const attach = (i: number, files: File[]) => {
    if (!files.length) return
    setBusy(true)
    ;(async () => { const ps: string[] = []; for (const f of files) ps.push(await uploadSlip(f)); save(i, [...(payOf(i)?.slips ?? []), ...ps]); setMsg(`แนบสลิป ${ps.length} รูปแล้ว`) })().catch((x: Error) => setMsg(x.message || 'แนบสลิปไม่สำเร็จ')).finally(() => setBusy(false))
  }
  const seg = (k: 'tithe' | 'r7', t: string) => <button type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>
  return (
    <section className="card" aria-label="สิบลดและส่งภาค 7">
      <button type="button" className="mini no-print" onClick={onBack}>‹ กลับ</button>
      <h2 style={{ margin: '4px 0' }}>🕊️ สิบลด · ส่งภาค 7 <small className="muted">ปี {be(year)}</small></h2>
      <div className="seg seg--2 no-print" role="tablist" aria-label="สิบลด / ส่งภาค 7" style={{ marginBottom: 8 }}>{seg('tithe', 'สิบลด')}{seg('r7', 'ส่งภาค 7')}</div>
      {msg && <p className="note" role="status" onClick={() => setMsg('')}>{msg}</p>}
      {tab === 'tithe' && (
        <>
          <p className="small muted" style={{ margin: '2px 0 6px' }}>ยอดสิบลดที่รับจากสมาชิกแต่ละเดือน (ตู้ถวาย เงินสด และโอน) · ดูอย่างเดียว</p>
          <table className="tbl" style={{ width: '100%' }}>
            <thead><tr><th>เดือน</th><th className="num">ครั้ง</th><th className="num">ยอดสิบลด (บาท)</th></tr></thead>
            <tbody>
              {months.map((m, i) => <tr key={i}><td>{MONTHS[i]}</td><td className="num">{m.n || ''}</td><td className="num">{m.amt ? fmtBaht(m.amt) : '–'}</td></tr>)}
              <tr><td><b>รวมปี</b></td><td className="num"><b>{months.reduce((s, x) => s + x.n, 0) || ''}</b></td><td className="num"><b>{fmtBaht(total)}</b></td></tr>
            </tbody>
          </table>
        </>
      )}
      {tab === 'r7' && (
        <>
          <p className="small muted" style={{ margin: '2px 0 6px' }}>ส่งภาค 7 = <b>10% ของสิบลดที่รับ</b> ในแต่ละเดือน · แตะเดือนเพื่อแนบสลิปโอน · <b>มีสลิป = จ่ายแล้ว</b> ไม่มีสลิป = ยังไม่จ่าย · ที่นี่เก็บติดตามเท่านั้น ไม่กระทบยอดเงิน</p>
          <div style={{ border: '2px solid #0e7490', background: '#ecfeff', borderRadius: 10, padding: '8px 10px', margin: '0 0 8px' }}>
            <div style={{ fontWeight: 800 }}>{lastPaid >= 0 ? `✓ จ่ายแล้วถึงเดือน ${MONTHS[lastPaid]} ${be(year)}` : 'ยังไม่มีเดือนที่จ่ายแล้ว'}</div>
            {unpaid.length > 0 && <div className="small" style={{ color: '#b45309', fontWeight: 700 }}>ค้างจ่าย: {unpaid.map((i) => MONTHS[i]).join(' · ')}</div>}
            <div className="small muted">จ่ายแล้ว {paidCount} / {months.filter((m) => m.amt > 0).length} เดือน · ต้องส่งรวมทั้งปี {fmtBaht(regionShare(total))} บาท · แสดงผลอย่างเดียว ยังไม่คำนวณกับยอดเงินส่วนอื่น</div>
          </div>
          <ul className="list">
            {months.map((m, i) => {
              if (!m.amt) return null
              const paid = (payOf(i)?.slips.length ?? 0) > 0
              return <li key={i}><button type="button" className="item" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(i)}><span className="grow"><b>{MONTHS[i]}</b> <span className="muted small">สิบลด {fmtBaht(m.amt)}</span></span><b>{fmtBaht(regionShare(m.amt))}</b><span style={{ marginLeft: 8, fontWeight: 800, color: paid ? '#166534' : '#b45309' }}>{paid ? '✓ จ่ายแล้ว' : '☐ ยังไม่จ่าย'}</span></button></li>
            })}
          </ul>
          {total === 0 && <p className="muted">ยังไม่มียอดสิบลดในปีนี้</p>}
        </>
      )}
      {sel && (
        <Sheet title={`ส่งภาค 7 · ${MONTHS[sel.i]} ${be(year)}`} onClose={() => setOpen(null)}>
          <p>ต้องส่ง <b>{fmtBaht(sel.due)}</b> บาท (10% ของสิบลด {fmtBaht(months[sel.i].amt)})</p>
          <p style={{ fontWeight: 800, color: sel.pay?.slips.length ? '#166534' : '#b45309' }}>{sel.pay?.slips.length ? `✓ จ่ายแล้ว${sel.pay.paidDate ? ` · แนบสลิปครั้งแรก ${sel.pay.paidDate}` : ''}` : '☐ ยังไม่จ่าย — แนบสลิปโอนเพื่อเปลี่ยนเป็นจ่ายแล้ว'}</p>
          <div className="field"><label htmlFor="r7-slip">สลิปการโอน (เลือกได้หลายรูป)</label>
            <input id="r7-slip" className="input" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; attach(sel.i, fs) }} />
            {busy && <span className="small muted">กำลังอัปโหลด…</span>}
            {sel.pay?.slips.map((p) => <div key={p} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, marginTop: 6 }}><StoredImage path={p} alt="สลิปส่งภาค 7" /><button type="button" className="mini" onClick={() => { if (confirm('ลบสลิปนี้? ถ้าไม่เหลือสลิป เดือนนี้จะกลับเป็นยังไม่จ่าย')) save(sel.i, (sel.pay?.slips ?? []).filter((x) => x !== p)) }}>ลบสลิปนี้</button></div>)}
          </div>
        </Sheet>
      )}
    </section>
  )
}
