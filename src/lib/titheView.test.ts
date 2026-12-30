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

import { buildR7Expense, monthsLabel } from './titheView'
describe('ส่งภาค 7 → รายจ่าย', () => {
  it('ป้ายเดือนรวม', () => {
    expect(monthsLabel(['2026-12', '2026-10', '2026-11'])).toBe('ต.ค. พ.ย. ธ.ค. 2569')
    expect(monthsLabel(['2026-12', '2027-01'])).toBe('ธ.ค. 2569 ม.ค. 2570')
  })
  it('รายจ่ายเดียว ผู้สำรองจ่ายเป็น biller', () => {
    const e = buildR7Expense({ id: 'x', yms: ['2026-10', '2026-11'], total: 199_820, date: '2026-12-31', advBy: 'อ.กฤต', payee: 'ภาค 7', catId: 'c1', files: [{ path: 'p', name: 'n' }] })
    expect(e).toMatchObject({ channel: 'manual', status: 'paid', amount: 199_820, biller: 'อ.กฤต', catId: 'c1', desc: 'ส่งสิบลดภาค 7 · ต.ค. พ.ย. 2569' })
    expect(buildR7Expense({ id: 'y', yms: ['2026-10'], total: 1, date: '2026-12-31', advBy: '', payee: '', files: [] })).not.toHaveProperty('biller')
  })
})
