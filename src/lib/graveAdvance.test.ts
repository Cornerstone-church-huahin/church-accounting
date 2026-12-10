import { describe, expect, it } from 'vitest'
import { groupAdvances, owed } from './graveAdvance'
import type { GraveAdvance } from './types'

const A = (id: string, who: string, date: string, amount: number, repays: number[] = []): GraveAdvance => ({ id, updated: 0, who, date, amount, repays: repays.map((x, i) => ({ id: `${id}r${i}`, date, amount: x })) })
describe('ผู้สำรองจ่ายสุสาน', () => {
  it('คิดยอดค้างคืนต่อรายการ', () => expect(owed(A('1', 'ก', '2026-12-01', 500000, [200000, 100000]))).toBe(200000))
  it('รวมตามชื่อ เรียงค้างมากสุดก่อน', () => {
    const g = groupAdvances([A('1', 'ก', '2026-12-01', 100000, [100000]), A('2', 'ข', '2026-12-02', 300000), A('3', 'ก', '2026-12-05', 50000)])
    expect(g.map((x) => [x.who, x.advanced, x.back, x.owed])).toEqual([['ข', 300000, 0, 300000], ['ก', 150000, 100000, 50000]])
    expect(g[1].items[0].id).toBe('3')
  })
})
