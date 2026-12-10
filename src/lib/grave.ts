import type { GravePay, GravePerson } from './types'

export const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const SHORT = ['ม.ค', 'ก.พ', 'มี.ค', 'เม.ย', 'พ.ค', 'มิ.ย', 'ก.ค', 'ส.ค', 'ก.ย', 'ต.ค', 'พ.ย', 'ธ.ค']
/** “2026-03” → “มีนาคม 2569” */
export const ymLabel = (ym: string): string => { const [y, m] = ym.split('-').map(Number); return `${TH_MONTHS[m - 1]} ${y + 543}` }
export const ymShort = (ym: string): string => { const [y, m] = ym.split('-').map(Number); return `${SHORT[m - 1]} ${String(y + 543).slice(2)}` }
export const makeYm = (beYear: number, month: number): string => `${beYear - 543}-${String(month).padStart(2, '0')}`

export interface GraveSummary { paid: number; count: number; left: number; over: number; last: string; done: boolean }
/** สรุปของผู้ซื้อหนึ่งคน: ชำระแล้ว · จำนวนครั้ง · ยังขาด · เกิน · เดือนล่าสุด · ครบแล้ว */
export function summarize(p: Pick<GravePerson, 'price'>, pays: Pick<GravePay, 'amount' | 'ym'>[]): GraveSummary {
  const paid = pays.reduce((n, x) => n + x.amount, 0)
  const price = p.price ?? 0
  const left = p.price ? Math.max(0, price - paid) : 0
  return { paid, count: pays.length, left, over: p.price ? Math.max(0, paid - price) : 0, last: pays.reduce((m, x) => (x.ym > m ? x.ym : m), ''), done: !!p.price && paid >= price }
}

/** รายการชำระเรียงเก่า→ใหม่ */
export const sortPays = <T extends Pick<GravePay, 'ym'>>(xs: T[]): T[] => [...xs].sort((a, b) => a.ym.localeCompare(b.ym))

/** ยอดรับรายเดือนของทุกคน: Map ปี ค.ศ. → ยอดแต่ละเดือน (12 ช่อง) */
export function monthTotals(pays: Pick<GravePay, 'ym' | 'amount'>[]): Map<number, number[]> {
  const m = new Map<number, number[]>()
  for (const x of pays) { const [y, mo] = x.ym.split('-').map(Number); const a = m.get(y) ?? Array(12).fill(0); a[mo - 1] += x.amount; m.set(y, a) }
  return new Map([...m].sort((a, b) => a[0] - b[0]))
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619) } return (h >>> 0).toString(36) }
const norm = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim()

/**
 * อ่านไฟล์บัญชีสุสานเดิม (ชีตชื่อปี พ.ศ. เช่น “2567”: หัวตาราง No. / ชื่อ / ม.ค … ธ.ค) → ผู้ซื้อ + รายการชำระ
 * รหัสคงที่จากชื่อ/เดือน (นำเข้าซ้ำไม่ซ้ำซ้อน) · ราคาเดาจากยอดที่ชำระ (≥30,000 บาท = ราคาเท่ายอดนั้น · น้อยกว่า = 35,000) ให้แก้ภายหลังได้
 */
export function parseGraveSheets(sheets: { name: string; rows: unknown[][] }[]): { people: GravePerson[]; pays: GravePay[] } {
  const people = new Map<string, GravePerson>(), pays: GravePay[] = []
  for (const sh of sheets) {
    const be = Number(sh.name)
    if (!/^\d{4}$/.test(sh.name) || be < 2500) continue
    const hi = sh.rows.findIndex((r) => r.some((c) => norm(c) === 'No.') && r.some((c) => norm(c) === 'ชื่อ'))
    if (hi < 0) continue
    const head = sh.rows[hi]
    const nameCol = head.findIndex((c) => norm(c) === 'ชื่อ'), noCol = head.findIndex((c) => norm(c) === 'No.')
    const monthCols = head.map((c, i) => [SHORT.indexOf(norm(c)), i] as const).filter(([m]) => m >= 0)
    for (const r of sh.rows.slice(hi + 1)) {
      const name = norm(r[nameCol])
      if (!name) continue
      const id = `gp-${hash(name)}`
      if (!people.has(id)) people.set(id, { id, name, ...(typeof r[noCol] === 'number' ? { no: r[noCol] as number } : {}), updated: 0 })
      for (const [m, col] of monthCols) {
        const v = r[col]
        if (typeof v === 'number' && v > 0) pays.push({ id: `gy-${hash(name)}-${makeYm(be, m + 1)}`, personId: id, ym: makeYm(be, m + 1), amount: Math.round(v * 100), updated: 0 })
      }
    }
  }
  const paidOf = (id: string) => pays.filter((x) => x.personId === id).reduce((n, x) => n + x.amount, 0)
  const out = [...people.values()].map((p) => {
    const paid = paidOf(p.id)
    if (!paid || p.no === undefined) return p // ไม่เคยชำระ/แถวที่ไม่มีลำดับ (เช่น แถว “ถวาย”) = ไม่คิดยอดค้าง
    return { ...p, price: paid >= 3_000_000 ? paid : 3_500_000 }
  })
  return { people: out, pays }
}
