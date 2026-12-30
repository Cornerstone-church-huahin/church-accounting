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
