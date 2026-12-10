import { describe, expect, it } from 'vitest'
import { installments, ledger, makeYm, monthTotals, parseGraveSheets, summarize, ymLabel } from './grave'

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
  it('ledger: every month oldest→newest with running balance', () => {
    const P = (ym: string, amount: number) => ({ id: ym + amount, personId: 'p', ym, amount, updated: 0 })
    const r = ledger(5000, [P('2024-03', 1000), P('2024-01', 1000), P('2024-01', 500)], '2024-05-10')
    expect(r.map((x) => `${x.ym}:${x.pay?.amount ?? '-'}:${x.cum}:${x.left}`)).toEqual(['2024-01:1000:1000:4000', '2024-01:500:1500:3500', '2024-02:-:1500:3500', '2024-03:1000:2500:2500', '2024-04:-:2500:2500', '2024-05:-:2500:2500'])
    // ครบแล้ว: ไม่ต่อแถวว่าง
    expect(ledger(1000, [P('2024-01', 1000)], '2024-09-01')).toHaveLength(1)
    // ไม่มีราคา: จบที่เดือนล่าสุดที่ชำระ
    expect(ledger(undefined, [P('2024-01', 10), P('2024-03', 10)], '2024-09-01').map((x) => x.ym)).toEqual(['2024-01', '2024-02', '2024-03'])
    expect(ledger(1, [], '2024-01-01')).toEqual([])
  })
  it('installments numbered by date with running totals', () => {
    const P = (ym: string, amount: number, day?: number) => ({ ym, amount, ...(day ? { day } : {}) })
    const r = installments(1000, [P('2024-02', 300), P('2024-01', 200, 20), P('2024-01', 100, 5)])
    expect(r.map((x) => [x.n, x.pay.ym, x.pay.day ?? 0, x.cum, x.left])).toEqual([[1, '2024-01', 5, 100, 900], [2, '2024-01', 20, 300, 700], [3, '2024-02', 0, 600, 400]])
    expect(installments(undefined, [P('2024-01', 5)])[0].left).toBeUndefined()
  })
  it('price guess: 30,000 exact stays, 34,999 → 35,000 (short 1 baht)', () => {
    const mk = (n: string, v: number) => [null, 1, n, v, null, null]
    const a = parseGraveSheets([sheet('2566', [mk('ก', 30000), mk('ข', 34999), mk('ค', 35000), mk('ง', 1000000)])]).people
    expect(a.map((p) => p.price)).toEqual([3_000_000, 3_500_000, 3_500_000, 100_000_000])
    expect(summarize({ price: a[1].price }, [{ ym: '2023-01', amount: 3_499_900 }]).left).toBe(100)
  })
  it('ledger always/from: whole project span even when done', () => {
    const P = (ym: string, amount: number) => ({ id: ym + amount, personId: 'p', ym, amount, updated: 0 })
    const r = ledger(1000, [P('2024-03', 1000)], '2024-05-10', { from: '2024-01', always: true })
    expect(r.map((x) => `${x.ym}:${x.pay ? 'P' : '-'}:${x.cum}:${x.left}`)).toEqual(['2024-01:-:0:1000', '2024-02:-:0:1000', '2024-03:P:1000:0', '2024-04:-:1000:0', '2024-05:-:1000:0'])
    expect(ledger(1000, [], '2024-02-01', { from: '2024-01', always: true }).map((x) => x.ym)).toEqual(['2024-01', '2024-02'])
    expect(ledger(1000, [P('2024-03', 1000)], '2024-02-01', { always: true, span: ['2024-05'] }).map((x) => x.ym)).toEqual(['2024-03', '2024-04', '2024-05'])
  })
})
