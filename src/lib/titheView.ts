/** ส่งภาค = 10% ของสิบลดที่รับ */
export const regionShare = (satang: number) => Math.round(satang * 0.1)

export interface TitheRow {
  ym: string
  /** สิบลดที่รับ (สตางค์) — เดือนที่ไม่มีข้อมูลรับในแอปแต่มียอดส่งภาคเดิม = ยอดส่ง × 10 (derived) */
  tithe: number
  /** true = คำนวณย้อนหลังจากยอดส่งภาค (แสดงผลอย่างเดียว ไม่นับเป็นรายรับ) */
  derived: boolean
  /** ส่งภาค 7 ที่ต้องส่ง/ส่งแล้ว (สตางค์) */
  share: number
  /** ยอดส่งจริงตามประวัติ (ถ้ามี) */
  sent?: number
}

/** รวมสิบลดที่รับจริงรายเดือน กับประวัติยอดส่งภาคเดิม เป็นแถวรายเดือน (เรียง ym) */
export function buildTitheRows(real: Map<string, number>, pays: { ym: string; amount?: number; toYm?: string }[]): TitheRow[] {
  const sent = new Map<string, number>()
  for (const p of pays) if (!p.toYm && p.amount) sent.set(p.ym, p.amount)
  const yms = [...new Set([...real.keys(), ...sent.keys()])].sort()
  return yms.map((ym) => {
    const r = real.get(ym) ?? 0, s = sent.get(ym)
    if (r > 0) return { ym, tithe: r, derived: false, share: regionShare(r), ...(s ? { sent: s } : {}) }
    return { ym, tithe: (s ?? 0) * 10, derived: true, share: s ?? 0, ...(s ? { sent: s } : {}) }
  })
}

const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
/** “ต.ค. พ.ย. ธ.ค. 2569” — เดือนเรียงตามเวลา แยกปีเมื่อข้ามปี (เช่น ธ.ค. 2569 ม.ค. 2570) */
export function monthsLabel(yms: string[]): string {
  const s = [...new Set(yms)].sort()
  const out: string[] = []
  s.forEach((ym, i) => {
    const y = Number(ym.slice(0, 4)) + 543, m = MON[Number(ym.slice(5, 7)) - 1]
    const next = s[i + 1]
    out.push(next && next.slice(0, 4) === ym.slice(0, 4) ? m! : `${m} ${y}`)
  })
  return out.join(' ')
}

export interface R7ExpenseInput { id: string; yms: string[]; total: number; date: string; advBy: string; payee: string; catId?: string; files: { path: string; name: string }[] }
/** รายจ่ายเดียวของการส่งสิบลดภาค 7 (รวมหลายเดือน) · มีผู้สำรองจ่าย = ขึ้น “ต้องเบิก” ของคนนั้น */
export function buildR7Expense(a: R7ExpenseInput) {
  return {
    id: a.id, channel: 'manual' as const, date: a.date, amount: a.total, status: 'paid' as const, paidDate: a.date, method: 'transfer' as const,
    desc: `ส่งสิบลดภาค 7 · ${monthsLabel(a.yms)}`, ...(a.catId ? { catId: a.catId } : {}), ...(a.payee ? { who: a.payee } : {}), ...(a.advBy ? { biller: a.advBy } : {}),
    ...(a.files.length ? { file: a.files[0], files: a.files } : {}), updated: 0,
  }
}
