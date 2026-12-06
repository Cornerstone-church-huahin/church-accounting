import { describe, expect, it } from 'vitest'
import { flowSummary } from './FlowPaper'

describe('flowSummary', () => {
  it('แยกเงินถวายกองทุน เงินยืมเข้า เงินยืมออก และใช้จ่ายโครงการ', () => {
    const d = {
      incRows: [{ label: 'สิบลด', amount: 100, pct: 1 }, { label: 'ขอบพระคุณ', amount: 50, pct: 1 }],
      catRows: [{ label: 'เงินเดือน', amount: 120, pct: 1 }],
      r: { inTotal: 150, outTotal: 120 },
      funds: [
        { id: 'a', name: 'ห้องพัก', start: 0, moneyIn: 0, moneyOut: 330, transfer: 325, end: -5 },
        { id: 'b', name: 'สวัสดิการ', start: 200, moneyIn: 10, moneyOut: 5, transfer: -195, end: 10 },
        { id: 'c', name: 'ว่าง', start: 0, moneyIn: 0, moneyOut: 0, transfer: 0, end: 0 },
      ],
    } as never
    const f = flowSummary(d)
    expect(f.circInTotal).toBe(150); expect(f.circOutTotal).toBe(120)
    expect(f.fundInTotal).toBe(10); expect(f.loanInTotal).toBe(325); expect(f.lentOutTotal).toBe(195); expect(f.fundOutTotal).toBe(335)
    expect(f.loanIn.map((x) => x.label)).toEqual(['ห้องพัก']); expect(f.lentOut.map((x) => x.label)).toEqual(['สวัสดิการ'])
  })
})
