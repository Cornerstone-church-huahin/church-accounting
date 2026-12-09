import { useState } from 'react'
import { LIGHT } from '../lib/lightBox'
import { formatCoord, parseCoords, type Coord } from '../lib/geo'
import { VEHICLES, inkOf } from '../lib/vehicles'
import { joinVisitors, splitVisitors } from '../lib/visits'
import { useVisitNs } from '../lib/labNs'
import { useVisitPlans, useVisits } from '../lib/data'
import { renamePlanItem, renameVisit, visitName } from '../lib/visitRename'
import MapPickSheet from './MapPickSheet'
import NoCarToggle from './NoCarToggle'
import VisitorPick from './VisitorPick'
import Sheet from './Sheet'
import type { Visit } from '../lib/types'

const toLocalInput = (ms: number) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }

/** แอดมินแก้การบันทึกเยี่ยมให้ภายหลัง: เติม/แก้พิกัดเช็คอิน เวลา ประเภท (บ้าน/ที่ทำงาน) ชื่อสถานที่ ผู้เยี่ยม — ใช้เมื่อผู้ใช้บันทึกแล้วไม่ได้เช็คอิน แต่แอดมินรู้ข้อมูลจริง */
export type EditInit = { name: string; /** ไม่ใส่ = ซ่อนแถวประเภทเช็คอิน */ kind?: 'home' | 'work' | 'place'; coord: Coord | null; at: number; place?: string; vehicle: string; visitor?: string }
export type EditVals = { name: string; kind: 'home' | 'work' | 'place'; coord: Coord | null; at: number; place: string; vehicle: string; vehAll: boolean; visitor: string }
/**
 * ฟอร์ม “แก้” กลางแบบเดียวของทั้งแอป (ทุกหน้า/ทุกชนิดจุด ใช้หน้าตาและลำดับช่องเดียวกัน):
 * ชื่อ → เวลา → ประเภท → พิกัด → ชื่อสถานที่ → ยานพาหนะ → ผู้ออกเยี่ยม → บันทึก  (ช่องที่ไม่เกี่ยวกับชนิดจุดนั้นจะไม่แสดง)
 */
