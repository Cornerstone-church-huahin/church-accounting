import { describe, expect, it } from 'vitest'
import { inYearWindow } from './data'
describe('inYearWindow (สัปดาห์คร่อมปี)', () => {
  it('รับปีนี้ + 22–31 ธ.ค. ของปีก่อน เท่านั้น', () => {
    expect(inYearWindow('2027-01-03', 2027)).toBe(true)
    expect(inYearWindow('2026-12-30', 2027)).toBe(true)
    expect(inYearWindow('2026-12-21', 2027)).toBe(false)
    expect(inYearWindow('2026-06-01', 2027)).toBe(false)
    expect(inYearWindow('2028-01-01', 2027)).toBe(false)
  })
})
