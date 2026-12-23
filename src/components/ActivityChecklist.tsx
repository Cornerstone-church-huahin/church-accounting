import { useMemo, useState } from 'react'
import VisitorPick from './VisitorPick'
import VehicleGrid from './VehicleGrid'
import { isLive } from '../lib/pastoral'
import { usePeople } from '../lib/usePeople'
import Sheet from './Sheet'
import { useRole } from '../lib/members'
import { NO_CAR, actVehicle, vehicleLabel } from '../lib/vehicles'
import { formatCoord, parseCoords } from '../lib/geo'
import type { ActivityLog } from '../lib/types'
import ActivityForm, { type ActivityFormResult } from './ActivityForm'
import VisitCamera, { type Shot } from './VisitCamera'
import MemberAvatar from './MemberAvatar'
import { activityId, activityLines } from '../lib/activityLines'
import { getMe } from '../lib/access'
import { useActivityLog, useChurchMembers, useVisitPlans } from '../lib/data'
import { mapsLink } from '../lib/geo'
import { removeMemberPhotoFile } from '../lib/memberPhoto'
import { uploadVisitPhoto } from '../lib/visitPhoto'

/**
 * รายการกิจกรรมของช่วงนั้น พร้อมช่องติ๊ก “ทำแล้ว”
 * ติ๊ก = เปิดกล้องในแอป ถ่ายรูปอย่างน้อย 1 รูป (บังคับ) — ตำแหน่งที่ถ่ายบันทึกเป็นการเช็คอินของกิจกรรมนั้นด้วย
 */
