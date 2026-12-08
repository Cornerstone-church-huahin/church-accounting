import { describe, expect, it } from 'vitest'
import { numberRounds } from './dayStops'

const H = 3600e3, s = (at: number, vehicle = 'jazz') => ({ at, vehicle, ref: at })
describe('เลขจุดตามรอบ (ตรงกับรายงานเส้นทาง)', () => {
  it('เรียงตามเวลา 1,2,3 ข้ามประเภท', () => {
    const r = numberRounds([s(5 * H), s(1 * H), s(2 * H)], 3 * H)
    expect(r).toHaveLength(1); expect(r[0].stops.map((x) => [x.ref, x.no])).toEqual([[1 * H, 1], [2 * H, 2], [5 * H, 3]].map(([a, b]) => [a, b]))
  })
  it('ห่างเกิน 3 ชม. = รอบใหม่เริ่มที่ 1 · คนละรถแยกรอบ', () => {
    const r = numberRounds([s(0), s(1 * H), s(6 * H), s(0, 'van')], 3 * H)
    expect(r.map((x) => [x.vehicle, x.stops.map((y) => y.no)])).toEqual([['jazz', [1, 2]], ['van', [1]], ['jazz', [1]]].sort(() => 0))
  })
})
