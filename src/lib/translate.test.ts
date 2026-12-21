import { describe, expect, it } from 'vitest'
import { splitChunks } from './translate'

describe('translate', () => {
  it('ข้อความสั้นไม่ตัด', () => expect(splitChunks('สวัสดี')).toEqual(['สวัสดี']))
  it('ข้อความยาวตัดเป็นท่อนไม่เกินกำหนด และต่อกลับได้ครบ', () => {
    const t = 'ก'.repeat(950)
    const p = splitChunks(t, 400)
    expect(p.every((x) => x.length <= 400)).toBe(true)
    expect(p.join('')).toBe(t)
  })
  it('ตัดที่ช่องว่างถ้ามี', () => {
    const t = `${'a'.repeat(300)} ${'b'.repeat(300)}`
    expect(splitChunks(t, 400)[0].endsWith(' ')).toBe(true)
  })
})
