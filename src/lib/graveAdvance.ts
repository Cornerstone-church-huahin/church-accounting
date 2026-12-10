import type { GraveAdvance } from './types'

export const repaid = (a: GraveAdvance) => (a.repays ?? []).reduce((n, r) => n + r.amount, 0)
export const owed = (a: GraveAdvance) => a.amount - repaid(a)

/** รวมตามชื่อผู้สำรอง: เรียงคนที่ยังค้างคืนมากสุดก่อน */
export function groupAdvances(list: GraveAdvance[]) {
  const m = new Map<string, GraveAdvance[]>()
  for (const a of list) { const k = a.who.trim(); m.set(k, [...(m.get(k) ?? []), a]) }
  return [...m.entries()].map(([who, items]) => {
    const advanced = items.reduce((n, a) => n + a.amount, 0), back = items.reduce((n, a) => n + repaid(a), 0)
    return { who, items: [...items].sort((a, b) => b.date.localeCompare(a.date)), advanced, back, owed: advanced - back }
  }).sort((a, b) => b.owed - a.owed || a.who.localeCompare(b.who, 'th'))
}
