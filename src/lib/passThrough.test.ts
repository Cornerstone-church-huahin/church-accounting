import { describe, expect, it } from 'vitest'
import { computeLedger } from './weekLedger'
import { isPassExpense, isPassIncome } from './passThrough'
import type { ExpenseEntry, IncomeEntry, IncomeType } from './types'

const types = [{ id: 't1', name: 'สิบลด', order: 1, active: true }, { id: 'tp', name: 'ให้ยืมผ่านบัญชี(ไม่รวมเข้าในรายรับ)', order: 2, active: true }] as IncomeType[]
const inc = (id: string, typeId: string, amount: number) => ({ id, updated: 1, date: '2026-12-22', typeId, amount, method: 'transfer', note: '', count: 1, ref: '' }) as unknown as IncomeEntry
const ex = (id: string, desc: string, amount: number, catId?: string) => ({ id, updated: 1, channel: 'manual', date: '2026-12-27', amount, desc, status: 'paid', method: 'cash', ...(catId ? { catId } : {}) }) as ExpenseEntry
const base = { range: { from: '2026-12-21', to: '2026-12-27' }, rounds: [], vouchers: [], lines: [], funds: [], entries: [], types }
describe('เงินผ่านบัญชี ไม่นับเป็นรายรับ/รายจ่าย', () => {
  it('ตรวจจากชื่อ', () => {
    expect(isPassIncome(types, { typeId: 'tp' })).toBe(true); expect(isPassIncome(types, { typeId: 't1' })).toBe(false)
    expect(isPassExpense([{ id: 'c', name: 'คืนเงินผ่านบัญชี' }], { catId: 'c', desc: 'x' })).toBe(true)
    expect(isPassExpense(undefined, { desc: 'น้ำมัน' })).toBe(false)
  })
  it('ledger ไม่นับ ทั้งรับและจ่าย', () => {
    const L = computeLedger({ ...base, income: [inc('a', 't1', 100000), inc('b', 'tp', 2000000)], expenses: [ex('x', 'ค่าไฟ', 50000), ex('y', 'คืนเงินคุณสมมติผ่านบัญชี', 2000000)] } as Parameters<typeof computeLedger>[0])
    expect(L.inSum.cash + L.inSum.transfer).toBe(100000)
    expect(L.outSum.cash + L.outSum.transfer + L.outSum.pending).toBe(50000)
  })
})

import { expenseLines } from './notice'
describe('ใบติดบอร์ด (expenseLines)', () => {
  it('ไม่ขึ้นรายจ่ายเงินผ่านบัญชี', () => {
    const l = expenseLines({ from: '2026-12-21', to: '2026-12-27' }, { vouchers: [], entries: [], expenses: [ex('x', 'ค่าไฟ', 50000), ex('y', 'คืนเงินคุณสมมติผ่านบัญชี', 2000000), ex('z', 'อื่น', 100, 'c1')], cats: [{ id: 'c1', name: 'คืนเงินผ่านบัญชี', kind: 'group', group: 'c1', code: '1', order: 1, active: true, updated: 1 }] })
    expect(l.map((x) => x.key)).toEqual(['e:x'])
  })
})

import { passNoteText, passSummary } from './passThrough'
describe('สรุปเงินผ่านบัญชี', () => {
  it('รับ/คืน/ค้างคืน และข้อความบรรทัดเดียว', () => {
    const s = passSummary({ income: [inc('b', 'tp', 2000000), inc('a', 't1', 100)], expenses: [ex('y', 'คืนผ่านบัญชี', 500000)], types }, { from: '2026-12-21', to: '2026-12-27' })
    expect(s).toEqual({ inn: 2000000, out: 500000, left: 1500000 })
    expect(passNoteText(s, (v) => String(v / 100))).toBe('เงินผ่านบัญชี (ไม่ใช่รายรับ-รายจ่าย): รับเข้า 20000 · คืนแล้ว 5000 · ค้างคืน 15000')
    expect(passNoteText({ inn: 0, out: 0, left: 0 }, String)).toBe('')
  })
})
