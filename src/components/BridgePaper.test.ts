import { describe, expect, it } from 'vitest'
import { bridgeRows } from './BridgePaper'
import type { Loan } from '../lib/types'

const L = (o: Partial<Loan>): Loan => ({ id: 'x', updated: 0, lender: { kind: 'fund', fundId: 'f1' }, purpose: '', borrower: 'f2', date: '2030-01-01', principal: 100000, repayments: [], ...o }) as Loan
const nm = (id?: string) => ({ f1: 'กองทุน-ก', f2: 'กองทุน-ข' } as Record<string, string>)[id ?? ''] ?? 'กองทุน'
describe('bridgeRows', () => {
  it('ซ่อนชื่อบุคคลผู้ให้ยืมโดยค่าเริ่มต้น และคำนวณค้างคืน', () => {
    const loans = [L({}), L({ lender: { kind: 'person', name: 'ชื่อสมมติ' }, repayments: [{ id: 'r', date: '2030-02-01', amount: 30000 }] }), L({ deleted: true })]
    const hidden = bridgeRows(loans, nm, false)
    expect(hidden).toHaveLength(2)
    expect(hidden.map((r) => r.lender)).toEqual(['กองทุน-ก', 'ผู้ให้ยืมภายนอก (บุคคล)'])
    expect(hidden[1]).toMatchObject({ principal: 100000, repaid: 30000, balance: 70000, to: 'กองทุน-ข' })
    expect(bridgeRows(loans, nm, true)[1].lender).toBe('ชื่อสมมติ')
  })
})
