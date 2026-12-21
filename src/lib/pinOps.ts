import { fetchRoad } from './road'
import { distanceM, type Coord } from './geo'
import type { TripLog } from './types'

export type Pt = { lat: number; lng: number; name: string; at: number; by?: string; photos?: string[] }
/** เงียบเกิน 3 ชม. = จบรอบอัตโนมัติ (เท่ากับที่รายงานเส้นทางและค่าน้ำมันแยกรอบ) */
export const GAP_MS = 3 * 3600_000
/** จุดทั้งหมดของรอบ (จุด 1 = dest ตามด้วย stops) */
export const tripPoints = (t: TripLog): Pt[] => (t.dest ? [{ lat: t.dest.lat, lng: t.dest.lng, name: t.place || t.title, at: t.destAt ?? t.at, by: t.by, ...(t.destPhotos?.length ? { photos: t.destPhotos } : {}) }, ...(t.stops ?? [])] : [])
export const lastAtOf = (t: TripLog) => Math.max(t.destAt ?? t.at, ...(t.stops ?? []).map((q) => q.at))
/** ปักซ้ำที่เดิม: ระยะที่ถือว่า “จุดเดิม” (เมตร) · ใครปักก็ตาม รอบเดียวกันใช้จุดเดิมได้ครั้งเดียว */
export const SAME_SPOT_M = 50
export const nearPoint = (pts: Pt[], c: Coord): Pt | undefined => pts.find((p) => distanceM({ lat: p.lat, lng: p.lng }, c) <= SAME_SPOT_M)
/** เริ่มรอบใหม่ซ้ำที่เดิมภายในเวลานี้ = กดซ้ำ ไม่สร้างรอบใหม่ */
const NEW_ROUND_DUP_MS = 120_000

/** ระยะรอบ (กม.) คริสตจักร → จุด 1 → จุด 2 … → กลับ ตามถนนจริง (เส้นตรงถ้าคำนวณไม่ได้) */
export async function roundKm(church: Coord | null, pts: Coord[]): Promise<number> {
  const c = church ? [church, ...pts, church] : pts
  let m = 0
  for (let i = 1; i < c.length; i++) { const r = await fetchRoad(c[i - 1], c[i]); m += r ? r.m : distanceM(c[i - 1], c[i]) }
  return m / 1000
}
/** สร้างรอบใหม่จากรายการจุด: จุดแรก = dest · ที่เหลือ = stops · คำนวณระยะ (คริสตจักร → จุด … → กลับ) ใหม่ */
export async function rebuildTrip(t: TripLog, pts: Pt[], church: Coord | null): Promise<TripLog> {
  const km = Math.round((await roundKm(church, pts.map((p) => ({ lat: p.lat, lng: p.lng })))) * 10) / 10 + (t.extraKm ?? 0)
  const [first, ...rest] = pts
  const { destPhotos: _dp, ...t0 } = t
  void _dp
  return { ...t0, ...(first?.photos?.length ? { destPhotos: first.photos } : {}), ...(first ? { dest: { lat: first.lat, lng: first.lng }, destAt: first.at, place: first.name, title: t.title } : {}), stops: rest, km: Math.round(km * 10) / 10, updated: 0 }
}

/** รอบที่ยังเปิดอยู่ของรถคันนั้นในวันนั้น: ไม่ได้จบรอบ และจุดสุดท้ายห่างจากเวลานี้ไม่เกิน 3 ชม. (ล่าสุดก่อน) */
export function findOpenTrip(trips: TripLog[], vehicle: string, date: string, at: number): TripLog | undefined {
  return trips.filter((x) => x.qp && !x.deleted && x.date === date && x.vehicle === vehicle && !x.closed && !!x.dest && at - lastAtOf(x) <= GAP_MS).sort((a, b) => lastAtOf(b) - lastAtOf(a))[0]
}
/** จุดตัดรอบที่ผู้ใช้กด “เริ่มรอบใหม่” (ของวัน/รถนั้น) */
export const roundBreaks = (trips: TripLog[], date: string): { vehicle: string; at: number }[] => trips.filter((x) => x.qp && x.fresh && !x.deleted && x.date === date && !!x.dest).map((x) => ({ vehicle: x.vehicle, at: x.destAt ?? x.at }))
export const brokenBetween = (breaks: { vehicle: string; at: number }[], vehicle: string, prevAt: number, at: number) => breaks.some((b) => b.vehicle === vehicle && b.at > prevAt && b.at <= at)