export function PointEditForm({ title, intro, init, nameHint, nameReadOnly, showVisitor, showVehAll, onSave, onDelete, onClose }: { title: string; intro?: string; init: EditInit; nameHint?: string; nameReadOnly?: boolean; showVisitor?: boolean; showVehAll?: boolean; onSave: (v: EditVals) => string | void | Promise<string | void>; onDelete?: () => void; onClose: () => void }) {
  const [vehicle, setVehicle] = useState(init.vehicle)
  const [name, setName] = useState(init.name)
  const [vehAll, setVehAll] = useState(true)
  const [coordText, setCoordText] = useState(init.coord ? formatCoord(init.coord) : '')
  const [coord, setCoord] = useState<Coord | null>(init.coord)
  const [kind, setKind] = useState<'home' | 'work' | 'place'>(init.kind ?? 'home')
  const [when, setWhen] = useState(toLocalInput(init.at))
  const [place, setPlace] = useState(init.place ?? '')
  const [visitor, setVisitor] = useState(init.visitor ?? '')
  const [mapOpen, setMapOpen] = useState(false)
  const [err, setErr] = useState('')
  const pick = (c: Coord | null) => { setCoord(c); setCoordText(c ? formatCoord(c) : '') }
  const here = () => {
    if (!navigator.geolocation) return setErr('เครื่องนี้ไม่รองรับการหาตำแหน่ง')
    navigator.geolocation.getCurrentPosition((p) => pick({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }), () => setErr('หาตำแหน่งไม่ได้'), { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
  }
  const save = async () => {
    if (coordText.trim() && !coord) return setErr('อ่านพิกัดไม่ได้ — พิมพ์เช่น 12.5684, 99.9577 หรือวางลิงก์ Google Maps')
    const at = new Date(when).getTime()
    if (!Number.isFinite(at)) return setErr('วันเวลาไม่ถูกต้อง')
    const e = await onSave({ name, kind, coord, at, place: place.trim(), vehicle, vehAll, visitor: visitor.trim() })
    if (e) setErr(e)
  }
  return (
    <Sheet title={title} onClose={onClose}>
      {intro && <p className="muted small" style={{ margin: 0 }}>{intro}</p>}
      <div className="field"><label>🚗 ยานพาหนะ (แก้ได้เฉพาะแอดมิน)</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }} role="radiogroup" aria-label="ยานพาหนะ">
          {VEHICLES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={vehicle === c.id} onClick={() => setVehicle(vehicle === c.id ? '' : c.id)} style={{ ...LIGHT, background: '#fff', padding: 3, borderRadius: 10, border: `3px solid ${vehicle === c.id ? inkOf(c.color) : '#d6dbe8'}`, font: 'inherit', textAlign: 'center' }}>
              <img src={c.img} alt={c.name} style={{ width: '100%', height: 44, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
              <div style={{ fontSize: 10.5, fontWeight: 700 }}>{c.name.replace('รถ', '')}{vehicle === c.id ? ' ✓' : ''}</div>
            </button>))}
        </div>
        <NoCarToggle value={vehicle} onChange={setVehicle} />
        {showVehAll && <label className="row" style={{ gap: 8, alignItems: 'center', marginTop: 4 }}><input type="checkbox" checked={vehAll} onChange={(e) => setVehAll(e.target.checked)} /><span className="small">ใช้รถคันนี้กับทุกคนที่เช็คอินพร้อมกัน (จุดเดียวกัน) ด้วย</span></label>}
        <span className="muted small">กดรถที่เลือกซ้ำ = ล้าง (ไม่ระบุรถ)</span></div>
      <div className="field"><label htmlFor="ave-n">{nameHint ?? 'ชื่อ'}</label><input id="ave-n" className="input" value={name} readOnly={nameReadOnly} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="ave-t">วัน-เวลา</label><input id="ave-t" type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
      {init.kind && <div className="field"><label htmlFor="ave-kind">ประเภทเช็คอิน</label>
        <div className="seg seg--3" role="tablist"><button type="button" role="tab" aria-selected={kind === 'home'} className={kind === 'home' ? 'on' : ''} onClick={() => setKind('home')}>🏠 ที่บ้าน</button><button type="button" role="tab" aria-selected={kind === 'work'} className={kind === 'work' ? 'on' : ''} onClick={() => setKind('work')}>🏢 ที่ทำงาน</button><button type="button" role="tab" aria-selected={kind === 'place'} className={kind === 'place' ? 'on' : ''} onClick={() => setKind('place')}>📌 สถานที่</button></div></div>}
      <div className="field"><label htmlFor="ave-c">พิกัดเช็คอิน</label>
        <input id="ave-c" className="input" inputMode="decimal" value={coordText} onChange={(e) => { setCoordText(e.target.value); setCoord(parseCoords(e.target.value)) }} placeholder="เช่น 12.5684, 99.9577 หรือวางลิงก์ Google Maps" />
        <div className="row" style={{ marginTop: 4, flexWrap: 'wrap' }}>
          <button type="button" className="mini" onClick={here}>📍 ใช้ตำแหน่งปัจจุบัน</button>
          <button type="button" className="mini" aria-haspopup="dialog" onClick={() => setMapOpen(true)}>🗺️ เลือกบนแผนที่</button>
          {coordText && <button type="button" className="mini" onClick={() => pick(null)}>ล้างพิกัด</button>}
        </div>
        {mapOpen && <MapPickSheet initial={coord} title="เลือกตำแหน่งเช็คอิน" onClose={() => setMapOpen(false)} onSave={(c) => { pick(c); setMapOpen(false) }} />}</div>
      <div className="field"><label htmlFor="ave-p">ชื่อสถานที่</label><input id="ave-p" className="input" value={place} onChange={(e) => setPlace(e.target.value)} /></div>
      {showVisitor && <div className="field"><label htmlFor="ave-v">ผู้ออกเยี่ยม (ชื่อแรก = หัวหน้าสาย)</label><VisitorPick id="ave-v" title="ผู้ออกเยี่ยม" value={splitVisitors(visitor)} onChange={(vs) => setVisitor(joinVisitors(vs))} empty="— เลือกผู้ออกเยี่ยม —" /></div>}
      {err && <p role="alert" style={{ color: 'var(--bad)', margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => void save()}>✓ บันทึกการแก้ไข</button>
      {onDelete && <button type="button" className="btn btn--danger btn--block" onClick={onDelete}>🗑 ลบจุดนี้</button>}
    </Sheet>
  )
}

/** แก้การบันทึกเยี่ยม (ฟอร์มกลาง PointEditForm) */
export function AdminVisitEdit({ v, onSave, onClose }: { v: Visit; onSave: (v: Visit, applyVehicleToGroup: boolean) => void; onClose: () => void }) {
  const ck = v.checkin
  return (
    <PointEditForm title={`✎ แก้ · ${visitName(v)}`} intro="เฉพาะแอดมิน — แก้ชื่อ เวลา พิกัด รถ ผู้เยี่ยม ใช้ได้ทั้งกรณีผู้ใช้บันทึกแล้วไม่ได้เช็คอิน · แก้แล้วเปลี่ยนตรงกันทั้งหน้าปักหมุด เส้นทางรถ และรายงาน" nameHint="ชื่อ" showVisitor showVehAll onClose={onClose}
      init={{ name: visitName(v), kind: ck?.kind === 'work' ? 'work' : ck?.kind === 'place' ? 'place' : 'home', coord: ck ? { lat: ck.lat, lng: ck.lng } : null, at: ck?.at ?? new Date(`${v.date}T10:00:00`).getTime(), place: v.place ?? '', vehicle: v.vehicle ?? '', visitor: v.visitor ?? '' }}
      onSave={(x) => { onSave({ ...renameVisit(v, x.name), visitor: x.visitor, ...(x.place ? { place: x.place } : { place: undefined }), ...(x.coord ? { checkin: { ...(ck ?? {}), lat: x.coord.lat, lng: x.coord.lng, at: x.at, kind: x.kind, manual: true } } : { checkin: undefined }), vehicle: x.vehicle || undefined }, x.vehAll) }} />
  )
}

/** บันทึกการแก้การเยี่ยมหนึ่งรายการ: ชื่อ/เวลา/พิกัด/รถ ลงรายการเยี่ยม + เปลี่ยนชื่อในแผนวันเดียวกัน (ใช้ร่วมกันทุกหน้า) */
export function useSaveVisitEdit() {
  const ns = useVisitNs()
  const visits = useVisits(true, ns)
  const plans = useVisitPlans(ns)
  return (orig: Visit, nv: Visit, all: boolean) => {
    const grp = all && nv.checkin ? visits.list.filter((x) => x.id !== nv.id && x.date === nv.date && x.checkin?.at === (orig.checkin?.at ?? -1)).map((x) => ({ ...x, vehicle: nv.vehicle })) : []
    visits.put([nv, ...grp])
    const d = renamePlanItem(plans.of(nv.date), nv.memberId, visitName(nv))
    if (d) plans.save(nv.date, d)
  }
}

/** แก้การเยี่ยมจากหน้าปักหมุด/เส้นทางรถ: รายการเดียวเปิดฟอร์มเลย หลายรายการ (เช็คอินจุดเดียวกัน) ให้เลือกก่อน */
export function VisitGroupEdit({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const ns = useVisitNs()
  const visits = useVisits(true, ns)
  const save = useSaveVisitEdit()
  const list = visits.list.filter((v) => ids.includes(v.id))
  const [pick, setPick] = useState<string | null>(list.length === 1 ? list[0].id : null)
  const v = list.find((x) => x.id === pick)
  if (v) return <AdminVisitEdit v={v} onClose={onClose} onSave={(nv, all) => { save(v, nv, all); onClose() }} />
  return (
    <Sheet title="เลือกรายการที่จะแก้" onClose={onClose}>
      {list.map((x) => <button key={x.id} type="button" className="btn btn--block" onClick={() => setPick(x.id)}>✎ {visitName(x)}</button>)}
    </Sheet>
  )
}
