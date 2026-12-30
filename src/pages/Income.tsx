import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import NoAccess from '../components/NoAccess'
import MoneyInput from '../components/MoneyInput'
import Sheet from '../components/Sheet'
import { can } from '../lib/access'
import { useAccounts, useChurchMembers, useIncomeBridged, inYearWindow, useIncomeTypes, usePassbook } from '../lib/data'
import DonorField from '../components/DonorField'
import { maskLabel } from '../lib/slipMask'
import { renderMaskedSlip, type MaskBoxes } from '../lib/slipMaskRender'
import { storeMaskedSlip } from '../lib/slipStore'
import { matchDonor, type DonorHint } from '../lib/donorMatch'
import { BANK_UNKNOWN_LABEL, lineDate, unknownBankIn, unseenTransfers } from '../lib/passbook'
import { useRole } from '../lib/members'
import { fmtBaht, fmtDate, monthName, monthOf, newId, todayISO, yearOf } from '../lib/money'
import { UNKNOWN_INCOME_LABEL, UNSORTED, type IncomeEntry, type Method } from '../lib/types'
import { compressImage } from '../lib/image'
import { getBinary, getSync, putBinary } from '../lib/sync'
import { useYear } from '../lib/year'
import { incomeTypeName } from '../lib/typeName'

export default function Income() {
  const role = useRole()
  const { year } = useYear()
  if (!can(role, 'detail')) return <NoAccess />
  return <IncomeList key={year} year={year} />
}

