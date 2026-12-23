import { loadWeekAnchor, saveWeekAnchor } from '../lib/weekAnchor'
import { lazy, Suspense, useMemo, useState } from 'react'
import { LIGHT } from '../lib/lightBox'
import { Link, useSearchParams } from 'react-router-dom'
import Sheet from './Sheet'
import MemberAvatar from './MemberAvatar'
import { useChurchMembers, useSettings, useVisits } from '../lib/data'
import { useRole } from '../lib/members'
import { canRole, canWork, isWorkStaffOnly } from '../lib/access'
import { applyBackup, buildBackup, parseBackup } from '../lib/coordBackup'
import { fetchRoad, useRoadLegs } from '../lib/road'
import { buildTrips, fuelCharges, fuelExpenses } from '../lib/fuelCharges'
import { distanceM, formatCoord, hasCoord, mapsLink, parseCoords, type Coord } from '../lib/geo'
import type { TripLog } from '../lib/types'
import { addDays, be, fmtDate, isISO, monthName, todayISO } from '../lib/money'
import VisitTimetableLab from './VisitTimetableLab'
import VisitStatsLab from './VisitStatsLab'
import PointEditor, { usePointDelete, type AddReq, type PtRef } from './PointEditor'
import QuickPin from './QuickPin'
import { brokenBetween, rebuildTrip, roundBreaks, tripPoints } from '../lib/pinOps'
import VehicleCards from './VehicleCards'
import { VisitNs } from '../lib/labNs'
import { useActivityLog, useLiveActs, useTripLogs, useVisitPlans } from '../lib/data'
import { getMe } from '../lib/access'
import { MAX_VISIT_PHOTOS, uploadVisitPhoto } from '../lib/visitPhoto'
import { removeMemberPhotoFile } from '../lib/memberPhoto'
import { NO_CAR, actVehicle, fuelBaht, VEHICLES, inkOf, vehicleOf, vehicleLabel, vehicleOwner, vehicleRate, rateOn, withFuelHist } from '../lib/vehicles'
import { DAY_NAMES, dayKind, splitVisitors, sundayOf, weekDays } from '../lib/visits'
import type { ChurchMember } from '../lib/types'

const LeafletMap = lazy(() => import('./LeafletMap'))

/** โซนแอดมิน (ทดสอบ): มองเห็นเฉพาะแอดมินเท่านั้น */
export const useIsAdminZone = () => useRole() === 'admin' && !isWorkStaffOnly()
/** ดูรายงานเส้นทาง/ค่าน้ำมันได้: ทีมงานอภิบาลทุกคน (ผู้ดูแล ผู้ช่วย ที่ปรึกษา) + แอดมิน · แก้ไข/ตั้งค่า = แอดมินเท่านั้น (useIsAdminZone) */
export const useCanViewVisits = () => { const role = useRole(); return (role === 'admin' && !isWorkStaffOnly()) || canRole(role, 'detail') || canWork(4, 'view') }

const TOOLS = [
  { to: '/meeting/4/report', icon: '📊', label: 'รายงานการเยี่ยม' },
  { to: '/meeting/4/route', icon: '🧭', label: 'รายงานเส้นทาง' },
  { to: '/meeting/4/lab/1', icon: '🧪', label: 'งาน/การเยี่ยม (ทดลอง)' },
] as const

/** ปุ่ม “เช็คอิน” (ทดสอบ: เห็นเฉพาะแอดมิน) → ป๊อปอัพ 2 ทางเลือก: งานไม่ใช้รถ / งานต้องใช้รถ แล้วเข้าฟอร์มเช็คอินเดียวกับหน้างานเยี่ยม */
export function CheckInTile() {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'nocar' | 'car' | null>(null)
  const close = () => { setOpen(false); setKind(null) }
  const big: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '16px 8px', borderRadius: 16, fontSize: 18, fontWeight: 800, cursor: 'pointer', font: 'inherit', width: '100%', marginBottom: 10 }
  return (
    <>
      <button type="button" className="btile btile--own" onClick={() => setOpen(true)} style={{ font: 'inherit' }}><small aria-hidden="true">✅</small><b>เช็คอิน</b></button>
      {open && (
        <Sheet title="✅ เช็คอิน" onClose={close}>
          {kind === null ? (
            <>
              <button type="button" onClick={() => setKind('nocar')} style={{ ...big, border: '3px solid #e0b100', background: '#fff7e6', color: '#14264a' }}><span style={{ fontSize: 40 }} aria-hidden="true">⛪</span>งานไม่ใช้รถ</button>
              <button type="button" onClick={() => setKind('car')} style={{ ...big, border: '3px solid #2b6fd6', background: '#eaf2ff', color: '#14264a' }}><span style={{ fontSize: 40 }} aria-hidden="true">🚗</span>งานต้องใช้รถ</button>
            </>
          ) : (
            <>
              <QuickPin key={kind} embedded simple initVehicle={kind === 'nocar' ? NO_CAR : undefined} />
            </>
          )}
        </Sheet>
      )}
    </>
  )
}

export function AdminZone() {
  const st = useSettings()
  if (!useIsAdminZone()) return null
  const on = !!st.settings.visitTestMode
  return (
    <section aria-label="โซนแอดมิน" className="no-print" style={{ marginTop: 14, border: '2px dashed #a4262c', borderRadius: 16, padding: '10px 10px 12px', ...LIGHT, background: '#fff7f7' }}>
      <b style={{ display: 'block', marginBottom: 8, color: '#a4262c' }}>🔒 โซนแอดมิน · ทดสอบระบบ (คนอื่นไม่เห็น)</b>
      <nav className="balance-tiles tiletabs" aria-label="เครื่องมือแอดมิน">
        {TOOLS.map((t, i) => (
          <Link key={t.to} to={t.to} className={`btile btile--${(['own', 'fund', 'total'] as const)[i]}`}><small aria-hidden="true">{t.icon}</small><b>{t.label}</b></Link>
        ))}
        <Link to="/meeting/4/year" className="btile btile--indebt"><small aria-hidden="true">🗓️</small><b>แผนงานประจำปี</b></Link>
        {[5, 6].map((n) => (
          <span key={n} className="btile btile--indebt" style={{ opacity: 0.45 }} aria-disabled="true"><small aria-hidden="true">➕</small><b>ช่อง {n} (ว่าง)</b></span>
        ))}
      </nav>
      <label className="row" style={{ gap: 10, alignItems: 'center', marginTop: 10, padding: 8, borderRadius: 10, ...LIGHT, background: on ? '#fff3cd' : '#fff', border: '1px solid #e0b100' }}>
        <input type="checkbox" style={{ width: 24, height: 24 }} checked={on} onChange={(e) => st.save({ visitTestMode: e.target.checked })} />
        <span><b>🧪 โหมดทดสอบการเยี่ยม</b><br /><small>เปิด = บันทึกเยี่ยมโดยไม่ต้องเช็คอิน/ถ่ายรูป ระบบใช้พิกัดบ้านที่มีในทะเบียนสร้างเส้นทาง · ปิด = กลับเป็นบังคับตามปกติ</small></span>
      </label>
    </section>
  )
}

const Back = ({ title }: { title: string }) => <div className="page-head page-head--tight no-print"><h1>{title}</h1><Link to="/meeting/4" className="mini">‹ งานอภิบาล</Link></div>

const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} กม.` : `${m} ม.`)
/** ลำดับในรายการเส้นทาง (มาตรฐานทุกที่): ⛪ เขียว = ออกจากคริสตจักร · เลข 1, 2, 3 … = สถานที่ที่ไปจริงตามลำดับ · ⛪ เทา = กลับคริสตจักร */
const LI: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 6 }
const Dot = ({ bg, children }: { bg: string; children: React.ReactNode }) => <span aria-hidden="true" style={{ flex: 'none', width: 26, height: 26, borderRadius: '50%', background: bg, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, marginTop: 1 }}>{children}</span>
/** จุดบนเส้นทางที่แก้/ลบได้ในหน้านี้: จุดปักหมุดของรถ · เช็คอินกิจกรรม · เช็คอินเยี่ยม (หลายคนเช็คอินพร้อมกัน = จุดเดียว) */
const hhmm = (at: number) => new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'

const bahtI = (n: number) => `${n.toLocaleString('th-TH')} บาท`
const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} ชม. ${Math.round((s % 3600) / 60)} น.` : `${Math.max(1, Math.round(s / 60))} น.`)
const GAP_MS = 3 * 3600 * 1000 // จุดเช็คอินห่างกันเกิน 3 ชม. = คนละรอบ (กลับคริสตจักรแล้วออกใหม่)