export type PlaceResult = { status: 'saved'; puts: TripLog[]; no: number; mode: 'continue' | 'new' } | { status: 'dup'; dup: Pt }
/**
 * ฟังก์ชันกลางของการปักหมุด (ใช้ทั้งหน้าปักหมุดด่วนและหน้าเส้นทางรถ):
 *  - continue = ปักต่อเนื่อง: เพิ่มเป็นจุดถัดไปของรอบที่เปิดอยู่ (ไม่มีรอบเปิด = เริ่มรอบที่ 1) · ใกล้จุดเดิมในรอบ (≤ 50 ม.) = ไม่สร้างจุดซ้ำ ไม่ว่าใครปัก
 *  - new = เริ่มรอบใหม่: จบรอบที่เปิดอยู่ แล้วจุดนี้เป็นจุดที่ 1 ของรอบใหม่ (ตั้งต้นที่คริสตจักรใหม่) · กดซ้ำที่เดิมภายใน 2 นาที = ไม่สร้างรอบซ้ำ
 */
export async function placePoint(a: { trips: TripLog[]; mode: 'continue' | 'new'; vehicle: string; date: string; point: Pt; riders?: string[]; by: string; church: Coord | null; target?: TripLog }): Promise<PlaceResult> {
  const c = { lat: a.point.lat, lng: a.point.lng }
  const cur = a.target ?? findOpenTrip(a.trips, a.vehicle, a.date, a.point.at)
  const pts = cur ? tripPoints(cur) : []
  const fresh = (name: string, extra: Partial<TripLog>): TripLog => ({ id: `trip-qp-${a.point.at.toString(36)}-${Math.random().toString(36).slice(2, 5)}`, date: a.date, vehicle: a.vehicle, title: name || 'ปักหมุดด่วน', km: 0, roundTrip: true, qp: true, ...(a.riders?.length ? { riders: a.riders } : {}), by: a.by, at: a.point.at, updated: 0, ...extra })
  if (a.mode === 'new') {
    const dup = pts.find((p) => distanceM({ lat: p.lat, lng: p.lng }, c) <= SAME_SPOT_M && Math.abs(a.point.at - p.at) <= NEW_ROUND_DUP_MS)
    if (dup) return { status: 'dup', dup }
    const name = a.point.name || 'จุดที่ 1'
    const t = await rebuildTrip(fresh(name, { fresh: true }), [{ ...a.point, name }], a.church)
    return { status: 'saved', mode: 'new', no: 1, puts: [...(cur && !cur.closed ? [{ ...cur, closed: true, updated: 0 } as TripLog] : []), t] }
  }
  if (!cur) {
    const name = a.point.name || 'จุดที่ 1'
    return { status: 'saved', mode: 'continue', no: 1, puts: [await rebuildTrip(fresh(name, {}), [{ ...a.point, name }], a.church)] }
  }
  // จุดเดิมที่ใกล้ (≤ 50 ม.) = ซ้ำ ยกเว้นกิจกรรมคนละชื่อที่ทำที่เดียวกัน (ชื่อกิจกรรมใหม่ = จุดใหม่จริง)
  const nm = a.point.name?.trim()
  const dup = pts.find((p) => distanceM({ lat: p.lat, lng: p.lng }, c) <= SAME_SPOT_M && (!nm || (p.name ?? '').trim() === nm)); if (dup) return { status: 'dup', dup }
  const all = [...pts, { ...a.point, name: a.point.name || pts[0]?.name || `จุดที่ ${pts.length + 1}` }].sort((x, y) => x.at - y.at)
  return { status: 'saved', mode: 'continue', no: all.length, puts: [await rebuildTrip(cur, all, a.church)] }
}