function IncomeList({ year }: { year: number }) {
  const role = useRole()
  const inc = useIncomeBridged(year)
  const types = useIncomeTypes()
  const [month, setMonth] = useState(() => (yearOf(todayISO()) === year ? monthOf(todayISO()) : 0))
  const [edit, setEdit] = useState<IncomeEntry | 'new' | null>(null)
  const rows = inc.items.filter((x) => !month || monthOf(x.date) === month).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.updated - a.updated))
  const pb = usePassbook(year)
  const unseen = new Set(unseenTransfers(pb.items, inc.items).map((x) => x.id)) // โอนที่บันทึกไว้ แต่สมุดบัญชีไม่มีเงินเข้า
  const [params] = useSearchParams()
  const focus = params.get('focus')
  useEffect(() => { // มาจากหน้า ปรับ: เปิดรายการนั้นให้ตรวจเลย
    const x = focus ? inc.items.find((y) => y.id === focus) : undefined
    if (x) { setMonth(monthOf(x.date)); if (!x.roundId && can(role, 'income')) setEdit(x) }
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  // เงินเข้าสมุดที่ไม่มีรายรับตรงกัน (จากการสแกนในหน้า ปรับ) → รวมเป็นอีก 1 แถวท้ายรายการ
  const unk = unknownBankIn(pb.items, inc.items).filter((l) => !month || monthOf(lineDate(l)) === month)
  const unkSum = unk.reduce((s, l) => s + l.amount, 0)
  const total = rows.reduce((s, x) => s + x.amount, 0) + unkSum
  const typeName = (id: string) => (id === UNSORTED ? UNKNOWN_INCOME_LABEL : incomeTypeName(types.list, id))
  const canWrite = can(role, 'income')
  return (
    <>
      <div className="page-head">
        <h1>รายรับ</h1>
        {canWrite && <button type="button" className="btn btn--gold" onClick={() => setEdit('new')}>＋ บันทึกรายรับ</button>}
      </div>
      <div className="field">
        <label htmlFor="mon">เดือน</label>
        <select id="mon" className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          <option value={0}>ทั้งปี</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}
        </select>
      </div>
      <div className="kpi"><div><span>รวม{month ? `เดือน${monthName(month)}` : 'ทั้งปี'}</span><b>{fmtBaht(total)}</b></div><div><span>จำนวนรายการ</span><b>{rows.length + (unk.length ? 1 : 0)}</b></div></div>
      {unseen.size > 0 && <p className="err" role="alert">⚠ มี {unseen.size} รายการโอนที่บันทึกไว้ แต่สมุดบัญชีไม่มีเงินเข้า — ตรวจสอบว่าเป็นสลิปที่ไม่มีการโอนจริงหรือบันทึกผิด (ระบบไม่ลบให้)</p>}
      <section className="card" aria-label="รายการรายรับ">
        {rows.length === 0 && unk.length === 0 ? <p className="empty">ยังไม่มีรายรับ{canWrite ? ' — กด “บันทึกรายรับ” เพื่อเริ่ม' : ''}</p> : (
          <ul className="list">
            {rows.map((x) => {
              const body = (
                <>
                  <span className="grow"><b>{typeName(x.typeId)}</b><br />
                    <span className="small muted">{fmtDate(x.date)} · {x.method === 'cash' ? 'เงินสด' : 'โอน'}{x.ref ? ` · อ้างอิง ${x.ref}` : ''}{x.memberNo ? ` · สมาชิก ${x.memberNo}` : ''}{x.slip ? ' · 📎สลิป' : ''}{unseen.has(x.id) ? ' · ⚠ ไม่พบเงินเข้าในสมุดบัญชี — ตรวจสอบ (อาจไม่มีการโอนจริง)' : ''}{x.unknown ? ` · ❓ ${UNKNOWN_INCOME_LABEL} — แตะเพื่อระบุวัตถุประสงค์` : ''}{x.note ? ` · ${x.note}` : ''}</span>
                  </span>
                  <span className="num"><b>{fmtBaht(x.amount)}</b></span>
                </>
              )
              return (
                <li key={x.id}>
                  {x.roundId ? <Link className="item" to={`/rounds/${x.date}`} aria-label="เปิดรอบนับเงินนี้">{body}<span className="badge">รอบนับ</span></Link>
                    : <button type="button" className="item" style={{ all: 'unset', display: 'flex', gap: '0.6rem', alignItems: 'center', width: '100%', cursor: canWrite ? 'pointer' : 'default' }} onClick={() => canWrite && setEdit(x)}>{body}</button>}
                </li>
              )
            })}
            {unk.length > 0 && (
              <li>
                <div className="item" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', width: '100%' }}>
                  <span className="grow"><b>❓ {BANK_UNKNOWN_LABEL}</b><br />
                    <span className="small muted">เงินเข้าสมุดบัญชี {unk.length} รายการที่ไม่มีรายรับตรงกัน · {unk.map((l) => `${fmtDate(lineDate(l))} ${fmtBaht(l.amount)}`).join(' · ')} — ระบุที่มาได้ที่ ปรับ</span>
                  </span>
                  <span className="num"><b>{fmtBaht(unkSum)}</b></span>
                </div>
              </li>
            )}
          </ul>
        )}
      </section>
      {edit && <IncomeForm year={year} entry={edit === 'new' ? null : edit} onClose={() => setEdit(null)} inc={inc} />}
    </>
  )
}

/** ค่าที่ระบบอ่านจากสลิปมาใส่ให้ล่วงหน้า (ผู้ใช้ตรวจแล้วกดยืนยัน) */
export interface SlipInit { date?: string; time?: string; amount?: number; ref?: string; note?: string; typeId?: string; /** รหัสสมาชิกที่อ่านจากหัวแชต */ memberNo?: string; /** ข้อมูลอ่านจากสลิป/หัวแชตสำหรับจับคู่ผู้ถวายกับทะเบียน */ hint?: DonorHint; /** กรอบปิดชื่อ/คิวอาร์ที่ระบบหาให้ (ใช้สร้างรูปแชร์ตอนบันทึก) */ boxes?: MaskBoxes | null; file: File }

