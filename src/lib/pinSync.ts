import { activityId, activityLines } from './activityLines'
import type { ActivityLog, TripLog, VisitPlan } from './types'

type Slot = 'เช้า' | 'บ่าย' | 'ค่ำ'
/** ภาคของวันตามเวลาที่ปักหมุด: ก่อน 12:00 เช้า · ก่อน 18:00 บ่าย · นอกนั้นค่ำ */
export const slotOfTime = (at: number): Slot => { const h = new Date(at).getHours(); return h < 12 ? 'เช้า' : h < 18 ? 'บ่าย' : 'ค่ำ' }
const ptsOf = (t: TripLog) => (t.dest ? [{ lat: t.dest.lat, lng: t.dest.lng, name: t.place || t.title, at: t.destAt ?? t.at, by: t.by, photos: t.destPhotos }, ...(t.stops ?? [])] : [])
const same = (a: ActivityLog, b: ActivityLog) => a.at === b.at && a.by === b.by && a.vehicle === b.vehicle && a.qp === b.qp && (a.photos ?? []).join('|') === (b.photos ?? []).join('|') && JSON.stringify(a.extraCars ?? []) === JSON.stringify(b.extraCars ?? []) && a.checkin?.lat === b.checkin?.lat && a.checkin?.lng === b.checkin?.lng && (a.doers ?? []).join('|') === (b.doers ?? []).join('|')

/**
 * ปักหมุดด่วน ⇄ ตารางงาน/การเยี่ยม: ทุกจุดที่ปักหมุดของรอบ (qp) = กิจกรรมที่ “ทำแล้ว” พร้อมเช็คอินในช่วง (เช้า/บ่าย/ค่ำ) ตามเวลา และมีบรรทัดกิจกรรมในแผนของวัน
 * ไล่ให้ตรงกันทุกครั้ง: ปักเพิ่ม/แก้/ลบจุด → รายการในตารางตามไปด้วย · รายการที่สร้างจากการปักหมุดมี qp = รหัสรอบ (ไม่นับซ้ำในเส้นทาง/ค่าน้ำมัน เพราะรอบการเดินทางนับอยู่แล้ว)
 */
export function planPinSync(a: { trips: TripLog[]; acts: ActivityLog[]; plans: VisitPlan[]; since: string }) {
  const want = new Map<string, ActivityLog>()
  for (const t of a.trips) {
    if (!t.qp || t.shareOf || t.deleted || t.date < a.since) continue
    for (const p of ptsOf(t)) {
      const line = activityLines(p.name)[0]
      if (!line) continue
      const slot = slotOfTime(p.at), id = activityId(t.date, slot, line)
      want.set(id, { id, date: t.date, slot, text: line, by: p.by ?? t.by, at: p.at, ...(t.vehicle ? { vehicle: t.vehicle } : {}), ...(t.riders?.length ? { doers: t.riders } : {}), ...(p.photos?.length ? { photos: p.photos } : {}), checkin: { lat: p.lat, lng: p.lng }, qp: t.id, updated: 0 })
    }
  }
  // รถคันที่สองที่ร่วมเส้นทางเดิม (shareOf) → ผูกเข้ากับกิจกรรมเดียวกัน (ไม่สร้างกิจกรรมซ้ำ)
  for (const t of a.trips) {
    if (!t.qp || !t.shareOf || t.deleted || t.date < a.since || !t.vehicle) continue
    for (const p of ptsOf(t)) {
      const line = activityLines(p.name)[0]
      if (!line) continue
      const w = want.get(activityId(t.date, slotOfTime(p.at - 1000), line))
      if (!w || w.vehicle === t.vehicle || w.extraCars?.some((c) => c.vehicle === t.vehicle)) continue
      w.extraCars = [...(w.extraCars ?? []), { vehicle: t.vehicle, ...(t.riders?.length ? { doers: t.riders } : {}) }]
    }
  }
  const have = new Map(a.acts.filter((x) => !x.deleted).map((x) => [x.id, x]))
  const putActs = [...want.values()].filter((w) => { const h = have.get(w.id); return !h || (h.qp && !same(h, w)) }) // รายการที่ผู้ใช้ติ๊กเองในตาราง (ไม่มี qp) ไม่แตะ
  const removeIds = a.acts.filter((x) => !x.deleted && x.qp && x.date >= a.since && !want.has(x.id)).map((x) => x.id)
  const planPuts: VisitPlan[] = []
  const live = new Set(a.acts.filter((x) => !x.deleted && !x.qp).map((x) => x.id)) // ผู้ใช้ติ๊กเอง = เป็นของแผนจริงแล้ว ไม่ลบบรรทัด
  const dates = new Set([...want.values()].map((w) => w.date))
  for (const p of a.plans) if (!p.deleted && p.date >= a.since && p.pinLines?.length) dates.add(p.date)
  for (const date of dates) {
    const cur = a.plans.find((p) => p.id === `plan-${date}` && !p.deleted)
    const notes: Partial<Record<Slot, string>> = { ...(cur?.slotNotes ?? {}) }
    const tracked = new Set(cur?.pinLines ?? [])
    let changed = false
    // 1) จุดที่ปักแล้ว → เติมบรรทัดในแผน (จำไว้ว่าบรรทัดไหนระบบเติม ไม่ใช่ผู้ใช้วางแผน)
    for (const w of want.values()) {
      if (w.date !== date) continue
      const s = w.slot as Slot
      if (activityLines(notes[s]).includes(w.text)) continue
      notes[s] = notes[s]?.trim() ? `${notes[s]!.trimEnd()}\n${w.text}` : w.text
      tracked.add(`${s}|${w.text}`)
      changed = true
    }
    // 2) จุดที่ลบแล้ว → เอาบรรทัดที่ระบบเติมไว้ออกจากแผน (ไม่เหลือในตารางโดยไม่มีเช็คอิน)
    for (const key of [...tracked]) {
      const [s, ...rest] = key.split('|'), text = rest.join('|'), id = activityId(date, s, text)
      if (want.has(id)) continue
      if (!live.has(id)) {
        const ls = activityLines(notes[s as Slot])
        if (ls.includes(text)) { const n = ls.filter((x) => x !== text).join('\n'); if (n) notes[s as Slot] = n; else delete notes[s as Slot] }
      }
      tracked.delete(key); changed = true
    }
    if (changed) planPuts.push({ ...(cur ?? { id: `plan-${date}`, date, items: [], groups: 1, names: {}, v: 2 }), slotNotes: notes, pinLines: [...tracked], updated: 0 } as VisitPlan)
  }
  return { putActs, removeIds, planPuts }
}
