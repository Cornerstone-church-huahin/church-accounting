import { addDays } from './money'
import { sundaysOf } from './sundays'
export { sundaysOf }

/** แผนงานมีเดีย: ทุกงานมี 4 ขั้นตามลำดับ (ประชุม → จัดเตรียม → ส่งงาน → โพสต์ภายใน → โพสต์ภายนอก) */
export const MEDIA_STEPS = ['ประชุม', 'จัดเตรียม', 'ส่งงาน', 'โพสต์ภายใน', 'โพสต์ภายนอก'] as const

/** กดขั้นที่ i (1–4): ติ๊กได้เฉพาะขั้นถัดไปตามลำดับ · กดขั้นที่ทำแล้ว = ยกเลิกขั้นนั้นและขั้นหลังจากนั้น · ไม่ได้ตามลำดับ = null */
export function tapStep(steps: number, i: number): number | null {
  if (i < 1 || i > MEDIA_STEPS.length) return null
  if (i <= steps) return i - 1
  return i === steps + 1 ? i : null
}

/** วันพุธก่อนวันอาทิตย์แรกของเดือน (ถ้าอาทิตย์แรกคือวันที่ 1 = วันพุธของเดือนก่อน) — กำหนดส่ง “ตารางรับใช้” ของทั้งเดือน */
export function prepWednesday(y: number, m: number): string { return addDays(sundaysOf(y, m)[0], -4) }
export const progress = (jobs: { steps: number }[]) => {
  const total = jobs.length * MEDIA_STEPS.length, done = jobs.reduce((n, j) => n + Math.min(j.steps, MEDIA_STEPS.length), 0)
  return { jobs: jobs.length, finished: jobs.filter((j) => j.steps >= MEDIA_STEPS.length).length, pct: total ? Math.round((done / total) * 100) : 0 }
}

/** ลิงก์ห้องไลน์ที่ใช้ได้: ต้องเป็น https และโดเมนของไลน์ (line.me / lin.ee) */
export const isLineUrl = (u: string) => /^https:\/\/(line\.me|lin\.ee|[a-z0-9-]+\.line\.me)\//i.test(u.trim())
