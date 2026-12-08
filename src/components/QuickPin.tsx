import { useState } from 'react'
import VisitorPick from './VisitorPick'
import { LIGHT } from '../lib/lightBox'
import { useLiveActs, useSettings, useTripLogs, useVisitPlans, useVisits } from '../lib/data'
import { numberRounds } from '../lib/dayStops'
import { SLOTS } from '../lib/visitPlan'
import { getMe } from '../lib/access'
import { fetchRoad } from '../lib/road'
import { distanceM, mapsLink, type Coord } from '../lib/geo'
import { addDays, fmtDate, todayISO } from '../lib/money'
import { NO_CAR, VEHICLES, actVehicle, inkOf, vehicleOf } from '../lib/vehicles'
import type { TripLog } from '../lib/types'

const KEY = 'acct.qp.vehicle'
const tm = (at: number) => new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
export type Pt = { lat: number; lng: number; name: string; at: number; by?: string }
/** จุดทั้งหมดของรอบ (จุด 1 = dest ตามด้วย stops) */
export const tripPoints = (t: TripLog): Pt[] => (t.dest ? [{ lat: t.dest.lat, lng: t.dest.lng, name: t.place || t.title, at: t.destAt ?? t.at, by: t.by }, ...(t.stops ?? [])] : [])
/** ปักซ้ำที่เดิม: ระยะที่ถือว่า “จุดเดิม” (เมตร) · ใครปักก็ตาม รอบเดียวกันใช้จุดเดิมได้ครั้งเดียว */
export const SAME_SPOT_M = 50
export const nearPoint = (pts: Pt[], c: Coord): Pt | undefined => pts.find((p) => distanceM({ lat: p.lat, lng: p.lng }, c) <= SAME_SPOT_M)
/** สร้างรอบใหม่จากรายการจุด: จุดแรก = dest · ที่เหลือ = stops · คำนวณระยะ (คริสตจักร → จุด … → กลับ) ใหม่ */
export async function rebuildTrip(t: TripLog, pts: Pt[], church: Coord | null): Promise<TripLog> {
  const km = Math.round((await roundKm(church, pts.map((p) => ({ lat: p.lat, lng: p.lng })))) * 10) / 10 + (t.extraKm ?? 0)
  const [first, ...rest] = pts
  return { ...t, ...(first ? { dest: { lat: first.lat, lng: first.lng }, destAt: first.at, place: first.name, title: t.title } : {}), stops: rest, km: Math.round(km * 10) / 10, updated: 0 }
}
/** ไอคอนประเภทการไป — แตะแล้วปักหมุดทันที (ไม่ใช่ทุกครั้งที่ออกไปคือการเยี่ยม) */
const KINDS: [string, string, string][] = [['🏠', 'เยี่ยม', 'เยี่ยม'], ['🎈', 'กิจกรรม', 'กิจกรรม'], ['✝️', 'พันธกิจ', 'พันธกิจ'], ['🤝', 'ประชุม', 'ประชุม'], ['🛒', 'ธุระ/รับของ', 'ธุระ'], ['🚗', 'อื่น ๆ', 'อื่น ๆ']]
const GAP_MS = 3 * 3600_000 // เงียบเกิน 3 ชม. = จบรอบอัตโนมัติ (เท่ากับที่รายงานเส้นทางแยกรอบ)

/** ระยะรอบ (กม.) คริสตจักร → จุด 1 → จุด 2 … → กลับ ตามถนนจริง (เส้นตรงถ้าคำนวณไม่ได้) */
export async function roundKm(church: Coord | null, pts: Coord[]): Promise<number> {
  const c = church ? [church, ...pts, church] : pts
  let m = 0
  for (let i = 1; i < c.length; i++) { const r = await fetchRoad(c[i - 1], c[i]); m += r ? r.m : distanceM(c[i - 1], c[i]) }
  return m / 1000
}

/**
 * ปักหมุดด่วน (เฉพาะแอดมิน): เลือกรถ → ถึงจุดไหนกดปักหมุดทันที · ปักได้หลายจุดในรอบเดียว
 * กลับแล้วกด “จบรอบ” · ระยะ (คริสตจักร → จุด 1 → 2 … → กลับ) และค่าน้ำมันคำนวณจากข้อมูลชุดเดียวกับรายงานค่าน้ำมัน
 */
