import { describe, expect, it } from 'vitest'
import { countRecent, rankUsage } from './usageReport'

describe('usageReport', () => {
  const now = Date.UTC(2026, 11, 10)
  it('นับเฉพาะรายการในช่วงและไม่ลบ', () => {
    const d = 86_400_000
    expect(countRecent([{ updated: now - d }, { updated: now - 200 * d }, { updated: now, deleted: true }, { at: now - 2 * d }], now)).toBe(2)
  })
  it('เรียงมาก→น้อย และห้องมากสุด = 100%', () => {
    const r = rankUsage([{ n: 1, name: 'ก' }, { n: 2, name: 'ข' }, { n: 3, name: 'ค' }], new Map([[1, 5], [2, 20], [3, 10]]))
    expect(r.map((x) => x.n)).toEqual([2, 3, 1])
    expect(r.map((x) => x.pct)).toEqual([100, 50, 25])
  })
  it('ไม่มีการใช้งานเลย = 0%', () => {
    expect(rankUsage([{ n: 1, name: 'ก' }], new Map()).map((x) => x.pct)).toEqual([0])
  })
})
