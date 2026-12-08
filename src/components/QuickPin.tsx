import { useState } from 'react'
import VisitorPick from './VisitorPick'
import { LIGHT } from '../lib/lightBox'
import { useSettings, useTripLogs, useVisitPlans } from '../lib/data'
import { SLOTS } from '../lib/visitPlan'
import { getMe } from '../lib/access'
import { fetchRoad } from '../lib/road'
import { distanceM, mapsLink, type Coord } from '../lib/geo'
import { todayISO } from '../lib/money'
import { VEHICLES, fuelBaht, inkOf, vehicleOf, vehicleOwner, vehicleRate } from '../lib/vehicles'
import type { TripLog } from '../lib/types'

const KEY = 'acct.qp.vehicle'
const tm = (at: number) => new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
type Pt = { lat: number; lng: number; name: string; at: number; by?: string }
/** ไอคอนประเภทการไป — แตะแล้วปักหมุดทันที (ไม่ใช่ทุกครั้งที่ออกไปคือการเยี่ยม) */
const KINDS: [string, string][] = [['🏠', 'เยี่ยม'], ['🎈', 'กิจกรรม'], ['✝️', 'พันธกิจ'], ['🤝', 'ประชุม'], ['🛒', 'ธุระ/รับของ'], ['🚗', 'อื่น ๆ']]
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
  const st = useSettings()
  const base = typeof st.settings.fuelPerKm === 'number' ? st.settings.fuelPerKm : 3.5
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
  const done = mine.filter((x) => x !== open)
  const plan = useVisitPlans('').of(today)
  const slotRank = (x: { slot?: string }) => SLOTS.findIndex((q) => q.k === x.slot)
  const planNames = [...plan.items].sort((a, b) => a.g - b.g || slotRank(a) - slotRank(b)).map((x) => x.name).filter(Boolean)
  const planPlaces = [...new Set(Object.values(plan.places ?? {}).flat().map((x) => String(x).trim()).filter(Boolean))]
  const rate = vehicleRate(st.settings.vehicleFuel, vehicle, base)
  const points = (t: TripLog): Pt[] => (t.dest ? [{ lat: t.dest.lat, lng: t.dest.lng, name: t.place || t.title, at: t.destAt ?? t.at, by: t.by }, ...(t.stops ?? [])] : [])
  const pinned = new Set(mine.flatMap((t) => points(t).map((x) => x.name)))

  const save = async (t: TripLog, pts: Pt[]) => {
    const km = Math.round((await roundKm(church, pts.map((p) => ({ lat: p.lat, lng: p.lng })))) * 10) / 10 + (t.extraKm ?? 0)
    const [first, ...rest] = pts
    const rec: TripLog = { ...t, ...(first ? { dest: { lat: first.lat, lng: first.lng }, destAt: first.at, place: first.name, title: t.title } : {}), stops: rest, km: Math.round(km * 10) / 10, updated: 0 }
    return tl.put([rec])
  }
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
          const ok = await save(open, [...pts, { ...c, name: label || pts[0]?.name || `จุดที่ ${pts.length + 1}`, at, ...(me?.name ? { by: me.name } : {}) }])
          setMsg(ok ? `✓ ปักหมุดจุดที่ ${pts.length + 1} แล้ว` : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
        }
        setName('')
      } finally { setBusy(false) }
    }, () => { setBusy(false); setMsg('หาตำแหน่งไม่ได้ — เปิด GPS/อนุญาตตำแหน่งแล้วกดอีกครั้ง') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const rename = async (t: TripLog, i: number, v: string) => {
    const pts = points(t)
    if (!pts[i] || pts[i].name === v) return
    setBusy(true); await save(t, pts.map((x, j) => (j === i ? { ...x, name: v.trim() || x.name } : x))); setBusy(false)
  }
  const undo = async () => {
    if (!open) return
    const pts = points(open)
    setBusy(true)
    if (pts.length <= 1) tl.remove(open.id); else await save(open, pts.slice(0, -1))
    setBusy(false); setMsg('ลบจุดล่าสุดแล้ว')
  }
  const finish = () => { if (open) { tl.put([{ ...open, closed: true, updated: 0 }]); setMsg('✓ จบรอบแล้ว — ปักหมุดครั้งต่อไปจะเริ่มรอบใหม่') } }
  const money = (t: TripLog) => fuelBaht(t.km * 1000, rate)
  const Round = ({ t, live }: { t: TripLog; live: boolean }) => {
    const pts = points(t)
    return (
      <div style={{ ...LIGHT, background: '#fff', border: `2px solid ${live ? '#14264a' : '#d6dbe8'}`, borderRadius: 12, padding: 10, marginTop: 8 }}>
        <b>{live ? '📍 รอบที่กำลังเดินทาง' : '✓ รอบที่จบแล้ว'} · ปักแล้ว {pts.length} จุด</b>{t.riders?.length ? <div className="small">👥 {t.riders.join(', ')}</div> : null}
        {pts.map((x, i) => (
          <div key={x.at} className="row" style={{ gap: 6, alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #eee' }}>
            <b style={{ flex: 'none' }}>จุดที่ {i + 1}</b>
            <input className="input grow" aria-label={`ชื่อกิจกรรมจุดที่ ${i + 1}`} defaultValue={x.name} onBlur={(e) => void rename(t, i, e.target.value)} style={{ minWidth: 0 }} />
            <a href={mapsLink(x)} target="_blank" rel="noreferrer" className="small" style={{ flex: 'none', textAlign: 'right' }}>{tm(x.at)} 🗺{x.by ? <><br /><span className="muted">✍️ {x.by}</span></> : null}</a>
          </div>))}
        <div className="row" style={{ gap: 6, padding: '4px 0' }}><b>🏁 กลับคริสตจักร</b></div>
        <div className="small" role="status">ระยะรวมไป-กลับ <b>{t.km.toFixed(1)} กม.</b> · ⛽ ค่าน้ำมันประมาณ <b>{money(t).toLocaleString('th-TH')} บาท</b> ({rate} บ./กม. · {vehicleOf(t.vehicle)?.name})</div>
      </div>
    )
  }
  // ⛽ สรุปค่าน้ำมันของวันนี้ทุกรอบ แยกตามรถ — ใครต้องได้รับเงินคืน (ชุดเดียวกับรายงานค่าน้ำมัน)
  const todayTrips = tl.list.filter((x) => x.date === today && x.km > 0)
  const sumBy = new Map<string, { km: number; baht: number }>()
  for (const t of todayTrips) { const r = sumBy.get(t.vehicle) ?? { km: 0, baht: 0 }; r.km += t.km; r.baht += fuelBaht(t.km * 1000, vehicleRate(st.settings.vehicleFuel, t.vehicle, base)); sumBy.set(t.vehicle, r) }
  const personalOf = (id: string) => vehicleOwner(st.settings.vehicleOwner, id).kind !== 'church'
  const ownerOf = (id: string) => vehicleOwner(st.settings.vehicleOwner, id).name?.trim() || vehicleOf(id)?.name || id
  const baht = (n: number) => `${n.toLocaleString('th-TH')} บาท`
  const todaySummary = sumBy.size > 0 ? (
    <div style={{ ...LIGHT, background: '#eef6ff', border: '2px solid #9ec5f5', borderRadius: 12, padding: 10, marginTop: 8 }} role="status" aria-label="สรุปค่าน้ำมันวันนี้">
      <b>⛽ สรุปวันนี้ · {todayTrips.length} รอบ</b>
      {[...sumBy.entries()].map(([id, r]) => (
        <div key={id} className="row row--between" style={{ gap: 6, padding: '3px 0' }}>
          <span>{vehicleOf(id)?.name ?? 'ไม่ระบุรถ'} · {r.km.toFixed(1)} กม.<small className="muted"> · {personalOf(id) ? `👤 จ่ายคืน ${ownerOf(id)}` : '🏛 คริสตจักรจ่ายเอง'}</small></span>
          <b>{baht(r.baht)}</b>
        </div>))}
      <div className="row row--between" style={{ borderTop: '1px solid #9ec5f5', paddingTop: 4, marginTop: 2 }}>
        <span>รวมค่าน้ำมัน · ต้องจ่ายคืนเจ้าของรถ <b style={{ color: '#c2185b' }}>{baht([...sumBy.entries()].filter(([id]) => personalOf(id)).reduce((a, [, r]) => a + r.baht, 0))}</b></span>
        <b>{baht([...sumBy.values()].reduce((a, r) => a + r.baht, 0))}</b>
      </div>
    </div>) : null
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
      <div className="field"><label>🧭 ไปทำอะไร — แตะไอคอนเพื่อปักหมุดทันที (พิมพ์ชื่อด้านล่างก่อนก็ได้)</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {KINDS.map(([ico, label]) => (
            <button key={label} type="button" className="btn" disabled={busy || !vehicle} onClick={() => pin(name.trim() ? `${label} · ${name.trim()}` : label)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '8px 2px' }}>
              <span style={{ fontSize: 24 }} aria-hidden="true">{ico}</span><span style={{ fontSize: 12.5, fontWeight: 700 }}>{label}</span>
            </button>))}
        </div>
        {!vehicle && <span className="small muted">เลือกรถก่อน แล้วแตะไอคอนได้เลย</span>}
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
      {todaySummary}
      {open && <>
        <Round t={open} live />
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button type="button" className="btn grow" disabled={busy} onClick={() => void undo()}>↩️ ลบจุดล่าสุด</button>
          <button type="button" className="btn btn--gold grow" disabled={busy} onClick={finish}>🏁 กลับแล้ว · จบรอบ</button>
        </div></>}
      {done.map((t) => <Round key={t.id} t={t} live={false} />)}
      <p className="muted small">รอบเดียวกัน: คริสตจักร → จุดที่ 1 → 2 → … → กลับ · ค่าน้ำมันและระยะรวมไปขึ้นในรายงานค่าน้ำมันของรถคันนั้นเหมือนทริปปกติ</p>
    </section>
  )
}