export default function QuickPin() {
  const tl = useTripLogs('')
  const acts = useLiveActs('')
  const visits = useVisits(true, '')
  const st = useSettings()
  const church: Coord | null = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const [vehicle, setVehicleS] = useState(() => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } })
  const setVehicle = (v: string) => { setVehicleS(v); try { localStorage.setItem(KEY, v) } catch { /* ignore */ } }
  const [name, setName] = useState('')
  const me = getMe()
  const [riders, setRiders] = useState<string[]>(() => { try { const r = localStorage.getItem('acct.qp.riders'); return r ? JSON.parse(r) : me?.name ? [me.name] : [] } catch { return me?.name ? [me.name] : [] } })
  const setRidersS = (v: string[]) => { setRiders(v); try { localStorage.setItem('acct.qp.riders', JSON.stringify(v)) } catch { /* ignore */ } }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const today = todayISO()
  const mine = tl.list.filter((x) => x.qp && x.date === today && x.vehicle === vehicle)
  const lastAt = (t: TripLog) => Math.max(t.destAt ?? t.at, ...(t.stops ?? []).map((q) => q.at))
  const stale = (t: TripLog) => Date.now() - lastAt(t) > GAP_MS // ไม่ปักเพิ่มเกิน 3 ชม. = จบรอบเอง
  const open = [...mine].reverse().find((x) => !x.closed && !stale(x))
  const plan = useVisitPlans('').of(today)
  const slotRank = (x: { slot?: string }) => SLOTS.findIndex((q) => q.k === x.slot)
  const planNames = [...plan.items].sort((a, b) => a.g - b.g || slotRank(a) - slotRank(b)).map((x) => x.name).filter(Boolean)
  const planPlaces = [...new Set(Object.values(plan.places ?? {}).flat().map((x) => String(x).trim()).filter(Boolean))]
  const points = tripPoints
  const pinned = new Set(mine.flatMap((t) => points(t).map((x) => x.name)))

  const save = async (t: TripLog, pts: Pt[]) => tl.put([await rebuildTrip(t, pts, church)])
  const pin = (given?: string) => {
    if (!vehicle) return setMsg('เลือกรถก่อน')
    if (!navigator.geolocation) return setMsg('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true); setMsg('')
    navigator.geolocation.getCurrentPosition(async (p) => {
      const at = Date.now()
      const c = { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }
      const label = (given ?? name).trim()
      try {
        if (!open) {
          const t: TripLog = { id: `trip-qp-${at.toString(36)}-${Math.random().toString(36).slice(2, 5)}`, date: today, vehicle, title: label || 'ปักหมุดด่วน', km: 0, roundTrip: true, qp: true, ...(riders.length ? { riders } : {}), by: me?.name ?? '', at, updated: 0 }
          const ok = await save(t, [{ ...c, name: label || 'จุดที่ 1', at, ...(me?.name ? { by: me.name } : {}) }])
          setMsg(ok ? '✓ ปักหมุดจุดที่ 1 แล้ว' : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
        } else {
          const pts = points(open)
          const dup = nearPoint(pts, c)
          if (dup) { setMsg(`📍 จุดนี้ปักไว้แล้ว (“${dup.name}”${dup.by ? ` โดย ${dup.by}` : ''}) — ไม่ปักซ้ำ · ถ้าต้องการเปลี่ยนชื่อจุด แก้ได้ที่หน้า 6. เส้นทางรถ`); return }
          const ok = await save(open, [...pts, { ...c, name: label || pts[0]?.name || `จุดที่ ${pts.length + 1}`, at, ...(me?.name ? { by: me.name } : {}) }])
          setMsg(ok ? `✓ ปักหมุดจุดที่ ${pts.length + 1} แล้ว` : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
        }
        setName('')
      } finally { setBusy(false) }
    }, () => { setBusy(false); setMsg('หาตำแหน่งไม่ได้ — เปิด GPS/อนุญาตตำแหน่งแล้วกดอีกครั้ง') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  // ลบจุดที่ปักผิด (ลบจุดเดียวของรอบ = ลบทั้งรอบ)
  const delPoint = async (t: TripLog, i: number) => {
    const pts = points(t)
    if (!window.confirm(`ลบจุดที่ ${i + 1} “${pts[i]?.name ?? ''}” ที่ปักไว้?`)) return
    setBusy(true)
    const rest = pts.filter((_, j) => j !== i)
    if (rest.length === 0) tl.remove(t.id); else await save(t, rest)
    setBusy(false)
  }
  // เลื่อนดูแต่ละวัน: แถบเล็กยาว 1 แถบต่อ 1 จุดที่ปัก (จุดที่ 1, 2, … ของแต่ละรอบ)
  const [day, setDay] = useState(today)
  // รายการของวัน: ใช้กฎเดียวกับรายงานเส้นทางรถ (ทุกจุดที่ใช้รถ แยกตามรถ → แยกรอบเมื่อห่าง > 3 ชม. → เลขจุดที่ 1, 2, 3 ตามเวลา) เลขจึงตรงกันทุกหน้า
  type Ref = { pin?: { t: TripLog; i: number }; label: string; icon: string; at: number; c: Coord; vehicle: string }
  const dayStops: { at: number; vehicle: string; ref: Ref }[] = []
  for (const t of tl.list) if (t.date === day && t.dest) points(t).forEach((x, i) => dayStops.push({ at: x.at, vehicle: t.vehicle, ref: { pin: t.qp ? { t, i } : undefined, label: x.name, icon: t.qp ? '📍' : '🚗', at: x.at, c: x, vehicle: t.vehicle } }))
  for (const a of acts.list) if (a.date === day && a.checkin && actVehicle(a) !== NO_CAR) dayStops.push({ at: a.at, vehicle: a.vehicle ?? '', ref: { label: `${a.text}${a.place ? ` · ${a.place}` : ''}`, icon: '📋', at: a.at, c: a.checkin, vehicle: a.vehicle ?? '' } })
  const visitAt = new Map<number, { names: string[]; vehicle: string; c: Coord }>()
  for (const v of visits.list) if (v.date === day && v.checkin && v.vehicle !== NO_CAR) { const g = visitAt.get(v.checkin.at) ?? { names: [], vehicle: v.vehicle ?? '', c: v.checkin }; g.names.push(v.memberName.replace(/^place:/, '')); visitAt.set(v.checkin.at, g) }
  for (const [at, g] of visitAt) dayStops.push({ at, vehicle: g.vehicle, ref: { label: g.names.join(', '), icon: '🏠', at, c: g.c, vehicle: g.vehicle } })
  const rounds = numberRounds(dayStops, GAP_MS)
  const noCar = acts.list.filter((a) => a.date === day && a.checkin && actVehicle(a) === NO_CAR).sort((p, q) => p.at - q.at) // ไม่ใช้รถ: ไม่อยู่ในเส้นทาง ไม่มีเลขจุด
  const dayLabel = day === today ? 'วันนี้' : fmtDate(day)
  return (
    <section aria-label="ปักหมุดด่วน">
      <div role="note" style={{ ...LIGHT, background: '#fff3cd', border: '1.5px dashed #e0b100', borderRadius: 12, padding: '6px 10px', marginBottom: 8, fontSize: '0.9rem' }}>
        📌 ถึงจุดไหนก็เลือกรถแล้วกดปักหมุดได้ทันที · เห็นตามสิทธิ์ของแต่ละคน (ปักหมุดได้เฉพาะผู้มีสิทธิ์บันทึกงานอภิบาล)
      </div>
      {!church && <p className="empty" role="alert">ยังไม่ได้ตั้งพิกัดคริสตจักร — ระยะจะนับเฉพาะระหว่างจุดที่ปัก (ตั้งพิกัดคริสตจักรได้ในหน้ารายงานเส้นทาง)</p>}
      <div className="field"><label>🚗 รถที่ใช้</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }} role="radiogroup" aria-label="รถ">
          {VEHICLES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={vehicle === c.id} onClick={() => setVehicle(c.id)} style={{ ...LIGHT, background: '#fff', padding: 3, borderRadius: 10, border: `3px solid ${vehicle === c.id ? inkOf(c.color) : '#d6dbe8'}`, font: 'inherit', textAlign: 'center' }}>
              <img src={c.img} alt={c.name} style={{ width: '100%', height: 44, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
              <div style={{ fontSize: 10.5, fontWeight: 700 }}>{c.name.replace('รถ', '')}{vehicle === c.id ? ' ✓' : ''}</div>
            </button>))}
        </div></div>
      {me?.name && <p className="small" style={{ margin: '0 0 6px' }}>✍️ ผู้บันทึก: <b>{me.name}</b> <span className="muted">(ระบบใส่ให้เองตามผู้ล็อกอิน)</span></p>}
      <div role="group" aria-label="ไปทำอะไร — แตะไอคอนเพื่อปักหมุดทันที" style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0' }}>
        {KINDS.map(([ico, label, short]) => (
          <button key={label} type="button" className="btn" title={label} aria-label={`ปักหมุด: ${label}`} disabled={busy || !vehicle} onClick={() => pin(name.trim() ? `${label} · ${name.trim()}` : label)} style={{ flex: 1, minWidth: 0, padding: '3px 0 2px', borderRadius: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}>
            <span aria-hidden="true" style={{ fontSize: 20 }}>{ico}</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{short}</span>
          </button>))}
      </div>
      {(planNames.length > 0 || planPlaces.length > 0) && (
        <div className="field"><label>📅 นัดของวันนี้ — แตะชื่อเพื่อปักหมุดทันที</label>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {planNames.map((n) => <button key={`n-${n}`} type="button" className="btn" disabled={busy || !vehicle} style={{ opacity: pinned.has(n) ? 0.55 : 1 }} onClick={() => pin(n)}>{pinned.has(n) ? '✓ ' : '📍 '}{n}</button>)}
            {planPlaces.map((n) => <button key={`p-${n}`} type="button" className="btn" disabled={busy || !vehicle} style={{ opacity: pinned.has(n) ? 0.55 : 1 }} onClick={() => pin(n)}>{pinned.has(n) ? '✓ ' : '📌 '}{n}</button>)}
          </div>
          {!vehicle && <span className="small muted">เลือกรถก่อน แล้วแตะชื่อได้เลย</span>}
        </div>)}
      <VisitorPick id="qp-who" title="ผู้เดินทางในรอบนี้" value={open?.riders ?? riders} onChange={(v) => { setRidersS(v); if (open) tl.put([{ ...open, riders: v, updated: 0 }]) }} empty="— เลือกผู้เดินทาง —" />
      <div className="field"><label htmlFor="qp-n">ชื่อกิจกรรมของจุดนี้{open ? ' (ไม่พิมพ์ = ใช้ชื่อจุดที่ 1)' : ''}</label>
        <input id="qp-n" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={open ? 'ไม่พิมพ์ก็ได้' : 'เช่น เยี่ยมครอบครัว… · ประชุมที่…'} /></div>
      <button type="button" className="btn btn--gold btn--block" disabled={busy} onClick={() => pin()} style={{ fontSize: '1.15rem', padding: '14px 0' }}>{busy ? 'กำลังหาตำแหน่ง/คำนวณ…' : open ? `📍 ปักหมุดจุดที่ ${points(open).length + 1}` : '📍 ปักหมุดจุดที่ 1 (เริ่มรอบ)'}</button>
      {msg && <p className="small" role="status" style={{ margin: '6px 0 0' }}>{msg}</p>}
      <div className="row row--between no-print" style={{ marginTop: 12, alignItems: 'center' }}>
        <button type="button" className="mini" aria-label="วันก่อนหน้า" onClick={() => setDay(addDays(day, -1))}>‹</button>
        <b>{dayLabel}{day === today ? ` · ${fmtDate(day)}` : ''}</b>
        <button type="button" className="mini" aria-label="วันถัดไป" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>›</button>
      </div>
      {rounds.length === 0 && noCar.length === 0 ? <p className="muted small" style={{ textAlign: 'center' }}>ยังไม่มีจุดที่ปักในวันนี้</p> : null}
      {rounds.map((r) => (
        <div key={`${r.n}-${r.vehicle}`}>
          {rounds.length > 1 && <p className="small muted" style={{ margin: '8px 0 0' }}><b>รอบที่ {r.n}</b> · {vehicleOf(r.vehicle)?.name ?? 'ไม่ระบุรถ'}</p>}
          {r.stops.map(({ ref: x, no }) => (
            <div key={`${x.vehicle}-${x.at}`} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 10px', marginTop: 5, background: '#fff', ...LIGHT, borderRadius: 999, border: x.pin ? '1.5px solid #d6dbe8' : '1.5px dashed #b9c2d6', borderLeft: `8px solid ${vehicleOf(x.vehicle) ? inkOf(vehicleOf(x.vehicle)!.color) : '#999'}` }}>
              <b style={{ flex: 'none' }}>จุดที่ {no}</b>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.pin ? '' : `${x.icon} `}{x.label}</span>
              <a href={mapsLink(x.c)} target="_blank" rel="noreferrer" className="small" style={{ flex: 'none' }}>{tm(x.at)}</a>
              {x.pin && day === today && <button type="button" className="mini" aria-label={`ลบจุดที่ ${no}`} disabled={busy} onClick={() => void delPoint(x.pin!.t, x.pin!.i)}>✕</button>}
            </div>))}
        </div>))}
      {noCar.length > 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>ไม่ใช้รถ (ไม่นับในเส้นทาง)</p>}
      {noCar.map((a) => (
        <div key={a.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 10px', marginTop: 5, background: '#fff', ...LIGHT, borderRadius: 999, border: '1.5px dashed #b9c2d6', borderLeft: '8px solid #999' }}>
          <b style={{ flex: 'none' }}>📋</b>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.text}</span>
          <a href={mapsLink(a.checkin!)} target="_blank" rel="noreferrer" className="small" style={{ flex: 'none' }}>{tm(a.at)}</a>
        </div>))}
    </section>
  )
}