export function IncomeForm({ year, entry, onClose, inc, defaultDate, preset, init, onSaved }: { year: number; entry: IncomeEntry | null; onClose: () => void; inc: ReturnType<typeof useIncomeBridged>; defaultDate?: string; preset?: 'manual' | 'slip'; init?: SlipInit; onSaved?: (date: string) => void }) {
  const types = useIncomeTypes()
  const accounts = useAccounts()
  const active = types.list.filter((t) => t.active || t.id === entry?.typeId)
  const [date, setDate] = useState(entry?.date ?? init?.date ?? defaultDate ?? (yearOf(todayISO()) === year ? todayISO() : `${year}-01-01`))
  const [typeId, setTypeId] = useState(entry ? entry.typeId : init?.typeId ?? (preset === 'slip' ? UNSORTED : (active[0]?.id ?? '')))
  const [time, setTime] = useState(entry?.time ?? init?.time ?? '')
  const [memberNo, setMemberNo] = useState(entry?.memberNo ?? init?.memberNo ?? '')
  const people = useChurchMembers()
  const hint: DonorHint = { ...(init?.hint ?? {}), ...(init?.memberNo && !init?.hint?.code ? { code: init.memberNo } : {}) }
  const match = useMemo(() => (init ? matchDonor(people.items, hint) : null), [people.items, init]) // eslint-disable-line react-hooks/exhaustive-deps
  const [donorId, setDonorId] = useState(entry?.donorId ?? '')
  const [donorAuto, setDonorAuto] = useState(false)
  const [remember, setRemember] = useState(true)
  useEffect(() => { if (!donorId && !donorAuto && match?.member) { setDonorId(match.member.id); setDonorAuto(true) } }, [match]) // eslint-disable-line react-hooks/exhaustive-deps
  const [slipFile, setSlipFile] = useState<File | null>(init?.file ?? null)
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? init?.amount ?? null)
  const [method, setMethod] = useState<Method>(entry?.method ?? (preset === 'manual' ? 'cash' : 'transfer'))
  const [ref, setRef] = useState(entry?.ref ?? init?.ref ?? '')
  const [accountId, setAccountId] = useState(entry?.accountId ?? accounts.list[0]?.id ?? '')
  const [note, setNote] = useState(entry?.note ?? init?.note ?? '')
  const [err, setErr] = useState('')
  const save = async () => {
    if (!inYearWindow(date, year)) return setErr(`วันที่ต้องอยู่ในปี ${year + 543} หรือสัปดาห์ท้ายปีก่อนที่คร่อมเข้ามา (22–31 ธ.ค.)`)
    if (typeId === UNSORTED && method === 'cash') return setErr('เงินสดต้องเลือกประเภทถวาย (เลือก “โอน (ไม่แจ้งวัตถุประสงค์)” ได้เฉพาะเงินโอน)')
    if (!amount || amount <= 0) return setErr('ใส่จำนวนเงินมากกว่า 0')
    if (method === 'transfer' && ref.trim()) {
      const dup = inc.items.find((x) => x.id !== entry?.id && x.method === 'transfer' && x.ref === ref.trim())
      if (dup && !confirm(`เลขอ้างอิง ${ref.trim()} ถูกบันทึกแล้วเมื่อ ${fmtDate(dup.date)} (${fmtBaht(dup.amount)}) — ซ้ำใช่ไหม? กด ตกลง เพื่อบันทึกต่อ`)) return
    }
    const donor = people.items.find((m) => m.id === donorId && !m.deleted)
    const donorCode = (donor?.code ?? '').trim() || hint.code || ''
    let slip = entry?.slip
    let slipMasked = entry?.slipMasked
    let maskBoxes = entry?.maskBoxes
    let maskFail = ''
    if (slipFile && method === 'transfer') {
      const cfg = getSync()
      if (!cfg) return setErr('ต้องเชื่อมต่อออนไลน์ก่อนจึงแนบรูปสลิปได้ (รูปเก็บใน repo ข้อมูล)')
      setBusy(true)
      try {
        const { data, ext } = await compressImage(slipFile)
        const path = `attachments/${year}/slip-${Date.now().toString(36)}.${ext}`
        await putBinary(cfg, path, data, 'สลิปโอน')
        slip = { path, name: slipFile.name }
        // รูปปิดชื่อ/คิวอาร์ไว้แชร์: สร้างและอัปโหลดให้พร้อมกันตอนบันทึก (ถ้าทำไม่ได้ ไม่ขัดการบันทึก — ไปสร้างทีหลังจากปุ่ม “ดู/แชร์สลิป”)
        if (init?.boxes) {
          try {
            const tn = typeId === UNSORTED ? '' : types.byId(typeId)?.name ?? ''
            const blob = await renderMaskedSlip(slipFile, init.boxes, maskLabel(memberNo.trim() || donorCode, tn))
            slipMasked = await storeMaskedSlip(blob, year)
            const r = (b: { x: number; y: number; w: number; h: number }) => ({ x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })
            maskBoxes = { crop: r(init.boxes.crop), name: init.boxes.name ? r(init.boxes.name) : null, qr: init.boxes.qr ? r(init.boxes.qr) : null }
          } catch (e2) { maskFail = e2 instanceof Error ? e2.message : 'สร้างรูปปิดชื่อไม่สำเร็จ' }
        }
      } catch (e) { setBusy(false); return setErr(e instanceof Error ? e.message : 'แนบสลิปไม่สำเร็จ') }
      setBusy(false)
    }
    const ok = inc.put([{ id: entry?.id ?? newId('in'), date, typeId, amount, method, ...(method === 'transfer' ? { ref: ref.trim(), accountId, ...(memberNo.trim() || donorCode ? { memberNo: memberNo.trim() || donorCode } : {}), ...(donorId ? { donorId, ...(donorId === entry?.donorId && entry?.donorName ? { donorName: entry.donorName } : donor?.name ? { donorName: donor.name } : {}) } : {}), ...(slip ? { slip } : {}), ...(slipMasked ? { slipMasked } : {}), ...(maskBoxes ? { maskBoxes } : {}) } : {}), ...(entry?.unknown && typeId === UNSORTED ? { unknown: true } : {}), ...(time ? { time } : {}), ...(entry?.count ? { count: entry.count } : {}), note: note.trim(), ...((entry?.source ?? preset) ? { source: entry?.source ?? preset } : {}), updated: 0 }])
    if (ok && donor && remember && hint.code && (donor.code ?? '').trim() !== hint.code) people.put([{ ...donor, code: hint.code, updated: 0 }]) // จำรหัสไว้กับสมาชิก — ครั้งหน้าจับคู่อัตโนมัติ (ไม่มีสิทธิ์แก้ทะเบียน = ข้ามเงียบ ๆ)
    if (ok && maskFail) alert(`บันทึกแล้ว แต่สร้างรูปสลิปที่ปิดชื่อไม่สำเร็จ (${maskFail}) — เปิดปุ่ม “🔒 ดู/แชร์สลิป” เพื่อสร้างใหม่ได้`)
    if (ok) { onSaved?.(date); onClose() }
  }
  // ฟอร์มสลิป: ระบบกรอกให้ครบแล้ว — ช่องที่คนต้องกรอกเอง (วัตถุประสงค์/เลขสมาชิก) อยู่ล่างสุด
  const slipLayout = preset === 'slip' || entry?.source === 'slip'
  const typeField = <div className="field"><label htmlFor="i-type">{slipLayout ? 'วัตถุประสงค์ (ถวายเพื่อ)' : 'รายการถวาย'}</label><select id="i-type" className="input" value={typeId} onChange={(e) => setTypeId(e.target.value)}>{active.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}{method === 'transfer' && <option value={UNSORTED}>{UNKNOWN_INCOME_LABEL}</option>}</select></div>
  const donorField = slipLayout && method === 'transfer' && <DonorField members={people.items} value={donorId} onChange={(id) => { setDonorId(id); setDonorAuto(false) }} hint={hint} match={match} remember={remember} onRemember={setRemember} />
  const memField = <div className="field"><label htmlFor="i-mem">{slipLayout ? 'พิมพ์ชื่อ/เลขเอง (กรณีไม่อยู่ในทะเบียน)' : 'ชื่อผู้ถวาย หรือเลขที่สมาชิก'} (ไม่แสดงในรายงาน)</label><input id="i-mem" className="input" value={memberNo} onChange={(e) => setMemberNo(e.target.value)} /></div>
  return (
    <Sheet title={entry ? 'แก้ไขรายรับ' : init ? 'ตรวจและยืนยันสลิป' : 'บันทึกรายรับ'} onClose={onClose}>
      {init && <SlipThumb file={init.file} />}
      {!init && entry?.slip && <SavedSlip path={entry.slip.path} />}
      {slipLayout ? (
        <div className="field"><label htmlFor="i-date">วันที่และเวลาโอน</label><div style={{ display: 'flex', gap: 8 }}><input id="i-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ flex: 2 }} /><input id="i-time" className="input" type="time" aria-label="เวลา" value={time} onChange={(e) => setTime(e.target.value)} style={{ flex: 1 }} /></div></div>
      ) : (
      <div className="field"><label htmlFor="i-date">วันที่</label><input id="i-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      )}
      {!slipLayout && typeField}
      <div className="field"><label htmlFor="i-amt">จำนวนเงิน (บาท)</label><MoneyInput id="i-amt" value={amount} onChange={setAmount} /></div>
      {!slipLayout && <div className="seg" role="group" aria-label="วิธีรับ">
        <button type="button" className={method === 'transfer' ? 'on' : ''} onClick={() => setMethod('transfer')}>โอนเงิน</button>
        <button type="button" className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>เงินสด</button>
      </div>}
      {method === 'transfer' && (
        <>
          <div className="field"><label htmlFor="i-ref">เลขอ้างอิงการโอน</label><input id="i-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="จากสลิป/แอปธนาคาร" /></div>
      {!slipLayout && method === 'transfer' && memField}
          {!slipLayout && <div className="field"><label htmlFor="i-slip">รูปสลิป {entry?.slip ? '(มีแล้ว — เลือกใหม่เพื่อแทนที่)' : '(ไม่บังคับ)'}</label><input id="i-slip" className="input" type="file" accept="image/*" onChange={(e) => setSlipFile(e.target.files?.[0] ?? null)} /></div>}
          {accounts.list.length > 0 && <div className="field"><label htmlFor="i-acc">เข้าบัญชี</label><select id="i-acc" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.list.map((a) => <option key={a.id} value={a.id}>{a.name} {a.last4 && `(${a.last4})`}</option>)}</select></div>}
        </>
      )}
      {!slipLayout && <div className="field"><label htmlFor="i-note">หมายเหตุ (ไม่ต้องใส่ชื่อผู้ถวาย)</label><input id="i-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>}
      {slipLayout && typeField}
      {donorField}
      {slipLayout && method === 'transfer' && memField}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn btn--gold grow" disabled={busy} onClick={save}>{busy ? 'กำลังอัปโหลดสลิป…' : 'บันทึก'}</button>
        {entry && <button type="button" className="btn btn--ghost" onClick={() => { if (confirm('ลบรายการนี้?') && inc.remove(entry.id)) onClose() }}>ลบ</button>}
      </div>
    </Sheet>
  )
}

function SlipThumb({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])
  return url ? <img src={url} alt="สลิปที่แนบ" style={{ maxWidth: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 8 }} /> : null
}

/** สลิปที่แนบไว้แล้ว: ดึงจาก repo ข้อมูลมาดูภายหลัง */
function SavedSlip({ path }: { path: string }) {
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    const cfg = getSync()
    if (!cfg) { setErr('ต้องเชื่อมต่อออนไลน์จึงจะเปิดดูสลิปได้'); return }
    let u = ''
    getBinary(cfg, path).then((b) => { u = URL.createObjectURL(b); setUrl(u) }).catch((e: Error) => setErr(e.message))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [path])
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="สลิปที่แนบไว้" style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 8 }} /></a> : <p className="muted small">{err || 'กำลังโหลดสลิป…'}</p>
}
