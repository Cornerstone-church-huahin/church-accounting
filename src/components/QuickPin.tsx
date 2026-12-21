import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import VisitorPick from './VisitorPick'
import PointEditor, { type PtRef } from './PointEditor'
import VehicleCards from './VehicleCards'
import { useRole } from '../lib/members'
import NoCarToggle from './NoCarToggle'
import { slotOfTime } from '../lib/pinSync'
import { activityId } from '../lib/activityLines'
import { LIGHT } from '../lib/lightBox'
import { useLiveActs, useSettings, useTripLogs, useVisitPlans, useVisits } from '../lib/data'
import { numberRounds } from '../lib/dayStops'
import { SLOTS } from '../lib/visitPlan'
import { getMe, isWorkStaffOnly } from '../lib/access'
import { GAP_MS, lastAtOf, placePoint, rebuildTrip, roundBreaks, tripPoints, type Pt } from '../lib/pinOps'
import { mapsLink, type Coord } from '../lib/geo'
import { addDays, fmtDate, todayISO } from '../lib/money'
import { NO_CAR, actVehicle, inkOf, vehicleLabel, vehicleOf } from '../lib/vehicles'
import type { TripLog } from '../lib/types'
import VisitCamera, { type Shot } from './VisitCamera'
import MemberAvatar from './MemberAvatar'
import { uploadVisitPhoto } from '../lib/visitPhoto'
import { removeMemberPhotoFile } from '../lib/memberPhoto'

