import { describe, expect, it } from 'vitest'
import { copyWeek, slotItems, youthMonday, youthSummary, youthWeekDays } from './youthTimetable'
import type { YouthDay, YouthItem } from './types'

const mk = (o: Partial<YouthItem>): YouthItem => ({ id: 'a1', slot: 'ค่ำ', kind: 'worship', title: 't', leaders: [], ...o })
const day = (items: YouthItem[], date = '2026-12-13'): YouthDay => ({ id: `yth-${date}`, date, items, updated: 0 })

describe('youthTimetable', () => {
  it('monday of any weekday, sunday belongs to the week before', () => {
    expect(youthMonday('2026-12-10')).toBe('2026-12-07')
    expect(youthMonday('2026-12-13')).toBe('2026-12-07')
    expect(youthMonday('2026-12-07')).toBe('2026-12-07')
    const w = youthWeekDays('2026-12-07'); expect(w).toHaveLength(7); expect(w[6]).toBe('2026-12-13')
  })
  it('slotItems filters by slot and sorts, blanks last', () => {
    const d = day([mk({ id: 'a', title: 'z' }), mk({ id: 'b', title: 'b', time: '19.00' }), mk({ id: 'c', title: 'c', time: '18.00' }), mk({ id: 'd', slot: 'เช้า' })])
    expect(slotItems(d, 'ค่ำ').map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('summary counts attendance only from done items', () => {
    const done = { at: 1, by: 'x' }
    const s = youthSummary([day([mk({ done, attend: 10 }), mk({ done, attend: 15 }), mk({ attend: 99 }), mk({ done })])])
    expect(s).toEqual({ items: 4, done: 3, attend: 25, counted: 2, avg: 13 })
  })
  it('copyWeek clears done/attend/note', () => {
    const w = youthWeekDays('2026-12-14')
    const c = copyWeek([day([mk({ done: { at: 1, by: 'x' }, attend: 5, note: 'n', place: 'ห้อง', leaders: ['ก'] })])], w)
    expect(c[0].id).toBe('yth-2026-12-14'); expect(c[0].items[0]).toMatchObject({ slot: 'ค่ำ', place: 'ห้อง', leaders: ['ก'] })
    expect(c[0].items[0].done).toBeUndefined(); expect(c[0].items[0].attend).toBeUndefined(); expect(c[0].items[0].note).toBeUndefined()
    expect(c[3].items).toEqual([])
  })
})
