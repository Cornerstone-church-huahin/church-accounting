import { daysInMonth } from './money'
/** วันอาทิตย์ทั้งหมดของเดือน (YYYY-MM-DD) */
export function sundaysOf(y: number, m: number): string[] {
  const out: string[] = []
  for (let d = 1; d <= daysInMonth(y, m); d++) if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) out.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  return out
}
