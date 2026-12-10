import type { GravePay, GravePerson } from './types'

export const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const SHORT = ['ม.ค', 'ก.พ', 'มี.ค', 'เม.ย', 'พ.ค', 'มิ.ย', 'ก.ค', 'ส.ค', 'ก.ย', 'ต.ค', 'พ.ย', 'ธ.ค']
/** “2026-03” → “มีนาคม 2569” */
export const ymLabel = (ym: string): string => { const [y, m] = ym.split('-').map(Number); return `${TH_MONTHS[m - 1]} ${y + 543}` }
export const ymShort = (ym: string): string => { const [y, m] = ym.split('-').map(Number); return `${SHORT[m - 1]} ${String(y + 543).slice(2)}` }
/** “5 ก.ค 66” หรือไม่มีวัน “ก.ค 66” */
export const payDate = (x: Pick<GravePay, 'ym' | 'day'>): string => (x.day ? `${x.day} ${ymShort(x.ym)}` : ymShort(x.ym))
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
export const sortPays = <T extends Pick<GravePay, 'ym'> & { day?: number }>(xs: T[]): T[] => [...xs].sort((a, b) => a.ym.localeCompare(b.ym) || (a.day ?? 0) - (b.day ?? 0))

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
 * รหัสคงที่จากชื่อ/เดือน (นำเข้าซ้ำไม่ซ้ำซ้อน) · ราคาเดาจากยอดที่ชำระ (ชำระ 30,000 พอดี = 30,000 · ตั้งแต่ 35,000 ขึ้นไป = เท่ายอดที่ชำระ · นอกนั้น = 35,000 เช่น 34,999 ยังขาด 1 บาท) ให้แก้ภายหลังได้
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
    return { ...p, price: paid === 3_000_000 || paid >= 3_500_000 ? paid : 3_500_000 }
  })
  return { people: out, pays }
}

export interface LedgerRow { ym: string; pay?: GravePay; /** ยอดสะสมหลังรายการนี้ */ cum: number; /** คงเหลือหลังรายการนี้ (ไม่มีราคา = undefined) */ left?: number }
/**
 * ตารางการชำระเรียงเก่า→ใหม่ ทุกเดือน: เดือนที่ไม่ได้ชำระแสดงเป็นแถวว่าง (pay = undefined) · เดือนที่ชำระหลายครั้งแยกหลายแถว
 * ปกติเริ่มที่เดือนแรกที่ชำระ จบที่เดือนล่าสุดที่ชำระ (ยังไม่ครบ = ต่อถึงเดือน now · ครบแล้วไม่ต่อแถวว่าง)
 * opts.always = แสดงทุกเดือนถึงเดือน now แม้ครบแล้ว · opts.from = เริ่มที่เดือนนี้ (เช่น เดือนเริ่มโครงการ) · opts.span = เดือนอื่นที่ต้องรวมในช่วง (เช่น เดือนที่มีเหตุการณ์)
 */
export function ledger(price: number | undefined, pays: GravePay[], now: string, opts: { from?: string; always?: boolean; span?: string[] } = {}): LedgerRow[] {
  const sorted = sortPays(pays)
  const yms = [...sorted.map((x) => x.ym), ...(opts.span ?? []), ...(opts.from ? [opts.from] : [])].sort()
  if (!yms.length) return []
  const rows: LedgerRow[] = []
  let cum = 0
  const nowYm = now.slice(0, 7)
  const lastPay = sorted.length ? sorted[sorted.length - 1].ym : ''
  const total = sorted.reduce((n, x) => n + x.amount, 0)
  const extend = opts.always || (!!price && total < price)
  const endYm = [yms[yms.length - 1], ...(extend && nowYm > lastPay ? [nowYm] : [])].sort().pop()!
  let [y, m] = yms[0].split('-').map(Number)
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, '0')}`
    const here = sorted.filter((x) => x.ym === ym)
    if (here.length) for (const pay of here) { cum += pay.amount; rows.push({ ym, pay, cum, ...(price ? { left: Math.max(0, price - cum) } : {}) }) }
    else if (opts.always || !(price && cum >= price)) rows.push({ ym, cum, ...(price ? { left: Math.max(0, price - cum) } : {}) })
    if (ym >= endYm) break
    m++; if (m > 12) { m = 1; y++ }
  }
  return rows
}

/** รายการชำระที่ต้องมีลำดับ “ครั้งที่ N” + ยอดสะสม/คงเหลือหลังครั้งนั้น (เรียงเก่า→ใหม่) */
export function installments<T extends Pick<GravePay, 'ym' | 'amount'> & { day?: number }>(price: number | undefined, pays: T[]): { n: number; pay: T; cum: number; left?: number }[] {
  let cum = 0
  return sortPays(pays).map((pay, i) => { cum += pay.amount; return { n: i + 1, pay, cum, ...(price ? { left: Math.max(0, price - cum) } : {}) } })
}
