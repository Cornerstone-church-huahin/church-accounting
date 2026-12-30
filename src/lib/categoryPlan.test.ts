import { describe, expect, it } from 'vitest'
import { catOf, planRows } from './categoryPlan'
import type { OutLine } from './report'

const L = (desc: string, amount: number, catLabel = ''): OutLine => ({ key: desc, date: '2026-01-01', desc, amount, catKey: 'x', catLabel, status: 'paid', evidence: null })

describe('categoryPlan', () => {
  it('จัดหมวดตามคำ', () => {
    expect(catOf('ค่าน้ำมันเยี่ยม')!.id).toBe('travel') // ไม่ตกไปสาธารณูปโภค
    expect(catOf('ค่าน้ำ')!.id).toBe('utility')
    expect(catOf('เงินเดือน ผู้รับใช้')!.id).toBe('stipend')
    expect(catOf('ค่าอาหารวันอาทิตย์')!.id).toBe('food')
    expect(catOf('ของจิปาถะ')).toBeNull()
  })
  it('รวมยอดจริงเข้าหมวด งบตั้งต้น 50,000 ทุกหมวด', () => {
    const rows = planRows([L('ค่าอาหาร', 1000), L('ค่าอาหาร', 500), L('อื่นๆ', 70)])
    expect(rows.every((r) => r.id === 'other' || r.plan === 5_000_000)).toBe(true)
    expect(rows.find((r) => r.id === 'food')!.actual).toBe(1500)
    expect(rows.find((r) => r.id === 'other')!.actual).toBe(70)
  })
})

import { groupPlanRows, DEFAULT_RED } from './categoryPlan'
import type { ExpenseCat } from './types'
describe('groupPlanRows (หมวดตรงกับรายจ่ายจริง)', () => {
  const cat = (id: string, name: string, order: number, active = true): ExpenseCat => ({ id, kind: 'group', group: id, code: id, name, order, active, updated: 0 })
  const ln = (catKey: string, catLabel: string, amount: number): OutLine => ({ key: `${catKey}${amount}`, date: '2026-01-01', desc: 'x', amount, catKey, catLabel, status: 'paid', evidence: null })
  it('ชื่อ/ลำดับตามหมวดรายจ่ายจริง · เขียว = รายจ่ายจริง · แดงตั้งต้น 30,000 · ไม่รวมเงินผ่านบัญชี/หมวดปิด', () => {
    const cats = [cat('b', 'ค่าอาหาร', 2), cat('a', 'ซ่อมบำรุง', 1), cat('p', 'คืนเงินผ่านบัญชี', 3), cat('z', 'เก่า', 4, false)]
    const rows = groupPlanRows([ln('a', 'ซ่อมบำรุง', 700), ln('a', 'ซ่อมบำรุง', 300), ln('__uncat', 'ยังไม่ระบุหมวด', 50)], cats, [{ id: 'b', name: 'ค่าอาหาร', plan: 0, keys: [], red: 1000 }])
    expect(rows.map((r) => r.name)).toEqual(['ซ่อมบำรุง', 'ค่าอาหาร', 'ยังไม่ระบุหมวด'])
    expect(rows[0]!.actual).toBe(1000); expect(rows[0]!.red).toBe(DEFAULT_RED)
    expect(rows[1]!.red).toBe(1000); expect(rows[1]!.actual).toBe(0)
    expect(rows[2]!.actual).toBe(50)
  })
})

import { estimateYearly } from './categoryPlan'
describe('estimateYearly', () => {
  it('ถัวเฉลี่ยตามวันที่มีข้อมูล × 365 ปัดขึ้นเป็นพัน', () => {
    const rows = [{ id: 'a', actual: 10_500_000, lines: [{ date: '2026-10-13' }] }, { id: 'b', actual: 0, lines: [] }]
    const r = estimateYearly(rows, '2026-12-30', '2026-12-31')
    expect(r.days).toBe(79)
    expect(r.est.a).toBe(Math.ceil(((10_500_000 / 79) * 365) / 100000) * 100000)
    expect(r.est.b).toBeUndefined()
  })
})

describe('estimateYearly: น้ำมันระบบเก่า/อัตโนมัติ', () => {
  it('หมวดน้ำมันเก่า = 0 ไม่นับเป็นช่วงวัน · น้ำมันอัตโนมัตินับวันจากรายการแรกของตัวเอง', () => {
    const rows = [
      { id: 'old', name: 'น้ำมันเยี่ยมสมาชิก', actual: 900_000, lines: [{ date: '2026-10-01' }] },
      { id: 'x', name: 'อื่น', actual: 1_000_000, lines: [{ date: '2026-12-01' }] },
      { id: '__fuel', name: 'ค่าน้ำมัน', actual: 400_000, lines: [{ date: '2026-12-21' }] },
    ]
    const r = estimateYearly(rows, '2026-12-30', '2026-12-31')
    expect(r.est.old).toBe(0)
    expect(r.days).toBe(30) // 1–30 ธ.ค. ไม่นับ 1 ต.ค. ของหมวดเก่า
    expect(r.est.__fuel).toBe(Math.ceil(((400_000 / 10) * 365) / 100000) * 100000)
  })
})

describe('groupPlanRows: รวมน้ำมันเก่า + แดงจากประวัติ', () => {
  const cat = (id: string, name: string, order: number): ExpenseCat => ({ id, kind: 'group', group: id, code: id, name, order, active: true, updated: 0 })
  const ln = (catKey: string, catLabel: string, amount: number): OutLine => ({ key: `${catKey}${amount}`, date: '2026-12-30', desc: 'x', amount, catKey, catLabel, status: 'paid', evidence: null })
  it('รายการหมวดเก่าไปอยู่แท่งน้ำมันเดียว · หมวดเก่าไม่แสดง · แดงใช้ค่าประเมินถ้าไม่ได้ตั้ง', () => {
    const cats = [cat('o', 'น้ำมันเยี่ยมสมาชิก', 1), cat('f', 'ค่าอาหาร', 2)]
    const rows = groupPlanRows([ln('o', 'น้ำมันเยี่ยมสมาชิก', 100000)], cats, [], { mergeLegacy: true, defaults: { f: 5_000_000 } })
    expect(rows.map((r) => r.name)).toEqual(['ค่าอาหาร', 'ค่าน้ำมัน กิจกรรมและเยี่ยมสมาชิก'])
    expect(rows[0]!.red).toBe(5_000_000); expect(rows[0]!.actual).toBe(0)
    expect(rows[1]!.actual).toBe(100000)
  })
})
