import { describe, expect, it } from 'vitest'
import { computeWeekWithdraw } from './useWeekWithdraw'
import type { ExpenseEntry } from './types'

const mk = (o: Partial<ExpenseEntry>): ExpenseEntry => ({ id: 'x', updated: 1, channel: 'manual', date: '2026-12-04', amount: 100, desc: 'ทดสอบ', status: 'paid', paidDate: '2026-12-04', ...o } as ExpenseEntry)
const run = (expenses: ExpenseEntry[]) => computeWeekWithdraw({ expenses, income: [], rounds: [], passbook: [], types: [], cats: [], loans: [] }, 2026, '2026-12-06')

describe('ต้องเบิก: รายการบันทึกมือทุกรายการที่มีจำนวนเงิน', () => {
  it('นับแม้ไม่ระบุผู้วางบิล', () => { expect(run([mk({ amount: 134400 })]).totalC).toBe(134400) })
  it('จ่ายคืนแล้ว (reimbursed) ไม่นับ', () => {
    const w = run([mk({ reimbursed: '2026-12-05' })])
    expect(w.totalC).toBe(0); expect(w.totalPaid).toBe(100)
  })
  it('มีผู้สำรองจ่าย: ต้องคืนผู้สำรองจ่าย (person) และยอดนับตามเดิม', () => {
    const w = run([mk({ advBy: 'คนสมมติ', biller: 'ร้านสมมติ', amount: 500 })])
    expect(w.totalC).toBe(500); expect(w.circ[0]).toMatchObject({ person: 'คนสมมติ', adv: true, was: 'ร้านสมมติ' })
  })
})
