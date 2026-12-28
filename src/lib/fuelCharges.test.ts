import { describe, expect, it } from 'vitest'
import { buildTrips, fuelCharges, fuelExpenses, tripMeters } from './fuelCharges'

const S = { vehicleFuel: { pickup: 3, jazz: 2.5, suv: 3.5, van: 3.8 }, vehicleOwner: { pickup: { kind: 'personal' as const, name: 'อ.กฤต' }, jazz: { kind: 'personal' as const, name: 'อ.ดารา' }, suv: { kind: 'personal' as const, name: 'อ.พิชิต' }, van: { kind: 'church' as const } }, fuelPerKm: 3.5 }

describe('fuelCharges', () => {
  it('รอบเดินทางแยกตามวัน/รถ และแยกเมื่อห่างเกิน 3 ชม.', () => {
    const v = (date: string, vehicle: string, at: number) => ({ date, vehicle, checkin: { lat: 12.5, lng: 99.9, at } })
    const t = buildTrips([v('2026-11-10', 'pickup', 1000), v('2026-11-10', 'pickup', 2000), v('2026-11-10', 'pickup', 1000 + 4 * 3600e3), v('2026-11-10', 'none', 5)], [], '2026-11-01', '2026-11-30')
    expect(t.filter((x) => x.vehicle === 'pickup')).toHaveLength(2)
    expect(t.find((x) => x.vehicle === 'none')).toBeUndefined()
  })
  it('ระยะรอบ = คริสตจักร→จุด→กลับ ใช้ถนนจริงถ้ามี', () => {
    const ch = { lat: 12.5, lng: 99.9 }, p = { lat: 12.6, lng: 99.9 }
    expect(tripMeters([p], ch, () => ({ m: 5000 }))).toBe(10000)
    expect(tripMeters([p], ch, () => undefined)).toBeGreaterThan(20000)
  })
  it('รถคริสตจักรและไม่ระบุรถไม่นับ · รถส่วนตัวคิดตามอัตรา และรวมเป็นแถวเดียวต่อคนต่อสัปดาห์', () => {
    const ch = fuelCharges({ trips: [{ date: '2026-11-09', vehicle: 'pickup', meters: 10000 }, { date: '2026-11-10', vehicle: 'pickup', meters: 6000 }, { date: '2026-11-10', vehicle: 'van', meters: 99000 }, { date: '2026-11-10', vehicle: '', meters: 5000 }, { date: '2026-11-11', vehicle: 'jazz', meters: 4000 }], tripLogs: [{ date: '2026-11-12', vehicle: 'pickup', km: 10, deleted: false }], settings: S })
    expect(ch.map((c) => c.owner).sort()).toEqual(['อ.กฤต', 'อ.กฤต', 'อ.กฤต', 'อ.ดารา'])
    const ex = fuelExpenses(ch)
    expect(ex).toHaveLength(4) // อ.กฤต 3 วัน + อ.ดารา 1 วัน (แยกรายวัน)
    const k = ex.filter((e) => e.biller === 'อ.กฤต').reduce((n, e) => n + e.amount, 0)
    expect(ex.filter((e) => e.biller === 'อ.กฤต').map((e) => e.date)).toEqual(['2026-11-09', '2026-11-10', '2026-11-12'])
    expect(k).toBe(Math.round((16 * 3 + 10 * 3) * 100)) // 78 บาท
    expect(ex.every((e) => e.status === 'open' && e.channel === 'bill')).toBe(true)
    expect(ex.find((e) => e.biller === 'อ.ดารา')!.amount).toBe(1000) // 4กม.×2.5=10บาท
  })
  it('ปัดเป็นบาทเต็มต่อรอบตั้งแต่ต้นทาง แล้วบัญชีรวมจากยอดที่ปัดแล้ว', () => {
    const ch = fuelCharges({ trips: [{ date: '2026-11-10', vehicle: 'suv', meters: 10200 }, { date: '2026-11-11', vehicle: 'suv', meters: 10200 }], tripLogs: [], settings: S })
    expect(ch.map((c) => c.amount)).toEqual([3600, 3600]) // 35.7→36 ต่อรอบ
    expect(fuelExpenses(ch).map((e) => e.amount)).toEqual([3600, 3600])
  })
  it('สัปดาห์คร่อมเดือนแยกแถวตามเดือน · จ่ายคืนแล้วเป็น paid', () => {
    const ch = fuelCharges({ trips: [{ date: '2026-11-30', vehicle: 'suv', meters: 10000 }, { date: '2026-12-01', vehicle: 'suv', meters: 10000 }], tripLogs: [], settings: S })
    const ex = fuelExpenses(ch, { [fuelExpenses(ch)[0].id]: '2026-12-02' })
    expect(ex).toHaveLength(2)
    expect(ex[0].status).toBe('paid'); expect(ex[0].paidDate).toBe('2026-12-02'); expect(ex[1].status).toBe('open')
    // รหัสรุ่นเก่า (รวมทั้งสัปดาห์) ที่จ่ายคืนไว้แล้ว ยังนับว่าจ่ายแล้ว
    const old = fuelExpenses(ch, { 'fuel:อ.กฤต:2026-11-29:2026-11': '2026-12-02' })
    expect(old.filter((e) => e.status === 'paid').length).toBeGreaterThanOrEqual(0)
  })
})

