import { describe, expect, it } from 'vitest'
import { fundMonthly, yearStory } from './yearBoard'
import type { FundAccount } from './fundAccounts'
const f = (n: number) => String(n)
const acc = (moves: { key: string; date: string; amount: number; subId?: string }[]): FundAccount => ({ id: 'f1', name: 'ก', opening: 0, moneyIn: 0, moneyOut: 0, balance: 0, moves: moves.map((m) => ({ label: '', ...m })) })
describe('yearBoard', () => {
  it('หมุนเวียนติดลบ กองทุนยังเหลือ → บอกว่ากองทุนช่วยพยุง และใช้ยอดคงเหลือจริง', () => {
    const t = yearStory({ circNet: -50, fundBalance: 200, total: 260 }, f)
    expect(t).toContain('ช่วยพยุง'); expect(t).toContain('200'); expect(t).toContain('260')
  })
  it('กองทุนไม่เหลือ → ไม่พูดว่าพยุง', () => { expect(yearStory({ circNet: -50, fundBalance: 0, total: 5 }, f)).not.toContain('พยุง') })
  it('สรุปรายเดือน: ไม่นับเงินยืมระหว่างกอง และไม่นับปีอื่น', () => {
    const r = fundMonthly([acc([{ key: 'in:1', date: '2026-03-05', amount: 100 }, { key: 'ex:1', date: '2026-03-09', amount: -30 }, { key: 'ln:1', date: '2026-03-10', amount: -500 }, { key: 'in:2', date: '2025-03-05', amount: 999 }])], [], 2026)
    expect(r[2]).toEqual({ inn: 100, out: 30 }); expect(r[0]).toEqual({ inn: 0, out: 0 })
  })
})
