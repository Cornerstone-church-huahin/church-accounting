import { describe, expect, it } from 'vitest'
import { planPinSync, slotOfTime } from './pinSync'
import { activityId } from './activityLines'
import type { ActivityLog, TripLog, VisitPlan } from './types'

const at = (h: number, m = 0) => new Date(2026, 11, 8, h, m).getTime()
const trip = (o: Partial<TripLog> = {}): TripLog => ({ id: 'trip-1', date: '2026-12-08', vehicle: 'jazz', title: 'ประชุม', place: 'ประชุม', km: 1, roundTrip: true, qp: true, by: 'ก', at: at(15), destAt: at(15), dest: { lat: 12.5, lng: 99.9 }, stops: [{ lat: 12.6, lng: 99.9, name: 'ธุระ', at: at(19, 30), by: 'ก' }], riders: ['ก', 'ข'], updated: 1, ...o } as TripLog)
const since = '2026-12-01'

describe('ปักหมุดด่วน ⇄ ตารางงาน', () => {
  it('แบ่งภาคตามเวลา', () => { expect([slotOfTime(at(9)), slotOfTime(at(15)), slotOfTime(at(19))]).toEqual(['เช้า', 'บ่าย', 'ค่ำ']) })
  it('ทุกจุดกลายเป็นกิจกรรมทำแล้ว + บรรทัดในแผนของภาคนั้น', () => {
    const r = planPinSync({ trips: [trip()], acts: [], plans: [], since })
    expect(r.putActs.map((x) => [x.slot, x.text, x.qp, x.doers])).toEqual([['บ่าย', 'ประชุม', 'trip-1', ['ก', 'ข']], ['ค่ำ', 'ธุระ', 'trip-1', ['ก', 'ข']]])
    expect(r.planPuts[0].slotNotes).toEqual({ บ่าย: 'ประชุม', ค่ำ: 'ธุระ' })
  })
  it('ไล่ซ้ำแล้วไม่มีอะไรต้องเขียนเพิ่ม (idempotent)', () => {
    const first = planPinSync({ trips: [trip()], acts: [], plans: [], since })
    const r = planPinSync({ trips: [trip()], acts: first.putActs, plans: first.planPuts, since })
    expect(r.putActs).toEqual([]); expect(r.removeIds).toEqual([]); expect(r.planPuts).toEqual([])
  })
  it('ลบจุดแล้วรายการที่สร้างจากการปักหายตาม แต่รายการที่ติ๊กเองในตารางไม่ถูกแตะ', () => {
    const first = planPinSync({ trips: [trip()], acts: [], plans: [], since })
    const own: ActivityLog = { id: activityId('2026-12-08', 'เช้า', 'อธิษฐาน'), date: '2026-12-08', slot: 'เช้า', text: 'อธิษฐาน', by: 'ก', at: at(9), updated: 1 }
    const r = planPinSync({ trips: [trip({ stops: [] })], acts: [...first.putActs, own], plans: first.planPuts as VisitPlan[], since })
    expect(r.removeIds).toEqual([activityId('2026-12-08', 'ค่ำ', 'ธุระ')])
  })
  it('ย้ายเวลาข้ามภาค = รายการเดิมถูกลบ รายการใหม่ในภาคใหม่', () => {
    const first = planPinSync({ trips: [trip()], acts: [], plans: [], since })
    const r = planPinSync({ trips: [trip({ destAt: at(9) })], acts: first.putActs, plans: first.planPuts as VisitPlan[], since })
    expect(r.putActs[0].slot).toBe('เช้า'); expect(r.removeIds).toContain(activityId('2026-12-08', 'บ่าย', 'ประชุม'))
  })
  it('ลบจุดปักแล้วบรรทัดที่ระบบเติมในแผนหายตาม (ไม่ค้างในตารางโดยไม่มีเช็คอิน)', () => {
    const first = planPinSync({ trips: [trip()], acts: [], plans: [], since })
    const r = planPinSync({ trips: [], acts: first.putActs, plans: first.planPuts as VisitPlan[], since })
    expect(r.planPuts[0].slotNotes).toEqual({})
    expect(r.planPuts[0].pinLines).toEqual([])
  })
  it('บรรทัดที่ผู้ใช้วางแผนไว้เอง ไม่ถูกลบเมื่อจุดปักหาย', () => {
    const own = { id: 'plan-2026-12-08', date: '2026-12-08', items: [], groups: 1, names: {}, v: 2, slotNotes: { บ่าย: 'ประชุม' }, updated: 1 } as unknown as VisitPlan
    const first = planPinSync({ trips: [trip()], acts: [], plans: [own], since })
    const plan = first.planPuts[0] as VisitPlan
    const r = planPinSync({ trips: [], acts: first.putActs, plans: [plan], since })
    expect(r.planPuts[0].slotNotes).toEqual({ บ่าย: 'ประชุม' })
  })
  it('รถคันที่สองร่วมเส้นทางเดิม = กิจกรรมเดียว แต่มีรถ 2 คันตามจริง', () => {
    const second = trip({ id: 'trip-2', vehicle: 'van', shareOf: 'trip-1', destAt: at(15) + 1000, riders: ['ค'] })
    const r = planPinSync({ trips: [trip(), second], acts: [], plans: [], since })
    const a = r.putActs.find((x) => x.slot === 'บ่าย')!
    expect(r.putActs.length).toBe(2)
    expect(a.vehicle).toBe('jazz'); expect(a.extraCars).toEqual([{ vehicle: 'van', doers: ['ค'] }])
    const again = planPinSync({ trips: [trip(), second], acts: r.putActs, plans: r.planPuts as VisitPlan[], since })
    expect(again.putActs).toEqual([])
  })
})
