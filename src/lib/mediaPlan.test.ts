import { describe, expect, it } from 'vitest'
import { isLineUrl, prepWednesday, progress, sundaysOf, tapStep } from './mediaPlan'

describe('mediaPlan', () => {
  it('วันอาทิตย์ของเดือน', () => { expect(sundaysOf(2027, 1)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31']) })
  it('ติ๊กตามลำดับเท่านั้น', () => {
    expect(tapStep(0, 1)).toBe(1)
    expect(tapStep(0, 2)).toBeNull()
    expect(tapStep(2, 3)).toBe(3)
    expect(tapStep(2, 4)).toBeNull(); expect(tapStep(4, 5)).toBe(5)
  })
  it('กดขั้นที่ทำแล้ว = ยกเลิกขั้นนั้นและหลังจากนั้น', () => { expect(tapStep(3, 2)).toBe(1); expect(tapStep(4, 4)).toBe(3); expect(tapStep(1, 1)).toBe(0) })
  it('วันพุธก่อนอาทิตย์แรกของเดือน', () => {
    expect(prepWednesday(2026, 12)).toBe('2026-12-02') // อาทิตย์แรก 6 ธ.ค.
    expect(prepWednesday(2027, 8)).toBe('2027-07-28') // อาทิตย์แรก 1 ส.ค. → พุธของเดือนก่อน
  })
  it('ความคืบหน้า', () => { expect(progress([{ steps: 5 }, { steps: 0 }])).toEqual({ jobs: 2, finished: 1, pct: 50 }); expect(progress([]).pct).toBe(0) })
  it('ลิงก์ไลน์', () => {
    expect(isLineUrl('https://line.me/ti/g/abc')).toBe(true)
    expect(isLineUrl('https://lin.ee/xyz')).toBe(true)
    expect(isLineUrl('http://line.me/ti/g/abc')).toBe(false)
    expect(isLineUrl('https://example.com/line.me/')).toBe(false)
  })
})
