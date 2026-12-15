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
