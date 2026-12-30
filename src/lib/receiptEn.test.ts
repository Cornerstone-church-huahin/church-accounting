import { describe, expect, it } from 'vitest'
import { hasThai, knownThaiToEn } from './receiptEn'
describe('คำแปลตำแหน่งในใบรับเงินถวาย', () => {
  it('ตำแหน่งที่รู้จักแปลได้ ชื่อบุคคลคงไทยให้พิมพ์เอง', () => {
    expect(knownThaiToEn('ประธานคณะธรรมกิจคริสตจักรศิลาเอก')).toBe('Chairman of the Church Council, Cornerstone Church')
    expect(knownThaiToEn('ผู้ปกครอง สมมติ ตัวอย่าง')).toBe('Elder สมมติ ตัวอย่าง')
    expect(knownThaiToEn('อสจ.สมมติ')).toBe('Chaplain สมมติ')
    expect(knownThaiToEn('อนุศาสนาจารย์')).toBe('Chaplain')
    expect(hasThai(knownThaiToEn('ผู้ปกครอง สมมติ'))).toBe(true)
    expect(hasThai(knownThaiToEn('เลขานุการคริสตจักร'))).toBe(false)
  })
})
