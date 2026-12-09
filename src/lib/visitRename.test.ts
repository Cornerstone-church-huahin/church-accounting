import { describe, expect, it } from 'vitest'
import { renamePlanItem, renameVisit, visitName } from './visitRename'
import type { PlanDoc } from './visitPlan'

describe('visitRename', () => {
  it('keeps place: prefix', () => {
    expect(renameVisit({ memberName: 'place:ร้านเก่า' }, 'ร้านใหม่').memberName).toBe('place:ร้านใหม่')
    expect(renameVisit({ memberName: 'สมชาย' }, ' สมหญิง ').memberName).toBe('สมหญิง')
    expect(visitName({ memberName: 'place:ก' })).toBe('ก')
  })
  it('empty or same name keeps the same object', () => {
    const v = { memberName: 'ก' }
    expect(renameVisit(v, '  ')).toBe(v)
    expect(renameVisit(v, 'ก')).toBe(v)
  })
  it('renames matching plan item only', () => {
    const doc = { items: [{ id: 'a', name: 'ก', g: 1, slot: 'เช้า' }, { id: 'b', name: 'ข', g: 1, slot: 'เช้า' }] } as unknown as PlanDoc
    const r = renamePlanItem(doc, 'a', 'ค')!
    expect(r.items.map((x) => x.name)).toEqual(['ค', 'ข'])
    expect(renamePlanItem(doc, 'zz', 'ค')).toBeUndefined()
    expect(renamePlanItem(doc, 'a', 'ก')).toBeUndefined()
  })
})
