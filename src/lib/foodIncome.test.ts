import { describe, expect, it } from 'vitest'
import { computeBalances } from './balances'
import type { IncomeEntry, IncomeType } from './types'

const types: IncomeType[] = [{ id: 'tt5', name: 'อาหารวันอาทิตย์', order: 0, active: true, updated: 1 }, { id: 'tf', name: 'กองทุนทดสอบ', order: 1, active: true, fund: true, updated: 1 }]
const args = { rounds: [], vouchers: [], lines: [], funds: [], entries: [], types, cats: [], expenses: [], passbook: [], opening: undefined, today: '2026-12-24' }
const food = (date: string): IncomeEntry => ({ id: 'food-inc-2027-02-07', updated: 1, date, typeId: 'tt5', amount: 200000, method: 'transfer' })

describe('รายรับถวายอาหารแบบโอน', () => {
  it('ลงวันนี้ = เงินหมุนเวียนและรวมเงินสดเพิ่มเท่ากัน กองทุนไม่เปลี่ยน', () => {
    const b0 = computeBalances({ ...args, income: [] }), b1 = computeBalances({ ...args, income: [food('2026-12-24')] })
    expect(b1.own.balance - b0.own.balance).toBe(200000)
    expect(b1.total - b0.total).toBe(200000)
    expect(b1.fundTotal - b0.fundTotal).toBe(0)
  })
})
