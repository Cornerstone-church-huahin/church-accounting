import { useRef, useState } from 'react'
import DonorPicker from './DonorPicker'
import FoodRosterPaper from './FoodRosterPaper'
import Sheet from './Sheet'
import PdfTools from './PdfTools'
import { canRole, canWork } from '../lib/access'
import { useFoodPay, useFoodSlots, useIncome, useSettings } from '../lib/data'
import type { FoodSlot, IncomeEntry } from '../lib/types'
import { foodFile } from '../lib/blankFood'
import { monthPages, shortThaiDate, slipList, isSunday, type YM, MONTHS_PER_SHEET } from '../lib/foodRoster'
import { useRole } from '../lib/members'
import StoredImage from './StoredImage'
import { compressImage } from '../lib/image'
import { cacheImage } from '../lib/imageCache'
import { getSync, putBinary } from '../lib/sync'
import { parseBaht, todayISO } from '../lib/money'

async function uploadSlip(file: File): Promise<string> {
  const { data, ext } = await compressImage(file, 1200, 0.8)
  const path = `attachments/food/food-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`
  const cfg = getSync()
  if (cfg) await putBinary(cfg, path, data, 'สลิปถวายอาหาร')
  await cacheImage(path, data)
  return path
}

const OCCASIONS = ['วันเกิด', 'ครบรอบแต่งงาน', 'ขอบพระคุณพระเจ้า', 'ขอพระพรให้ครอบครัว', 'ระลึกถึงผู้ล่วงลับ', 'คริสต์มาส', 'อีสเตอร์']

/**
 * งานโรงครัว › ตารางถวายอาหาร: แผ่น A4 แผ่นละ 3 เดือนต่อเนื่อง วันอาทิตย์กำกับถูกต้อง
 * แตะแถวเพื่อบันทึกชื่อผู้ถวาย/โอกาส (เก็บในระบบ ซิงก์ร่วม) · ดาวน์โหลด/แชร์ PDF ได้ทั้ง ใบเปล่า (ให้เขียนเอง) และ ใบที่มีชื่อ · พิมพ์ได้
 */
