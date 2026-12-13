import { describe, expect, it } from 'vitest'
import { fundYear, yearStory } from './yearBoard'
import type { FundAccount } from './fundAccounts'
const f = (n: number) => String(n)
const acc = (moves: { key: string; date: string; amount: number; subId?: string }[]): FundAccount => ({ id: 'f1', name: 'ก', opening: 0, moneyIn: 0, moneyOut: 0, balance: 0, moves: moves.map((m) => ({ label: '', ...m })) })
describe('yearBoard', () => {
  it('หมุนเวียนติดลบ กองทุนยังเหลือ → บอกว่ากองทุนช่วยพยุง และใช้ยอดคงเหลือจริง', () => {
    const t = yearStory({ circNet: -50, fundBalance: 200, total: 260 }, f)
    expect(t).toContain('ช่วยพยุง'); expect(t).toContain('200'); expect(t).toContain('260')
  })
  it('กองทุนไม่เหลือ → ไม่พูดว่าพยุง', () => { expect(yearStory({ circNet: -50, fundBalance: 0, total: 5 }, f)).not.toContain('พยุง') })
  it('สรุปกองทุน: ยกมา + รับ − จ่าย ± ยืม = คงเหลือ · ไม่นับเงินกิจกรรม', () => {
    const fa = { ...acc([{ key: 'in:0', date: '2025-05-01', amount: 1000 }, { key: 'in:1', date: '2026-03-05', amount: 100 }, { key: 'ex:1', date: '2026-03-09', amount: -30 }, { key: 'ln:1', date: '2026-03-10', amount: -500 }, { key: 'in:2', date: '2026-04-05', amount: 999, subId: 'act1' }]), opening: 200 }
    const types = [{ id: 'f1', name: 'ก', active: true, actMode: true, subs: [{ id: 'act1', name: 'กิจกรรม', actId: 'a1' }] }] as never
    const r = fundYear([fa], types, 2026)
    expect(r.total.start).toBe(1200); expect(r.total.inn).toBe(100); expect(r.total.out).toBe(30); expect(r.total.other).toBe(-500)
    expect(r.total.end).toBe(1200 + 100 - 30 - 500)
    expect(r.monthly[2]).toEqual({ inn: 100, out: 30 })
  })
})
