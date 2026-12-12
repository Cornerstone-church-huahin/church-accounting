import { describe, expect, it } from 'vitest'
import { yearStory, yearTotals } from './yearBoard'
const f = (n: number) => String(n)
describe('yearBoard', () => {
  it('รวมกองทุน = ภาพรวม − หมุนเวียน', () => { expect(yearTotals(100, 150, 400, 250)).toEqual({ circNet: -50, fundNet: 200, allNet: 150 }) })
  it('หมุนเวียนติดลบ กองทุนพยุงให้ภาพรวมบวก', () => { expect(yearStory({ circNet: -50, fundNet: 200, allNet: 150 }, f)).toContain('ช่วยพยุง') })
  it('กองทุนพยุงไม่พอ → ไม่พูดว่าเป็นบวก', () => { const t = yearStory({ circNet: -300, fundNet: 100, allNet: -200 }, f); expect(t).toContain('ยังติดลบ'); expect(t).not.toContain('เป็นบวก') })
  it('กองทุนติดลบด้วย → ไม่พูดว่าพยุง', () => { expect(yearStory({ circNet: -100, fundNet: -20, allNet: -120 }, f)).not.toContain('พยุง') })
})
