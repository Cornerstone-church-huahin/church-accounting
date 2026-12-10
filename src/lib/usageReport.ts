/** รายงานผลการใช้งานของแต่ละงาน: นับการใช้งานจริง (บันทึก/แก้ไข) ในช่วง 90 วันล่าสุด แล้วเทียบกับงานที่ใช้มากที่สุด (= 100%) */
export const USAGE_DAYS = 90

export interface UsageRow { n: number; name: string; count: number; pct: number }

type Stamped = { updated?: number; at?: number; deleted?: boolean }

/** นับรายการที่ถูกบันทึก/แก้ภายในช่วงที่กำหนด */
export function countRecent(items: Stamped[], now: number, days = USAGE_DAYS): number {
  const from = now - days * 86_400_000
  return items.filter((x) => !x.deleted && (x.updated || x.at || 0) >= from).length
}

/** รวมจำนวนต่อห้อง แล้วเรียงมาก → น้อย · เปอร์เซ็นต์ = สัดส่วนเทียบห้องที่ใช้มากสุด (มากสุด 100%) */
export function rankUsage(works: { n: number; name: string }[], counts: Map<number, number>): UsageRow[] {
  const max = Math.max(0, ...works.map((w) => counts.get(w.n) ?? 0))
  return works
    .map((w) => { const count = counts.get(w.n) ?? 0; return { n: w.n, name: w.name, count, pct: max > 0 ? Math.round((count / max) * 100) : 0 } })
    .sort((a, b) => b.count - a.count || a.n - b.n)
}
