import { describe, expect, it } from 'vitest'
import { makeYm, monthTotals, parseGraveSheets, summarize, ymLabel } from './grave'

const HEAD = [null, 'No.', 'ชื่อ', 'ม.ค', 'ก.พ', 'มี.ค', 'ปี']
const sheet = (name: string, rows: unknown[][]) => ({ name, rows: [[], HEAD, ...rows] })

describe('grave', () => {
  it('labels months in พ.ศ.', () => {
    expect(makeYm(2567, 3)).toBe('2024-03')
    expect(ymLabel('2024-03')).toBe('มีนาคม 2567')
  })
  it('summarize: left / over / done', () => {
    expect(summarize({ price: 3_500_000 }, [{ ym: '2024-01', amount: 100_000 }, { ym: '2024-03', amount: 200_000 }])).toMatchObject({ paid: 300_000, count: 2, left: 3_200_000, done: false, last: '2024-03' })
    expect(summarize({ price: 100 }, [{ ym: '2024-01', amount: 150 }])).toMatchObject({ left: 0, over: 50, done: true })
    expect(summarize({}, [{ ym: '2024-01', amount: 5 }])).toMatchObject({ left: 0, done: false })
  })
  it('monthTotals groups by year', () => {
    const m = monthTotals([{ ym: '2024-01', amount: 5 }, { ym: '2024-01', amount: 7 }, { ym: '2023-12', amount: 1 }])
    expect([...m.keys()]).toEqual([2023, 2024]); expect(m.get(2024)![0]).toBe(12); expect(m.get(2023)![11]).toBe(1)
  })
  it('parses sheets: ids stable, prices guessed, no-number rows have no price', () => {
    const a = parseGraveSheets([sheet('2566', [[null, 1, 'คนหนึ่ง', 1000, null, 29000], [null, 2, 'คนสอง', null, 1000, null], [null, null, 'ถวาย', null, 500, null], [null, 3, 'คนสาม', null, null, null]]), sheet('2567', [[null, 1, 'คนหนึ่ง', null, 5000, null]]), { name: 'Home', rows: [] }])
    expect(a.people.map((p) => p.name)).toEqual(['คนหนึ่ง', 'คนสอง', 'ถวาย', 'คนสาม'])
    const [one, two, offer, three] = a.people
    expect(one.price).toBe(3_500_000)         // ชำระรวม 35,000
    expect(two.price).toBe(3_500_000)         // ชำระน้อย → 35,000
    expect(offer.price).toBeUndefined()
    expect(three.price).toBeUndefined()       // ไม่เคยชำระ
    expect(a.pays.filter((x) => x.personId === one.id).map((x) => x.ym)).toEqual(['2023-01', '2023-03', '2024-02'])
    expect(a.pays.find((x) => x.ym === '2023-01')!.amount).toBe(100_000)
    expect(parseGraveSheets([sheet('2566', [[null, 1, 'คนหนึ่ง', 1000, null, null]])]).pays[0].id).toBe(a.pays.find((x) => x.ym === '2023-01')!.id)
  })
})