export default function ActivityChecklist({ date, slot, text, ns = '', onAdd, vehicles = false }: { date: string; slot: string; text: string | undefined; ns?: string; /** เพิ่มกิจกรรมนอกแผนหน้างาน: ใส่ลงแผนของช่วงนี้แล้วถ่ายรูปเช็คอินทันที */ onAdd?: (line: string) => void; /** หน้าที่ใช้รถ (แท็บใหม่/ทดลอง): แอดมินเลือกรถที่ใช้ได้ */ vehicles?: boolean }) {
  const acts = useActivityLog(ns)
  const plans = useVisitPlans(ns)
  const me = getMe()
  const lines = activityLines(text)
  const [form, setForm] = useState<string | null>(null) // กิจกรรมที่กำลังบันทึก (ฟอร์มเรียงขั้น)
  const busy = false
  const [err, setErr] = useState('')
  const isAdmin = useRole() === 'admin'
  const [fix, setFix] = useState<ActivityLog | null>(null) // แอดมินแก้รายการที่ทำแล้ว
  const [newLine, setNewLine] = useState('')
  /** ลบบรรทัดกิจกรรมที่ยังไม่ได้ทำออกจากแผน (เช่น บรรทัดที่เกิดจากการแตะปักหมุดโดยไม่ตั้งใจ) — เฉพาะแอดมิน */
  const removeLine = (l: string) => {
    if (slot !== 'เช้า' && slot !== 'บ่าย' && slot !== 'ค่ำ') return
    if (!window.confirm(`ลบ “${l}” ออกจากแผนของช่วงนี้?\n(ยังไม่ได้บันทึกทำแล้ว จึงไม่กระทบเส้นทางหรือค่าน้ำมัน)`)) return
    const raw = plans.items.find((x) => x.id === `plan-${date}` && !x.deleted); if (!raw) return
    const rest = activityLines(raw.slotNotes?.[slot]).filter((x) => x !== l)
    const notes = { ...(raw.slotNotes ?? {}) }; if (rest.length) notes[slot] = rest.join('\n'); else delete notes[slot]
    plans.put([{ ...raw, slotNotes: notes, pinLines: (raw.pinLines ?? []).filter((k) => k !== `${slot}|${l}`), updated: 0 }])
  }
  const addNow = () => { const t = newLine.trim().replace(/\r?\n/g, ' '); if (!t || !onAdd) return; if (lines.includes(t)) { setErr('มีกิจกรรมนี้ในรายการแล้ว — ติ๊กที่รายการได้เลย'); return } setErr(''); onAdd(t); setNewLine(''); setForm(t) }
  const addBox = onAdd ? (
    <div className="row" style={{ gap: 6, marginTop: 8 }}>
      <input className="input grow" aria-label="กิจกรรมนอกแผน" value={newLine} onChange={(e) => setNewLine(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addNow() } }} placeholder="＋ กิจกรรมนอกแผน เช่น ไปรับของที่ชะอำ" />
      <button type="button" className="btn btn--gold" disabled={!newLine.trim() || busy} onClick={addNow}>＋ เพิ่ม + บันทึก</button>
    </div>) : null
  if (!lines.length) return <><p className="muted small" style={{ margin: 0 }}>ยังไม่มีกิจกรรมที่วางแผนไว้ในช่วงนี้ — วางแผนไว้ที่ขั้น “วางแผน” หรือเพิ่มนอกแผนด้านล่าง</p>{addBox}{err && <p className="error small" role="alert" style={{ margin: '4px 0 0' }}>{err}</p>}{form && <ActivityForm line={form} vehicles={vehicles} onClose={() => setForm(null)} onSave={(r) => saveForm(form, r)} />}</>
  /** บันทึกจากฟอร์ม: 1 กิจกรรม = 1 เช็คอิน (เวลาเช็คอินคือเวลาของรายการ เรียงเป็นเส้นทางตามเวลา) */
  const saveForm = (line: string, r: ActivityFormResult) => {
    setForm(null); setErr('')
    const ok = acts.put([{ id: activityId(date, slot, line), date, slot, text: line, by: me?.name ?? '', at: r.at, photos: r.photos, vehicle: r.vehicle, doers: r.doers, ...(r.place ? { place: r.place } : {}), ...(r.note ? { note: r.note } : {}), checkin: r.checkin, updated: 0 }])
    if (!ok) { r.photos.forEach((p) => void removeMemberPhotoFile(p)); setErr('บันทึกไม่ได้ (สิทธิ์ไม่พอ)') }
  }
  return (
    <>
      <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }} aria-label="กิจกรรม">
        {lines.map((l) => {
          const id = activityId(date, slot, l), rec = acts.list.find((x) => x.id === id)
          return (
            <li key={id} style={{ padding: '4px 0' }}>
              <label className="row" style={{ gap: 10, alignItems: 'center' }}>
                <input type="checkbox" style={{ width: 24, height: 24 }} disabled={busy || !!rec?.qp} checked={!!rec} onChange={(e) => { if (e.target.checked) { setErr(''); setForm(l) } else { (rec?.photos ?? []).forEach((p) => void removeMemberPhotoFile(p)); acts.remove(id) } }} />
                <span style={{ flex: 1 }}>{l}</span>
                {rec?.qp && <small className="muted">📌 จากปักหมุดด่วน</small>}
                {rec && <small className="muted">✓ ทำแล้ว {new Date(rec.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.{rec.by ? ` · ${rec.by}` : ''}</small>}
              </label>
              {rec && !rec.qp && !(rec.photos?.length || rec.checkin) && isAdmin && <div style={{ marginLeft: 34, marginTop: 4 }}><button type="button" className="mini" onClick={() => setFix(rec)}>✎ แก้ (แอดมิน) · เพิ่มรูป/พิกัด</button></div>}
              {rec && (rec.photos?.length || rec.checkin) && (
                <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginLeft: 34, marginTop: 4 }}>
                  {rec.photos?.map((p) => <MemberAvatar key={p} path={p} name="📷" size={64} />)}
                  {(rec.doers?.length || rec.vehicle || rec.place || rec.extraCars?.length || vehicles) && <small className="muted" style={{ flexBasis: '100%' }}>{rec.doers?.length ? `👥 ${rec.doers.join(', ')}` : ''}{vehicles ? ` · ${actVehicle(rec) === NO_CAR ? '🚫' : '🚗'} ${vehicleLabel(actVehicle(rec))}` : ''}{rec.extraCars?.map((c) => ` · 🚗+ ${vehicleLabel(c.vehicle)}${c.doers?.length ? ` (👥 ${c.doers.join(', ')})` : ''}`).join('')}{rec.place ? ` · 📌 ${rec.place}` : ''}{rec.note ? ` · 📝 ${rec.note}` : ''}</small>}
                  {rec.checkin && <a className="mini" href={mapsLink(rec.checkin)} target="_blank" rel="noreferrer">📍 เช็คอินแล้ว · เปิดแผนที่</a>}
                  {isAdmin && !rec.qp && <button type="button" className="mini" onClick={() => setFix(rec)}>✎ แก้ (แอดมิน)</button>}
                </div>)}
              {!rec && <div className="muted small" style={{ marginLeft: 34 }}>ติ๊กแล้วเปิดฟอร์มบันทึกกิจกรรม — ต้องเช็คอินตำแหน่งและถ่ายรูป{isAdmin && (slot === 'เช้า' || slot === 'บ่าย' || slot === 'ค่ำ') && <> · <button type="button" className="mini" style={{ color: '#c0392b' }} onClick={() => removeLine(l)}>🗑 ลบรายการนี้</button></>}</div>}
            </li>)
        })}
      </ul>
      {addBox}
      {busy && <p className="muted small" role="status" style={{ margin: '4px 0 0' }}>กำลังแนบรูป…</p>}
      {err && <p className="error small" role="alert" style={{ margin: '4px 0 0' }}>{err}</p>}
      {form && <ActivityForm line={form} vehicles={vehicles} onClose={() => setForm(null)} onSave={(r) => saveForm(form, r)} />}
      {fix && <FixSheet rec={fix} vehicles={vehicles} onClose={() => setFix(null)} onSave={(next) => { if (acts.put([next])) setFix(null) }} onDelete={() => { if (!window.confirm(`ลบการบันทึกกิจกรรม “${fix.text}” ?\n⚠️ มีผลกับรายงาน: จะหายจากรายงานเส้นทาง สถิติ และค่าน้ำมัน พร้อมลบรูปของรายการนี้\n(กิจกรรมยังอยู่ในแผน ติ๊กบันทึกใหม่ได้)`)) return; (fix.photos ?? []).forEach((p) => void removeMemberPhotoFile(p)); acts.remove(fix.id); setFix(null) }} />}
    </>
  )
}