export default function FoodRoster() {
  const role = useRole()
  const canEdit = canRole(role, 'detail') || canWork(14, 'edit')
  const { settings } = useSettings()
  const church = settings.churchName.split(' ')[0]
  const slots = useFoodSlots()
  const foodPay = useFoodPay()
  const incA = useIncome(new Date().getFullYear()), incB = useIncome(new Date().getFullYear() + 1) // รายรับของปีนี้/ปีหน้า (ตารางถวายอาหารคร่อมปีได้)
  const [pf, setPf] = useState({ bank: '', accName: '', accNo: '', note: '' })
  const [payOpen, setPayOpen] = useState(false)
  const today = todayISO()
  const start: YM = { y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }
  const count = MONTHS_PER_SHEET
  const [edit, setEdit] = useState<string | null>(null)
  const [donor, setDonor] = useState('')
  const [donorId, setDonorId] = useState('')
  const [occasion, setOccasion] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [status, setStatus] = useState<'booked' | 'paid'>('booked')
  const [way, setWay] = useState<'' | 'cash' | 'transfer'>('')
  const [slips, setSlips] = useState<string[]>([])
  const [dateStr, setDateStr] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const pages = monthPages(start, count)

  const open = (date: string) => { if (!canEdit) return; const s = slots.byDate.get(date); setDonor(s?.donor ?? ''); setDonorId(s?.donorId ?? ''); setOccasion(s?.occasion ?? ''); setAmount(s?.amount ? String(s.amount / 100) : ''); setNote(s?.note ?? ''); setStatus(s?.status ?? 'booked'); setWay(s?.way ?? ''); setSlips(slipList(s)); setDateStr(date); setEdit(date) }
  const save = () => {
    if (!edit) return
    const date = dateStr || edit
    if (!isSunday(date)) { setMsg('ตารางนี้มีเฉพาะวันอาทิตย์ — เลือกวันที่ที่เป็นวันอาทิตย์'); return }
    const moved = date !== edit
    if (moved && slots.byDate.get(date)) { setMsg('วันที่นั้นมีรายการอยู่แล้ว — เลือกวันอื่น หรือเปิดวันนั้นเพื่อแก้ไข'); return }
    const id = `food-${date}`
    const amt = amount.trim() ? parseBaht(amount) : 0
    if (Number.isNaN(amt) || amt < 0) { setMsg('จำนวนเงินไม่ถูกต้อง — พิมพ์เป็นตัวเลข เช่น 1500'); return }
    if (status === 'paid' && !way && !slots.byDate.get(edit)?.donor) { setMsg('สถานะ “จ่ายแล้ว” ต้องเลือกวิธีถวาย: โอนเข้าบัญชี หรือ เงินสดให้แม่ครัว'); return }
    const empty = !donor.trim() && !occasion.trim() && !amt && !note.trim() && slips.length === 0
    const out: FoodSlot[] = []
    if (moved) out.push({ id: `food-${edit}`, updated: 0, date: edit, donor: '', occasion: '', deleted: true })
    if (empty) { if (!moved) out.push({ id, updated: 0, date, donor: '', occasion: '', deleted: true }) }
    else out.push({ id, updated: 0, date, donor: donor.trim(), ...(donorId ? { donorId } : {}), occasion: occasion.trim(), ...(amt > 0 ? { amount: amt } : {}), status, ...(way ? { way } : {}), ...(note.trim() ? { note: note.trim() } : {}), ...(slips.length ? { slip: slips[0], slips } : {}) })
    slots.put(out)
    // โอนเข้าบัญชี + จ่ายแล้ว → ลงรายรับเงินหมุนเวียน (ประเภท “อาหารวันอาทิตย์”) อัตโนมัติ · อย่างอื่น/เงินสด/รายการเดิม = รายงานอย่างเดียว
    const incId = (d: string) => `food-inc-${d}` // 1 รายรับต่อ 1 วันอาทิตย์ในตาราง
    const stores = [incA, incB]
    const findInc = (d: string) => { for (const st of stores) { const x = st.items.find((y) => y.id === incId(d) && !y.deleted); if (x) return { st, x } } return null }
    const drop = (d: string) => { const f = findInc(d); return f ? f.st.remove(incId(d)) : true }
    let incNote = ''
    let ok = true
    const prev = findInc(moved ? edit : date)
    if (moved) ok = drop(edit) && ok
    // วันที่ลงรายรับ = วันที่ได้รับเงินจริง (วันที่กด “จ่ายแล้ว + โอน” ครั้งแรก) ไม่ใช่วันอาทิตย์ที่จองไว้ — แก้ไขภายหลังวันที่ไม่เปลี่ยน
    const recvDate = prev?.x.date ?? todayISO()
    const store = stores.find((st) => st === (Number(recvDate.slice(0, 4)) === new Date().getFullYear() + 1 ? incB : incA)) ?? incA
    if (!empty && way === 'transfer' && status === 'paid' && amt > 0) {
      const entry: IncomeEntry = { id: incId(date), updated: 0, date: recvDate, typeId: 'tt5', amount: amt, method: 'transfer', ...(donorId ? { donorId } : {}), note: `${donor.trim()} ถวายอาหาร${occasion.trim() ? ` ${occasion.trim()}` : ''}`.trim(), source: 'manual' }
      ok = store.put([entry]) && ok
      if (store.items.some((x) => !x.deleted && x.id !== incId(date) && x.date === recvDate && x.amount === amt && x.typeId === 'tt5')) incNote = ' ⚠️ มีรายรับอาหารยอดและวันเดียวกันอยู่แล้ว ตรวจว่าไม่ซ้ำ'
    } else ok = drop(date) && ok
    setEdit(null)
    const base = moved ? `บันทึกแล้ว (ย้ายไปวันที่ ${shortThaiDate(date)})` : 'บันทึกแล้ว'
    setMsg(ok ? base + (way === 'transfer' && status === 'paid' && amt > 0 ? ' · ลงรายรับเงินหมุนเวียนแล้ว' : '') + incNote : `${base} แต่ลงรายรับไม่ได้ (ไม่มีสิทธิ์บันทึกรายรับ) — ให้เหรัญญิกเปิดรายการนี้แล้วกดบันทึกอีกครั้ง`)
  }
  const els = () => refs.current.filter((e): e is HTMLDivElement => !!e)
  const file = foodFile(start, count, false)

  return (
    <div aria-label="ตารางถวายอาหาร">
      {pages.map((mp, i) => <FoodRosterPaper key={`${start.y}-${start.m}-${i}`} ref={(el) => { refs.current[i] = el }} church={church} months={mp} slots={slots.byDate} onRowClick={canEdit ? open : undefined} onInfo={canEdit ? setView : undefined} pay={foodPay.pay} pageNo={pages.length > 1 ? `แผ่นที่ ${i + 1}/${pages.length}` : undefined} />)}
      {edit && (
        <Sheet title={`ผู้ถวายอาหาร · ${shortThaiDate(dateStr || edit)}`} onClose={() => setEdit(null)}>
          <div className="field"><label htmlFor="fr-date">วันที่ (เลือกเปลี่ยนได้ · ต้องเป็นวันอาทิตย์)</label><input id="fr-date" className="input" type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} /></div>
          <div className="field"><label htmlFor="fr-donor">ชื่อผู้ถวาย</label><input id="fr-donor" className="input" maxLength={40} value={donor} onChange={(e) => setDonor(e.target.value)} placeholder="เช่น ครอบครัวสมชาย" autoFocus /><span className="small muted">{donor.length}/40</span></div>
          <div className="field"><label htmlFor="fr-occ">เนื่องในโอกาส</label><input id="fr-occ" className="input" maxLength={30} list="fr-occs" value={occasion} onChange={(e) => setOccasion(e.target.value)} placeholder="พิมพ์เอง หรือเลือกจากรายการ" /><span className="small muted">{occasion.length}/30</span>
            <datalist id="fr-occs">{OCCASIONS.map((o) => <option key={o} value={o} />)}</datalist></div>
          <div className="field"><label htmlFor="fr-amt">จำนวนเงิน (บาท)</label><input id="fr-amt" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="เช่น 1,500 (ไม่ใส่ก็ได้)" /></div>
          <div className="field"><label htmlFor="fr-status">สถานะ</label>
            <div className="row" style={{ gap: 8 }} role="radiogroup" aria-label="สถานะการถวาย">
              <button type="button" id="fr-status" role="radio" aria-checked={status === 'booked'} className={`btn ${status === 'booked' ? 'btn--gold' : 'btn--ghost'}`} onClick={() => setStatus('booked')}>จอง</button>
              <button type="button" role="radio" aria-checked={status === 'paid'} className={`btn ${status === 'paid' ? 'btn--gold' : 'btn--ghost'}`} onClick={() => setStatus('paid')}>✓ จ่ายแล้ว</button>
            </div></div>
          <div className="field"><label>วิธีถวาย</label>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label="วิธีถวาย">
              <button type="button" role="radio" aria-checked={way === 'cash'} className={`btn ${way === 'cash' ? 'btn--gold' : 'btn--ghost'}`} onClick={() => setWay('cash')}>💵 เงินสดให้แม่ครัว</button>
              <button type="button" role="radio" aria-checked={way === 'transfer'} className={`btn ${way === 'transfer' ? 'btn--gold' : 'btn--ghost'}`} onClick={() => setWay('transfer')}>🏦 โอนเข้าบัญชี</button>
            </div>
            <span className="small muted">{!way ? 'รายการเดิมที่ยังไม่ระบุวิธี = รายงานอย่างเดียว (ไม่เข้าบัญชี) · รายการใหม่ที่ “จ่ายแล้ว” ต้องเลือกวิธีถวาย' : way === 'transfer' ? 'โอนเข้าบัญชีคริสตจักร + “จ่ายแล้ว” = นับเป็นรายรับเงินหมุนเวียนของสัปดาห์นั้น (ค่าอาหารที่เบิกหักจากเงินหมุนเวียนตามปกติ)' : 'เงินสดให้แม่ครัว = รายงานอย่างเดียว ไม่เข้าบัญชี (รายการเดิมทั้งหมดเป็นแบบนี้)'}</span></div>
          <div className="field"><label htmlFor="fr-note">หมายเหตุเพิ่มเติม (ไม่บังคับ)</label><textarea id="fr-note" className="input" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น โอนแล้ว / ขอเมนูไม่เผ็ด" /></div>
          <div className="field"><label htmlFor="fr-slip">สลิปการโอน (ไม่บังคับ · เลือกได้หลายรูป){slips.length ? ` — ${slips.length} รูป` : ''}</label>
            <input id="fr-slip" className="input" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (!fs.length) return; setBusy(true); (async () => { const ps: string[] = []; for (const f of fs) ps.push(await uploadSlip(f)); setSlips((a) => [...a, ...ps]); setMsg(`แนบสลิป ${ps.length} รูปแล้ว`) })().catch((x: Error) => setMsg(x.message || 'แนบสลิปไม่สำเร็จ')).finally(() => setBusy(false)) }} />
            {busy && <span className="small muted">กำลังอัปโหลด…</span>}
            {!busy && slips.map((p) => <div key={p} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, marginTop: 6 }}><StoredImage path={p} alt="สลิปถวายอาหาร" /><button type="button" className="mini" onClick={() => setSlips((a) => a.filter((x) => x !== p))}>✕ เอารูปนี้ออก</button></div>)}</div>
          <DonorPicker value={donorId} onChange={(id, nm) => { setDonorId(id); if (id && nm && !donor.trim()) setDonor(nm) }} />
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn btn--gold" disabled={busy} onClick={save}>บันทึก</button>
            {slots.byDate.get(edit) && <button type="button" className="btn btn--ghost" onClick={() => { slots.put([{ id: `food-${edit}`, updated: 0, date: edit, donor: '', occasion: '', deleted: true }]); setEdit(null); setMsg('ล้างชื่อแล้ว') }}>ล้างวันนี้</button>}
          </div>
        </Sheet>
      )}
      {view && (() => { const s = slots.byDate.get(view); return (
        <Sheet title={`${s?.donor || 'ผู้ถวาย'} · ${shortThaiDate(view)}`} onClose={() => setView(null)}>
          {s?.note ? <p style={{ whiteSpace: 'pre-wrap' }}><b>📝 หมายเหตุ:</b> {s.note}</p> : <p className="muted small">ไม่มีหมายเหตุ</p>}
          {slipList(s).length ? slipList(s).map((p) => <StoredImage key={p} path={p} alt="สลิปถวายอาหาร" />) : <p className="muted small">ไม่มีสลิปแนบ</p>}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--gold" onClick={() => { const d = view; setView(null); open(d) }}>✏️ แก้ไข</button>
            {s?.note && <button type="button" className="btn btn--ghost" onClick={() => { slots.put([{ ...s, updated: 0, note: undefined }]); setMsg('ลบหมายเหตุแล้ว') }}>🗑 ลบหมายเหตุ</button>}
            {slipList(s).length > 0 && <button type="button" className="btn btn--ghost" onClick={() => { slots.put([{ ...s!, updated: 0, slip: undefined, slips: undefined }]); setMsg('ลบสลิปแล้ว') }}>🗑 ลบสลิปทั้งหมด</button>}
          </div>
        </Sheet>) })()}
      {payOpen && (
        <Sheet title="⚙️ ตั้งค่าบัญชีรับถวาย" onClose={() => setPayOpen(false)}>
        <p className="small muted" style={{ margin: 0 }}>แสดงเป็นกรอบเลขที่บัญชีท้ายตาราง (ทั้งใบเปล่าและใบที่มีชื่อ)</p>
        {canEdit ? (
          <div style={{ marginTop: 6 }}>
            <div className="field"><label htmlFor="fp-bank">ธนาคาร</label><input id="fp-bank" className="input" maxLength={40} value={pf.bank} onChange={(e) => setPf({ ...pf, bank: e.target.value })} placeholder="เช่น ธนาคารกสิกรไทย" /></div>
            <div className="field"><label htmlFor="fp-name">ชื่อบัญชี</label><input id="fp-name" className="input" maxLength={60} value={pf.accName} onChange={(e) => setPf({ ...pf, accName: e.target.value })} /></div>
            <div className="field"><label htmlFor="fp-no">เลขที่บัญชี</label><input id="fp-no" className="input" inputMode="numeric" maxLength={24} value={pf.accNo} onChange={(e) => setPf({ ...pf, accNo: e.target.value.replace(/[^\d\- ]/g, '') })} placeholder="เช่น 123-4-56789-0" /></div>
            <div className="field"><label htmlFor="fp-note">ข้อความสั้น ๆ (ไม่บังคับ)</label><input id="fp-note" className="input" maxLength={40} value={pf.note} onChange={(e) => setPf({ ...pf, note: e.target.value })} placeholder="เช่น โอนแล้วแจ้งงานโรงครัว" /></div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn--gold" onClick={() => { foodPay.save({ bank: pf.bank.trim(), accName: pf.accName.trim(), accNo: pf.accNo.trim(), note: pf.note.trim() }); setPayOpen(false); setMsg('บันทึกบัญชีแล้ว — แสดงท้ายทุกแผ่น') }}>บันทึกบัญชี</button>
              {foodPay.pay.accNo.trim() && <button type="button" className="btn btn--ghost" onClick={() => { foodPay.save({ bank: '', accName: '', accNo: '', note: '' }); setPf({ bank: '', accName: '', accNo: '', note: '' }); setPayOpen(false); setMsg('เอาบัญชีออกจากใบแล้ว') }}>เอาออกจากใบ</button>}
            </div>
            <p className="small muted" style={{ margin: '4px 0 0' }}>เลขที่บัญชีจะพิมพ์เป็นตัวใหญ่ในกรอบท้ายทุกแผ่น (ทั้งใบเปล่าและใบพร้อมชื่อ) — ตรวจเลขให้ถูกต้องก่อนพิมพ์แจก</p>
          </div>
        ) : <p className="small muted">ผู้มีสิทธิ์เท่านั้นที่แก้บัญชีได้</p>}
        </Sheet>
      )}
      {msg && <p className="note no-print" role="status" style={{ margin: '6px 0 0', textAlign: 'center' }}>{msg}</p>}
      <PdfTools compact els={els} file={file} title="ตารางถวายอาหาร" label="ตารางถวายอาหาร" />
      <p className="muted small no-print" style={{ textAlign: 'center' }}>แตะที่หน้ากระดาษเพื่อขยาย (แตะอีกครั้งเพื่อย่อ)</p>
      {canEdit && <div className="no-print" style={{ textAlign: 'right', margin: '4px 0 0' }}><button type="button" className="mini" aria-label="ตั้งค่าบัญชีและข้อความท้ายตาราง" onClick={() => { setPf({ bank: foodPay.pay.bank, accName: foodPay.pay.accName, accNo: foodPay.pay.accNo, note: foodPay.pay.note }); setPayOpen(true) }}>⚙️ ตั้งค่า</button></div>}
    </div>
  )
}
