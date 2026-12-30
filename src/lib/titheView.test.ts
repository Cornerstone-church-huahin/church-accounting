import { describe, expect, it } from 'vitest'
import { buildTitheRows, regionShare } from './titheView'
describe('buildTitheRows', () => {
  it('เดือนที่มีข้อมูลจริงใช้ของจริง · เดือนเก่ามีแต่ยอดส่ง = ส่ง × 10', () => {
    const rows = buildTitheRows(new Map([['2026-12', 1_223_900]]), [{ ym: '2022-05', amount: 308_000 }, { ym: '2026-12', amount: 100 }, { ym: '2022-05', toYm: '2023-01', amount: 5 }])
    expect(rows.map((r) => r.ym)).toEqual(['2022-05', '2026-12'])
    expect(rows[0]).toMatchObject({ tithe: 3_080_000, derived: true, share: 308_000 })
    expect(rows[1]).toMatchObject({ tithe: 1_223_900, derived: false, share: regionShare(1_223_900), sent: 100 })
  })
})
