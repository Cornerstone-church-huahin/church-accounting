import { describe, expect, it } from 'vitest'
import { nearPoint } from './QuickPin'

const pt = (lat: number, lng: number, by = 'ก') => ({ lat, lng, name: 'จุด', at: 1, by })
describe('ปักหมุดซ้ำที่เดิม', () => {
  it('ห่างไม่เกิน 50 ม. = จุดเดิม (ใครปักก็ตาม)', () => { expect(nearPoint([pt(12.548, 99.962, 'ข')], { lat: 12.54805, lng: 99.96205 })).toBeTruthy() })
  it('ห่างกว่านั้น = จุดใหม่', () => { expect(nearPoint([pt(12.548, 99.962)], { lat: 12.549, lng: 99.962 })).toBeUndefined() })
})