/** ช่องติ๊ก “ทำแล้ว” ของกิจกรรม 1 บรรทัด (ใช้ใต้ช่องพิมพ์ในหน้าบันทึก): ติ๊ก = เปิดฟอร์มเช็คอิน+รูป · ติ๊กออก = ยกเลิกการบันทึก */
export function ActTick({ date, slot, line, ns = '', vehicles = false, onDone }: { date: string; slot: string; line: string; ns?: string; vehicles?: boolean; onDone?: (done: boolean) => void }) {
  const acts = useActivityLog(ns)
  const me = getMe()
  const [form, setForm] = useState(false)
  const [err, setErr] = useState('')
  const id = activityId(date, slot, line), rec = acts.list.find((x) => x.id === id)
  const save = (r: ActivityFormResult) => {
    setForm(false); setErr('')
    const ok = acts.put([{ id, date, slot, text: line, by: me?.name ?? '', at: r.at, photos: r.photos, vehicle: r.vehicle, doers: r.doers, ...(r.place ? { place: r.place } : {}), ...(r.note ? { note: r.note } : {}), checkin: r.checkin, updated: 0 }])
    if (!ok) { r.photos.forEach((p) => void removeMemberPhotoFile(p)); setErr('บันทึกไม่ได้ (สิทธิ์ไม่พอ)') } else onDone?.(true)
  }
  return (
    <div style={{ flexBasis: '100%', marginLeft: 28 }}>
      <label className="row" style={{ gap: 8, alignItems: 'center' }}>
        <input type="checkbox" style={{ width: 22, height: 22 }} disabled={!!rec?.qp} checked={!!rec} onChange={(e) => { if (e.target.checked) { setErr(''); setForm(true) } else { (rec?.photos ?? []).forEach((p) => void removeMemberPhotoFile(p)); acts.remove(id); onDone?.(false) } }} />
        <span className="small">{rec ? `✓ ทำแล้ว ${new Date(rec.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.${rec.by ? ` · ${rec.by}` : ''}` : 'ติ๊กเมื่อทำแล้ว (เช็คอิน + ถ่ายรูป)'}</span>
        {rec?.checkin && <a className="mini" href={mapsLink(rec.checkin)} target="_blank" rel="noreferrer">📍 แผนที่</a>}
      </label>
      {rec?.photos?.length ? <div className="row" style={{ gap: 6, marginTop: 4 }}>{rec.photos.map((p) => <MemberAvatar key={p} path={p} name="📷" size={48} />)}</div> : null}
      {err && <p className="error small" role="alert" style={{ margin: '2px 0 0' }}>{err}</p>}
      {form && <ActivityForm line={line} vehicles={vehicles} onClose={() => setForm(false)} onSave={save} />}
    </div>
  )
}

