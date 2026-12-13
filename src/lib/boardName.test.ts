import { describe, expect, it } from 'vitest'
import { monthFileName, weekFileName, weekSpanTh, yearFileName } from './boardName'
describe('boardName', () => {
  it('สัปดาห์ข้ามเดือน', () => { expect(weekSpanTh('2026-12-06')).toBe('30 พ.ย.–6 ธ.ค. 2569') })
  it('สัปดาห์ในเดือนเดียว', () => { expect(weekFileName('2026-11-08')).toBe('รายงานประจำสัปดาห์ 2–8 พ.ย. 2569.pdf') })
  it('สัปดาห์ข้ามปี', () => { expect(weekSpanTh('2027-01-03')).toBe('28 ธ.ค. 2569–3 ม.ค. 2570') })
  it('ไฟล์ข้อมูลก่อนติดบอร์ด/เดือน/ปี', () => {
    expect(weekFileName('2026-11-08', 'detail')).toBe('รายงานประจำสัปดาห์ (ข้อมูลก่อนติดบอร์ด) 2–8 พ.ย. 2569.pdf')
    expect(monthFileName(2026, 12)).toBe('บอร์ดรายเดือน ธันวาคม 2569.pdf'); expect(yearFileName(2026)).toBe('บอร์ดรายปี 2569.pdf')
  })
})
