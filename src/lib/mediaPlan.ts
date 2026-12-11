import { sundaysOf } from './sundays'
export { sundaysOf }

/** แผนงานมีเดีย: ทุกงานมี 4 ขั้นตามลำดับ */
export const MEDIA_STEPS = ['ประชุม', 'ถ่ายทำ', 'ตัดต่อ', 'โพสต์'] as const

/** กดขั้นที่ i (1–4): ติ๊กได้เฉพาะขั้นถัดไปตามลำดับ · กดขั้นที่ทำแล้ว = ยกเลิกขั้นนั้นและขั้นหลังจากนั้น · ไม่ได้ตามลำดับ = null */
export function tapStep(steps: number, i: number): number | null {
  if (i < 1 || i > MEDIA_STEPS.length) return null
  if (i <= steps) return i - 1
  return i === steps + 1 ? i : null
}

/** แผนมาตรฐานของเดือน: อาทิตย์ละ 2 งาน + งานตัดต่อใหญ่ 1 งาน */
export function standardJobs(y: number, m: number): { week: string; title: string }[] {
  const out: { week: string; title: string }[] = []
  for (const w of sundaysOf(y, m)) {
    out.push({ week: w, title: 'ภาพ/คลิปสั้นกิจกรรมประจำสัปดาห์' }, { week: w, title: 'คลิปเทศนา/ไลฟ์วันนมัสการ' })
  }
  out.push({ week: '', title: 'วิดีโอสรุปประจำเดือน (งานตัดต่อใหญ่)' })
  return out
}
export const progress = (jobs: { steps: number }[]) => {
  const total = jobs.length * MEDIA_STEPS.length, done = jobs.reduce((n, j) => n + Math.min(j.steps, MEDIA_STEPS.length), 0)
  return { jobs: jobs.length, finished: jobs.filter((j) => j.steps >= MEDIA_STEPS.length).length, pct: total ? Math.round((done / total) * 100) : 0 }
}
