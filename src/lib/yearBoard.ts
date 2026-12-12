/** ข้อความอธิบายบอร์ดรายปี: เงินหมุนเวียน vs เงินกองทุน vs ภาพรวม (หน่วย: สตางค์) */
export interface YearStory { circNet: number; fundNet: number; allNet: number }
export const yearTotals = (circIn: number, circOut: number, allIn: number, allOut: number): YearStory => {
  const circNet = circIn - circOut
  const allNet = allIn - allOut
  return { circNet, fundNet: allNet - circNet, allNet }
}
/** ประโยคสรุปให้พี่น้องอ่านเข้าใจ — เปลี่ยนตามตัวเลขจริง ไม่พูดเกินความจริง */
export function yearStory(s: YearStory, fmt: (n: number) => string): string {
  const abs = (n: number) => fmt(Math.abs(n))
  if (s.circNet < 0) {
    if (s.fundNet > 0 && s.allNet >= 0) return `เงินหมุนเวียนติดลบ ${abs(s.circNet)} บาท แต่เงินกองทุนต่าง ๆ ช่วยพยุงอยู่ ภาพรวมทั้งหมดจึงยังเป็นบวก ${abs(s.allNet)} บาท`
    if (s.fundNet > 0) return `เงินหมุนเวียนติดลบ ${abs(s.circNet)} บาท เงินกองทุนช่วยพยุงได้ ${abs(s.fundNet)} บาท แต่ภาพรวมทั้งหมดยังติดลบ ${abs(s.allNet)} บาท`
    return `เงินหมุนเวียนติดลบ ${abs(s.circNet)} บาท และภาพรวมรวมเงินกองทุนแล้วเป็น ${s.allNet < 0 ? 'ติดลบ' : 'บวก'} ${abs(s.allNet)} บาท`
  }
  return `เงินหมุนเวียนเป็นบวก ${abs(s.circNet)} บาท ภาพรวมรวมเงินกองทุนแล้วเป็น ${s.allNet < 0 ? 'ติดลบ' : 'บวก'} ${abs(s.allNet)} บาท`
}