const KEY = 'acct.qp.vehicle'
const tm = (at: number) => new Date(at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
/** ไอคอนประเภทการไป — แตะแล้วปักหมุดทันที (ไม่ใช่ทุกครั้งที่ออกไปคือการเยี่ยม) */
const KINDS: [string, string, string][] = [['🏠', 'เยี่ยม', 'เยี่ยม'], ['🎈', 'กิจกรรม', 'กิจกรรม'], ['✝️', 'พันธกิจ', 'พันธกิจ'], ['🤝', 'ประชุม', 'ประชุม'], ['🛒', 'ธุระ/รับของ', 'ธุระ'], ['🚗', 'อื่น ๆ', 'อื่น ๆ']]
/**
 * ปักหมุดด่วน (เฉพาะแอดมิน): เลือกรถ → ถึงจุดไหนกดปักหมุดทันที · ปักได้หลายจุดในรอบเดียว
 * กลับแล้วกด “จบรอบ” · ระยะ (คริสตจักร → จุด 1 → 2 … → กลับ) และค่าน้ำมันคำนวณจากข้อมูลชุดเดียวกับรายงานค่าน้ำมัน
 */
export default function QuickPin({ initVehicle, ns = '', embedded = false, simple = false }: { /** แบบย่อ (เช็คอินงานต้องใช้รถ): เหลือช่องเดียว “ทำอะไร” · ซ่อนติ๊กไม่ใช้รถ/สถานที่/ผู้เดินทาง */ simple?: boolean; /** เปิดจากหน้าอื่น: เลือกรถของรอบนั้นไว้ให้ */ initVehicle?: string; /** ชุดข้อมูล (ตารางงาน/การเยี่ยมใหม่ใช้ -lab) */ ns?: string; /** ฝังในหน้าต่างอื่น: ไม่แสดงข้อความหัว ชื่อผู้บันทึก และไอคอนประเภทด้านบน */ embedded?: boolean } = {}) {
  const tl = useTripLogs(ns)
  const acts = useLiveActs(ns)
  const visits = useVisits(true, ns)
  const admin = useRole() === 'admin' && !isWorkStaffOnly()
  const [pe, setPe] = useState<{ edit: PtRef } | null>(null)
  const st = useSettings()
  const church: Coord | null = typeof st.settings.churchLat === 'number' && typeof st.settings.churchLng === 'number' ? { lat: st.settings.churchLat, lng: st.settings.churchLng } : null
  const [vehicle, setVehicleS] = useState(() => { if (initVehicle) return initVehicle; try { return localStorage.getItem(KEY) ?? '' } catch { return '' } })
  const vehicleSel = vehicle
  const setVehicle = (v: string) => { setVehicleS(v); try { localStorage.setItem(KEY, v) } catch { /* ignore */ } }
  const [name, setName] = useState('')
  const [where, setWhere] = useState('') // งานภายนอก: สถานที่ (ไม่บังคับ)
  const [pickMode, setPickMode] = useState<'continue' | 'new'>('continue') // งานภายนอก: เลือกต่อเนื่อง/เริ่มใหม่ก่อน แล้วกดเช็คอิน
  const me = getMe()
  const [riders, setRiders] = useState<string[]>(() => { try { const r = localStorage.getItem('acct.qp.riders'); return r ? JSON.parse(r) : me?.name ? [me.name] : [] } catch { return me?.name ? [me.name] : [] } })
  const setRidersS = (v: string[]) => { setRiders(v); try { localStorage.setItem('acct.qp.riders', JSON.stringify(v)) } catch { /* ignore */ } }
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const today = todayISO()
  const mine = tl.list.filter((x) => x.qp && x.date === today && x.vehicle === vehicle)
    const stale = (t: TripLog) => Date.now() - lastAtOf(t) > GAP_MS // ไม่ปักเพิ่มเกิน 3 ชม. = จบรอบเอง
  const open = [...mine].reverse().find((x) => !x.closed && !stale(x))
  // แบบย่อ: “ต่อเนื่อง” = ใช้รถคันเดิมของรอบที่ยังเปิดอยู่วันนี้ (ไม่ต้องเลือกรถ) · “เริ่มใหม่” = ต้องเลือกรถ
  const lastOpen = [...tl.list].filter((x) => x.qp && x.date === today && !x.closed && !stale(x)).sort((a, b) => lastAtOf(b) - lastAtOf(a))[0]
  const [review, setReview] = useState(false)
  const noCarMode = simple && initVehicle === NO_CAR // งานไม่ใช้รถ: หน้าตา/ขั้นตอนเหมือนงานใช้รถ แต่ไม่มีรถ
  const [changeCar, setChangeCar] = useState(false) // แบบย่อ: รถที่เลือกถูกล็อกแสดงคันเดียว · กด “เปลี่ยนรถ” เพื่อเลือกใหม่
  const [editing, setEditing] = useState(false) // ป๊อปอัพตรวจ: false = สรุปอ่านอย่างเดียว · true = แก้รถ/ประเภท/ข้อความ
  const [inited, setInited] = useState(false)
  const [photos, setPhotos] = useState<string[]>([]) // รูปแนบ (ถ่าย/เลือกจากอัลบั้ม) สูงสุด 2
  const [cam, setCam] = useState(false)
  const [upBusy, setUpBusy] = useState(false)
  const addPhoto = async (f: File) => {
    setUpBusy(true); setMsg('')
    try { const p = await uploadVisitPhoto(f); setPhotos((xs) => [...xs, p].slice(0, 2)) } catch { setMsg('แนบรูปไม่สำเร็จ ลองใหม่อีกครั้ง') }
    setUpBusy(false)
  }
  const dropPhoto = (p: string) => { setPhotos((xs) => xs.filter((x) => x !== p)); void removeMemberPhotoFile(p) }
  useEffect(() => {
    if (!simple || inited) return
    setInited(true)
    if (noCarMode) { setPickMode('new'); setVehicleS(NO_CAR); return }
    if (lastOpen) { setPickMode('continue'); setVehicleS(lastOpen.vehicle) } else { setPickMode('new'); setVehicleS('') }
  }, [simple, inited, lastOpen])
  const choose = (k: 'continue' | 'new') => {
    setPickMode(k); setMsg('')
    if (!simple || noCarMode) return
    if (k === 'continue' && lastOpen) setVehicleS(lastOpen.vehicle) // เริ่มใหม่ = คงรถที่เลือกไว้ (ล็อกคู่กับประเภท)
  }
  /** แบบย่อ: ตรวจความพร้อมแล้วเปิดป๊อปอัพทบทวนก่อนเช็คอินจริง */
  const askReview = () => { setMsg(''); setEditing(!name.trim() || (!noCarMode && (!vehicle || (pickMode === 'continue' && !lastOpen)))); setReview(true) }
  /** ยืนยันในป๊อปอัพ: ตรวจครบแล้วจึงเช็คอินจริง */
  const confirmReview = () => {
    if (!noCarMode && pickMode === 'continue' && !lastOpen) return (setEditing(true), setMsg('วันนี้ยังไม่มีรอบเดิม — เลือก “เริ่มใหม่” แล้วเลือกรถ'))
    if (!noCarMode && !vehicle) return (setEditing(true), setMsg('เลือกรถก่อน'))
    if (!name.trim()) return (setEditing(true), setMsg('เขียนก่อนว่าทำอะไร'))
    setMsg(''); setReview(false); pin(pickMode, undefined, noCarMode)
  }
  const plans = useVisitPlans(ns)
  const plan = plans.of(today)
  const slotRank = (x: { slot?: string }) => SLOTS.findIndex((q) => q.k === x.slot)
  const planNames = [...plan.items].sort((a, b) => a.g - b.g || slotRank(a) - slotRank(b)).map((x) => x.name).filter(Boolean)
  const planPlaces = [...new Set(Object.values(plan.places ?? {}).flat().map((x) => String(x).trim()).filter(Boolean))]
  const points = tripPoints
  const pinned = new Set(mine.flatMap((t) => points(t).map((x) => x.name)))

  const save = async (t: TripLog, pts: Pt[]) => tl.put([await rebuildTrip(t, pts, church)])
  /** mode: continue = ปักต่อเนื่อง (จุดถัดไปของรอบ) · new = เริ่มรอบใหม่ — ทั้งสองใช้ฟังก์ชันกลาง placePoint เดียวกับหน้าเส้นทางรถ */
  // เริ่มรอบใหม่ = เปิดโหมดรอ (ยังไม่สร้างอะไร) → กรอกข้อมูลแล้วกดเช็คอิน/แตะไอคอน/ชื่อนัด จึงจะเกิดรอบใหม่
  const [fresh, setFreshS] = useState(false)
  const [prevVeh, setPrevVeh] = useState('')
  /** เปิดโหมดเริ่มรอบใหม่: ล้างรถที่ติ๊กไว้ → เริ่มที่ “ไม่ใช้รถ” (ติ๊กรถใหม่ถ้าใช้) · ปิดโหมด: คืนรถเดิม */
  const setFresh = (on: boolean) => { if (on === fresh) return; setKindSel(null); setFreshS(on); if (on) { setPrevVeh(vehicle); setVehicleS(NO_CAR) } else setVehicleS(prevVeh) }
  const [kindSel, setKindSel] = useState<string | null>(null) // โหมดเริ่มรอบใหม่: แตะประเภท = เลือกเฉย ๆ ยังไม่บันทึก
  const pickLabel = () => (fresh && kindSel ? (name.trim() ? `${kindSel} · ${name.trim()}` : kindSel) : name)
  const pin = (m?: 'continue' | 'new', given?: string, forceNoCar?: boolean) => {
    const mode = m ?? (fresh ? 'new' : 'continue')
    const vehicle = forceNoCar ? NO_CAR : vehicleSel
    if (!vehicle) return setMsg('เลือกรถก่อน')
    if (simple && vehicle !== NO_CAR && !(given ?? pickLabel()).trim()) return setMsg('เขียนก่อนว่าทำอะไร')
    if (vehicle === NO_CAR) {
      if (!(given ?? pickLabel()).trim()) return setMsg(embedded ? 'ใส่ชื่อกิจกรรมก่อน' : 'ใส่ชื่อกิจกรรมก่อน (หรือแตะประเภทด้านบน)')
      if (!forceNoCar && !window.confirm('กิจกรรมนี้ไม่ได้ใช้รถใช่หรือไม่?\n\nตกลง = ไม่ใช้รถ (เช็คอินเลย)\nยกเลิก = กลับไปติ๊กเลือกรถ')) return
    }
    if (!navigator.geolocation) return setMsg('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    setBusy(true); setMsg('')
    navigator.geolocation.getCurrentPosition(async (p) => {
      const at = Date.now()
      const c = { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }
      const base = (given ?? pickLabel()).trim()
      const placeTxt = embedded && given === undefined ? where.trim() : ''
      const label = placeTxt ? `${base} · ${placeTxt}` : base
      try {
        if (vehicle === NO_CAR) { // ไม่ใช้รถ: บันทึกเป็นกิจกรรมที่เช็คอิน (อยู่ในกลุ่ม “ไม่ใช้รถ” ไม่นับเส้นทาง/ค่าน้ำมัน)
          const slot = slotOfTime(at)
          const ok = acts.put([{ id: activityId(today, slot, base), date: today, slot, text: base, by: me?.name ?? '', at, photos, ...(placeTxt ? { place: placeTxt } : {}), vehicle: NO_CAR, doers: riders, checkin: c, updated: 0 }])
          const cur = plans.items.find((x) => x.id === `plan-${today}` && !x.deleted)
          const lines = (cur?.slotNotes?.[slot] ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
          if (ok && !lines.includes(base)) plans.put([{ ...(cur ?? { id: `plan-${today}`, date: today, items: [], groups: 1, names: {}, v: 2 }), slotNotes: { ...(cur?.slotNotes ?? {}), [slot]: [...lines, base].join('\n') }, updated: 0 } as typeof plans.items[number]])
          if (ok) { setMsg('✓ เช็คอินแล้ว (ไม่ใช้รถ)'); setName(''); setWhere(''); setPhotos([]); setKindSel(null); setFresh(false) } else setMsg('บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
          return
        }
        const r = await placePoint({ trips: tl.list, mode, vehicle, date: today, point: { ...c, name: label, at, ...(me?.name ? { by: me.name } : {}), ...(photos.length ? { photos } : {}) }, riders, by: me?.name ?? '', church })
        if (r.status === 'dup') setMsg(mode === 'new' ? '📍 เพิ่งเริ่มรอบใหม่ที่จุดนี้แล้ว — ไม่สร้างซ้ำ' : `📍 จุดนี้ปักไว้แล้ว (“${r.dup.name}”${r.dup.by ? ` โดย ${r.dup.by}` : ''}) — ไม่ปักซ้ำ · ถ้าต้องการเปลี่ยนชื่อจุด แก้ได้ที่หน้า 6. เส้นทางรถ`)
        else if (!tl.put(r.puts)) setMsg('บันทึกไม่ได้ (สิทธิ์ไม่พอ)')
        else { setMsg(r.mode === 'new' ? '✓ เริ่มรอบใหม่แล้ว — ปักหมุดจุดที่ 1' : `✓ ปักหมุดจุดที่ ${r.no} แล้ว`); setName(''); setWhere(''); setPhotos([]); setKindSel(null); setFresh(false) }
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
  type Ref = { pin?: { t: TripLog; i: number }; label: string; icon: string; at: number; c: Coord; vehicle: string; edit?: PtRef }
  const dayStops: { at: number; vehicle: string; ref: Ref }[] = []
  for (const t of tl.list) if (t.date === day && t.dest) points(t).forEach((x, i) => dayStops.push({ at: x.at, vehicle: t.vehicle, ref: { pin: t.qp ? { t, i } : undefined, label: x.name, icon: t.qp ? '📍' : '🚗', at: x.at, c: x, vehicle: t.vehicle, edit: { k: 'trip', id: t.id, i } } }))
  for (const a of acts.list) if (a.date === day && a.checkin && actVehicle(a) !== NO_CAR) dayStops.push({ at: a.at, vehicle: a.vehicle ?? '', ref: { label: `${a.text}${a.place ? ` · ${a.place}` : ''}`, icon: '📋', at: a.at, c: a.checkin, vehicle: a.vehicle ?? '', edit: { k: 'act', id: a.id } } })
  const visitAt = new Map<number, { names: string[]; ids: string[]; vehicle: string; c: Coord }>()
  for (const v of visits.list) if (v.date === day && v.checkin && v.vehicle !== NO_CAR) { const g = visitAt.get(v.checkin.at) ?? { names: [], ids: [], vehicle: v.vehicle ?? '', c: v.checkin }; g.ids.push(v.id); g.names.push(v.memberName.replace(/^place:/, '')); visitAt.set(v.checkin.at, g) }
  for (const [at, g] of visitAt) dayStops.push({ at, vehicle: g.vehicle, ref: { label: g.names.join(', '), icon: '🏠', at, c: g.c, vehicle: g.vehicle, edit: { k: 'visit', ids: g.ids } } })
  const rounds = numberRounds(dayStops, GAP_MS, roundBreaks(tl.list, day))
  const noCar = acts.list.filter((a) => a.date === day && a.checkin && actVehicle(a) === NO_CAR).sort((p, q) => p.at - q.at) // ไม่ใช้รถ: ไม่อยู่ในเส้นทาง ไม่มีเลขจุด
  const dayLabel = day === today ? 'วันนี้' : fmtDate(day)
  return (
    <section aria-label="ปักหมุดด่วน" style={embedded ? { display: 'grid', gap: 14 } : undefined}>
      {!embedded && <div role="note" style={{ ...LIGHT, background: '#fff3cd', border: '1.5px dashed #e0b100', borderRadius: 12, padding: '6px 10px', marginBottom: 8, fontSize: '0.9rem' }}>
        📌 ถึงจุดไหนก็เลือกรถแล้วกดปักหมุดได้ทันที · เห็นตามสิทธิ์ของแต่ละคน (ปักหมุดได้เฉพาะผู้มีสิทธิ์บันทึกงานอภิบาล)
      </div>}
      {!church && <p className="empty" role="alert">ยังไม่ได้ตั้งพิกัดคริสตจักร — ระยะจะนับเฉพาะระหว่างจุดที่ปัก (ตั้งพิกัดคริสตจักรได้ในหน้ารายงานเส้นทาง)</p>}
      {simple ? (
        <>
          {/* แบบย่อ: เห็นปุ่ม เริ่มใหม่ / ต่อเนื่อง ก่อนเสมอ → เริ่มใหม่ = เลือกรถทันที · ต่อเนื่อง = รถคันเดิม + ไอคอนเปลี่ยนรถเล็ก ๆ */}
          {!noCarMode && <div role="radiogroup" aria-label="เลือกว่าจะปักต่อเนื่องหรือเริ่มรอบใหม่" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
            {([['new', '🚩', 'เริ่มใหม่', noCarMode ? 'เริ่มกิจกรรมใหม่' : 'เริ่มรอบใหม่ จุดที่ 1'], ['continue', '📍', 'ต่อเนื่อง', noCarMode ? `กิจกรรมถัดไปของวัน (ข้อที่ ${noCar.length + 1})` : `จุดที่ ${lastOpen ? points(lastOpen).length + 1 : 1} ของรอบเดิม`]] as const).map(([k, ico, nm, sub]) => {
              const on = pickMode === k
              return (
                <button key={k} type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => { choose(k); setChangeCar(false) }}
                  style={{ border: on ? '3px solid #c9a227' : '2px solid #c3cbdb', background: on ? '#fff3c4' : '#fff', color: '#1a2b4c', borderRadius: 14, padding: '12px 6px', font: 'inherit', fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.3 }}>
                  <span aria-hidden="true" style={{ fontSize: 24, display: 'block' }}>{ico}</span>{nm}{on ? ' ✓' : ''}<span className="small" style={{ display: 'block', fontWeight: 600 }}>{sub}</span>
                </button>)
            })}
          </div>}
          {noCarMode ? <p style={{ margin: '0 0 8px', fontWeight: 800 }}>🚫 ไม่ใช้รถ</p> : <div style={{ marginBottom: 8 }}>
            {pickMode === 'new' || changeCar
              ? <VehicleCards value={vehicle} onChange={(id) => { setVehicleS(id); setChangeCar(false) }} />
              : lastOpen
                ? <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '3px solid #c0262c', borderRadius: 12, padding: 8 }}>
                    {vehicleOf(vehicle)?.img && <img src={vehicleOf(vehicle)!.img} alt={vehicleLabel(vehicle)} style={{ width: 96, height: 58, objectFit: 'cover', borderRadius: 8 }} />}
                    <b style={{ flex: 1, color: inkOf(vehicle) }}>{vehicleLabel(vehicle)} ✓</b>
                    <button type="button" className="mini" aria-label="เปลี่ยนรถ" title="เปลี่ยนรถ" onClick={() => setChangeCar(true)}>🔁</button>
                  </div>
                : <p className="small muted" style={{ margin: 0 }}>วันนี้ยังไม่มีรอบเดิม — เลือก “เริ่มใหม่” แล้วเลือกรถ</p>}
          </div>}
        </>
      ) : (
      <div className="field"><label>🚗 รถที่ใช้</label>
        {simple && pickMode === 'continue' && lastOpen
          ? <p style={{ margin: '4px 0', fontWeight: 800 }}>รถคันเดิมของรอบนี้: <span style={{ color: inkOf(lastOpen.vehicle) }}>{vehicleLabel(lastOpen.vehicle)}</span> <span className="small muted">(ระบบใช้ให้เอง)</span></p>
          : simple && vehicleOf(vehicle) && !changeCar
            ? <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '3px solid #c0262c', borderRadius: 12, padding: 8 }}>
                <img src={vehicleOf(vehicle)!.img} alt={vehicleLabel(vehicle)} style={{ width: 120, height: 72, objectFit: 'cover', borderRadius: 8 }} />
                <b style={{ flex: 1, color: inkOf(vehicle) }}>{vehicleLabel(vehicle)} ✓ <span className="small muted">(ล็อกไว้)</span></b>
                <button type="button" className="mini" onClick={() => setChangeCar(true)}>เปลี่ยนรถ</button>
              </div>
            : <VehicleCards value={vehicle} onChange={(id) => { setChangeCar(false); if (fresh) setVehicleS(id); else setVehicle(id) }} />}
        {(fresh || embedded) && !simple && <NoCarToggle value={vehicle} onChange={embedded ? setVehicle : setVehicleS} />}</div>
      )}
      {!embedded && me?.name && <p className="small" style={{ margin: '0 0 6px' }}>✍️ ผู้บันทึก: <b>{me.name}</b> <span className="muted">(ระบบใส่ให้เองตามผู้ล็อกอิน)</span></p>}
      {!embedded && <div role="group" aria-label="ไปทำอะไร — แตะไอคอนเพื่อปักหมุดทันที" style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0' }}>
        {KINDS.map(([ico, label, short]) => (
          <button key={label} type="button" className="btn" title={label} aria-label={fresh ? `เลือกประเภท: ${label}` : `ปักหมุด: ${label}`} disabled={busy || !vehicle} onClick={() => (fresh ? setKindSel(kindSel === label ? null : label) : pin(undefined, name.trim() ? `${label} · ${name.trim()}` : label))} aria-pressed={fresh ? kindSel === label : undefined} style={{ flex: 1, minWidth: 0, padding: '3px 0 2px', borderRadius: 10, ...(fresh && kindSel === label ? { outline: '3px solid #d4af37', outlineOffset: 1 } : {}), display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}>
            <span aria-hidden="true" style={{ fontSize: 20 }}>{ico}</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{short}</span>
          </button>))}
      </div>}
      {!fresh && (planNames.length > 0 || planPlaces.length > 0) && (
        <div className="field"><label>📅 นัดของวันนี้ — แตะชื่อเพื่อปักหมุดทันที</label>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {planNames.map((n) => <button key={`n-${n}`} type="button" className="btn" disabled={busy || !vehicle} style={{ opacity: pinned.has(n) ? 0.55 : 1 }} onClick={() => pin(undefined, n)}>{pinned.has(n) ? '✓ ' : '📍 '}{n}</button>)}
            {planPlaces.map((n) => <button key={`p-${n}`} type="button" className="btn" disabled={busy || !vehicle} style={{ opacity: pinned.has(n) ? 0.55 : 1 }} onClick={() => pin(undefined, n)}>{pinned.has(n) ? '✓ ' : '📌 '}{n}</button>)}
          </div>
          {!vehicle && <span className="small muted">เลือกรถก่อน แล้วแตะชื่อได้เลย</span>}
        </div>)}
      <div className="field"><label htmlFor="qp-n">{simple ? '📝 ทำอะไร' : `ชื่อกิจกรรมของจุดนี้${open ? ' (ไม่พิมพ์ = ใช้ชื่อจุดที่ 1)' : ''}`}</label>
        <input id="qp-n" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={simple ? 'เช่น ส่งหนังสือที่เทศบาล · ประชุมประสานงาน · รับของ' : open ? 'ไม่พิมพ์ก็ได้' : embedded ? 'เช่น ประชุม · ส่งหนังสือ · ประสานงาน' : 'เช่น เยี่ยมครอบครัว… · ประชุมที่…'} /></div>
      {simple && (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 8px' }}>
          <button type="button" className="btn" disabled={upBusy || photos.length >= 2} onClick={() => setCam(true)} aria-label="ถ่ายรูป" style={{ fontSize: 22, padding: '8px 14px' }}>📷 <small>ถ่ายรูป</small></button>
          <label className="btn" aria-label="แนบรูปจากอัลบั้ม" style={{ cursor: 'pointer', fontSize: 22, padding: '8px 14px', opacity: upBusy || photos.length >= 2 ? 0.5 : 1 }}>🖼️ <small>แนบรูป</small>
            <input type="file" accept="image/*" hidden disabled={upBusy || photos.length >= 2} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addPhoto(f) }} />
          </label>
          {upBusy && <span className="muted small">กำลังแนบรูป…</span>}
          {photos.map((p) => <span key={p} style={{ position: 'relative', display: 'inline-block' }}><MemberAvatar path={p} name="📷" size={56} /><button type="button" className="mini" aria-label="ลบรูป" onClick={() => dropPhoto(p)} style={{ position: 'absolute', top: -6, right: -6 }}>✕</button></span>)}
        </div>
      )}
      {cam && <VisitCamera who={name.trim() || 'เช็คอิน'} onShot={(sh: Shot) => { setCam(false); void addPhoto(new File([sh.blob], `qp-${sh.at}.jpg`, { type: 'image/jpeg' })) }} onClose={() => setCam(false)} />}
      {embedded && !simple && <div className="field"><label htmlFor="qp-w">สถานที่</label>
        <input id="qp-w" className="input" value={where} onChange={(e) => setWhere(e.target.value)} placeholder="เช่น เทศบาลนครหัวหิน" /></div>}
      {!simple && <VisitorPick id="qp-who" title="ผู้เดินทางในรอบนี้" value={open?.riders ?? riders} onChange={(v) => { setRidersS(v); if (open) tl.put([{ ...open, riders: v, updated: 0 }]) }} empty="— เลือกผู้เดินทาง —" />}
      {embedded ? (
        <>
          {!simple && <div role="radiogroup" aria-label="เลือกว่าจะปักต่อเนื่องหรือเริ่มรอบใหม่" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {([['new', '🚩', 'เริ่มใหม่', 'เริ่มรอบใหม่ จุดที่ 1'], ['continue', '📍', 'ต่อเนื่อง', `จุดที่ ${open ? points(open).length + 1 : 1} ของรอบเดิม`]] as const).map(([k, ico, name, sub]) => {
              const on = pickMode === k
              return (
                <button key={k} type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => choose(k)}
                  style={{ border: on ? '3px solid #c9a227' : '2px solid #c3cbdb', background: on ? '#fff3c4' : '#fff', color: '#1a2b4c', borderRadius: 14, padding: '12px 6px', font: 'inherit', fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.3 }}>
                  <span aria-hidden="true" style={{ fontSize: 24, display: 'block' }}>{ico}</span>{name}{on ? ' ✓' : ''}<span className="small" style={{ display: 'block', fontWeight: 600 }}>{sub}</span>
                </button>)
            })}
          </div>}
          <button type="button" className="btn btn--gold btn--block" disabled={busy} onClick={() => (simple ? askReview() : pin(pickMode))} style={{ fontSize: '1.2rem', padding: '16px 8px' }}>{busy ? 'กำลังหาตำแหน่ง…' : '✅ บันทึกการเช็คอิน'}</button>
        </>
      ) : (
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn--gold" disabled={busy} onClick={() => pin()} style={{ flex: 2, fontSize: '1.05rem', padding: '14px 4px' }}>{busy ? 'กำลังหาตำแหน่ง…' : fresh ? '📍 เช็คอิน · เริ่มรอบใหม่ จุดที่ 1' : `📍 ปักต่อเนื่อง · จุดที่ ${open ? points(open).length + 1 : 1}`}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => { setFresh(!fresh); setMsg('') }} style={{ flex: 1, fontSize: '1.05rem', padding: '14px 4px' }}>{fresh ? '✕ ยกเลิก' : '🚩 เริ่มรอบใหม่'}</button>
      </div>
      )}
      {fresh && <p className="small" role="status" style={{ margin: '6px 0 0', color: '#8a5a00', fontWeight: 700 }}>🚩 โหมดเริ่มรอบใหม่ — เลือกรถ แตะเลือกประเภท ใส่ชื่อ แล้วกด “เช็คอิน” จึงจะเกิดรอบใหม่ (แตะประเภทแค่เลือก ยังไม่บันทึกอะไรจนกว่าจะกดเช็คอิน)</p>}
      {msg && <p className="small" role="status" style={{ margin: '6px 0 0' }}>{msg}</p>}
      {review && (
        <Sheet title="🔎 ตรวจก่อนเช็คอิน" onClose={() => setReview(false)}>
          {editing ? (
            <div style={{ display: 'grid', gap: 10, fontSize: 17, lineHeight: 1.5 }}>
              {!noCarMode && <div role="radiogroup" aria-label="ประเภท" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {([['new', '🚩 เริ่มใหม่'], ['continue', '📍 ต่อเนื่อง']] as const).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={pickMode === k} onClick={() => choose(k)} style={{ border: pickMode === k ? '3px solid #c9a227' : '2px solid #c3cbdb', background: pickMode === k ? '#fff3c4' : '#fff', color: '#1a2b4c', borderRadius: 12, padding: '10px 4px', font: 'inherit', fontWeight: 800 }}>{l}{pickMode === k ? ' ✓' : ''}</button>))}
              </div>}
              {!noCarMode && <div><span className="muted small">🚗 รถ</span><br />
                {pickMode === 'continue' && lastOpen
                  ? <b style={{ color: inkOf(lastOpen.vehicle) }}>{vehicleLabel(lastOpen.vehicle)} <span className="small muted">(รถคันเดิม ระบบใช้ให้เอง)</span></b>
                  : <VehicleCards value={vehicle} onChange={(id) => setVehicleS(id)} />}</div>}
              <div><label htmlFor="qp-rv" className="muted small">📝 ทำอะไร</label><br /><input id="qp-rv" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="เขียนว่าทำอะไร" /></div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10, fontSize: 19, lineHeight: 1.45 }}>
              {!noCarMode && <div><span className="muted small">ประเภท</span><br /><b>{noCarMode ? (pickMode === 'new' ? '🚩 เริ่มกิจกรรมใหม่ · ไม่ใช้รถ' : `📍 ต่อเนื่อง · ข้อที่ ${noCar.length + 1} ของวัน · ไม่ใช้รถ`) : pickMode === 'new' ? '🚩 เริ่มรอบใหม่ · จุดที่ 1' : `📍 ต่อเนื่อง · จุดที่ ${lastOpen ? points(lastOpen).length + 1 : 1} ของรอบเดิม`}</b></div>}
              {noCarMode ? <div><span className="muted small">🚗 รถ</span><br /><b>🚫 ไม่ใช้รถ</b></div> : <div><span className="muted small">🚗 รถที่เลือก</span><br />
                {vehicleOf(vehicle)
                  ? <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><b style={{ color: inkOf(vehicle), flex: 1 }}>{vehicleLabel(vehicle)}</b><img src={vehicleOf(vehicle)!.img} alt={vehicleLabel(vehicle)} style={{ width: 150, height: 90, objectFit: 'cover', borderRadius: 10, border: '2px solid #c3cbdb' }} /></span>
                  : <b style={{ color: '#a4262c' }}>กรุณาเลือกรถที่ใช้</b>}</div>}
              <div><span className="muted small">📝 ทำอะไร</span><br /><b style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{name.trim()}</b></div>
              {photos.length > 0 && <div className="row" style={{ gap: 6 }}>{photos.map((p) => <MemberAvatar key={p} path={p} name="📷" size={56} />)}</div>}
              <div><span className="muted small">🕒 เวลาเช็คอิน</span><br /><b>{new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. · {fmtDate(today)}</b></div>
              <div><span className="muted small">✍️ ผู้บันทึก (ผู้เช็คอิน)</span><br /><b>{me?.name || '— ไม่ทราบชื่อ —'}</b></div>
            </div>
          )}
          {msg && <p className="error" role="alert" style={{ margin: '8px 0 0', fontWeight: 700 }}>{msg}</p>}
          <p className="small muted" style={{ margin: '8px 0' }}>ตำแหน่งปัจจุบันของเครื่องจะถูกบันทึกเป็นจุดเช็คอิน</p>
          <button type="button" className="btn btn--gold btn--block" disabled={busy} style={{ fontSize: '1.15rem', padding: '14px 8px' }} onClick={confirmReview}>{busy ? 'กำลังหาตำแหน่ง…' : '✅ ถูกต้อง เช็คอินเลย'}</button>
          <button type="button" className="btn btn--block" style={{ marginTop: 8 }} onClick={() => { setEditing(!editing); setMsg('') }}>{editing ? '👁 ดูสรุป' : '✏️ แก้ไข'}</button>
        </Sheet>)}
      <div className="row row--between no-print" style={{ marginTop: 12, alignItems: 'center' }}>
        <button type="button" className="mini" aria-label="วันก่อนหน้า" onClick={() => setDay(addDays(day, -1))}>‹</button>
        <b>{dayLabel}{day === today ? ` · ${fmtDate(day)}` : ''}</b>
        <button type="button" className="mini" aria-label="วันถัดไป" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>›</button>
      </div>
      {rounds.length === 0 && noCar.length === 0 ? <p className="muted small" style={{ textAlign: 'center' }}>ยังไม่มีจุดที่ปักในวันนี้</p> : null}
      {/* เรียงตามเวลา: บล็อกที่เริ่มเร็วกว่าอยู่บน (รอบที่ใช้รถ / กลุ่มไม่ใช้รถ) */}
      {[
        ...rounds.map((r) => ({ at: Math.min(...r.stops.map((q) => q.ref.at)), el: (
        <div key={`${r.n}-${r.vehicle}`}>
          {rounds.length > 1 && <p className="small muted" style={{ margin: '8px 0 0' }}><b>รอบที่ {r.n}</b> · {vehicleOf(r.vehicle)?.name ?? 'ไม่ระบุรถ'}</p>}
          {r.stops.map(({ ref: x, no }) => (
            <div key={`${x.vehicle}-${x.at}`} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 10px', marginTop: 5, background: '#fff', ...LIGHT, borderRadius: 999, border: x.pin ? '1.5px solid #d6dbe8' : '1.5px dashed #b9c2d6', borderLeft: `8px solid ${vehicleOf(x.vehicle) ? inkOf(vehicleOf(x.vehicle)!.color) : '#999'}` }}>
              <b style={{ flex: 'none' }}>จุดที่ {no}</b>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.pin ? '' : `${x.icon} `}{x.label}</span>
              <a href={mapsLink(x.c)} target="_blank" rel="noreferrer" className="small" style={{ flex: 'none' }}>{tm(x.at)}</a>
              {x.edit && admin && <button type="button" className="mini" aria-label={`แก้ ${x.label}`} onClick={() => setPe({ edit: x.edit! })}>✎</button>}
              {x.pin && day === today && <button type="button" className="mini" aria-label={`ลบจุดที่ ${no}`} disabled={busy} onClick={() => void delPoint(x.pin!.t, x.pin!.i)}>✕</button>}
            </div>))}
        </div>) })),
        ...(noCar.length > 0 ? [{ at: noCar[0].at, el: (
        <div key="nocar">
      {noCar.length > 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>ไม่ใช้รถ (ไม่นับในเส้นทาง)</p>}
      {noCar.map((a) => (
        <div key={a.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 10px', marginTop: 5, background: '#fff', ...LIGHT, borderRadius: 999, border: '1.5px dashed #b9c2d6', borderLeft: '8px solid #999' }}>
          <b style={{ flex: 'none' }}>📋</b>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.text}</span>
          <a href={mapsLink(a.checkin!)} target="_blank" rel="noreferrer" className="small" style={{ flex: 'none' }}>{tm(a.at)}</a>
          {admin && <button type="button" className="mini" aria-label={`แก้ ${a.text}`} onClick={() => setPe({ edit: { k: 'act', id: a.id } })}>✎</button>}
        </div>))}
        </div>) }] : []),
      ].sort((a, b) => a.at - b.at).map((x) => x.el)}
      {pe && admin && <PointEditor edit={pe.edit} date={day} onClose={() => setPe(null)} />}
    </section>
  )
}