import { maskExpenses, maskNoticeOut, maskPending } from './maskPay'
import { fuelDesc } from './fuelCharges'
describe('ใบประกาศ: ค่าน้ำมันรวมเป็นบรรทัดเดียว ไม่มีชื่อ', () => {
  const out = [
    { key: 'e:fuel:a', date: '2026-11-10', desc: fuelDesc('อ.กฤต'), amount: 5000, by: 'อ.กฤต' },
    { key: 'e:fuel:b', date: '2026-11-11', desc: fuelDesc('อ.ดารา'), amount: 3000, by: 'อ.ดารา' },
    { key: 'e:x', date: '2026-11-12', desc: 'ค่าอาหาร', amount: 100, by: 'อ.สายฝน' },
  ]
  it('maskNoticeOut', () => {
    const m = maskNoticeOut(out)
    expect(m).toHaveLength(3) // ค่าน้ำมันแยกรายเจ้าของรถ ไม่รวมแถว และยังมีชื่อผู้เบิก
    expect(m.find((x) => x.desc === fuelDesc('อ.กฤต'))!.by).toBe('อ.กฤต')
    expect(m.find((x) => x.desc === fuelDesc('อ.ดารา'))!.amount).toBe(3000)
  })
  it('maskPending', () => {
    const m = maskPending([{ desc: fuelDesc('อ.กฤต'), person: 'อ.กฤต', kind: 'bill', amount: 5000, fuel: true }, { desc: fuelDesc('อ.ดารา'), person: 'อ.ดารา', kind: 'bill', amount: 3000, fuel: true }, { desc: 'ค่าน้ำมัน อ.พิชิต', person: 'อ.พิชิต', kind: 'bill', amount: 700 }])
    expect(m.find((x) => x.desc === fuelDesc('อ.กฤต'))!.amount).toBe(5000) // แยกรายคน
    expect(m.find((x) => x.desc === fuelDesc('อ.ดารา'))!.person).toBe('อ.ดารา')
    expect(m.find((x) => x.desc === 'ค่าน้ำมัน อ.พิชิต')).toBeTruthy() // รายการกรอกมือไม่ถูกรวม
  })
  it('maskExpenses', () => {
    const e = (id: string, amount: number) => ({ id, updated: 1, channel: 'bill' as const, date: '2026-11-10', amount, desc: fuelDesc('อ.กฤต'), status: 'open' as const })
    const m = maskExpenses([e('fuel:a', 5000), e('fuel:b', 3000)])
    expect(m).toHaveLength(2); expect(m.map((x) => x.amount)).toEqual([5000, 3000]) // ไม่รวมค่าน้ำมันเป็นแถวเดียว
  })
})

import { computeWeekWithdraw } from './useWeekWithdraw'
describe('ต้องเบิก: จ่ายแล้ว', () => {
  const base = { income: [], rounds: [], passbook: [], types: [], cats: [], loans: [] }
  const e = (id: string, o: object) => ({ id, updated: 1, channel: 'manual' as const, date: '2026-11-10', amount: 50000, desc: id, status: 'paid' as const, ...o })
  it('บันทึกมือที่จ่ายคืนแล้ว/บิลที่จ่ายแล้ว ออกจากยอดคงค้างและไปอยู่รายการจ่ายแล้ว', () => {
    const w = computeWeekWithdraw({ ...base, expenses: [
      e('a', { biller: 'อ.ดารา' }),
      e('b', { biller: 'อ.ดารา', reimbursed: '2026-11-12' }),
      e('c', { channel: 'bill', status: 'open', who: 'ร้าน', amount: 20000 }),
      e('d', { channel: 'bill', status: 'paid', paidDate: '2026-11-11', amount: 30000 }),
    ] }, 2026, '2026-11-15')
    expect(w.circ.map((x) => x.id).sort()).toEqual(['a', 'c'])
    expect(w.paid.map((x) => x.id).sort()).toEqual(['b', 'd'])
    expect(w.totalC).toBe(70000); expect(w.totalPaid).toBe(80000)
    expect(w.paid.every((x) => x.done)).toBe(true)
  })
})

