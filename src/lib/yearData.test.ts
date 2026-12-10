import { describe, expect, it } from 'vitest'
import { flatYears } from './yearData'

describe('flatYears', () => {
  it('ตัด id ซ้ำข้ามปี และเก็บชุดที่ปีตรงกับวันที่', () => {
    const a = { id: 'a', date: '2026-03-01', n: 1 }
    const out = flatYears([[{ ...a, n: 2 }], [], [a]], [2024, 2025, 2026])
    expect(out).toHaveLength(1)
    expect(out[0].n).toBe(1)
  })
  it('รายการไม่ซ้ำเก็บครบ และไม่มีวันที่ก็เก็บชุดแรก', () => {
    const out = flatYears([[{ id: 'x' }, { id: 'y', date: '2025-01-01' }], [{ id: 'x' }]], [2025, 2026])
    expect(out.map((x) => x.id)).toEqual(['x', 'y'])
  })
})
