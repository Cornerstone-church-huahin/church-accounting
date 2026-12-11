import { addDays, daysInMonth } from './money'

/** ตารางงานทีมมีเดีย: 4 ไตรมาส × 3 เดือน × อาทิตย์ละ 3 ตาราง (เตรียมงาน · วันนมัสการ · หลังนมัสการ) */
export type MediaTable = 'prep' | 'live' | 'post'
export type MediaStatus = 'todo' | 'doing' | 'done'
export const MEDIA_TABLES: { k: MediaTable; icon: string; name: string; hint: string }[] = [
  { k: 'prep', icon: '📋', name: 'เตรียมงาน', hint: 'จันทร์–เสาร์ ก่อนวันนมัสการ' },
  { k: 'live', icon: '🎬', name: 'วันนมัสการ', hint: 'วันอาทิตย์ ถ่ายทำ/ไลฟ์/เสียง' },
  { k: 'post', icon: '📤', name: 'หลังนมัสการ', hint: 'ตัดต่อ ส่งมอบ เผยแพร่ รายงานผล' },
]
export const NEXT_STATUS: Record<MediaStatus, MediaStatus> = { todo: 'doing', doing: 'done', done: 'todo' }
export const STATUS_ICON: Record<MediaStatus, string> = { todo: '⬜', doing: '🟡', done: '✅' }

export const QUARTERS = [
  { q: 1, label: 'ไตรมาส 1', months: [1, 2, 3] }, { q: 2, label: 'ไตรมาส 2', months: [4, 5, 6] },
  { q: 3, label: 'ไตรมาส 3', months: [7, 8, 9] }, { q: 4, label: 'ไตรมาส 4', months: [10, 11, 12] },
] as const

/** วันอาทิตย์ทั้งหมดของเดือน (YYYY-MM-DD) เรียงตามวัน */
export function sundaysOf(y: number, m: number): string[] {
  const out: string[] = []
  for (let d = 1; d <= daysInMonth(y, m); d++) { if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) out.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`) }
  return out
}

/** รายการมาตรฐานของ 1 อาทิตย์ — off = วันกำหนดเสร็จเทียบกับวันอาทิตย์ (ลบ = ก่อน) */
export const TEMPLATE: { table: MediaTable; title: string; off: number }[] = [
  { table: 'prep', title: 'รับรายการนมัสการ / เพลง / สไลด์ จากทีมนำนมัสการ', off: -4 },
  { table: 'prep', title: 'จัดตารางทีม (กล้อง · เสียง · สไลด์ · ไลฟ์)', off: -3 },
  { table: 'prep', title: 'ตรวจอุปกรณ์ (กล้อง แบตเตอรี่ การ์ดความจำ ไมค์ สาย)', off: -1 },
  { table: 'prep', title: 'ทดสอบสัญญาณอินเทอร์เน็ต/ไลฟ์ และซ้อมทีม', off: -1 },
  { table: 'live', title: 'ติดตั้งกล้อง เสียง จอ/สไลด์ ก่อนเริ่ม', off: 0 },
  { table: 'live', title: 'ถ่ายภาพกิจกรรม', off: 0 },
  { table: 'live', title: 'ถ่ายวิดีโอ / ไลฟ์ออนไลน์', off: 0 },
  { table: 'live', title: 'ควบคุมเสียงและสไลด์', off: 0 },
  { table: 'post', title: 'เก็บอุปกรณ์ และสำรองไฟล์ภาพ/วิดีโอ', off: 0 },
  { table: 'post', title: 'ส่งมอบภาพให้ทีมสื่อสาร/ประชาสัมพันธ์', off: 1 },
  { table: 'post', title: 'ตัดต่อ และอัปโหลดคลิปเทศนา', off: 2 },
  { table: 'post', title: 'รายงานผลสัปดาห์ (ยอดชม ปัญหา ข้อปรับปรุง)', off: 3 },
]
export const dueOf = (sunday: string, off: number) => addDays(sunday, off)

/** ความคืบหน้า: เสร็จ/ทั้งหมด */
export function progress(tasks: { status: MediaStatus }[]): { done: number; total: number; pct: number } {
  const done = tasks.filter((t) => t.status === 'done').length
  return { done, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 }
}
/** เลยกำหนดและยังไม่เสร็จ */
export const overdue = (t: { due?: string; status: MediaStatus }, today: string) => !!t.due && t.status !== 'done' && t.due < today
