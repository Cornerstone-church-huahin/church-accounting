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

import { splitByChannel } from './boardGroup'
describe('แยกช่องทาง ตู้ถวาย/เงินสด/โอน', () => {
  it('เงินสดส่งมอบแยกจากตู้ถวาย ยอดรวมเท่าเดิม', () => {
    const r = { key: 'tt2', label: 'ประจำสัปดาห์', cashN: 2, cash: 15000, trN: 1, tr: 2000, amt: 17000, handN: 1, hand: 10000 }
    const o = splitByChannel([r])
    expect(o.map((x) => x.label)).toEqual(['ประจำสัปดาห์ (ตู้ถวาย)', 'ประจำสัปดาห์ (เงินสด)', 'ประจำสัปดาห์ (โอน)'])
    expect(o.map((x) => x.amt)).toEqual([5000, 10000, 2000])
  })
  it('ข้อมูลเดิมที่ไม่มี hand = ตู้ถวายเหมือนเดิม', () => {
    const o = splitByChannel([{ key: 'a', label: 'ก', cashN: 1, cash: 100, trN: 0, tr: 0, amt: 100 }])
    expect(o.map((x) => x.label)).toEqual(['ก (ตู้ถวาย)'])
  })
})

import { regionShare } from '../components/TitheRegion'
describe('ส่งภาค 7 = 10% ของสิบลด', () => {
  it('คิด 10% เป็นสตางค์', () => {
    expect(regionShare(10000)).toBe(1000) // 100 บาท → 10 บาท
    expect(regionShare(123456)).toBe(12346)
  })
})
