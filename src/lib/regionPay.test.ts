import { describe, expect, it } from 'vitest'
import { parseRegionText } from './regionPay'

// ข้อมูลสมมติ (รูปแบบเดียวกับโน้ตเดิม ไม่ใช่ตัวเลขจริง)
const T = `เลขบัญชีภาค 7 : 1112223334
ชื่อบัญชี: คริสตจักรภาคทดสอบ
ธนาคาร ทดสอบ
ประจำปี 2566
1 พค 65-มค66= 10,000
ของเดือน ก.พ ชำระวันที่  28 กพ 100
ของเดือน เม.ย ชำระวันที่ 2.พ.ค 200.50
ของเดือน ธ.ค ชำระวันที่ 26.ม.ค. 300
ของเดือน ม.ค ชำระวันที่ 12.ก.พ. 400
ของเดือน พ.ย.67ชำระวันที่ 5 มี.ค 500
พ.ย.67ชำระวันที่ 5 มี.ค 500
มิ.ย 68 ชำระวันที่ 15 ต.ค= 600
เดือน กันยายน = 700
ยอดนำส่งสิบลดเดือน ธ.ค.
68=800
ยอดนำส่งสิบลดเดือน ม.ค. 69 = 900
ยอดนำส่ง 10 ลดเดือนมิย. 111
ยอดนำส่ง 10 ลดเดือน
สค.222`
describe('อ่านประวัติส่งสิบลดภาค 7', () => {
  const r = parseRegionText(T)
  const by = (ym: string) => r.rows.find((x) => x.ym === ym)
  it('บัญชีภาค 7', () => { expect(r.account).toEqual({ no: '1112223334', name: 'คริสตจักรภาคทดสอบ', bank: 'ทดสอบ' }) })
  it('ปีต่อเนื่อง + วันที่ชำระข้ามปี', () => {
    expect(by('2023-02')).toMatchObject({ paidDate: '2023-02-28', amount: 10000 })
    expect(by('2023-04')).toMatchObject({ paidDate: '2023-05-02', amount: 20050 })
    expect(by('2023-12')).toMatchObject({ paidDate: '2024-01-26', amount: 30000 })
    expect(by('2024-01')).toMatchObject({ paidDate: '2024-02-12', amount: 40000 })
  })
  it('ระบุปี + ซ้ำเดือนเก็บชุดเดียว', () => { expect(r.rows.filter((x) => x.ym === '2024-11')).toHaveLength(1); expect(by('2024-11')).toMatchObject({ paidDate: '2025-03-05', amount: 50000 }) })
  it('บรรทัดไม่มีวันที่ชำระ + บรรทัดขาด', () => {
    expect(by('2025-06')?.paidDate).toBe('2025-10-15')
    expect(by('2025-09')).toMatchObject({ amount: 70000 }); expect(by('2025-09')?.paidDate).toBeUndefined()
    expect(by('2025-12')?.amount).toBe(80000)
    expect(by('2026-01')?.amount).toBe(90000)
    expect(by('2026-06')?.amount).toBe(11100)
    expect(by('2026-08')?.amount).toBe(22200)
  })
  it('ยอดรวมช่วงยาวเก็บเป็นช่วง', () => { expect(r.lumps).toEqual([{ from: '2022-05', to: '2023-01', amount: 1000000, line: '1 พค 65-มค66= 10,000' }]) })
})
