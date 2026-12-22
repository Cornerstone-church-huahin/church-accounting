import { describe, expect, it } from 'vitest'
import { rateOn, withFuelHist } from './vehicles'

describe('อัตราค่าน้ำมันไม่เคลื่อนย้อนหลัง', () => {
  const old = { fuelPerKm: 3, vehicleFuel: { jazz: 2.5 } }
  it('ปรับอัตราวันนี้ → วันก่อนหน้าใช้อัตราเดิม วันนี้เป็นต้นไปใช้อัตราใหม่', () => {
    const patch = withFuelHist(old, { vehicleFuel: { jazz: 3.5 } }, '2026-12-22')
    const s = { ...old, ...patch }
    expect(rateOn(s, 'jazz', '2026-12-21')).toBe(2.5)
    expect(rateOn(s, 'jazz', '2026-12-22')).toBe(3.5)
    expect(rateOn(s, 'jazz', '2027-01-05')).toBe(3.5)
  })
  it('ปรับหลายครั้ง แต่ละช่วงใช้อัตราของตัวเอง · บันทึกซ้ำวันเดียวกันไม่ทับอัตราเดิม', () => {
    let s: any = { ...old, ...withFuelHist(old, { vehicleFuel: { jazz: 3 } }, '2026-12-10') }
    s = { ...s, ...withFuelHist(s, { vehicleFuel: { jazz: 3.5 } }, '2026-12-22') }
    s = { ...s, ...withFuelHist(s, { vehicleFuel: { jazz: 4 } }, '2026-12-22') }
    expect(rateOn(s, 'jazz', '2026-12-05')).toBe(2.5)
    expect(rateOn(s, 'jazz', '2026-12-15')).toBe(3)
    expect(rateOn(s, 'jazz', '2026-12-23')).toBe(4)
  })
  it('ไม่เปลี่ยนอัตรา = ไม่เพิ่มประวัติ', () => {
    expect(withFuelHist(old, { fuelPerKm: 3 }, '2026-12-22').fuelHist).toBeUndefined()
  })
})
