import { describe, expect, it } from 'vitest'
import { progress, standardJobs, sundaysOf, tapStep } from './mediaPlan'

describe('mediaPlan', () => {
  it('วันอาทิตย์ของเดือน', () => { expect(sundaysOf(2027, 1)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31']) })
  it('ติ๊กตามลำดับเท่านั้น', () => {
    expect(tapStep(0, 1)).toBe(1)
    expect(tapStep(0, 2)).toBeNull()
    expect(tapStep(2, 3)).toBe(3)
    expect(tapStep(2, 4)).toBeNull()
  })
  it('กดขั้นที่ทำแล้ว = ยกเลิกขั้นนั้นและหลังจากนั้น', () => { expect(tapStep(3, 2)).toBe(1); expect(tapStep(4, 4)).toBe(3); expect(tapStep(1, 1)).toBe(0) })
  it('แผนมาตรฐาน: อาทิตย์ละ 2 งาน + งานใหญ่ 1', () => {
    const j = standardJobs(2027, 1)
    expect(j.length).toBe(5 * 2 + 1)
    expect(j.filter((x) => x.week === '').length).toBe(1)
  })
  it('ความคืบหน้า', () => { expect(progress([{ steps: 4 }, { steps: 0 }])).toEqual({ jobs: 2, finished: 1, pct: 50 }); expect(progress([]).pct).toBe(0) })
})
