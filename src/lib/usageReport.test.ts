import { describe, expect, it } from 'vitest'
import { activeDays, rankUsage } from './usageReport'

describe('usageReport', () => {
  const now = Date.UTC(2026, 11, 10, 5)
  const d = 86_400_000
  it('นับเป็นวัน: หลายรายการในวันเดียวนับ 1 · นอกช่วง/ลบแล้วไม่นับ', () => {
    const s = activeDays([{ updated: now - d }, { updated: now - d + 1000 }, { updated: now - 200 * d }, { updated: now, deleted: true }, { at: now - 3 * d }], now)
    expect(s.size).toBe(2)
  })
  it('เรียงมาก→น้อย และห้องมากสุด = เพดาน 75%', () => {
    const r = rankUsage([{ n: 1, name: 'ก' }, { n: 2, name: 'ข' }, { n: 3, name: 'ค' }], new Map([[1, new Set(['a'])], [2, new Set(['a', 'b', 'c', 'd'])], [3, new Set(['a', 'b'])]]))
    expect(r.map((x) => x.n)).toEqual([2, 3, 1])
    expect(r.map((x) => x.pct)).toEqual([75, 38, 19])
  })
  it('ไม่มีการใช้งานเลย = 0%', () => {
    expect(rankUsage([{ n: 1, name: 'ก' }], new Map()).map((x) => x.pct)).toEqual([0])
  })
})
