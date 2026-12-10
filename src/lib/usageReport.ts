/** รายงานผลการใช้งานของแต่ละงาน: นับ “จำนวนวันที่มีการใช้งานจริง” (มีการบันทึก/แก้ไขข้อมูล) ในช่วง 90 วันล่าสุด
 *  นับเป็นวัน (ไม่นับจำนวนรายการ) เพื่อไม่ให้งานที่ลงชื่อทีละหลายร้อยรายการได้เปรียบ แล้วเทียบกับงานที่ใช้มากที่สุด (= 75% ซึ่งเป็นเพดานสูงสุดไปก่อน) */
export const USAGE_DAYS = 90
/** ระบบยังไม่เรียบร้อย: ต่อให้ใช้งานมากแค่ไหนก็แสดงสูงสุดได้เพียงเท่านี้ */
export const USAGE_CAP = 75
const DAY = 86_400_000

export interface UsageRow { n: number; name: string; days: number; pct: number }

type Stamped = { updated?: number; at?: number; deleted?: boolean }

/** วัน (ตามเวลาประเทศไทย) ที่มีรายการถูกบันทึก/แก้ ภายในช่วงที่กำหนด */
export function activeDays(items: Stamped[], now: number, days = USAGE_DAYS): Set<string> {
  const from = now - days * DAY
  const out = new Set<string>()
  for (const x of items) {
    const t = x.updated || x.at || 0
    if (x.deleted || t < from || t > now + DAY) continue
    out.add(new Date(t + 7 * 3_600_000).toISOString().slice(0, 10))
  }
  return out
}

/** รวมวันที่ใช้งานต่อห้อง แล้วเรียงมาก → น้อย · เปอร์เซ็นต์ = สัดส่วนเทียบห้องที่ใช้มากสุด (มากสุด 100%) */
export function rankUsage(works: { n: number; name: string }[], days: Map<number, Set<string>>): UsageRow[] {
  const cnt = (n: number) => days.get(n)?.size ?? 0
  const max = Math.max(0, ...works.map((w) => cnt(w.n)))
  return works
    .map((w) => ({ n: w.n, name: w.name, days: cnt(w.n), pct: max > 0 ? Math.round((cnt(w.n) / max) * USAGE_CAP) : 0 }))
    .sort((a, b) => b.days - a.days || a.n - b.n)
}