/** ตั้งพิกัดคริสตจักร: ใช้ตำแหน่งปัจจุบัน หรือวางลิงก์/พิกัดจาก Google Maps */
function ChurchPoint() {
  const st = useSettings()
  const cur = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const [txt, setTxt] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (c: Coord) => { setMsg(st.save({ churchLat: c.lat, churchLng: c.lng }) ? `บันทึกพิกัดคริสตจักรแล้ว ${formatCoord(c)}` : 'บันทึกไม่ได้ (ต้องเป็นแอดมิน)') }
  const here = () => {
    if (!navigator.geolocation) return setMsg('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true)
    navigator.geolocation.getCurrentPosition((p) => { setBusy(false); set({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }) }, () => { setBusy(false); setMsg('หาตำแหน่งไม่ได้ — เปิด GPS แล้วลองใหม่') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const paste = () => { const c = parseCoords(txt); if (!c) return setMsg('อ่านพิกัดไม่ได้ — วางลิงก์ Google Maps หรือพิมพ์ เช่น 12.5684, 99.9577'); set(c); setTxt('') }
  return (
    <div className="field" style={{ border: '1px solid #ddd', borderRadius: 12, padding: 10 }}>
      <b>⛪ พิกัดคริสตจักร (จุดเริ่มต้น–กลับของทุกรอบ)</b>
      <p className="small" style={{ margin: '4px 0' }}>{cur ? <>ตั้งไว้แล้ว: {formatCoord(cur)} · <a href={mapsLink(cur)} target="_blank" rel="noreferrer">ดูแผนที่</a></> : 'ยังไม่ได้ตั้ง — ตั้งก่อนจึงวัดระยะไป-กลับได้'}</p>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn--gold" disabled={busy} onClick={here}>{busy ? 'กำลังหาตำแหน่ง…' : '📍 ใช้ตำแหน่งที่ยืนอยู่ตอนนี้ (ต้องอยู่ที่คริสตจักร)'}</button>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <input className="input grow" aria-label="วางลิงก์หรือพิกัดคริสตจักร" placeholder="หรือวางลิงก์ Google Maps / พิกัด 12.5684, 99.9577" value={txt} onChange={(e) => setTxt(e.target.value)} />
        <button type="button" className="btn" onClick={paste}>บันทึก</button>
      </div>
      {msg && <span className="muted small" role="status">{msg}</span>}
    </div>
  )
}

/** รายงานเส้นทาง: คริสตจักร → จุดที่ 1 → … → กลับคริสตจักร (แยกเป็นรอบ) พร้อมระยะไป-กลับ */
export function VisitRoute({ ns = '', byVehicle = false, embedded = false }: { /** ชุดข้อมูล (-lab = ทดลอง) */ ns?: string; /** แยกสาย/สีตามยานพาหนะ แทนหัวหน้าทีม */ byVehicle?: boolean; embedded?: boolean } = {}) {
  const ok = useCanViewVisits()
  const adminEdit = useIsAdminZone()
  const canAddCar = adminEdit || canWork(4, 'edit') // ทีมอภิบาล (เช่น เจ้าของรถ) เพิ่มรถคันที่สองในรอบได้ด้วย
  const visits = useVisits(true, ns)
  const st = useSettings()
  const church: Coord | null = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const rate = typeof st.settings.fuelPerKm === 'number' && st.settings.fuelPerKm >= 0 ? st.settings.fuelPerKm : 3.5
  const [rateTxt, setRateTxt] = useState<string | null>(null)
  const rateOf = (w: string) => rateOn(st.settings, byVehicle ? w : '', date)
  const [rateSheet, setRateSheet] = useState(false)
  // สัปดาห์: ใช้ตัวเลือกเดียวกับตารางเยี่ยม (จำสัปดาห์ร่วมกัน) · เลือกวันในสัปดาห์ด้วยปุ่มวัน
  const [anchor, setAnchorRaw] = useState(() => loadWeekAnchor(todayISO()))
  const setAnchor = (d: string) => { setAnchorRaw(d); saveWeekAnchor(d, todayISO()) }
  const sunday = sundayOf(addDays(anchor, -1)) // วันอาทิตย์ตรงกับสัปดาห์ที่จบด้วยวันนั้น
  const days = [addDays(sunday, 1), ...weekDays(sunday).filter((d) => dayKind(d) === 'visit'), addDays(sunday, 7)] // จันทร์–อาทิตย์
  const shift = (n: number) => setAnchor(addDays(sunday, n * 7 + 3))
  const [pickDay, setPickDay] = useState<string | null>(null)
  const [cfg, setCfg] = useState(false)
  const [carFor, setCarFor] = useState<string | null>(null) // เพิ่มรถอีกคันให้รอบนี้ (รหัสรอบต้นฉบับ)
  const [carMsg, setCarMsg] = useState('')
  const [focus, setFocus] = useState<number | null>(null) // กดรูปรถ/สาย = ดูเส้นทางเฉพาะสายนั้นบนแผนที่
  const actDays = useLiveActs(ns)
  const tlogs = useTripLogs(ns)
  const checkDays = useMemo(() => new Set([...visits.list.filter((v) => v.checkin && days.includes(v.date)).map((v) => v.date), ...actDays.list.filter((a) => a.checkin && days.includes(a.date)).map((a) => a.date), ...tlogs.list.filter((x) => !x.deleted && x.dest && days.includes(x.date)).map((x) => x.date)]), [visits.list, actDays.list, tlogs.list, sunday]) // eslint-disable-line react-hooks/exhaustive-deps
  const date = pickDay && days.includes(pickDay) ? pickDay : days.includes(todayISO()) ? todayISO() : days.find((d) => checkDays.has(d)) ?? days[0]
  const range = (() => { const [ya, ma, da] = days[0].split('-').map(Number), [yb, mb, db] = days[days.length - 1].split('-').map(Number); return ya === yb && ma === mb ? `${da}-${db} ${monthName(ma)} ${be(ya)}` : `${da} ${monthName(ma)} ${be(ya)} – ${db} ${monthName(mb)} ${be(yb)}` })()
  const actLog = useLiveActs(ns)
  const tripOf = (id: string) => tlogs.list.find((x) => x.id === id)
  /** แก้/เพิ่มจุด (เฉพาะแอดมิน): ใช้ฟอร์มกลางเดียวกับหน้าปักหมุดด่วนและรายงาน (PointEditor) */
  const [pe, setPe] = useState<{ edit?: PtRef; add?: AddReq } | null>(null)
  const delPoint = usePointDelete()
  const openEdit = (r: PtRef) => setPe({ edit: r })
  /** เพิ่มจุดของรอบ: ต่อเนื่อง = จุดถัดไปของรอบนี้ · เริ่มรอบใหม่ = จบรอบนี้ จุดนี้เป็นจุดที่ 1 ของรอบใหม่ */
  const openAdd = (round: { at: number; who: string; ref?: PtRef }[], mode: 'continue' | 'new') => {
    const last = Math.max(...round.map((x) => x.at)), tr = [...round].reverse().find((x) => x.ref?.k === 'trip')?.ref, ref = tr?.k === 'trip' ? tr : undefined
    const defAt = date === todayISO() ? Math.max(Date.now(), last + 60_000) : last + 60_000
    setPe({ add: { mode, vehicle: round[0].who, target: ref?.id, at: defAt, name: mode === 'continue' && ref ? tripPoints(tripOf(ref.id) ?? ({} as TripLog))[0]?.name ?? '' : '' } })
  }
  const delPt = async (r: PtRef, cur: string) => {
    if (r.k === 'visit') {
      if (!window.confirm(`ลบจุด “${cur}” ออกจากเส้นทาง?\n(ลบเฉพาะพิกัดเช็คอิน — ตัวบันทึกการเยี่ยมยังอยู่)`)) return
      visits.put(visits.list.filter((x) => r.ids.includes(x.id)).map((v) => ({ ...v, checkin: undefined, updated: 0 })))
      return
    }
    await delPoint(r, cur)
  }
  const trips = useMemo(() => {
    const byAt = new Map<number, { at: number; lat: number; lng: number; kind?: 'home' | 'work' | 'place'; sim?: boolean; who: string; team: string[]; names: string[]; /** จุดของการเดินทางที่ปักหมุดไว้ — ใช้แก้/ลบในหน้านี้ */ ref?: PtRef }>()
    for (const v of visits.list) {
      if (v.date !== date || !v.checkin || v.vehicle === NO_CAR) continue
      const s = byAt.get(v.checkin.at) ?? { ref: { k: 'visit', ids: [] } as PtRef, at: v.checkin.at, lat: v.checkin.lat, lng: v.checkin.lng, kind: v.checkin.kind, sim: v.checkin.sim, who: byVehicle ? (v.vehicle ?? '') : splitVisitors(v.visitor ?? '')[0] ?? '', team: splitVisitors(v.visitor ?? ''), names: [] }
      s.names.push(v.memberName.replace(/^place:/, ''))
      if (s.ref?.k === 'visit') s.ref.ids.push(v.id)
      byAt.set(v.checkin.at, s)
    }
    if (byVehicle) for (const x of tlogs.list) if (x.date === date && x.dest) for (const [si, sp] of (x.stops ?? []).entries()) byAt.set(sp.at, { ref: { k: 'trip', id: x.id, i: si + 1 }, at: sp.at, lat: sp.lat, lng: sp.lng, kind: 'place', who: x.vehicle, team: [], names: [`🛣️ แวะ: ${sp.name}`] })
    if (byVehicle) for (const x of tlogs.list) if (x.date === date && x.dest) byAt.set(x.destAt ?? x.at, { ref: { k: 'trip', id: x.id, i: 0 }, at: x.destAt ?? x.at, lat: x.dest.lat, lng: x.dest.lng, kind: 'place', who: x.vehicle, team: [], names: [`🚗 ${x.title}${x.place ? ` · ${x.place}` : ''}`] }) // การเดินทางที่เช็คอินปลายทางแล้ว ขึ้นเส้นทางรวมกับการเยี่ยม
    // กิจกรรมที่ติ๊ก “ทำแล้ว” พร้อมเช็คอิน (ถ่ายรูป) ขึ้นเป็นจุดบนเส้นทางด้วย — คำนวณระยะ/ค่าน้ำมันไปทำกิจกรรม
    for (const a of actLog.list) if (a.date === date && a.checkin && actVehicle(a) !== NO_CAR) byAt.set(a.at, { ref: { k: 'act', id: a.id }, at: a.at, lat: a.checkin.lat, lng: a.checkin.lng, kind: 'place', who: byVehicle ? (a.vehicle ?? '') : (a.doers?.[0] ?? a.by), team: a.doers ?? [], names: [`📋 ${a.text}${a.place ? ` · ${a.place}` : ''}${a.doers?.length ? ` (${a.doers.join(', ')})` : ''}`] })
    const stops = [...byAt.values()].sort((a, b) => a.at - b.at)
    const breaks = byVehicle ? roundBreaks(tlogs.list, date) : []
    // แยกสายตามชุดผู้ออกเยี่ยม (ชุดเดียวกัน = สายเดียวกัน) แล้วแยกรอบด้วยช่วงเวลาห่างกัน
    const byWho = new Map<string, typeof stops>()
    for (const s of stops) byWho.set(s.who, [...(byWho.get(s.who) ?? []), s])
    const out: (typeof stops)[] = []
    for (const list of byWho.values()) {
      const part: (typeof stops)[] = []
      for (const s of list) { const last = part[part.length - 1]; if (last && s.at - last[last.length - 1].at <= GAP_MS && !brokenBetween(breaks, s.who, last[last.length - 1].at, s.at)) last.push(s); else part.push([s]) }
      out.push(...part)
    }
    out.sort((a, b) => a[0].at - b[0].at)
    return out
  }, [visits.list, date, tlogs.list, actLog.list])
  const tripPts = (t: Coord[]) => (church ? [church, ...t, church] : t)
  const allPairs = trips.flatMap((t) => { const pts = tripPts(t); return pts.slice(1).map((p, i) => [pts[i], p] as [Coord, Coord]) })
  const road = useRoadLegs(allPairs)
  if (!ok) return <p className="empty">เฉพาะแอดมิน</p>
  const calc = (stops: Coord[]) => {
    const pts = tripPts(stops)
    const legs = pts.slice(1).map((p, i) => { const r = road(pts[i], p); return { m: r ? r.m : distanceM(pts[i], p), s: r?.s ?? 0, road: !!r, g: r?.g ?? [pts[i], p] } })
    return { legs, total: legs.reduce((a, b) => a + b.m, 0), secs: legs.reduce((a, b) => a + b.s, 0) }
  }
  const all = trips.flat()
  const calcs = trips.map((t) => calc(t))
  const grand = calcs.reduce((a, c) => a + c.total, 0)
  // สาย: ชุดผู้ออกเยี่ยมที่ต่างกัน (เรียงตามเวลาที่ออกก่อน) → สายที่ 1, 2, 3 … คนละสีเส้น
  const whoList = byVehicle ? [...VEHICLES.map((c) => c.id), ''].filter((id) => trips.some((t) => t[0].who === id)) : [...new Set(trips.map((t) => t[0].who))]
  const LINE_COL = byVehicle ? whoList.map((w) => vehicleOf(w)?.color ?? '#607d8b') : ['#1a73e8', '#e8710a', '#8e24aa', '#0b8043', '#c2185b']
  const whoName = (w: string) => (byVehicle ? vehicleOf(w)?.name ?? 'ไม่ระบุรถ' : w || 'ไม่ระบุ')
  const lineOf = (t: { who: string }[]) => Math.max(0, whoList.indexOf(t[0].who))
  const multi = whoList.length > 1 || byVehicle
  const fc = focus !== null && focus < whoList.length ? focus : null
  const showT = (ti: number) => fc === null || lineOf(trips[ti]) === fc
  // สาย = หัวหน้าทีม (ชื่อแรกที่ลงไว้) · ทีม = ผู้ออกเยี่ยมทุกคนที่ไปกับหัวหน้าคนนั้นในวัน
  const teamOf = (w: string) => [...new Set(trips.filter((t) => t[0].who === w).flatMap((t) => t.flatMap((s) => s.team)))].filter((n) => n !== w)
  const legCount = calcs.reduce((a, c) => a + c.legs.length, 0)
  const roadCount = calcs.reduce((a, c) => a + c.legs.filter((l) => l.road).length, 0)
  const pins = [
    ...(church ? [{ id: 'church', lat: church.lat, lng: church.lng, label: '⛪ คริสตจักร', sub: 'จุดเริ่มต้น/กลับ', color: '#1e9e4a', badge: '⛪', size: 42 }] : []),
    ...trips.flatMap((t, ti) => (showT(ti) ? t : []).map((s, i) => ({ id: String(s.at), lat: s.lat, lng: s.lng, label: `${trips.length > 1 ? `รอบ ${ti + 1} · ` : ''}${i + 1}. ${s.names.join(', ')}`, sub: hhmm(s.at), color: LINE_COL[lineOf(t) % LINE_COL.length], badge: String(i + 1) }))),
  ]
  // เส้นทาง: คริสตจักร → จุด 1 → … → กลับคริสตจักร (สีน้ำเงิน ตามถนนจริงเมื่อคำนวณได้)
  const segs = calcs.flatMap((c, ci) => (showT(ci) ? c.legs : []))
  const segCol = calcs.flatMap((c, ci) => (showT(ci) ? c.legs : []).map(() => LINE_COL[lineOf(trips[ci]) % LINE_COL.length]))
  const segW = calcs.flatMap((c, ci) => (showT(ci) ? c.legs : []).map(() => c.total))
  const line = segs.length ? { segments: segs.map((l) => l.g), colors: segCol, weights: segW, labels: segs.map((l) => ({ at: l.g[Math.floor(l.g.length / 2)], text: `${km(l.m)}${l.road ? ` · ${mins(l.s)}` : ''}` })) } : undefined
  const roadNote = legCount === 0 ? '' : roadCount === legCount ? '🛣️ ระยะตามถนนจริง' : roadCount === 0 ? '⏳ กำลังคำนวณตามถนน… (ถ้าไม่ขึ้น ใช้เส้นตรงแทนชั่วคราว)' : `⏳ คำนวณตามถนนแล้ว ${roadCount}/${legCount} ช่วง`
  return (
    <>
      {!embedded && <Back title="🧭 รายงานเส้นทาง" />}
      {rateSheet && <VehicleRateSheet onClose={() => setRateSheet(false)} />}
      {carFor && canAddCar && (() => {
        const src = tripOf(carFor)
        if (!src) return null
        const addCar = async (vid: string) => {
          if (!adminEdit && src.date !== todayISO()) return setCarMsg('เพิ่มรถได้เฉพาะรอบของวันนี้ (วันก่อนหน้าให้แอดมินเป็นผู้เพิ่ม)')
          if (!vid || vid === src.vehicle) return setCarMsg('เลือกรถคนละคันกับรถเดิม')
          if (tlogs.list.some((x) => !x.deleted && x.shareOf === src.id && x.vehicle === vid)) return setCarMsg('รถคันนี้ถูกเพิ่มในรอบนี้แล้ว')
          const pts = tripPoints(src).map((p) => ({ ...p, at: p.at + 1000 })) // เลื่อน 1 วินาที ไม่ให้ชนกับจุดต้นฉบับ
          const copy = await rebuildTrip({ ...src, id: `trip-qp-sh-${Date.now().toString(36)}`, vehicle: vid, shareOf: src.id, shareBy: getMe()?.name ?? '', at: src.at + 1000, updated: 0 }, pts, church)
          if (tlogs.put([copy])) { setCarFor(null); setCarMsg('') } else setCarMsg('บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
        }
        return (
          <Sheet title="🚗＋ เพิ่มรถคันใหม่ในเส้นทางเดิม" onClose={() => { setCarFor(null); setCarMsg('') }}>
            <p className="small" style={{ margin: 0 }}>รอบเดิมใช้ <b>{vehicleLabel(src.vehicle)}</b> — เลือกรถคันที่สอง รถคันที่สองจะ <b>ร่วมเส้นทางเดิม</b> ของรอบนี้ (ระบบจดไว้ว่าใครเป็นคนเพิ่ม) · นับระยะและค่าน้ำมันของรถคันนั้น กิจกรรมไม่ซ้ำ</p>
            <VehicleCards value="" onChange={(id) => void addCar(id)} />
            {carMsg && <p role="status" style={{ color: '#c0392b', margin: 0 }}>{carMsg}</p>}
            <button type="button" className="btn btn--block" onClick={() => { setCarFor(null); setCarMsg('') }}>ยกเลิก</button>
          </Sheet>
        )
      })()}
      <div className="weekbar" style={{ margin: '0.2rem 0 0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="สัปดาห์ก่อน" onClick={() => shift(-1)}>‹</button>
        <span className="small"><b>{range}</b></span>
        <button type="button" className="mini" aria-label="สัปดาห์ถัดไป" onClick={() => shift(1)}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4, marginBottom: 8 }} role="tablist" aria-label="เลือกวัน">
        {days.map((d) => {
          const full = DAY_NAMES[new Date(d + 'T00:00:00Z').getUTCDay()], short = full.startsWith('พฤ') ? 'พฤ.' : `${full[0]}.`
          return (
            <button key={d} type="button" role="tab" aria-selected={d === date} aria-label={`${full} ${Number(d.slice(8))}${checkDays.has(d) ? ' มีเช็คอิน' : ''}`} className="mini" style={{ minHeight: 0, padding: '4px 0', fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap', ...(d === date ? { background: '#1a2b4c', color: '#fff' } : {}) }} onClick={() => setPickDay(d)}>{short}{Number(d.slice(8))}{checkDays.has(d) ? <span style={{ color: d === date ? '#7fe0a0' : '#1e9e4a' }}>●</span> : null}</button>
          )
        })}
      </div>
      {adminEdit && <button type="button" className="btn btn--block" style={{ marginBottom: 8 }} onClick={() => setCfg(true)}>⚙️ ตั้งค่า (พิกัดคริสตจักร · ค่าน้ำมัน)</button>}
      {cfg && <Sheet title="⚙️ ตั้งค่ารายงานเส้นทาง" onClose={() => setCfg(false)}>
      <ChurchPoint />
      <div className="field" style={{ border: '1px solid #ddd', borderRadius: 12, padding: 10 }}>
        <label htmlFor="rt-fuel"><b>⛽ ค่าน้ำมัน (บาทต่อ 1 กิโลเมตร)</b> — แก้ได้เมื่อราคาน้ำมันเปลี่ยน</label>
        <div className="row" style={{ gap: 6 }}>
          <input id="rt-fuel" className="input grow" inputMode="decimal" value={rateTxt ?? String(rate)} onChange={(e) => setRateTxt(e.target.value)} />
          <button type="button" className="btn btn--gold" onClick={() => { const n = Number(String(rateTxt ?? rate).replace(/,/g, '')); if (Number.isFinite(n) && n >= 0) { st.save(withFuelHist(st.settings, { fuelPerKm: n }, todayISO())); setRateTxt(null) } }}>บันทึก</button>
        </div>
        <span className="muted small">ตอนนี้ใช้ {rate} บาท/กม. · ประมาณการจากระยะไป-กลับ ไม่ใช่ค่าน้ำมันจริงที่จ่าย</span>
      </div>
        <button type="button" className="btn btn--block" onClick={() => setCfg(false)}>เสร็จ</button>
      </Sheet>}
      {pe && adminEdit && (pe.add && date === todayISO()
        ? <Sheet title={pe.add.mode === 'new' ? '🚩 เริ่มรอบใหม่' : '＋ เพิ่มจุดต่อเนื่อง'} onClose={() => setPe(null)}><QuickPin initVehicle={pe.add.vehicle} /><button type="button" className="btn btn--block" onClick={() => setPe(null)}>เสร็จ</button></Sheet>
        : <PointEditor edit={pe.edit} add={pe.add} date={date} onClose={() => setPe(null)} />)}
      {trips.length === 0 ? <p className="empty">วันที่ {fmtDate(date)} ไม่มีการเช็คอิน</p> : (
        <>
          <p><b>{trips.length} รอบ · {all.length} จุด</b> · ระยะรวม{church ? 'ไป-กลับ' : ' (ยังไม่นับคริสตจักร)'} <b>{km(grand)}</b> · ⛽ ค่าน้ำมันประมาณ <b>{bahtI(calcs.reduce((x, c, ci) => x + fuelBaht(c.total, rateOf(trips[ci][0].who)), 0))}</b> <small className="muted">({roadNote})</small></p>
          {multi && <div className="small" style={{ margin: '4px 0' }} aria-label="สรุปแต่ละสาย">{whoList.map((w, i) => { const tot = calcs.reduce((x, c, ci) => (lineOf(trips[ci]) === i ? x + c.total : x), 0); return <div key={w} role="button" tabIndex={0} aria-pressed={fc === i} aria-label={`ดูเส้นทางเฉพาะ ${whoName(w)}`} onClick={() => setFocus(fc === i ? null : i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setFocus(fc === i ? null : i) }} style={{ color: '#222', cursor: 'pointer', padding: '4px 6px', borderRadius: 10, margin: '2px 0', border: fc === i ? `3px solid ${LINE_COL[i % LINE_COL.length]}` : '3px solid transparent', opacity: fc !== null && fc !== i ? 0.45 : 1 }}><b style={{ color: LINE_COL[i % LINE_COL.length] }}>━━ สายที่ {i + 1}</b> · {byVehicle ? (vehicleOf(w) ? <img src={vehicleOf(w)!.img} alt={whoName(w)} style={{ width: 44, height: 28, objectFit: 'cover', borderRadius: 6, verticalAlign: 'middle', marginRight: 4 }} /> : '🚗') : 'หัวหน้า'} <b>{whoName(w)}</b>{!byVehicle && teamOf(w).length ? <small className="muted"> (ทีม: {teamOf(w).join(', ')})</small> : null} · <b>{km(tot)}</b> · ⛽ {bahtI(calcs.reduce((x, c, ci) => (lineOf(trips[ci]) === i ? x + fuelBaht(c.total, rateOf(w)) : x), 0))} <small className="muted">({rateOf(w)} บ./กม.)</small>{byVehicle && <> {adminEdit && <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); setRateSheet(true) }} aria-label={`ตั้งค่าน้ำมัน ${whoName(w)}`}>⚙️ ตั้งอัตรา</button>}</>}</div> })}{fc !== null && <button type="button" className="mini" onClick={() => setFocus(null)}>แสดงทุกสาย</button>}<div className="muted" style={{ fontSize: '0.8rem' }}>👆 แตะรูปรถ/สาย เพื่อดูเส้นทางเฉพาะคันนั้น</div></div>}
          <Suspense fallback={<p className="muted small">กำลังโหลดแผนที่…</p>}><LeafletMap pins={pins} line={line} height={340} label="เส้นทางการเยี่ยม" /></Suspense>
          <p className="small" style={{ margin: '4px 0' }}><span style={{ color: '#1e9e4a', fontWeight: 700 }}>● ⛪ คริสตจักร</span> · <span style={{ fontWeight: 700 }}>● จุดเยี่ยม (เลขตามลำดับ · สีเดียวกับเส้นของสาย)</span> · <span style={{ color: '#1a73e8', fontWeight: 700 }}>━ เส้นทาง</span></p>
          {trips.map((t, ti) => {
            if (!showT(ti)) return null
            const { legs, total } = calc(t)
            const off = church ? 0 : 1
            return (
              <section key={t[0].at} style={{ marginTop: 10, border: '1px solid #ddd', borderRadius: 12, padding: 10 }}>
                {multi && <b style={{ color: inkOf(LINE_COL[lineOf(t) % LINE_COL.length]) }}>━ {byVehicle ? '🚗' : `สายที่ ${lineOf(t) + 1}`} <small style={{ color: '#555', fontWeight: 600 }}>({byVehicle ? whoName(t[0].who) : `หัวหน้า ${t[0].who || 'ไม่ระบุ'}`})</small> · </b>}<b>รอบที่ {ti + 1}</b> · {hhmm(t[0].at)} – {hhmm(t[t.length - 1].at)} · <b>{km(total)}</b>{church ? ' (ไป-กลับ)' : ''} · ⛽ <b>{bahtI(fuelBaht(total, rateOf(t[0].who)))}</b>
                {(() => { const r0 = t[0].ref, tr = r0?.k === 'trip' ? tripOf(r0.id) : undefined, src = tr?.shareOf ? tripOf(tr.shareOf) : undefined; return tr?.shareOf ? <div className="small" style={{ margin: '4px 0', padding: '4px 8px', borderRadius: 8, background: '#eef4ff', border: '1px solid #9db8e8' }}>🔗 <b>รถคันที่สอง ร่วมเส้นทางเดิม</b>{src ? <> กับ {vehicleLabel(src.vehicle)} · {hhmm(src.destAt ?? src.at)}</> : null}{tr.shareBy ? <> · เพิ่มโดย <b>{tr.shareBy}</b></> : null}</div> : null })()}
                <ul style={{ margin: '6px 0 0', padding: 0, listStyle: 'none' }}>
                  {church && <li style={LI}><Dot bg="#1e9e4a">⛪</Dot><div style={{ flex: 1, minWidth: 0 }}>คริสตจักร (ออกเดินทาง)</div></li>}
                  {t.map((s, i) => (
                    <li key={s.at} style={LI}><Dot bg={inkOf(LINE_COL[lineOf(t) % LINE_COL.length])}>{i + 1}</Dot><div style={{ flex: 1, minWidth: 0 }}>
                      <b>{s.names.join(', ')}</b> · {s.kind === 'work' ? '🏢 ที่ทำงาน' : s.kind === 'place' ? '📌 สถานที่นัดพบ' : '🏠 ที่บ้าน'}{s.sim ? ' 🧪จำลอง' : ''} · {hhmm(s.at)}
                      {legs[i - off] != null && i - off >= 0 && <small className="muted"> · +{km(legs[i - off].m)}{legs[i - off].road ? ` · ${mins(legs[i - off].s)}` : ''}</small>}
                      {' '}<a className="mini" href={mapsLink(s)} target="_blank" rel="noreferrer">แผนที่</a>
                      {adminEdit && s.ref && (() => { const r = s.ref, nm = r.k === 'trip' ? tripPoints(tripOf(r.id) ?? ({} as TripLog))[r.i]?.name ?? '' : s.names.join(', '); return <> <button type="button" className="mini" aria-label="แก้จุด" onClick={() => openEdit(r)}>✎ แก้</button> <button type="button" className="mini" aria-label="ลบจุด" style={{ color: '#c0392b' }} onClick={() => void delPt(r, nm)}>✕ ลบ</button></> })()}
                    </div></li>))}
                  {byVehicle && vehicleOf(t[0].who) && (adminEdit || (canAddCar && date === todayISO())) && <li style={{ marginBottom: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>{adminEdit && <><button type="button" className="btn" onClick={() => openAdd(t, 'continue')}>＋ เพิ่มจุดต่อเนื่อง</button><button type="button" className="btn" onClick={() => openAdd(t, 'new')}>🚩 เริ่มรอบใหม่</button></>}{(() => { const r = [...t].reverse().find((x) => x.ref?.k === 'trip')?.ref; return canAddCar && (adminEdit || date === todayISO()) && r?.k === 'trip' && !tripOf(r.id)?.shareOf ? <button type="button" className="btn" onClick={() => setCarFor(r.id)}>🚗＋ เพิ่มรถคันใหม่ในเส้นทางเดิม</button> : null })()}</li>}
                  {church && <li style={LI}><Dot bg="#6b7280">⛪</Dot><div style={{ flex: 1, minWidth: 0 }}>กลับคริสตจักร <small className="muted">· +{km(legs[legs.length - 1].m)}{legs[legs.length - 1].road ? ` · ${mins(legs[legs.length - 1].s)}` : ''}</small></div></li>}
                </ul>
              </section>
            )
          })}
        </>
      )}
    </>
  )
}

/** แผนที่บ้านของสมาชิกที่มีพิกัด */
type HomeRow = { id: string; name: string; nick: string; photo?: string; lat?: number; lng?: number; wlat?: number; wlng?: number; plat?: number; plng?: number; pname?: string }
const hasW = (m: { workLat?: number; workLng?: number }) => typeof m.workLat === 'number' && typeof m.workLng === 'number'

/** ปุ่มนำทาง 2 แบบ: 🏠 ไปบ้าน · 🏢 ไปที่ทำงาน (ไม่มีพิกัดแบบไหน ปุ่มนั้นจาง กดไม่ได้) */
function NavButtons({ m, onGo }: { m: HomeRow; onGo: (kind: 'home' | 'work' | 'place') => void }) {
  const NAME = { home: 'บ้าน', work: 'ที่ทำงาน', place: 'สถานที่' } as const, COL = { home: '#c2255c', work: '#e67700', place: '#6a1b9a' } as const, ICO = { home: '🏠', work: '🏢', place: '📌' } as const
  const btn = (kind: 'home' | 'work' | 'place', ok: boolean) => (
    <button type="button" disabled={!ok} onClick={() => onGo(kind)} aria-label={`นำทางไป${NAME[kind]} ${m.name}`} title={ok ? `นำทางไป${NAME[kind]}${kind === 'place' && m.pname ? ` (${m.pname})` : ''}` : `ยังไม่มีพิกัด${NAME[kind]}`}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 52, padding: '5px 4px', borderRadius: 12, border: `2px solid ${ok ? COL[kind] : '#b9bec7'}`, background: ok ? '#fff' : '#e6e8ec', filter: ok ? undefined : 'grayscale(1)', opacity: ok ? 1 : 0.55, color: '#1a2b4c', font: 'inherit', lineHeight: 1.1 }}>
      <span style={{ fontSize: 22 }} aria-hidden="true">{ICO[kind]}</span><small style={{ fontSize: 11.5, fontWeight: 700 }}>{NAME[kind]}</small>
    </button>
  )
  return <span style={{ display: 'flex', gap: 8, flex: 'none' }}>{btn('home', typeof m.lat === 'number' && typeof m.lng === 'number')}{btn('work', typeof m.wlat === 'number' && typeof m.wlng === 'number')}{btn('place', typeof m.plat === 'number' && typeof m.plng === 'number')}</span>
}

/** แผนที่บ้านและที่ทำงานของสมาชิก */
export function MemberHomesMap({ embedded = false }: { embedded?: boolean }) {
  const ok = true // เปิดให้ทีมอภิบาล (สิทธิ์ตรวจที่หน้าเรียกใช้)
  const people = useChurchMembers()
  const isAdminHere = useRole() === 'admin'
  const [bkMsg, setBkMsg] = useState('')
  const [bkText, setBkText] = useState('')
  const st = useSettings()
  const churchPt = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null // พิกัดคริสตจักรที่ตั้งไว้แล้ว = จุดศูนย์กลางของแผนที่
  const [q, setQ] = useState('')
  const [dest, setDest] = useState<{ name: string; lat: number; lng: number; work?: boolean; place?: boolean } | null>(null)
  const [nav, setNav] = useState<{ from: Coord; m: number; s: number; road: boolean; g: Coord[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const [pop, setPop] = useState(true) // ป๊อปอัพรายชื่อที่ตรงกับคำค้น (ปิดหลังเลือกแล้ว)
  const toRow = (m: ChurchMember): HomeRow => ({ id: m.id, name: m.name, nick: m.nick?.trim() ?? '', photo: m.photoPath, ...(hasCoord(m) ? { lat: m.lat, lng: m.lng } : {}), ...(hasW(m) ? { wlat: m.workLat, wlng: m.workLng } : {}), ...(typeof m.placeLat === 'number' && typeof m.placeLng === 'number' ? { plat: m.placeLat, plng: m.placeLng, ...(m.placeName ? { pname: m.placeName } : {}) } : {}) })
  const homeCount = useMemo(() => people.items.filter(hasCoord).length, [people.items])
  // ค้นหา: ชื่อ/ชื่อเล่น/รหัส/เบอร์/หมายเหตุ ตรงคำค้น + "คนที่เกี่ยวข้อง" ดึงจากข้อมูลหลังบ้าน (นามสกุลเดียวกัน · ที่อยู่เดียวกัน · หมายเหตุที่กล่าวถึงกัน) แสดงเฉพาะรายชื่อ
  const matched = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/\s+/g, '')
    if (!t) return []
    const all = people.items
    const direct = all.filter((m) => `${m.name ?? ''}${m.nick ?? ''}${m.code ?? ''}${m.tel ?? ''}${m.note ?? ''}`.toLowerCase().replace(/\s+/g, '').includes(t))
    if (t.length < 3) return direct
    const sur = (n: string) => { const w = n.trim().split(/\s+/); return w.length >= 2 ? w[w.length - 1] : '' }
    const ids = new Set(direct.map((m) => m.id))
    const rel = all.filter((p) => !ids.has(p.id) && direct.some((d) => {
      const sd = sur(d.name ?? ''), sp = sur(p.name ?? '')
      const ad = d.address?.trim(), pn = p.note ?? '', dn = d.note ?? ''
      return (sd.length >= 2 && sd === sp)
        || (!!ad && ad.length > 6 && p.address?.trim() === ad)
        || (pn.length > 0 && ((d.name && pn.includes(d.name)) || (!!d.nick?.trim() && d.nick.trim().length >= 2 && pn.includes(d.nick.trim()))))
        || (dn.length > 0 && !!p.name && dn.includes(p.name))
    }))
    return [...direct, ...rel]
  }, [people.items, q])
  const shown = useMemo<HomeRow[]>(() => (q.trim() ? matched : people.items).filter((m) => hasCoord(m) || hasW(m) || typeof m.placeLat === 'number').map(toRow), [matched, people.items, q]) // eslint-disable-line react-hooks/exhaustive-deps
  // รายชื่อ: สมาชิกทุกคน (หรือทุกคนที่ตรงคำค้น) — คนที่มีพิกัดขึ้นก่อน · ปุ่มบ้าน/ที่ทำงานที่ยังไม่มีพิกัดเป็นสีเทา
  const rows = useMemo<HomeRow[]>(() => { const r = (q.trim() ? matched : people.items).map(toRow); return [...r.filter((x) => x.lat != null || x.wlat != null || x.plat != null), ...r.filter((x) => x.lat == null && x.wlat == null && x.plat == null)] }, [matched, people.items, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const target = q.trim() ? (shown.find((m) => m.id === sel) ?? shown[0] ?? null) : null
  if (!ok) return <p className="empty">เฉพาะแอดมิน</p>
  // นำทาง: ตำแหน่งปัจจุบัน → บ้านสมาชิก (วาดเส้นตามถนนบนแผนที่ + เปิดนำทางต่อใน Google Maps)
  const go = (d: { name: string; lat: number; lng: number; work?: boolean; place?: boolean }) => {
    if (!navigator.geolocation) return setMsg('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setDest(d); setNav(null); setMsg(''); setBusy(true)
    navigator.geolocation.getCurrentPosition(async (p) => {
      const from = { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }
      const r = await fetchRoad(from, d)
      setNav(r ? { from, m: r.m, s: r.s, road: true, g: r.g } : { from, m: distanceM(from, d), s: 0, road: false, g: [from, d] })
      setBusy(false)
    }, () => { setBusy(false); setMsg('หาตำแหน่งปัจจุบันไม่ได้ — เปิด GPS และอนุญาตให้แอปใช้ตำแหน่ง แล้วลองใหม่') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const gmaps = (d: Coord) => `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}&travelmode=driving&dir_action=navigate`
  const goKind = (m: HomeRow, kind: 'home' | 'work' | 'place') => {
    setSel(m.id); setPop(false)
    if (kind === 'place' && typeof m.plat === 'number' && typeof m.plng === 'number') { go({ name: `${m.pname || 'สถานที่นัดพบ'} (${m.name})`, lat: m.plat, lng: m.plng, place: true }); try { window.scrollTo({ top: 0, behavior: 'smooth' }) } catch { /* ignore */ } return }
    if (kind === 'work' && typeof m.wlat === 'number' && typeof m.wlng === 'number') go({ name: `ที่ทำงานของ ${m.name}`, lat: m.wlat, lng: m.wlng, work: true })
    else if (typeof m.lat === 'number' && typeof m.lng === 'number') go({ name: m.name, lat: m.lat, lng: m.lng })
    try { window.scrollTo({ top: 0, behavior: 'smooth' }) } catch { /* ignore */ }
  }
  // หมุดบนแผนที่: คนที่อยู่จุดเดียวกัน (บ้านเดียวกัน/ที่ทำงานเดียวกัน) รวมเป็นหมุดเดียว — ป๊อปอัพบรรทัดแรก = บ้าน/ที่ทำงาน แล้วตามด้วยชื่อทีละบรรทัด
  const groupPins = (kind: 'home' | 'work' | 'place') => {
    const g = new Map<string, { lat: number; lng: number; names: string[] }>()
    for (const m of shown) {
      const lat = kind === 'home' ? m.lat : kind === 'work' ? m.wlat : m.plat, lng = kind === 'home' ? m.lng : kind === 'work' ? m.wlng : m.plng
      if (typeof lat !== 'number' || typeof lng !== 'number') continue
      const k = `${lat.toFixed(5)},${lng.toFixed(5)}`
      const e = g.get(k) ?? { lat, lng, names: [] }
      e.names.push(m.name); g.set(k, e)
    }
    return [...g.entries()].map(([k, e]) => ({ id: `${kind}-${k}`, lat: e.lat, lng: e.lng, label: kind === 'home' ? '🏠 บ้าน' : kind === 'work' ? '🏢 ที่ทำงาน' : '📌 สถานที่นัดพบ', sub: e.names.join('\n'), ...(kind === 'work' ? { color: '#e67700', badge: '🏢' } : kind === 'place' ? { color: '#6a1b9a', badge: '📌' } : {}) }))
  }
  // เลือกนำทางแล้ว: แผนที่แสดงเฉพาะปลายทาง + จุดที่ผู้ใช้อยู่ (ซูมพอดีกับเส้นทาง) · ยังไม่เลือก: แสดงทุกหมุด
  const pins = dest
    ? [
      { id: 'dest', lat: dest.lat, lng: dest.lng, label: dest.name, sub: formatCoord(dest), color: dest.work ? '#e67700' : dest.place ? '#6a1b9a' : '#c2255c', badge: dest.work ? '🏢' : dest.place ? '📌' : '🏠' },
      ...(nav ? [{ id: 'me', lat: nav.from.lat, lng: nav.from.lng, label: '📍 ฉันอยู่ที่นี่', sub: 'ตำแหน่งปัจจุบัน', color: '#1f5fbf', badge: '📍' }] : []),
    ]
    : [...(churchPt ? [{ id: 'church', lat: churchPt.lat, lng: churchPt.lng, label: '⛪ คริสตจักรศิลาเอก', sub: 'ศูนย์กลาง · จุดเริ่มต้นการเยี่ยม', color: '#1e9e4a', badge: '⛪', size: 42 }] : []), ...groupPins('home'), ...groupPins('work'), ...groupPins('place')]
  const line = nav ? { segments: [nav.g], labels: [{ at: nav.g[Math.floor(nav.g.length / 2)], text: `${km(nav.m)}${nav.road ? ` · ${mins(nav.s)}` : ''}` }] } : undefined
  return (
    <>
      {!embedded && <Back title="🗺️ บ้านและที่ทำงานสมาชิก" />}
      <div className="row" style={{ gap: 6, alignItems: 'stretch' }}>
        <input className="input grow" placeholder="พิมพ์ชื่อหรือชื่อเล่น" aria-label="ค้นหาชื่อ" value={q} onChange={(e) => { setQ(e.target.value); setSel(null); setPop(true) }} />
      </div>
      {dest && (
        <div style={{ margin: '8px 0', border: '2px solid #1a73e8', borderRadius: 12, padding: 10, ...LIGHT, background: '#eef5ff' }} role="status">
          <b>🧭 นำทางไป{dest.work || dest.place ? '' : 'บ้าน'} {dest.name}</b>
          <div>{busy ? 'กำลังหาตำแหน่งปัจจุบันและเส้นทาง…' : nav ? <>จากที่ที่คุณอยู่ <b>{km(nav.m)}</b>{nav.road ? <> · ขับประมาณ <b>{mins(nav.s)}</b></> : ' (เส้นตรง — คำนวณตามถนนไม่ได้ตอนนี้)'}</> : msg}</div>
          <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            <a className="btn btn--gold" href={gmaps(dest)} target="_blank" rel="noreferrer">🚗 เปิดนำทางใน Google Maps</a>
            <button type="button" className="btn" onClick={() => { setDest(null); setNav(null); setMsg('') }}>ปิดเส้นทาง</button>
          </div>
        </div>
      )}
      {!dest && msg && <p className="muted small" role="status">{msg}</p>}
      <div style={{ position: 'relative', minHeight: 150 }}>
        {shown.length === 0 ? <p className="empty">ไม่มีสมาชิกที่มีพิกัด</p> : (
          <Suspense fallback={<p className="muted small">กำลังโหลดแผนที่…</p>}><LeafletMap pins={pins} {...(line ? { line } : {})} height={420} label="แผนที่บ้านและที่ทำงานสมาชิก" /></Suspense>
        )}
        {pop && q.trim() && (
          <div role="listbox" aria-label="ชื่อที่ตรงกับคำค้น" style={{ position: 'absolute', left: 8, right: 8, top: 8, zIndex: 1000, maxHeight: '85%', overflowY: 'auto', ...LIGHT, background: '#fff', border: '2px solid #1a73e8', borderRadius: 14, boxShadow: '0 8px 24px rgba(0,0,0,.45)' }}>
            <div style={{ padding: '8px 12px', ...LIGHT, background: '#eef5ff', borderBottom: '1px solid #cfe0ff' }}><b>เลือกชื่อและปลายทางที่ต้องการนำทาง</b> <small className="muted">({rows.length} คนที่ตรงและเกี่ยวข้องกับ “{q.trim()}”)</small></div>
            {rows.length === 0 && <p className="muted" style={{ padding: 12, margin: 0 }}>ไม่พบสมาชิกที่ตรงกับคำค้น</p>}
            {rows.map((m) => (
              <div key={m.id} role="option" aria-selected={target?.id === m.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid #eee', ...LIGHT, background: '#fff' }}>
                <MemberAvatar path={m.photo} name={m.name} size={48} /><span style={{ flex: 1, minWidth: 0 }}><b>{m.name}</b>{m.nick ? ` (${m.nick})` : ''}</span>
                <NavButtons m={m} onGo={(k) => goKind(m, k)} />
              </div>))}
          </div>
        )}
      </div>
      <p className="muted small" style={{ margin: '4px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>📍 มีพิกัดบ้านแล้ว <b>{homeCount}</b> จาก {people.items.length} คน · เข้าเองเมื่อเช็คอิน</p>
      {isAdminHere && (
        <details className="no-print" style={{ margin: '6px 0' }}>
          <summary><b>💾 สำรอง / กู้พิกัดสมาชิก (แอดมิน)</b></summary>
          <p className="muted small" style={{ margin: '4px 0' }}>สำรองเก็บเฉพาะพิกัด (บ้าน · ที่ทำงาน · สถานที่นัดพบ) ไม่รวมข้อมูลส่วนตัวอื่น · กู้เติมเฉพาะคนที่ยังไม่มีพิกัด ไม่ทับของเดิม</p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => {
              const b = buildBackup(people.items)
              if (!b.rows.length) return setBkMsg('ยังไม่มีสมาชิกที่มีพิกัดให้สำรอง')
              const txt = JSON.stringify(b)
              try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `พิกัดสมาชิก-${todayISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) } catch { /* ใช้ปุ่มคัดลอกแทน */ }
              setBkMsg(`สำรองแล้ว ${b.rows.length} คน (ดาวน์โหลดไฟล์ — ถ้าไม่ได้ไฟล์ ใช้ปุ่มคัดลอกข้อความ)`)
            }}>💾 ดาวน์โหลดไฟล์สำรอง</button>
            <button type="button" className="btn" onClick={async () => { const b = buildBackup(people.items); try { await navigator.clipboard.writeText(JSON.stringify(b)); setBkMsg(`คัดลอกข้อความสำรอง ${b.rows.length} คนแล้ว — วางเก็บไว้ในไลน์/โน้ต`) } catch { setBkMsg('คัดลอกไม่ได้ — ใช้ปุ่มดาวน์โหลด') } }}>📋 คัดลอกข้อความสำรอง</button>
          </div>
          <div className="field" style={{ marginTop: 8 }}><label htmlFor="bk-f">📥 กู้พิกัด: เลือกไฟล์สำรอง</label>
            <input id="bk-f" type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(setBkText) }} /></div>
          <div className="field"><label htmlFor="bk-t">หรือวางข้อความสำรอง</label><textarea id="bk-t" className="input" rows={3} value={bkText} onChange={(e) => setBkText(e.target.value)} placeholder='{"kind":"member-coords", ...}' /></div>
          <button type="button" className="btn btn--gold" disabled={!bkText.trim()} onClick={() => {
            const b = parseBackup(bkText.trim())
            if (!b) return setBkMsg('อ่านไฟล์สำรองไม่ได้ — ต้องเป็นไฟล์ที่สำรองจากแอปนี้')
            const r = applyBackup(people.items, b)
            if (!r.updates.length) return setBkMsg(`ไม่มีอะไรต้องกู้ (จับคู่ได้ ${r.matched} คน · พิกัดครบอยู่แล้ว${r.unmatched.length ? ` · จับคู่ไม่ได้ ${r.unmatched.length} คน` : ''})`)
            if (!window.confirm(`กู้พิกัดให้สมาชิก ${r.updates.length} คน (เติม ${r.filled} จุด)\nไม่ทับพิกัดที่มีอยู่แล้ว${r.unmatched.length ? `\nจับคู่ไม่ได้ ${r.unmatched.length} คน: ${r.unmatched.slice(0, 5).join(', ')}` : ''}\nยืนยันหรือไม่?`)) return
            setBkMsg(people.put(r.updates.map((m) => ({ ...m, updated: 0 }))) ? `กู้แล้ว ${r.updates.length} คน (เติม ${r.filled} จุด)${r.unmatched.length ? ` · จับคู่ไม่ได้ ${r.unmatched.length}` : ''}` : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
            setBkText('')
          }}>✓ กู้พิกัดจากข้อมูลสำรอง</button>
          {bkMsg && <p className="small" role="status" style={{ margin: '6px 0 0' }}>{bkMsg}</p>}
        </details>)}
      <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0' }} aria-label="รายชื่อสมาชิกทั้งหมด">
        {rows.map((m) => {
          const on = !!q.trim() && target?.id === m.id
          const editNick = () => {
            const full = people.items.find((x) => x.id === m.id)
            if (!full) return
            const v = window.prompt(`ชื่อเล่นของ ${m.name}${m.nick ? ` (ตอนนี้: ${m.nick})` : ' (ยังไม่มี)'}\nพิมพ์ชื่อเล่น แล้วกดตกลง (เว้นว่าง = ลบ)`, m.nick)
            if (v === null) return
            if (!people.put([{ ...full, nick: v.trim() }])) setMsg('บันทึกชื่อเล่นไม่ได้ (ต้องมีสิทธิ์แก้ทะเบียนสมาชิก)')
          }
          return (
            <li key={m.id} className="row" style={{ gap: 6, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee', ...LIGHT, background: on ? '#fff3cd' : 'transparent' }}>
              <MemberAvatar path={m.photo} name={m.name} size={44} />
              <span style={{ flex: 1, minWidth: 0 }}><b>{m.name}</b>{m.nick ? ` (${m.nick})` : <small className="muted"> · ยังไม่มีชื่อเล่น</small>}</span>
              <NavButtons m={m} onGo={(k) => goKind(m, k)} />
              <button type="button" className="mini" aria-label={`แก้ชื่อเล่น ${m.name}`} title="เพิ่ม/แก้ชื่อเล่น" onClick={editNick}>✏️</button>
            </li>)
        })}
      </ul>
    </>
  )
}

/** 🧪 งาน/การเยี่ยม (ทดลอง): สำเนาของแท็บจริง ข้อมูลแยกชุด (-lab) เห็นและเข้าได้เฉพาะแอดมิน — ใช้พัฒนาฟังก์ชันใหม่โดยไม่กระทบผู้ดูแลและข้อมูลจริง */
export function VisitLab({ step }: { step?: string }) {
  const ok = useIsAdminZone()
  const realPlans = useVisitPlans(), labPlans = useVisitPlans('-lab')
  const realVisits = useVisits(true), labVisits = useVisits(true, '-lab')
  const realActs = useActivityLog(), labActs = useActivityLog('-lab')
  const [msg, setMsg] = useState('')
  if (!ok) return <p className="empty">เฉพาะแอดมิน</p>
  const n = step === '2' ? 2 : step === '3' ? 3 : step === '4' ? 4 : step === '5' ? 5 : step === '6' ? 6 : step === '7' ? 7 : 1
  const seed = () => {
    if (!window.confirm('คัดลอกข้อมูลจริง (แผน บันทึกเยี่ยม กิจกรรม) มาเป็นข้อมูลตั้งต้นของแท็บทดลอง?\nข้อมูลทดลองเดิมที่ id ซ้ำกันจะถูกเขียนทับ — ข้อมูลจริงไม่เปลี่ยน')) return
    labPlans.put(realPlans.items.filter((x) => !x.deleted).map((x) => ({ ...x, updated: 0 })))
    labVisits.put(realVisits.list.map((x) => ({ ...x, updated: 0 })))
    labActs.put(realActs.list.map((x) => ({ ...x, updated: 0 })))
    setMsg(`คัดลอกแล้ว: แผน ${realPlans.items.filter((x) => !x.deleted).length} · บันทึกเยี่ยม ${realVisits.list.length} · กิจกรรม ${realActs.list.length}`)
  }
  const wipe = () => {
    if (!window.confirm('ล้างข้อมูลทดลองทั้งหมด (แผน บันทึกเยี่ยม กิจกรรม ของแท็บทดลอง)? ข้อมูลจริงไม่เปลี่ยน')) return
    labPlans.items.forEach((x) => labPlans.remove(x.id)); labVisits.list.forEach((x) => labVisits.remove(x.id)); labActs.list.forEach((x) => labActs.remove(x.id))
    setMsg('ล้างข้อมูลทดลองแล้ว')
  }
  const steps = [['1', '📅', 'วางแผน'], ['2', '📍', 'บันทึก/เช็คอิน'], ['3', '📊', 'รายงาน'], ['4', '📈', 'สถิติ'], ['5', '🧭', 'เส้นทางรถ'], ['6', '⛽', 'ค่าน้ำมัน'], ['7', '🚗', 'เดินทาง']] as const
  return (
    <>
      <div className="page-head no-print"><h1>🧪 งาน/การเยี่ยม (ทดลอง)</h1><Link to="/meeting/4" className="mini">‹ งานอภิบาล</Link></div>
      <div role="note" className="no-print" style={{ ...LIGHT, background: '#fff3cd', border: '1.5px dashed #e0b100', borderRadius: 12, padding: '6px 10px', marginBottom: 8, fontSize: '0.9rem' }}>
        🔒 <b>สำเนาทดลอง · เฉพาะแอดมิน</b> — ใช้ข้อมูลแยกจากของจริง ผู้ดูแลคนอื่นไม่เห็นและไม่กระทบ
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          <button type="button" className="mini" onClick={seed}>📥 คัดลอกข้อมูลจริงมาเป็นตั้งต้น</button>
          <button type="button" className="mini" onClick={wipe}>🗑 ล้างข้อมูลทดลอง</button>
        </div>
        {msg && <div className="small" role="status">{msg}</div>}
      </div>
      <nav className="no-print" aria-label="ขั้นตอน (ทดลอง)" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 8 }}>
        {steps.map(([k, ico, label]) => (
          <Link key={k} to={`/meeting/4/lab/${k}`} replace aria-current={String(n) === k ? 'page' : undefined} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, padding: '6px 2px', borderRadius: 12, textDecoration: 'none', border: `2px solid ${String(n) === k ? '#14264a' : '#d6dbe8'}`, background: String(n) === k ? '#14264a' : '#fff', color: String(n) === k ? '#fff' : '#14264a', fontWeight: 700, fontSize: 12, lineHeight: 1.15, textAlign: 'center' }}>
            <span style={{ fontSize: 20 }} aria-hidden="true">{ico}</span><span>{k}. {label}</span>
          </Link>))}
      </nav>
            {n === 7 ? <VehicleTripsPage ns="-lab" /> : n === 6 ? <VehicleFuelReport ns="-lab" /> : n === 5 ? <VisitRoute ns="-lab" byVehicle embedded /> : n === 4 ? <VisitStatsLab /> : <VisitTimetableLab mode={n === 1 ? 'plan' : n === 2 ? 'record' : 'report'} />}
    </>
  )
}

/**
 * งาน/การเยี่ยม (ใหม่) = แท็บ 4 ของงานอภิบาล: หน้ารุ่นใหม่ชุดเดียวกับแท็บทดลอง แต่ใช้ “ข้อมูลจริง” ทั้งหมด
 * เห็นและเข้าได้เฉพาะแอดมินระหว่างทดสอบ — พอใจแล้วค่อยย้ายไปแทนแท็บ 3
 */
export function VisitHub({ step }: { step?: string }) {
  const ok = useCanViewVisits()
  const [qs] = useSearchParams()
  const solo = qs.get('solo') === '1' && step === '5' // เข้าจากปุ่มลัดหน้างานอภิบาล: แสดงเฉพาะหน้าเส้นทางรถ ไม่มีหัวเรื่อง/แถบ 1–7 ด้านบน
  if (!ok) return <p className="empty">ไม่มีสิทธิ์ดูงาน/การเยี่ยม</p>
  const n = step === '2' ? 2 : step === '3' ? 3 : step === '4' ? 4 : step === '5' ? 5 : step === '6' ? 6 : step === '7' ? 7 : 1
  // ปักหมุดด่วนอยู่ลำดับที่ 1 (รหัสหน้า 7) · ทุกคนที่มีสิทธิ์ดูงาน/การเยี่ยมเห็น ส่วนการปักหมุดตามสิทธิ์บันทึกของแต่ละคน
  const steps: [string, string, string][] = [['7', '📌', 'ปักหมุดด่วน'], ['1', '📅', 'วางแผน'], ['2', '📍', 'บันทึก/เช็คอิน'], ['3', '📊', 'รายงาน'], ['4', '📈', 'สถิติ'], ['5', '🧭', 'เส้นทางรถ'], ['6', '⛽', 'ค่าน้ำมัน']]
  return (
    <VisitNs.Provider value="">
      {!solo && <>
      <div className="page-head no-print"><h1>🗓️ งาน/การเยี่ยม</h1><Link to="/meeting/4" className="mini">‹ งานอภิบาล</Link></div>
      <nav className="no-print" aria-label="ขั้นตอน (ใหม่)" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 8 }}>
        {steps.map(([k, ico, label], pos) => (
          <Link key={k} to={`/meeting/4/3/${k}`} replace aria-current={String(n) === k ? 'page' : undefined} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, padding: '6px 2px', borderRadius: 12, textDecoration: 'none', border: `2px solid ${String(n) === k ? '#14264a' : '#d6dbe8'}`, background: String(n) === k ? '#14264a' : '#fff', color: String(n) === k ? '#fff' : '#14264a', fontWeight: 700, fontSize: 12, lineHeight: 1.15, textAlign: 'center' }}>
            <span style={{ fontSize: 20 }} aria-hidden="true">{ico}</span><span>{pos + 1}. {label}</span>
          </Link>))}
      </nav>
      </>}
      {n === 7 ? <QuickPin /> : n === 6 ? <><VehicleFuelReport ns="" /><details style={{ marginTop: 10 }}><summary><b>🚗 เที่ยวพิเศษนอกตาราง (กำหนดระยะเองได้ · มีจุดแวะ)</b></summary><p className="muted small" style={{ margin: '4px 0' }}>ปกติให้วางแผนและติ๊กกิจกรรมในตารางงานก่อน — ใช้ส่วนนี้เฉพาะทริปไกล/นอกตารางที่ต้องกำหนดระยะทางเอง</p><VehicleTripsPage ns="" /></details></> : n === 5 ? <VisitRoute ns="" byVehicle embedded /> : n === 4 ? <VisitStatsLab /> : <VisitTimetableLab mode={n === 1 ? 'plan' : n === 2 ? 'record' : 'report'} />}
    </VisitNs.Provider>
  )
}

/** ตั้งอัตราค่าน้ำมัน (บาท/กม.) ของรถแต่ละคัน */
export function VehicleRateSheet({ onClose }: { onClose: () => void }) {
  const st = useSettings()
  const base = typeof st.settings.fuelPerKm === 'number' ? st.settings.fuelPerKm : 3.5
  const [txt, setTxt] = useState<Record<string, string>>(() => Object.fromEntries(VEHICLES.map((v) => [v.id, String(vehicleRate(st.settings.vehicleFuel, v.id, base))])))
  const [msg, setMsg] = useState('')
  const [own, setOwn] = useState<Record<string, { kind: 'church' | 'personal'; name?: string }>>(() => Object.fromEntries(VEHICLES.map((v) => [v.id, vehicleOwner(st.settings.vehicleOwner, v.id)])))
  /** อัตราเดิม (ก่อนปรับ) — ใช้กับวันก่อนวันเริ่มอัตราใหม่ · ค่าตั้งต้น = อัตราก่อนปรับเพิ่ม 40% ที่ใช้อยู่เดิม */
  const OLD_SEED: Record<string, string> = { pickup: '3.42', jazz: '2.6', van: '3.8', suv: '3.5' }
  const hist = st.settings.fuelHist ?? []
  const [hDate, setHDate] = useState(todayISO())
  const [hTxt, setHTxt] = useState<Record<string, string>>(() => Object.fromEntries(VEHICLES.map((v) => [v.id, OLD_SEED[v.id] ?? '3.5'])))
  const saveHist = () => {
    const out: Record<string, number> = {}
    for (const v of VEHICLES) { const n = Number(String(hTxt[v.id]).replace(/,/g, '')); if (!Number.isFinite(n) || n < 0) return setMsg(`อัตราเดิมของ ${v.name} ไม่ถูกต้อง`); out[v.id] = n }
    if (!isISO(hDate)) return setMsg('วันที่เริ่มอัตราใหม่ไม่ถูกต้อง')
    if (st.save({ fuelHist: [...hist.filter((x) => x.before !== hDate), { before: hDate, fuelPerKm: 3.5, vehicleFuel: out }] })) setMsg('✓ บันทึกอัตราเดิมแล้ว — วันก่อนวันที่นี้ใช้อัตราเดิม')
    else setMsg('บันทึกไม่ได้ (ต้องเป็นแอดมิน)')
  }
  const save = () => {
    const out: Record<string, number> = {}
    for (const v of VEHICLES) { const n = Number(String(txt[v.id]).replace(/,/g, '')); if (!Number.isFinite(n) || n < 0) return setMsg(`อัตราของ ${v.name} ไม่ถูกต้อง`); out[v.id] = n }
    if (st.save({ ...withFuelHist(st.settings, { vehicleFuel: out }, todayISO()), vehicleOwner: own })) onClose() // บันทึกสำเร็จ → ปิดหน้าต่าง ตัวเลขด้านหลังอัปเดตทันที
    else setMsg('บันทึกไม่ได้ (ต้องเป็นแอดมิน)')
  }
  return (
    <Sheet title="⛽ อัตราค่าน้ำมันรายคัน (บาท/กม.)" onClose={onClose}>
      <p className="muted small" style={{ margin: 0 }}>ตั้งราคาต่อกิโลเมตรและเจ้าของรถ: 🏛 รถคริสตจักร = คริสตจักรจ่ายค่าน้ำมันเอง · 👤 รถส่วนตัว = เจ้าของสำรองจ่าย คริสตจักรจ่ายคืนตามระยะจริง (ค่าเริ่มต้น {base} บาท/กม.) ใช้คำนวณค่าน้ำมันในเส้นทางรถและรายงานค่าน้ำมัน</p>
      {VEHICLES.map((v) => (
        <div key={v.id} className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
          <img src={v.img} alt={v.name} style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 8, border: `3px solid ${inkOf(v.color)}` }} />
          <span style={{ flex: 1 }}><b>{v.name}</b></span>
          <input className="input" style={{ width: 90 }} inputMode="decimal" aria-label={`อัตรา ${v.name}`} value={txt[v.id]} onChange={(e) => setTxt({ ...txt, [v.id]: e.target.value })} />
          <span className="small">บ./กม.</span>
          <div style={{ flexBasis: '100%', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="seg seg--2" role="tablist" aria-label={`เจ้าของ ${v.name}`} style={{ flex: 'none', width: 210 }}>
              <button type="button" role="tab" aria-selected={own[v.id].kind === 'church'} className={own[v.id].kind === 'church' ? 'on' : ''} onClick={() => setOwn({ ...own, [v.id]: { kind: 'church' } })}>🏛 คริสตจักร</button>
              <button type="button" role="tab" aria-selected={own[v.id].kind === 'personal'} className={own[v.id].kind === 'personal' ? 'on' : ''} onClick={() => setOwn({ ...own, [v.id]: { ...own[v.id], kind: 'personal' } })}>👤 ส่วนตัว</button>
            </div>
            {own[v.id].kind === 'personal' && <input className="input grow" aria-label={`ชื่อเจ้าของ ${v.name}`} placeholder="ชื่อเจ้าของรถ (ถ้าต้องการ)" value={own[v.id].name ?? ''} onChange={(e) => setOwn({ ...own, [v.id]: { kind: 'personal', name: e.target.value } })} />}
          </div>
        </div>))}
      <details style={{ border: '1px solid #ddd', borderRadius: 12, padding: 8 }} open={hist.length === 0}>
        <summary><b>📜 อัตราเดิม (ใช้กับวันก่อนวันเริ่มอัตราใหม่ · ตัวเลขย้อนหลังไม่เคลื่อน)</b></summary>
        {hist.map((h) => <p key={h.before} className="small" style={{ margin: '6px 0' }}>ก่อนวันที่ <b>{fmtDate(h.before)}</b>: {VEHICLES.map((v) => `${v.name.replace('รถ', '')} ${vehicleRate(h.vehicleFuel, v.id, h.fuelPerKm)}`).join(' · ')}</p>)}
        <div className="field"><label htmlFor="fh-d">วันที่เริ่มใช้อัตราใหม่ (วันก่อนหน้านี้ใช้อัตราเดิม)</label><input id="fh-d" type="date" className="input" value={hDate} onChange={(e) => setHDate(e.target.value)} /></div>
        {VEHICLES.map((v) => <div key={v.id} className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 4 }}><span style={{ flex: 1 }}>{v.name}</span><input className="input" style={{ width: 90 }} inputMode="decimal" aria-label={`อัตราเดิม ${v.name}`} value={hTxt[v.id]} onChange={(e) => setHTxt({ ...hTxt, [v.id]: e.target.value })} /><span className="small">บ./กม.</span></div>)}
        <button type="button" className="btn btn--block" onClick={saveHist}>💾 บันทึกอัตราเดิม</button>
      </details>
      {msg && <span className="small" role="status">{msg}</span>}
      <button type="button" className="btn btn--gold btn--block" onClick={save}>✓ บันทึกอัตราและปิด</button>
    </Sheet>
  )
}

/** รายงานค่าน้ำมันรายคัน: รายสัปดาห์ (ตัดยอดทุกสัปดาห์) · รายเดือน (แยกสัปดาห์) · รายปี (แยกเดือน) */
export function VehicleFuelReport({ ns = '' }: { ns?: string }) {
  const ok = useCanViewVisits()
  const adminEdit = useIsAdminZone()
  const visits = useVisits(true, ns)
  const fuelActs = useLiveActs(ns)
  const tl = useTripLogs(ns)
  const st = useSettings()
  const base = typeof st.settings.fuelPerKm === 'number' ? st.settings.fuelPerKm : 3.5
  const church: Coord | null = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const today = todayISO()
  const [mode, setMode] = useState<'week' | 'month' | 'year'>('week')
  const [anchor, setAnchor] = useState(today)
  const [rateSheet, setRateSheet] = useState(false)
  const range = useMemo(() => {
    const y = Number(anchor.slice(0, 4)), m = Number(anchor.slice(5, 7))
    if (mode === 'year') return { from: `${y}-01-01`, to: `${y}-12-31`, title: `ปี ${be(y)}` }
    if (mode === 'month') { const last = new Date(y, m, 0).getDate(); return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`, title: `${monthName(m)} ${be(y)}` } }
    const sun = sundayOf(addDays(anchor, -1)), a = addDays(sun, 1), b = addDays(sun, 7) // จันทร์–อาทิตย์ (ตรงกับตารางที่จบวันอาทิตย์)
    return { from: a, to: b, title: `สัปดาห์ ${a.slice(8)}/${a.slice(5, 7)} – ${b.slice(8)}/${b.slice(5, 7)}/${be(Number(b.slice(0, 4)))}` }
  }, [anchor, mode])
  const shift = (n: number) => {
    if (mode === 'week') return setAnchor(addDays(anchor, n * 7))
    const y = Number(anchor.slice(0, 4)), m = Number(anchor.slice(5, 7))
    if (mode === 'year') return setAnchor(`${y + n}-01-15`)
    const t = y * 12 + (m - 1) + n
    setAnchor(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-15`)
  }
  // รอบ = (วัน, รถ): จุดเช็คอินเรียงเวลา แยกรอบเมื่อห่าง > 3 ชม. · คริสตจักร → จุด → กลับ
  const trips = useMemo(() => buildTrips(visits.list, fuelActs.list, range.from, range.to, tl.list), [visits.list, fuelActs.list, tl.list, range])
  const chain = (pts: Coord[]) => (church ? [church, ...pts, church] : pts)
  const pairs = trips.slice(0, 120).flatMap((t) => { const c = chain(t.pts); return c.slice(1).map((p, i) => [c[i], p] as [Coord, Coord]) })
  const road = useRoadLegs(pairs)
  if (!ok) return <p className="empty">เฉพาะแอดมิน</p>
  const meters = (t: { pts: Coord[] }) => { const c = chain(t.pts); return c.slice(1).reduce((a, p, i) => a + (road(c[i], p)?.m ?? distanceM(c[i], p)), 0) }
  const rate = (id: string) => vehicleRate(st.settings.vehicleFuel, id, base)
  type Row = { key: string; label: string; m: Record<string, number>; /** ค่าน้ำมัน (บาทเต็ม ปัดต่อรอบ) */ b: Record<string, number> }
  const bucketKey = (date: string) => (mode === 'year' ? date.slice(0, 7) : mode === 'month' ? sundayOf(date) : date)
  const bucketLabel = (k: string) => (mode === 'year' ? `${monthName(Number(k.slice(5)))}` : mode === 'month' ? `สัปดาห์ ${k.slice(8)}/${k.slice(5, 7)}` : `${DAY_NAMES[new Date(k + 'T00:00:00Z').getUTCDay()]} ${Number(k.slice(8))}`)
  const rows = new Map<string, Row>()
  for (const t of trips) { const k = bucketKey(t.date); const r = rows.get(k) ?? { key: k, label: bucketLabel(k), m: {}, b: {} }; const mt = meters(t); r.m[t.vehicle] = (r.m[t.vehicle] ?? 0) + mt; r.b[t.vehicle] = (r.b[t.vehicle] ?? 0) + fuelBaht(mt, rateOn(st.settings, t.vehicle, t.date)); rows.set(k, r) }
  const tripsIn = tl.list.filter((x) => x.date >= range.from && x.date <= range.to && !x.qp) // ปักหมุดด่วนนับในรอบเส้นทางของวัน (trips) แล้ว
  for (const x of tripsIn) { const k = bucketKey(x.date); const r = rows.get(k) ?? { key: k, label: bucketLabel(k), m: {}, b: {} }; r.m[x.vehicle] = (r.m[x.vehicle] ?? 0) + x.km * 1000; r.b[x.vehicle] = (r.b[x.vehicle] ?? 0) + fuelBaht(x.km * 1000, rateOn(st.settings, x.vehicle, x.date)); rows.set(k, r) }
  const tripM = (id: string) => tripsIn.filter((x) => x.vehicle === id).reduce((a, x) => a + x.km * 1000, 0)
  const list = [...rows.values()].sort((a, b) => a.key.localeCompare(b.key))
  const vids = [...VEHICLES.map((v) => v.id), ''].filter((id) => trips.some((t) => t.vehicle === id) || tripsIn.some((x) => x.vehicle === id))
  const totM = (id: string) => list.reduce((a, r) => a + (r.m[id] ?? 0), 0)
  // ยอดที่ใช้จ่ายจริง = ชุดเดียวกับบัญชี (ปัดเป็นบาทเต็มต่อเจ้าของรถ/สัปดาห์/เดือน) · รถคริสตจักร/ไม่ระบุรถ ปัดเป็นบาทเต็ม
  const feeRows = fuelExpenses(fuelCharges({ trips: trips.map((t) => ({ date: t.date, vehicle: t.vehicle, meters: meters(t) })), tripLogs: tripsIn, settings: st.settings }))
  const ownerName = (id: string) => vehicleOwner(st.settings.vehicleOwner, id).name?.trim() || vehicleOf(id)?.name || id
  const personal = (id: string) => !!id && vehicleOwner(st.settings.vehicleOwner, id).kind !== 'church'
  const pay = (id: string) => (personal(id) ? feeRows.filter((r) => r.biller === ownerName(id)).reduce((a, r) => a + r.amount, 0) / 100 : list.reduce((a, r) => a + (r.b[id] ?? 0), 0))
  const grand = vids.reduce((a, id) => a + pay(id), 0)
  const name = (id: string) => vehicleOf(id)?.name ?? 'ไม่ระบุรถ'
  return (
    <section aria-label="รายงานค่าน้ำมันรายคัน">
      {rateSheet && <VehicleRateSheet onClose={() => setRateSheet(false)} />}
      <div className="seg seg--3 no-print" role="tablist" aria-label="ช่วงเวลา" style={{ marginBottom: 6 }}>
        {([['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['year', 'รายปี']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      <div className="no-print weekbar" style={{ margin: '0.2rem 0 0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="ย้อนหลัง" onClick={() => shift(-1)}>‹</button>
        <span className="small"><b>{range.title}</b></span>
        <button type="button" className="mini" aria-label="ถัดไป" onClick={() => shift(1)}>›</button>
      </div>
      {adminEdit && <button type="button" className="btn btn--block" style={{ marginBottom: 8 }} onClick={() => setRateSheet(true)}>⚙️ ตั้งค่าอัตราค่าน้ำมันรายคัน</button>}
      {vids.length === 0 ? <p className="empty">ไม่มีการเช็คอินในช่วงนี้</p> : (
        <>
          <div style={{ border: '2px solid #d6dbe8', borderRadius: 12, padding: 10, ...LIGHT, background: '#fff' }}>
            <b>⛽ สรุปค่าน้ำมันที่ต้องจ่าย · {range.title}</b>
            {vids.map((id) => (
              <div key={id || 'none'} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}>
                {vehicleOf(id) ? <img src={vehicleOf(id)!.img} alt={name(id)} style={{ width: 52, height: 34, objectFit: 'cover', borderRadius: 6, border: `3px solid ${inkOf(vehicleOf(id)!.color)}` }} /> : <span aria-hidden="true">🚗</span>}
                <span style={{ flex: 1, minWidth: 0 }}><b>{name(id)}</b> <small style={{ fontWeight: 700, color: vehicleOwner(st.settings.vehicleOwner, id).kind === 'church' ? '#1a73e8' : '#c2185b' }}>{vehicleOwner(st.settings.vehicleOwner, id).kind === 'church' ? '🏛 รถคริสตจักร' : `👤 รถส่วนตัว${vehicleOwner(st.settings.vehicleOwner, id).name ? ` · ${vehicleOwner(st.settings.vehicleOwner, id).name}` : ''}`}</small><br /><small className="muted">{km(Math.round(totM(id)))} × {rate(id)} บ./กม.{tripM(id) > 0 ? ` (เยี่ยม ${km(Math.round(totM(id) - tripM(id)))} + เดินทาง ${km(Math.round(tripM(id)))})` : ''}</small></span>
                <b style={{ fontSize: '1.1rem' }}>{bahtI(pay(id))}</b>
              </div>))}
            <div className="row row--between" style={{ paddingTop: 6 }}><span>🏛 คริสตจักรจ่ายเอง (รถคริสตจักร)</span><b>{bahtI(vids.filter((id) => !personal(id)).reduce((a, id) => a + pay(id), 0))}</b></div>
            <div className="row row--between"><span>👤 ต้องจ่ายคืนเจ้าของรถส่วนตัว</span><b style={{ color: '#c2185b' }}>{bahtI(vids.filter((id) => personal(id)).reduce((a, id) => a + pay(id), 0))}</b></div>
            <div className="row row--between" style={{ paddingTop: 6 }}><b>รวมทั้งหมด</b><b style={{ fontSize: '1.2rem' }}>{bahtI(grand)}</b></div>
          </div>
          <div style={{ overflowX: 'auto', marginTop: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', ...LIGHT, background: '#fff', fontSize: 14 }} aria-label="ตารางค่าน้ำมันแยกตามช่วง">
              <thead><tr><th style={{ textAlign: 'left', padding: 6, borderBottom: '2px solid #cfd6e4' }}>{mode === 'year' ? 'เดือน' : mode === 'month' ? 'สัปดาห์ (ตัดยอด)' : 'วัน'}</th>{vids.map((id) => <th key={id || 'n'} style={{ padding: 6, borderBottom: `3px solid ${vehicleOf(id)?.color ?? '#999'}` }}>{name(id).replace('รถ', '')}</th>)}</tr></thead>
              <tbody>
                {list.map((r) => <tr key={r.key}><td style={{ padding: 6, borderBottom: '1px solid #eee' }}>{r.label}</td>{vids.map((id) => <td key={id || 'n'} style={{ padding: 6, textAlign: 'right', borderBottom: '1px solid #eee' }}>{r.m[id] ? <>{km(Math.round(r.m[id]))}<br /><b>{bahtI(r.b[id] ?? 0)}</b></> : '—'}</td>)}</tr>)}
                <tr><td style={{ padding: 6, fontWeight: 800 }}>รวม</td>{vids.map((id) => <td key={id || 'n'} style={{ padding: 6, textAlign: 'right', fontWeight: 800 }}>{bahtI(pay(id))}</td>)}</tr>
              </tbody>
            </table>
          </div>
          {tripsIn.length > 0 && <div style={{ ...LIGHT, background: '#fff', border: '1.5px solid #d6dbe8', borderRadius: 12, padding: 8, marginTop: 8 }}><b>🚗 การเดินทางในช่วงนี้</b>{tripsIn.map((x) => <div key={x.id} className="row" style={{ gap: 6, alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #eee' }}><span style={{ flex: 1, minWidth: 0 }}>{Number(x.date.slice(8))}/{x.date.slice(5, 7)} · <b>{x.title}</b>{x.place ? ` · 📍 ${x.place}` : ''}{x.stops?.length ? ` · 🛣️ แวะ ${x.stops.map((q) => q.name).join(', ')}` : ''}{x.riders?.length ? ` · 👥 ${x.riders.join(', ')}` : ''} <small className="muted">· {name(x.vehicle)} · {km(Math.round(x.km * 1000))}ไป-กลับ · {bahtI(fuelBaht(x.km * 1000, rateOn(st.settings, x.vehicle, x.date)))}</small></span>{adminEdit && <button type="button" className="mini" aria-label={`ลบเที่ยว ${x.title}`} onClick={() => { if (window.confirm(`ลบการเดินทาง “${x.title}”?`)) tl.remove(x.id) }}>🗑</button>}</div>)}</div>}
          <p className="muted small">คำนวณจากระยะ คริสตจักร → จุดเช็คอิน → กลับ ตามถนนจริง (เส้นตรงถ้าคำนวณไม่ได้) เป็นค่าประมาณ ไม่ใช่ค่าน้ำมันที่จ่ายจริง</p>
          <p className="muted small">⛽ ค่าน้ำมันปัดเป็นบาทเต็มต่อรอบเดินทางตั้งแต่ต้นทาง ยอดทุกหน้าและบัญชีรวมจากตัวเลขเดียวกัน · ค่าน้ำมันของรถส่วนตัวนี้เข้า “รายจ่าย” และ “ต้องเบิก” ของการเงินให้อัตโนมัติ (ปัดเป็นบาทเต็ม แยกตามเจ้าของรถ สัปดาห์ละหนึ่งแถว) · รถคริสตจักรไม่นับ · เหรัญญิกกด “จ่ายแล้ว” ในหน้าจ่ายเมื่อจ่ายคืนเจ้าของรถ</p>
        </>
      )}
    </section>
  )
}

/** ฟอร์มบันทึกการเดินทาง: เลือกรถ · ไปทำอะไร · ปลายทาง · กด “เช็คอินปลายทาง” (ไม่ต้องกรอกพิกัด) · ไป-กลับ — แอดมินแก้ย้อนหลังได้ (กรอกพิกัด/กม.เอง) */
export function TripForm({ ns = '', initial, onClose }: { ns?: string; initial?: TripLog; onClose: () => void }) {
  const tl = useTripLogs(ns)
  const st = useSettings()
  const church: Coord | null = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const base = typeof st.settings.fuelPerKm === 'number' ? st.settings.fuelPerKm : 3.5
  const [vehicle, setVehicle] = useState(initial?.vehicle ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [placeName, setPlaceName] = useState(initial?.place ?? '')
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [kmTxt, setKmTxt] = useState(initial ? String(initial.km) : '')
  const [dest, setDest] = useState<Coord | null>(initial?.dest ?? null)
  const [destTxt, setDestTxt] = useState(initial?.dest ? formatCoord(initial.dest) : '')
  const [oneWay, setOneWay] = useState<number | null>(initial?.dest ? initial.km / (initial.roundTrip ? 2 : 1) : null)
  const [stops, setStops] = useState<{ lat: number; lng: number; name: string; at: number }[]>(initial?.stops ?? [])
  const [extraTxt, setExtraTxt] = useState(initial?.extraKm ? String(initial.extraKm) : '')
  const [stopTxt, setStopTxt] = useState<Record<number, string>>(() => Object.fromEntries((initial?.stops ?? []).map((x) => [x.at, formatCoord(x)])))
  const [destAt, setDestAt] = useState<number | undefined>(initial?.destAt)
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? [])
  const [photoBusy, setPhotoBusy] = useState(false)
  const [needCheckin, setNeedCheckin] = useState(false) // ป๊อปอัพเตือน: ยังไม่ได้เช็คอินปลายทาง
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const admin = !!initial // แก้ย้อนหลัง = แอดมินกรอกพิกัด/กม.เองได้
  const extraNum = Math.max(0, Number(extraTxt.replace(/,/g, '')) || 0)
  /** ระยะเส้นต่อเนื่อง คริสตจักร → ปลายทาง → จุดแวะ (ตามเวลา) → กลับคริสตจักร ตามถนนจริง (กม.) */
  const chainKm = async (d: Coord, sts: { lat: number; lng: number; at: number }[]): Promise<{ km: number; road: boolean }> => {
    const pts: Coord[] = [church!, d, ...[...sts].filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng)).sort((a, b) => a.at - b.at).map((x) => ({ lat: x.lat, lng: x.lng })), church!]
    let m = 0, allRoad = true
    for (let i = 1; i < pts.length; i++) { const r = await fetchRoad(pts[i - 1], pts[i]); if (!r) allRoad = false; m += r ? r.m : distanceM(pts[i - 1], pts[i]) }
    return { km: m / 1000, road: allRoad }
  }
  const recalc = async (d: Coord, sts: { lat: number; lng: number; at: number }[], extra: number) => {
    if (!church) { setErr('ยังไม่ได้ตั้งพิกัดคริสตจักร — แอดมินกรอกระยะ (กม.) เอง หรือตั้งพิกัดคริสตจักรในหน้ารายงานเส้นทาง'); return }
    setBusy(true)
    const r = await chainKm(d, sts)
    setOneWay(r.km); setKmTxt((r.km + extra).toFixed(1)); setBusy(false)
    setErr(r.road ? '' : 'คำนวณตามถนนไม่ได้ — ใช้ระยะเส้นตรงแทน')
  }
  const apply = async (c: Coord, at = Date.now()) => {
    setDest(c); setDestTxt(formatCoord(c)); setDestAt(at)
    await recalc(c, stops, extraNum)
  }
  const addStop = () => {
    if (!dest) return setErr('เช็คอินปลายทางก่อน แล้วจึงเพิ่มจุดแวะ')
    if (!navigator.geolocation) return setErr('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true); setErr('')
    navigator.geolocation.getCurrentPosition((p) => { setBusy(false); const ns2 = [...stops, { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6, name: '', at: Date.now() }]; setStops(ns2); void recalc(dest, ns2, extraNum) }, () => { setBusy(false); setErr('หาตำแหน่งไม่ได้ — เปิด GPS แล้วกดเช็คอินจุดแวะอีกครั้ง') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  /** แอดมิน: เพิ่มจุดแวะโดยพิมพ์พิกัดเอง (ยังไม่มีพิกัดจนกว่าจะกรอก) */
  const addStopManual = () => { if (!dest) return setErr('ใส่/เช็คอินปลายทางก่อน แล้วจึงเพิ่มจุดแวะ'); setStops([...stops, { lat: NaN, lng: NaN, name: '', at: Date.now() }]) }
  /** แอดมิน: แก้พิกัดจุดแวะ แล้วคำนวณระยะใหม่ */
  const setStopCoord = (i: number, txt: string, force = false) => {
    const c = parseCoords(txt); if (!c) { if (force) setErr('อ่านพิกัดจุดแวะไม่ได้'); return }
    const cur = stops[i]
    if (!force && Number.isFinite(cur.lat) && distanceM(c, cur) <= 20) return
    const ns2 = stops.map((y, j) => (j === i ? { ...y, lat: c.lat, lng: c.lng } : y)); setStops(ns2); setStopTxt((m) => ({ ...m, [cur.at]: formatCoord(c) })); if (dest) void recalc(dest, ns2, extraNum)
  }
  const removeStop = (i: number) => { const ns2 = stops.filter((_, j) => j !== i); setStops(ns2); if (dest) void recalc(dest, ns2, extraNum) }
  const checkin = () => {
    if (!navigator.geolocation) return setErr('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true); setErr('')
    navigator.geolocation.getCurrentPosition((p) => { setBusy(false); void apply({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }, Date.now()) }, () => { setBusy(false); setErr('หาตำแหน่งไม่ได้ — เปิด GPS และอนุญาตให้แอปใช้ตำแหน่ง แล้วกดเช็คอินอีกครั้ง') }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const kmNum = Number(kmTxt.replace(/,/g, ''))
  const rate = vehicleRate(st.settings.vehicleFuel, vehicle, base)
  const save = async () => {
    if (!vehicle) return setErr('เลือกรถก่อน')
    if (!title.trim()) return setErr('ใส่ว่าไปทำอะไร')
    if (!dest && !admin) { setErr(''); return setNeedCheckin(true) }
    if (!Number.isFinite(kmNum) || kmNum <= 0) return setErr('ยังไม่มีระยะทาง — กด “เช็คอินปลายทาง” หรือ (แอดมิน) กรอกกม.เอง')
    let d = dest
    let kmFinal = kmNum
    if (admin && destTxt.trim()) {
      d = parseCoords(destTxt); if (!d) return setErr('อ่านพิกัดไม่ได้')
      // พิกัดเปลี่ยนจากเดิม → คำนวณระยะตามถนนใหม่ให้อัตโนมัติก่อนบันทึก (กม.ที่ค้างจากพิกัดเก่าไม่ถูกใช้)
      const changed = !initial?.dest || distanceM(d, initial.dest) > 20
      if (changed && church) {
        setBusy(true)
        const r = await chainKm(d, stops)
        setBusy(false)
        kmFinal = Math.round((r.km + extraNum) * 10) / 10
        setKmTxt(kmFinal.toFixed(1)); setOneWay(r.km)
      }
    }
    const me = getMe()
    const rec: TripLog = { id: initial?.id ?? `trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, date, vehicle, title: title.trim(), ...(placeName.trim() ? { place: placeName.trim() } : {}), km: Math.round(kmFinal * 10) / 10, roundTrip: true, ...(d ? { dest: d } : {}), ...(photos.length ? { photos } : {}), ...(stops.some((x) => Number.isFinite(x.lat)) ? { stops: stops.filter((x) => Number.isFinite(x.lat)).map((x, i) => ({ ...x, name: x.name.trim() || `จุดแวะ ${i + 1}` })) } : {}), ...(extraNum > 0 ? { extraKm: extraNum } : {}), ...(destAt ? { destAt } : {}), by: initial?.by ?? me?.name ?? '', at: initial?.at ?? Date.now(), updated: 0 }
    if (tl.put([rec])) onClose(); else setErr('บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
  }
  return (
    <Sheet title={initial ? '✎ แก้การเดินทาง (แอดมิน)' : '🚗 บันทึกการเดินทาง'} onClose={onClose}>
      <p className="muted small" style={{ margin: 0 }}>รถคันไหนไป ค่าน้ำมันเป็นของคันนั้น · ถึงปลายทางแล้วกด “เช็คอินปลายทาง” ระบบคำนวณระยะให้เอง</p>
      <div className="field"><label>🚗 รถที่ใช้</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }} role="radiogroup" aria-label="รถ">
          {VEHICLES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={vehicle === c.id} onClick={() => setVehicle(c.id)} style={{ ...LIGHT, background: '#fff', padding: 3, borderRadius: 10, border: `3px solid ${vehicle === c.id ? inkOf(c.color) : '#d6dbe8'}`, font: 'inherit', textAlign: 'center' }}>
              <img src={c.img} alt={c.name} style={{ width: '100%', height: 44, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
              <div style={{ fontSize: 10.5, fontWeight: 700 }}>{c.name.replace('รถ', '')}{vehicle === c.id ? ' ✓' : ''}</div>
            </button>))}
        </div></div>
      <div className="field"><label htmlFor="tl-t">ไปทำอะไร (หมายเหตุ)</label><input id="tl-t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ไปสัมมนา · ไปรับของ" /></div>
      <div className="field"><label htmlFor="tl-pl">ปลายทาง (ชื่อสถานที่)</label><input id="tl-pl" className="input" value={placeName} onChange={(e) => setPlaceName(e.target.value)} placeholder="เช่น จ.ประจวบคีรีขันธ์ · กรุงเทพฯ" /></div>
      <div className="field"><label htmlFor="tl-d">วันที่</label><input id="tl-d" type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
      <button type="button" className="btn btn--gold btn--block" disabled={busy} onClick={checkin} style={{ fontSize: '1.05rem' }}>{busy ? 'กำลังหาตำแหน่ง/คำนวณ…' : dest ? '📍 เช็คอินปลายทางใหม่' : '📍 เช็คอินปลายทาง'}</button>
      {dest && <span className="small" role="status">✓ เช็คอินแล้ว{oneWay ? ` · ระยะทางไป ${oneWay.toFixed(1)} กม. × 2 (ไป-กลับ)` : ''} <a href={mapsLink(dest)} target="_blank" rel="noreferrer">เปิดแผนที่</a></span>}
      {admin && <div className="field"><label htmlFor="tl-c">พิกัดปลายทาง (แอดมินแก้ได้)</label><input id="tl-c" className="input" inputMode="decimal" value={destTxt} onChange={(e) => setDestTxt(e.target.value)} onBlur={() => { const c = parseCoords(destTxt); if (c && (!dest || distanceM(c, dest) > 20)) void apply(c) }} placeholder="เช่น 11.8124, 99.7973" />
        <button type="button" className="mini" style={{ marginTop: 4 }} disabled={busy} onClick={() => { const c = parseCoords(destTxt); if (c) void apply(c); else setErr('อ่านพิกัดไม่ได้') }}>🔄 คำนวณระยะใหม่จากพิกัดนี้</button></div>}
      <div className="field"><label htmlFor="tl-k">ระยะทางรวมที่นับค่าน้ำมัน (กม.){admin ? ' — แอดมินแก้เองได้' : ''}</label>
        <input id="tl-k" className="input" inputMode="decimal" value={kmTxt} readOnly={!admin} onChange={(e) => setKmTxt(e.target.value)} placeholder={admin ? 'เช่น 560' : 'ระบบคำนวณให้หลังเช็คอิน'} />
        {vehicle && Number.isFinite(kmNum) && kmNum > 0 && <span className="small" role="status">⛽ ประมาณ <b>{bahtI(fuelBaht(kmNum * 1000, rate))}</b> ({rate} บ./กม. · {vehicleOf(vehicle)?.name})</span>}</div>
      <div className="field"><label>🛣️ จุดแวะระหว่างทาง (ไม่บังคับ · ไม่กดก็ได้)</label>
        {stops.map((x, i) => (
          <div key={x.at} style={{ marginBottom: 6 }}>
            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
              <span aria-hidden="true">📍</span>
              <input className="input grow" aria-label={`ชื่อจุดแวะ ${i + 1}`} placeholder={`ชื่อจุดแวะ ${i + 1} เช่น แวะรับของที่ชะอำ`} value={x.name} onChange={(e) => setStops(stops.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
              <button type="button" className="mini" aria-label={`ลบจุดแวะ ${i + 1}`} onClick={() => removeStop(i)}>✕</button>
            </div>
            {admin && <div style={{ marginLeft: 26, marginTop: 4 }}>
              <label htmlFor={`tl-s${i}`} className="small">พิกัดจุดแวะ {i + 1} (แอดมินแก้ได้)</label>
              <input id={`tl-s${i}`} className="input" inputMode="decimal" value={stopTxt[x.at] ?? (Number.isFinite(x.lat) ? formatCoord(x) : '')} onChange={(e) => setStopTxt((m) => ({ ...m, [x.at]: e.target.value }))} onBlur={(e) => setStopCoord(i, e.target.value)} placeholder="เช่น 12.5684, 99.9577" />
              <button type="button" className="mini" style={{ marginTop: 4 }} disabled={busy} onClick={() => setStopCoord(i, stopTxt[x.at] ?? '', true)}>🔄 คำนวณระยะใหม่จากพิกัดนี้</button>
            </div>}
          </div>))}
        <button type="button" className="btn" disabled={busy || !dest} onClick={addStop}>＋ 📍 เช็คอินจุดแวะ (ที่จุดนั้น)</button>
        {admin && <button type="button" className="btn" style={{ marginTop: 6 }} disabled={busy || !dest} onClick={addStopManual}>＋ เพิ่มจุดแวะ (แอดมินพิมพ์พิกัดเอง)</button>}
        <label htmlFor="tl-x" className="small" style={{ display: 'block', marginTop: 6 }}>ระยะแวะเพิ่มที่ไม่ได้เช็คอิน (กม. · ไม่บังคับ)</label>
        <input id="tl-x" className="input" inputMode="decimal" value={extraTxt} placeholder="เช่น 8" onChange={(e) => { setExtraTxt(e.target.value); const ex = Math.max(0, Number(e.target.value.replace(/,/g, '')) || 0); if (oneWay != null) setKmTxt((oneWay + ex).toFixed(1)) }} />
      </div>
      <div className="field"><label>📷 ถ่ายรูป (ไม่บังคับ · สูงสุด {MAX_VISIT_PHOTOS} รูป)</label>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {photos.map((p) => (
            <span key={p} style={{ position: 'relative', display: 'inline-block' }}><MemberAvatar path={p} name="📷" size={72} />
              <button type="button" className="mini" aria-label="ลบรูป" style={{ position: 'absolute', top: -6, right: -6 }} onClick={() => { setPhotos((xs) => xs.filter((x) => x !== p)); void removeMemberPhotoFile(p) }}>✕</button></span>))}
          {photos.length < MAX_VISIT_PHOTOS && (
            <label className="act-btn" style={{ cursor: photoBusy ? 'wait' : 'pointer' }}>
              <span className="act-btn__ico" aria-hidden="true">📸</span><span>{photoBusy ? 'กำลังแนบ…' : 'ถ่ายรูป'}</span>
              <input type="file" accept="image/*" capture="environment" hidden disabled={photoBusy} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setPhotoBusy(true); try { const p = await uploadVisitPhoto(f); setPhotos((xs) => [...xs, p].slice(0, MAX_VISIT_PHOTOS)) } catch { setErr('แนบรูปไม่สำเร็จ ลองใหม่อีกครั้ง') } setPhotoBusy(false) }} />
            </label>)}
        </div></div>
      {err && <p role="alert" style={{ color: 'var(--bad)', margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => void save()} disabled={busy}>✓ บันทึกการเดินทาง</button>
      {needCheckin && <div role="alertdialog" aria-label="ต้องเช็คอินปลายทางก่อน" style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ ...LIGHT, background: '#fff', borderRadius: 16, padding: 18, maxWidth: 380, width: '100%', boxShadow: '0 10px 30px rgba(0,0,0,.5)' }}>
          <b style={{ fontSize: '1.15rem', color: '#a4262c' }}>⚠️ ต้องเช็คอินปลายทางก่อนบันทึก</b>
          <p style={{ margin: '8px 0 12px' }}>ยังไม่ได้กด <b>“📍 เช็คอินปลายทาง”</b> — ไปถึงที่หมายแล้วกดปุ่มเช็คอิน ระบบจึงรู้ตำแหน่งและคำนวณระยะทาง/ค่าน้ำมันให้ บันทึกโดยไม่เช็คอินไม่ได้</p>
          <button type="button" className="btn btn--gold btn--block" onClick={() => { setNeedCheckin(false); checkin() }}>📍 เช็คอินตอนนี้</button>
          <button type="button" className="btn btn--block" style={{ marginTop: 6 }} onClick={() => setNeedCheckin(false)}>ปิด</button>
        </div></div>}
    </Sheet>
  )
}
export function TripLogButton({ ns = '' }: { ns?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn btn--gold btn--block no-print" style={{ marginBottom: 8, fontSize: '1.05rem' }} onClick={() => setOpen(true)}>＋ 🚗 บันทึกการเดินทาง</button>
      {open && <TripForm ns={ns} onClose={() => setOpen(false)} />}
    </>
  )
}

/** หน้า “เดินทาง”: บันทึกการเดินทาง (ไปทำอะไร · รถคันไหน · ไปที่ไหน) + รายงานต่อรถ: ใช้น้ำมันกี่กม./กี่บาท และใครต้องได้เงินคืน */
export function VehicleTripsPage({ ns = '' }: { ns?: string }) {
  const adminEdit = useIsAdminZone()
  const tl = useTripLogs(ns)
  const st = useSettings()
  const base = typeof st.settings.fuelPerKm === 'number' ? st.settings.fuelPerKm : 3.5
  const [mode, setMode] = useState<'week' | 'month' | 'year'>('month')
  const [anchor, setAnchor] = useState(todayISO())
  const [rateSheet, setRateSheet] = useState(false)
  const [editTrip, setEditTrip] = useState<TripLog | null>(null)
  const y = Number(anchor.slice(0, 4)), m = Number(anchor.slice(5, 7))
  const range = mode === 'year' ? { from: `${y}-01-01`, to: `${y}-12-31`, title: `ปี ${be(y)}` }
    : mode === 'month' ? { from: `${y}-${String(m).padStart(2, '0')}-01`, to: `${y}-${String(m).padStart(2, '0')}-31`, title: `${monthName(m)} ${be(y)}` }
    : (() => { const sun = sundayOf(addDays(anchor, -1)), a = addDays(sun, 1), b = addDays(sun, 7); return { from: a, to: b, title: `สัปดาห์ ${a.slice(8)}/${a.slice(5, 7)} – ${b.slice(8)}/${b.slice(5, 7)}` } })()
  const shift = (n: number) => {
    if (mode === 'week') return setAnchor(addDays(anchor, n * 7))
    if (mode === 'year') return setAnchor(`${y + n}-01-15`)
    const t = y * 12 + (m - 1) + n
    setAnchor(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-15`)
  }
  const list = tl.list.filter((x) => x.date >= range.from && x.date <= range.to && !x.qp) // เที่ยวพิเศษ (ระยะที่บันทึกเอง) · ปักหมุดด่วนนับในรอบเส้นทางของวัน
  const vids = VEHICLES.map((v) => v.id).filter((id) => list.some((x) => x.vehicle === id))
  const rate = (id: string) => vehicleRate(st.settings.vehicleFuel, id, base)
  const sum = (id: string) => list.filter((x) => x.vehicle === id).reduce((a, x) => a + x.km, 0)
  const sumB = (id: string) => list.filter((x) => x.vehicle === id).reduce((a, x) => a + fuelBaht(x.km * 1000, rateOn(st.settings, id, x.date)), 0)
  const own = (id: string) => vehicleOwner(st.settings.vehicleOwner, id)
  return (
    <section aria-label="เดินทาง">
      {rateSheet && <VehicleRateSheet onClose={() => setRateSheet(false)} />}
      {adminEdit && <TripLogButton ns={ns} />}
      {editTrip && <TripForm ns={ns} initial={editTrip} onClose={() => setEditTrip(null)} />}
      <div className="seg seg--3 no-print" role="tablist" aria-label="ช่วงเวลา" style={{ marginBottom: 6 }}>
        {([['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['year', 'รายปี']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      <div className="no-print weekbar" style={{ margin: '0.2rem 0 0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="ย้อนหลัง" onClick={() => shift(-1)}>‹</button>
        <span className="small"><b>{range.title}</b></span>
        <button type="button" className="mini" aria-label="ถัดไป" onClick={() => shift(1)}>›</button>
      </div>
      {list.length === 0 ? <p className="empty">ยังไม่มีการเดินทางในช่วงนี้ — กดปุ่มด้านบนเพื่อบันทึก</p> : (
        <>
          <div style={{ ...LIGHT, background: '#fff', border: '2px solid #d6dbe8', borderRadius: 12, padding: 10 }}>
            <b>⛽ ใช้น้ำมันเท่าไหร่ · ใครได้เงินคืน ({range.title})</b>
            {vids.map((id) => {
              const o = own(id), tot = sumB(id)
              return (
                <div key={id} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}>
                  <img src={vehicleOf(id)!.img} alt={vehicleOf(id)!.name} style={{ width: 52, height: 34, objectFit: 'cover', borderRadius: 6, border: `3px solid ${inkOf(vehicleOf(id)!.color)}` }} />
                  <span style={{ flex: 1, minWidth: 0 }}><b>{vehicleOf(id)!.name}</b><br /><small className="muted">{km(Math.round(sum(id) * 1000))} × {rate(id)} บ./กม.</small><br /><small style={{ fontWeight: 700, color: o.kind === 'church' ? '#1a73e8' : '#c2185b' }}>{o.kind === 'church' ? '🏛 รถคริสตจักร — คริสตจักรจ่ายค่าน้ำมันเอง' : `👤 จ่ายคืนเจ้าของรถ${o.name ? `: ${o.name}` : ''}`}</small></span>
                  <b style={{ fontSize: '1.1rem' }}>{bahtI(tot)}</b>
                </div>)
            })}
            <div className="row row--between" style={{ paddingTop: 6 }}><span>👤 ต้องจ่ายคืนเจ้าของรถส่วนตัว</span><b style={{ color: '#c2185b' }}>{bahtI(vids.filter((id) => own(id).kind !== 'church').reduce((a, id) => a + sumB(id), 0))}</b></div>
            <div className="row row--between"><span>🏛 คริสตจักรจ่ายเอง (รถคริสตจักร)</span><b>{bahtI(vids.filter((id) => own(id).kind === 'church').reduce((a, id) => a + sumB(id), 0))}</b></div>
          </div>
          <div style={{ ...LIGHT, background: '#fff', border: '1.5px solid #d6dbe8', borderRadius: 12, padding: 8, marginTop: 8 }}>
            <b>🚗 รายการเดินทาง</b>
            {list.map((x) => (
              <div key={x.id} className="row" style={{ gap: 6, alignItems: 'center', padding: '5px 0', borderBottom: '1px solid #eee' }}>
                <img src={vehicleOf(x.vehicle)?.img} alt="" style={{ width: 44, height: 28, objectFit: 'cover', borderRadius: 5, border: `2px solid ${inkOf(vehicleOf(x.vehicle)?.color ?? '#999')}` }} />
                {x.photos?.[0] ? <MemberAvatar path={x.photos[0]} name="📷" size={44} /> : null}<span style={{ flex: 1, minWidth: 0 }}>{Number(x.date.slice(8))}/{x.date.slice(5, 7)} · <b>{x.title}</b>{x.place ? ` · 📍 ${x.place}` : ''}{x.riders?.length ? ` · 👥 ${x.riders.join(', ')}` : ''}<br /><small className="muted">{vehicleOf(x.vehicle)?.name} · {km(Math.round(x.km * 1000))}ไป-กลับ · {bahtI(fuelBaht(x.km * 1000, rateOn(st.settings, x.vehicle, x.date)))}{x.by ? ` · บันทึกโดย ${x.by}` : ''}</small></span>
                {adminEdit && <button type="button" className="mini" aria-label={`แก้ ${x.title}`} onClick={() => setEditTrip(x)}>✎</button>}
                {adminEdit && <button type="button" className="mini" aria-label={`ลบ ${x.title}`} onClick={() => { if (window.confirm(`ลบการเดินทาง “${x.title}”?`)) tl.remove(x.id) }}>🗑</button>}
              </div>))}
          </div>
        </>
      )}
      {adminEdit && <button type="button" className="btn btn--block no-print" style={{ marginTop: 8 }} onClick={() => setRateSheet(true)}>⚙️ ตั้งอัตราค่าน้ำมัน / เจ้าของรถ</button>}
      <p className="muted small">ระยะทางตามที่บันทึก × อัตราของรถคันนั้น เป็นค่าประมาณสำหรับจ่ายคืน</p>
    </section>
  )
}
