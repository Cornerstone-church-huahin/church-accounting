/** จุดที่ใช้รถในวันหนึ่ง: ตัวเลขลำดับ “จุดที่ n” ใช้กฎเดียวกับรายงานเส้นทางรถ — แยกตามรถ แล้วแยกรอบเมื่อเงียบเกิน gap · ลำดับในรอบตามเวลา */
export interface DayStop<T = unknown> { at: number; vehicle: string; ref: T }
export interface DayRound<T> { n: number; vehicle: string; stops: (DayStop<T> & { no: number })[] }
export function numberRounds<T>(stops: DayStop<T>[], gapMs: number, /** จุดตัดรอบ “เริ่มรอบใหม่” */ breaks: { vehicle: string; at: number }[] = []): DayRound<T>[] {
  const byV = new Map<string, Map<number, DayStop<T>>>()
  for (const s of stops) { const m = byV.get(s.vehicle) ?? new Map<number, DayStop<T>>(); m.set(s.at, s); byV.set(s.vehicle, m) }
  const rounds: Omit<DayRound<T>, 'n'>[] = []
  for (const [vehicle, m] of byV) {
    const list = [...m.values()].sort((a, b) => a.at - b.at)
    let cur: DayStop<T>[] = []
    for (const s of list) { if (cur.length && (s.at - cur[cur.length - 1].at > gapMs || breaks.some((b) => b.vehicle === vehicle && b.at > cur[cur.length - 1].at && b.at <= s.at))) { rounds.push({ vehicle, stops: cur.map((x, i) => ({ ...x, no: i + 1 })) }); cur = [] } cur.push(s) }
    if (cur.length) rounds.push({ vehicle, stops: cur.map((x, i) => ({ ...x, no: i + 1 })) })
  }
  return rounds.sort((a, b) => a.stops[0].at - b.stops[0].at).map((r, i) => ({ ...r, n: i + 1 }))
}