/** แอดมินแก้กิจกรรมที่ทำแล้ว: รูป · พิกัดเช็คอิน (มีผลกับเส้นทาง/ระยะ/ค่าน้ำมันในรายงานเส้นทาง) · รถที่ใช้ (แท็บทดลอง) */
function FixSheet({ rec, vehicles, onClose, onSave, onDelete }: { rec: ActivityLog; vehicles: boolean; onClose: () => void; onSave: (a: ActivityLog) => void; onDelete: () => void }) {
  const [photos, setPhotos] = useState<string[]>(rec.photos ?? [])
  const [coord, setCoord] = useState(rec.checkin ? formatCoord(rec.checkin) : '')
  const [time, setTime] = useState(() => new Date(rec.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))
  const [vehicle, setVehicle] = useState(actVehicle(rec))
  const [doers, setDoers] = useState<string[]>(rec.doers ?? [])
  const [place, setPlace] = useState(rec.place ?? '')
  const members = useChurchMembers()
  const people = usePeople(useMemo(() => members.items.filter((m) => !m.deleted && isLive(m)), [members.items]))
  const [cam, setCam] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const added = useState<string[]>([])[0]
  const addShot = async (shot: Shot) => {
    setCam(false); setBusy(true); setErr('')
    try {
      const p = await uploadVisitPhoto(new File([shot.blob], `act-${shot.at}.jpg`, { type: 'image/jpeg' }))
      added.push(p); setPhotos((xs) => [...xs, p].slice(0, 2))
      if (!coord.trim()) setCoord(formatCoord({ lat: Math.round(shot.lat * 1e6) / 1e6, lng: Math.round(shot.lng * 1e6) / 1e6 }))
    } catch { setErr('แนบรูปไม่สำเร็จ ลองใหม่อีกครั้ง') }
    setBusy(false)
  }
  /** แอดมิน: เลือกรูปจากอัลบั้มในเครื่องได้ (ไม่ต้องถ่ายใหม่) */
  const pickFile = async (f: File | undefined) => {
    if (!f || photos.length >= 2) return
    setBusy(true); setErr('')
    try { const p = await uploadVisitPhoto(f); added.push(p); setPhotos((xs) => [...xs, p].slice(0, 2)) } catch { setErr('แนบรูปไม่สำเร็จ ลองใหม่อีกครั้ง') }
    setBusy(false)
  }
  const here = () => {
    if (!navigator.geolocation) return setErr('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true); setErr('')
    navigator.geolocation.getCurrentPosition((p) => { setBusy(false); setCoord(formatCoord({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 })) }, () => { setBusy(false); setErr('หาตำแหน่งไม่ได้ — เปิด GPS แล้วลองใหม่') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const save = () => {
    const c = coord.trim() ? parseCoords(coord) : null
    if (coord.trim() && !c) return setErr('อ่านพิกัดไม่ได้ (เช่น 12.5684, 99.9577)')
    const tm = time.trim().match(/^(\d{1,2})[:.](\d{2})$/)
    if (!tm || +tm[1] > 23 || +tm[2] > 59) return setErr('เวลาไม่ถูกต้อง — พิมพ์เช่น 09:30')
    const at = new Date(`${rec.date}T${tm[1].padStart(2, '0')}:${tm[2]}:00`).getTime()
    ;(rec.photos ?? []).filter((p) => !photos.includes(p)).forEach((p) => void removeMemberPhotoFile(p))
    added.filter((p) => !photos.includes(p)).forEach((p) => void removeMemberPhotoFile(p))
    const { checkin: _c, photos: _p, vehicle: _v, doers: _d, place: _pl, ...rest } = rec
    void _c; void _p; void _v; void _d; void _pl
    onSave({ ...rest, at, ...(photos.length ? { photos } : {}), ...(c ? { checkin: { lat: c.lat, lng: c.lng } } : {}), ...(vehicle ? { vehicle } : {}), ...(doers.length ? { doers } : {}), ...(place.trim() ? { place: place.trim() } : {}) })
  }
  return (
    <Sheet title="✎ แก้กิจกรรม (แอดมิน)" onClose={onClose}>
      <p style={{ margin: 0 }}><b>{rec.text}</b></p>
      <div className="field"><label>📸 รูป (สูงสุด 2 รูป)</label>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {photos.map((p) => <span key={p} style={{ position: 'relative', display: 'inline-block' }}><MemberAvatar path={p} name="📷" size={84} /><button type="button" className="mini" aria-label="ลบรูป" style={{ position: 'absolute', top: -6, right: -6 }} onClick={() => setPhotos((xs) => xs.filter((x) => x !== p))}>✕</button></span>)}
          {photos.length < 2 && <button type="button" className="btn" disabled={busy} onClick={() => setCam(true)}>📸 ถ่ายรูป</button>}
          {photos.length < 2 && <label className="btn" style={{ cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>🖼️ เลือกจากอัลบั้ม<input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickFile(f) }} /></label>}
        </div></div>
      <div className="field"><label htmlFor="fx-t">🕒 เวลาที่ทำ (ชั่วโมง:นาที เช่น 09:30) — ใช้จัดลำดับในเส้นทางและรายงาน</label>
        <input id="fx-t" className="input" inputMode="numeric" value={time} onChange={(e) => setTime(e.target.value)} placeholder="09:30" /></div>
      <div className="field"><label htmlFor="fx-c">📍 พิกัดเช็คอิน (แก้แล้วเส้นทางและค่าน้ำมันคำนวณใหม่ตามพิกัดนี้)</label>
        <input id="fx-c" className="input" inputMode="decimal" value={coord} onChange={(e) => setCoord(e.target.value)} placeholder="เช่น 12.5684, 99.9577" />
        <div className="row" style={{ gap: 6, marginTop: 4 }}><button type="button" className="mini" disabled={busy} onClick={here}>📍 ใช้ตำแหน่งปัจจุบัน</button>{parseCoords(coord) && <a className="mini" href={mapsLink(parseCoords(coord)!)} target="_blank" rel="noreferrer">เปิดแผนที่</a>}</div></div>
      <div className="field"><label htmlFor="fx-by">👥 ผู้ไปทำกิจกรรม (เลือกได้หลายคน · ค้นจากทะเบียน)</label>
        <VisitorPick id="fx-by" title="ผู้ไปทำกิจกรรม" value={doers} onChange={setDoers} empty="— เลือกผู้ไปทำกิจกรรม —" />
        {doers.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{doers.map((n) => { const m = people.byName.get(n); return <span key={n} className="row" style={{ gap: 4, alignItems: 'center', border: '1.5px solid #d6dbe8', borderRadius: 999, padding: '2px 10px 2px 3px' }}><MemberAvatar path={m?.photoPath} name={n} size={28} member={m} /><b className="small">{n}</b></span> })}</div>}</div>
      <div className="field"><label htmlFor="fx-pl">📌 ไปทำที่ไหน (ชื่อสถานที่)</label><input id="fx-pl" className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="เช่น ตลาดนัดหัวหิน" /></div>
      {vehicles && <div className="field"><label>🚗 รถที่ใช้ไปทำกิจกรรมนี้</label>
        <VehicleGrid value={vehicle} onChange={setVehicle} /></div>}
      {busy && <p className="muted small" role="status" style={{ margin: 0 }}>กำลังทำงาน…</p>}
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" disabled={busy} onClick={save}>✓ บันทึกการแก้ไข</button>
      <button type="button" className="btn btn--danger btn--block" disabled={busy} aria-label={`ลบการบันทึกกิจกรรม ${rec.text}`} onClick={onDelete}>🗑 ลบการบันทึกกิจกรรมนี้ (กรณีบันทึกผิดพลาด)</button>
      {cam && <VisitCamera who={rec.text} onShot={(s) => void addShot(s)} onClose={() => setCam(false)} />}
    </Sheet>
  )
}