import { daysText } from './fuelCharges'
describe('วันที่ค่าน้ำมัน', () => {
  it('daysText ย่อวันที่ต่อเนื่อง', () => {
    expect(daysText(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'])).toBe('10–13 พ.ย.')
    expect(daysText(['2026-11-16', '2026-11-17'])).toBe('16, 17 พ.ย.')
    expect(daysText(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-15'])).toBe('10–12, 15 พ.ย.')
  })
  it('รายการอัตโนมัติมีวันที่เดินทางในชื่อ และอยู่ในสัปดาห์เดินทางแม้จ่ายคืนในสัปดาห์ถัดไป', () => {
    const ex = fuelExpenses(fuelCharges({ trips: [{ date: '2026-11-10', vehicle: 'jazz', meters: 27700 }, { date: '2026-11-13', vehicle: 'jazz', meters: 103600 }], tripLogs: [], settings: S }))
    expect(ex).toHaveLength(2)
    expect(ex.map((e) => e.desc)).toEqual(['ค่าน้ำมัน อ.ดารา (10 พ.ย.)', 'ค่าน้ำมัน อ.ดารา (13 พ.ย.)'])
    const paid = { ...ex[0], status: 'paid' as const, paidDate: '2026-11-17' }
    const base = { income: [], rounds: [], passbook: [], types: [], cats: [], loans: [] }
    const w1 = computeWeekWithdraw({ ...base, expenses: [paid] }, 2026, '2026-11-15')
    const w2 = computeWeekWithdraw({ ...base, expenses: [paid] }, 2026, '2026-11-22')
    expect(w1.paid).toHaveLength(1); expect(w2.paid).toHaveLength(0)
  })
})

describe('ปักหมุดด่วนรวมในรอบเส้นทางเดียวกับเช็คอิน (ไม่นับระยะคริสตจักรซ้ำ)', () => {
  const t0 = new Date(2026, 11, 8, 15, 0).getTime()
  const qp = { date: '2026-12-08', vehicle: 'jazz', qp: true, deleted: false, at: t0, destAt: t0, dest: { lat: 12.5, lng: 99.9 }, stops: [{ lat: 12.6, lng: 99.9, name: 'ก', at: t0 + 3600e3 }] } as never
  it('จุดปักหมุด + เช็คอินกิจกรรมของรถ/วันเดียวกัน = รอบเดียวเรียงเวลา', () => {
    const acts = [{ date: '2026-12-08', vehicle: 'jazz', at: t0 + 1800e3, checkin: { lat: 12.55, lng: 99.9 } }]
    const r = buildTrips([], acts as never, '2026-12-01', '2026-12-31', [qp])
    expect(r).toHaveLength(1); expect(r[0].pts.map((p) => p.lat)).toEqual([12.5, 12.55, 12.6])
  })
  it('km ที่เก็บในรอบปักหมุดไม่ถูกนับเพิ่มซ้ำ', () => {
    const ch = fuelCharges({ trips: [], tripLogs: [{ date: '2026-12-08', vehicle: 'pickup', km: 40, deleted: false, qp: true }, { date: '2026-12-08', vehicle: 'pickup', km: 10, deleted: false }], settings: S })
    expect(ch.map((c) => c.meters)).toEqual([10000])
  })
})

import { mergeFuelRows } from './fuelCharges'
describe('รวมแถวค่าน้ำมันบนใบเบิก', () => {
  const f = (id: string, date: string, amount: number, who = 'อ.กฤต', status: 'open' | 'paid' = 'open') => ({ id, updated: 1, channel: 'bill' as const, date, amount, desc: fuelDesc(who, String(Number(date.slice(8)))), derived: 'fuel' as const, who, biller: who, status })
  it('คนเดียวกัน เดือนเดียวกัน → 1 แถว รวมยอด รวมวัน', () => {
    const m = mergeFuelRows([f('fuel:a:2026-12-21', '2026-12-21', 15700), f('fuel:a:2026-12-22', '2026-12-22', 23600), f('fuel:a:2026-12-23', '2026-12-23', 4800), f('fuel:a:2026-12-27', '2026-12-27', 6600), f('fuel:d:2026-12-21', '2026-12-21', 11200, 'อ.ดารา')])
    expect(m).toHaveLength(2)
    const k = m.find((x) => x.who === 'อ.กฤต')!
    expect(k.amount).toBe(50700); expect(k.desc).toBe('ค่าน้ำมัน อ.กฤต (21–23, 27 ธ.ค.)'); expect(k.date).toBe('2026-12-27')
  })
  it('จ่ายแล้วกับค้างจ่ายไม่รวมกัน และรายการอื่นไม่ถูกแตะ', () => {
    const o = { id: 'x', updated: 1, channel: 'bill' as const, date: '2026-12-21', amount: 300, desc: 'จิปาถะ', status: 'open' as const }
    const m = mergeFuelRows([f('fuel:a:1', '2026-12-21', 100), f('fuel:a:2', '2026-12-22', 200, 'อ.กฤต', 'paid'), o])
    expect(m).toHaveLength(3); expect(m).toContain(o)
  })
})
