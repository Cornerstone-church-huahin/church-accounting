import { describe, expect, it } from 'vitest'
import { netRows } from './FundNetPaper'
import type { Loan } from '../lib/types'

const L = (o: Partial<Loan>): Loan => ({ id: 'x', updated: 0, lender: { kind: 'fund', fundId: 'w' }, purpose: '', borrower: 'r', date: '2030-01-01', principal: 20000000, repayments: [], ...o }) as Loan
describe('netRows', () => {
  it('กองทุนที่ให้ยืมจนเหลือ 0 ยังมียอดสิทธิ์ = ค้างรับคืน · กองทุนที่ยืมมามียอดต้องคืน', () => {
    const loans = [L({ repayments: [{ id: 'a', date: '2030-02-01', amount: 500000 }] })]
    const r = netRows([{ id: 'w', name: 'สวัสดิการ', opening: 20000000, balance: 0 }, { id: 'r', name: 'ห้องพัก', opening: 0, balance: -500000 }], loans)
    expect(r[0]).toMatchObject({ lent: 19500000, owed: 0, net: 19500000, repaid: 500000, change: -20000000 })
    expect(r[1]).toMatchObject({ lent: 0, owed: 19500000, net: -20000000, repaid: -500000, change: -500000 })
  })
})
