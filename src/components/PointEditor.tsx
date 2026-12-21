import { PointEditForm, VisitGroupEdit, type EditInit, type EditVals } from './VisitEditSheet'
import { useLiveActs, useSettings, useTripLogs } from '../lib/data'
import { getMe } from '../lib/access'
import { type Coord } from '../lib/geo'
import { placePoint, rebuildTrip, tripPoints } from '../lib/pinOps'
import { useVisitNs } from '../lib/labNs'
import type { TripLog } from '../lib/types'
import { slotOfTime } from '../lib/pinSync'
import { activityId } from '../lib/activityLines'
/** วันที่ (ปี-เดือน-วัน) ตามเวลาเครื่อง ของเวลา at */
const isoOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** อ้างถึงจุดที่แก้ได้: จุดของการเดินทาง/ปักหมุด · กิจกรรมที่เช็คอิน · การเยี่ยม (หลายคนเช็คอินจุดเดียวกัน) */
export type PtRef = { k: 'trip'; id: string; i: number } | { k: 'act'; id: string } | { k: 'visit'; ids: string[] }
/** เพิ่มจุดของรอบ: continue = ต่อเนื่อง · new = เริ่มรอบใหม่ */
export type AddReq = { mode: 'continue' | 'new'; vehicle: string; target?: string; at: number; name: string }

const r6 = (n: number) => Math.round(n * 1e6) / 1e6

/** ลบจุด (ใช้ร่วมกัน) — กิจกรรม/การเยี่ยม: ลบเฉพาะพิกัดเช็คอิน · จุดเดินทาง: ลบจุดออกจากรอบ */
export function usePointDelete() {
  const ns = useVisitNs()
  const tl = useTripLogs(ns)
  const acts = useLiveActs(ns)
  const { settings } = useSettings()
  const church: Coord | null = typeof settings.churchLat === 'number' && typeof settings.churchLng === 'number' ? { lat: settings.churchLat, lng: settings.churchLng } : null
  return async (r: Exclude<PtRef, { k: 'visit' }>, cur: string): Promise<boolean> => {
    if (r.k === 'act') {
      if (!window.confirm(`ลบจุด “${cur}” ออกจากเส้นทาง?\n(ลบเฉพาะพิกัดเช็คอิน — ตัวกิจกรรมยังอยู่)`)) return false
      const a = acts.list.find((x) => x.id === r.id); if (a) acts.put([{ ...a, checkin: undefined, updated: 0 }])
      return true
    }
    const t = tl.list.find((x) => x.id === r.id); if (!t) return false
    if (!window.confirm(`ลบจุด “${cur}” ออกจากรอบนี้?${tripPoints(t).length === 1 ? '\n(เป็นจุดเดียวของรอบ — จะลบทั้งรอบ)' : ''}`)) return false
    const rest = tripPoints(t).filter((_, j) => j !== r.i)
    if (rest.length === 0) tl.remove(t.id); else await tl.put([await rebuildTrip(t, rest, church)])
    return true
  }
}

/**
 * ฟอร์มแก้/เพิ่มจุดแบบเดียวกันทุกหน้า (ปักหมุดด่วน · รายงาน · เส้นทางรถ) — หน้าตาเรียงเหมือนหน้าปักหมุดด่วน:
 * รถ → ผู้บันทึก → ชื่อ → เวลา → พิกัด → บันทึก/ลบ  (การเยี่ยมใช้ฟอร์มเดียวกันที่ VisitEditSheet)
 */
export default function PointEditor({ edit, add, date, onClose }: { edit?: PtRef; add?: AddReq; date: string; onClose: () => void }) {
  if (edit?.k === 'visit') return <VisitGroupEdit ids={edit.ids} onClose={onClose} />
  return <PointForm edit={edit} add={add} date={date} onClose={onClose} />
}

