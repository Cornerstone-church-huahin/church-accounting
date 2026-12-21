import { describe, expect, it } from 'vitest'
import { findOpenTrip, placePoint, roundBreaks, tripPoints } from './pinOps'
import { numberRounds } from './dayStops'
import { buildTrips } from './fuelCharges'
import type { TripLog } from './types'

const t0 = new Date(2026, 11, 9, 10, 0).getTime()
const pt = (lat: number, at: number, name = 'x') => ({ lat, lng: 99.9, name, at, by: 'ก' })
const trip = (o: Partial<TripLog> = {}): TripLog => ({ id: 'T1', date: '2026-12-09', vehicle: 'jazz', title: 'ก', place: 'ก', km: 0, roundTrip: true, qp: true, by: 'ก', at: t0, destAt: t0, dest: { lat: 12.5, lng: 99.9 }, stops: [], updated: 1, ...o } as TripLog)
const base = { vehicle: 'jazz', date: '2026-12-09', by: 'ก', church: null } as const

describe('ปักต่อเนื่อง / เริ่มรอบใหม่ (ฟังก์ชันกลางเดียวกัน)', () => {
  it('ปักครั้งแรก = รอบที่ 1 จุดที่ 1 ทั้งสองแบบ', async () => {
    for (const mode of ['continue', 'new'] as const) {
      const r = await placePoint({ ...base, trips: [], mode, point: pt(12.5, t0) })
      expect(r.status).toBe('saved'); if (r.status === 'saved') { expect(r.no).toBe(1); expect(r.puts).toHaveLength(1); expect(r.puts[0].fresh).toBe(mode === 'new' ? true : undefined) }
    }
  })
  it('ปักต่อเนื่องซ้ำที่เดิม (≤50 ม.) = ไม่สร้างจุดซ้ำ ไม่ว่าใครปัก', async () => {
    const r = await placePoint({ ...base, trips: [trip()], mode: 'continue', point: { ...pt(12.50005, t0 + 600e3, 'ก'), by: 'คนอื่น' } })
    expect(r.status).toBe('dup')
  })
  it('ปักต่อเนื่องที่เดิมแต่กิจกรรมคนละชื่อ = จุดใหม่ (ไม่ใช่ซ้ำ)', async () => {
    const r = await placePoint({ ...base, trips: [trip()], mode: 'continue', point: pt(12.50005, t0 + 600e3, 'อีกงาน') })
    expect(r.status).toBe('saved')
    if (r.status === 'saved') expect(r.no).toBe(2)
  })
  it('เริ่มรอบใหม่ = จบรอบเดิม + รอบใหม่ fresh จุดที่ 1', async () => {
    const r = await placePoint({ ...base, trips: [trip()], mode: 'new', point: pt(12.6, t0 + 3600e3) })
    expect(r.status).toBe('saved')
    if (r.status === 'saved') { expect(r.puts[0]).toMatchObject({ id: 'T1', closed: true }); expect(r.puts[1]).toMatchObject({ fresh: true }); expect(tripPoints(r.puts[1])).toHaveLength(1) }
  })
  it('กดเริ่มรอบใหม่ซ้ำที่เดิมภายใน 2 นาที = ไม่สร้างรอบซ้ำ', async () => {
    expect((await placePoint({ ...base, trips: [trip()], mode: 'new', point: pt(12.5, t0 + 60e3) })).status).toBe('dup')
  })
  it('รอบที่จบแล้ว/เงียบเกิน 3 ชม. ไม่ใช่รอบเปิด', () => {
    expect(findOpenTrip([trip({ closed: true })], 'jazz', '2026-12-09', t0 + 60e3)).toBeUndefined()
    expect(findOpenTrip([trip()], 'jazz', '2026-12-09', t0 + 4 * 3600e3)).toBeUndefined()
    expect(findOpenTrip([trip()], 'jazz', '2026-12-09', t0 + 60e3)?.id).toBe('T1')
  })
  it('จุดตัดรอบแยกรอบทั้งในรายการเลขจุดและค่าน้ำมัน แม้ห่างไม่ถึง 3 ชม.', () => {
    const fresh = trip({ id: 'T2', fresh: true, at: t0 + 3600e3, destAt: t0 + 3600e3, dest: { lat: 12.6, lng: 99.9 } })
    const all = [trip(), fresh]
    const rounds = numberRounds([{ at: t0, vehicle: 'jazz', ref: 1 }, { at: t0 + 3600e3, vehicle: 'jazz', ref: 2 }], 3 * 3600e3, roundBreaks(all, '2026-12-09'))
    expect(rounds.map((r) => r.stops.map((s) => s.no))).toEqual([[1], [1]])
    const raw = buildTrips([], [], '2026-12-01', '2026-12-31', all)
    expect(raw).toHaveLength(2)
  })
})
