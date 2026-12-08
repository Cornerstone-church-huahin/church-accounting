import { describe, expect, it } from 'vitest'
import { syncExpenseRepayments } from './expenseRepay'
import { loanBalance } from './loans'
import type { ExpenseCat, ExpenseEntry, Loan } from './types'

const cat = { id: 'c1', name: 'ใช้คืนกองทุนสวัสดิการผู้รับใช้' } as ExpenseCat
const loan = { id: 'L1', updated: 1, lender: { kind: 'fund', fundId: 'fw' }, borrower: 'fr', purpose: '', date: '2030-01-01', principal: 20000000, repayments: [{ id: 'old', date: '2030-01-02', amount: 500000 }] } as unknown as Loan
const ex = (id: string, date: string, amount: number, extra: Partial<ExpenseEntry> = {}) => ({ id, updated: 1, channel: 'manual', date, amount, desc: 'ใช้คืน', status: 'paid', catId: 'c1', ...extra }) as ExpenseEntry
const nm = (id?: string) => (id === 'fw' ? 'กองทุน-สวัสดิการ ศบ.ผู้รับใช้' : '?')

describe('syncExpenseRepayments', () => {
  it('รายจ่ายหมวดใช้คืนหักยอดค้าง 200,000 ทีละเดือน และทำซ้ำไม่นับซ้ำ', () => {
    const exps = [ex('a', '2030-02-01', 500000), ex('b', '2030-03-01', 500000)]
    const r1 = syncExpenseRepayments([loan], exps, [cat], nm)
    expect(loanBalance(r1[0])).toBe(20000000 - 500000 - 1000000)
    expect(r1[0].repayments.filter((r) => r.viaOwn)).toHaveLength(2)
    expect(syncExpenseRepayments(r1, exps, [cat], nm)).toEqual([])
  })
  it('ลบรายจ่าย → รายการใช้คืนหายไป · หมวดอื่นไม่ถูกนับ', () => {
    const r1 = syncExpenseRepayments([loan], [ex('a', '2030-02-01', 500000)], [cat], nm)
    const r2 = syncExpenseRepayments(r1, [ex('a', '2030-02-01', 500000, { deleted: true }), ex('z', '2030-02-02', 100, { catId: 'other' })], [cat], nm)
    expect(r2[0].repayments.map((r) => r.id)).toEqual(['old'])
  })
})