function PointForm({ edit, add, date, onClose }: { edit?: Exclude<PtRef, { k: 'visit' }>; add?: AddReq; date: string; onClose: () => void }) {
  const ns = useVisitNs()
  const tl = useTripLogs(ns)
  const acts = useLiveActs(ns)
  const { settings } = useSettings()
  const del = usePointDelete()
  const church: Coord | null = typeof settings.churchLat === 'number' && typeof settings.churchLng === 'number' ? { lat: settings.churchLat, lng: settings.churchLng } : null
  const me = getMe()
  const trip = edit?.k === 'trip' ? tl.list.find((x) => x.id === edit.id) : add?.target ? tl.list.find((x) => x.id === add.target) : undefined
  const pt = edit?.k === 'trip' && trip ? tripPoints(trip)[edit.i] : undefined
  const act = edit?.k === 'act' ? acts.list.find((x) => x.id === edit.id) : undefined
  const tripDate = trip?.date ?? date
  const uniq = (xs: ReturnType<typeof tripPoints>, v: number, skip = -1) => { let z = v; while (xs.some((q, j) => j !== skip && q.at === z)) z += 1000; return z }
  const init: EditInit = act?.checkin
    ? { name: act.text, coord: { lat: act.checkin.lat, lng: act.checkin.lng }, at: act.at, place: act.place ?? '', vehicle: act.vehicle ?? '' }
    : pt ? { name: pt.name, coord: { lat: pt.lat, lng: pt.lng }, at: pt.at, vehicle: trip!.vehicle }
    : { name: add?.name ?? '', coord: null, at: add?.at ?? Date.now(), vehicle: add?.vehicle ?? '' }
  const onSave = async (x: EditVals): Promise<string | void> => {
    const nm = x.name.trim()
    const c = x.coord ? { lat: r6(x.coord.lat), lng: r6(x.coord.lng) } : null
    if (act?.checkin) {
      const nd = isoOf(x.at)
      if (nd !== act.date) { // เปลี่ยนวัน: ย้ายกิจกรรมไปวันใหม่ (รหัสมีวันที่/ภาค จึงลบของเดิมแล้วสร้างใหม่)
        const slot = slotOfTime(x.at)
        const moved = { ...act, id: activityId(nd, slot, act.text), date: nd, slot, at: x.at, ...(x.vehicle ? { vehicle: x.vehicle } : { vehicle: undefined }), ...(x.place ? { place: x.place } : { place: undefined }), checkin: { ...act.checkin, ...(c ?? {}) }, updated: 0 }
        const ok = acts.put([moved]) && acts.remove(act.id) !== false
        return ok ? onClose() : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)'
      }
      const ok = acts.put([{ ...act, at: x.at, ...(x.vehicle ? { vehicle: x.vehicle } : { vehicle: undefined }), ...(x.place ? { place: x.place } : { place: undefined }), checkin: { ...act.checkin, ...(c ?? {}) }, updated: 0 }])
      return ok ? onClose() : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)'
    }
    if (!nm) return 'ใส่ชื่อจุดก่อน'
    if (edit?.k === 'trip' && trip && pt) {
      const pts = tripPoints(trip), i = edit.i
      const nd = isoOf(x.at)
      if (nd !== trip.date) { // เปลี่ยนวัน: ย้ายจุดนี้ไปรอบของวันใหม่ (รถคันเดียวกัน/ที่เลือก)
        const edited = { ...pt, name: nm, at: x.at, ...(c ?? {}) }
        const rest = pts.filter((_, j) => j !== i)
        const others = tl.list.filter((t) => t.id !== trip.id)
        const r = await placePoint({ trips: others, mode: 'continue', vehicle: x.vehicle, date: nd, point: edited, riders: trip.riders, by: me?.name ?? '', church })
        if (r.status === 'dup') return `วันที่ใหม่มีจุดใกล้กันอยู่แล้ว (“${r.dup.name}”) — ไม่สร้างซ้ำ`
        const old = rest.length ? [await rebuildTrip(trip, rest, church)] : []
        const ok = tl.put([...old, ...r.puts])
        if (ok && !rest.length) tl.remove(trip.id)
        return ok ? onClose() : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)'
      }
      const next = pts.map((p, j) => (j === i ? { ...p, name: nm, at: uniq(pts, x.at, i), ...(c ?? {}) } : p)).sort((a, b) => a.at - b.at)
      const ok = await tl.put([await rebuildTrip({ ...trip, vehicle: x.vehicle }, next, church)])
      return ok ? onClose() : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)'
    }
    if (!add) return
    if (!c) return 'ใส่พิกัด หรือกด “ใช้ตำแหน่งปัจจุบัน”'
    const np = { ...c, name: nm, ...(me?.name ? { by: me.name } : {}) } as { lat: number; lng: number; name: string; by?: string }
    const r = await placePoint({ trips: tl.list, mode: add.mode, vehicle: add.vehicle, date: tripDate, point: { ...np, at: uniq([], x.at) }, by: me?.name ?? '', church, ...(trip ? { target: trip as TripLog } : {}) })
    if (r.status === 'dup') return add.mode === 'new' ? 'เพิ่งเริ่มรอบใหม่ที่จุดนี้แล้ว — ไม่สร้างซ้ำ' : `จุดนี้อยู่ใกล้จุดที่ปักไว้แล้ว (“${r.dup.name}”) — ไม่สร้างซ้ำ`
    return tl.put(r.puts) ? onClose() : 'บันทึกไม่ได้ (สิทธิ์ไม่พอ)'
  }
  const title = edit ? `✎ แก้ · ${init.name}` : add?.mode === 'new' ? '🚩 เริ่มรอบใหม่' : '＋ เพิ่มจุดต่อเนื่อง'
  return (
    <PointEditForm title={title} init={init} nameReadOnly={edit?.k === 'act'} nameHint={edit?.k === 'act' ? 'ชื่อกิจกรรม (แก้ที่แผน)' : 'ชื่อ'}
      intro={edit ? 'เฉพาะแอดมิน — แก้แล้วเปลี่ยนตรงกันทั้งหน้าปักหมุด เส้นทางรถ และรายงาน' : 'เฉพาะแอดมิน — ใส่พิกัด (หรือเลือกบนแผนที่) และเวลาของจุดนี้'}
      onSave={onSave} onClose={onClose} onDelete={edit ? () => void del(edit, init.name).then((ok) => ok && onClose()) : undefined} />
  )
}
