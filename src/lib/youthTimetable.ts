import { addDays } from './money'
import type { YouthDay, YouthItem, YouthKind, YouthSlot } from './types'

/** ประเภทกิจกรรมอนุชน (เลือกจากปุ่ม ไม่ต้องพิมพ์) */
export const YOUTH_KINDS: { id: YouthKind; icon: string; label: string }[] = [
  { id: 'worship', icon: '🙏', label: 'นมัสการ/กลุ่ม' },
  { id: 'bible', icon: '📖', label: 'ศึกษาพระคัมภีร์' },
  { id: 'band', icon: '🎵', label: 'ซ้อมดนตรี' },
  { id: 'play', icon: '⚽', label: 'กิจกรรม/กีฬา' },
  { id: 'care', icon: '🤝', label: 'เยี่ยม/ติดตาม' },
  { id: 'camp', icon: '🏕️', label: 'ค่าย/นอกสถานที่' },
  { id: 'other', icon: '📌', label: 'อื่น ๆ' },
]
export const kindOf = (id: YouthKind | undefined) => YOUTH_KINDS.find((k) => k.id === id) ?? YOUTH_KINDS[YOUTH_KINDS.length - 1]

export const YOUTH_SLOTS: { k: YouthSlot; icon: string; label: string; time: string; en: string }[] = [
  { k: 'เช้า', icon: '☀️', label: 'ภาคเช้า', time: '09.00-12.00 น.', en: 'Morning' },
  { k: 'บ่าย', icon: '🌤️', label: 'ภาคบ่าย', time: '13.00-18.00 น.', en: 'Afternoon' },
  { k: 'ค่ำ', icon: '🌙', label: 'ภาคค่ำ', time: '18.00-21.00 น.', en: 'Evening' },
]

/** จันทร์ของสัปดาห์ที่มี iso (สัปดาห์ จันทร์–อาทิตย์) */
export const youthMonday = (iso: string): string => { const dow = new Date(iso + 'T00:00:00Z').getUTCDay(); return addDays(iso, dow === 0 ? -6 : 1 - dow) }
export const youthWeekDays = (monday: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(monday, i))

/** กิจกรรมในช่อง (วัน × ภาค) เรียงตามเวลา ไม่มีเวลาไว้ท้าย */
export const slotItems = (doc: YouthDay, slot: YouthSlot): YouthItem[] =>
  doc.items.filter((x) => x.slot === slot).sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title))

/** สรุปสัปดาห์: รายการ · ทำแล้ว · ผู้เข้าร่วมรวม · เฉลี่ยต่อกิจกรรมที่นับคน */
export function youthSummary(days: YouthDay[]): { items: number; done: number; attend: number; counted: number; avg: number } {
  const its = days.flatMap((d) => d.items)
  const counted = its.filter((x) => x.done && typeof x.attend === 'number')
  const attend = counted.reduce((n, x) => n + (x.attend ?? 0), 0)
  return { items: its.length, done: its.filter((x) => x.done).length, attend, counted: counted.length, avg: counted.length ? Math.round(attend / counted.length) : 0 }
}

/** คัดลอกกิจกรรมของสัปดาห์ก่อนมาเป็นแผนสัปดาห์นี้ (ล้างทำแล้ว/จำนวนคน/หมายเหตุ · รหัสใหม่ซ้ำได้ปลอดภัย) */
export const copyWeek = (prev: YouthDay[], days: string[]): YouthDay[] =>
  days.map((d, i) => ({ id: `yth-${d}`, date: d, updated: 0, items: (prev[i]?.items ?? []).map((x, j) => ({ id: `cp-${d}-${j}`, slot: x.slot, kind: x.kind, title: x.title, leaders: x.leaders, ...(x.time ? { time: x.time } : {}), ...(x.place ? { place: x.place } : {}) })) }))
