import { describe, expect, it } from 'vitest'
import { dueOf, overdue, progress, QUARTERS, sundaysOf, TEMPLATE } from './mediaPlan'

describe('mediaPlan', () => {
  it('4 ไตรมาส ไตรมาสละ 3 เดือน ครบ 12 เดือน', () => {
    expect(QUARTERS.length).toBe(4)
    expect(QUARTERS.flatMap((q) => q.months)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })
  it('วันอาทิตย์ของเดือน', () => {
    expect(sundaysOf(2027, 1)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'])
    expect(sundaysOf(2027, 2).length).toBe(4)
  })
  it('รายการมาตรฐานครบทั้ง 3 ตาราง และกำหนดเสร็จเทียบวันอาทิตย์', () => {
    for (const t of ['prep', 'live', 'post']) expect(TEMPLATE.some((x) => x.table === t)).toBe(true)
    expect(dueOf('2027-01-03', -1)).toBe('2027-01-02')
  })
  it('ความคืบหน้าและเลยกำหนด', () => {
    expect(progress([{ status: 'done' }, { status: 'todo' }])).toEqual({ done: 1, total: 2, pct: 50 })
    expect(progress([]).pct).toBe(0)
    expect(overdue({ due: '2027-01-01', status: 'todo' }, '2027-01-02')).toBe(true)
    expect(overdue({ due: '2027-01-01', status: 'done' }, '2027-01-02')).toBe(false)
  })
})
