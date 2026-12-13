import { addDays, be, monthName, monthShort } from './money'

/** ช่วงวันที่ของสัปดาห์ (จันทร์–อาทิตย์) เป็นภาษาไทย เช่น “30 พ.ย.–6 ธ.ค. 2569” · “2–8 พ.ย. 2569” */
export function weekSpanTh(sunday: string): string {
  const mon = addDays(sunday, -6)
  const [y1, m1, d1] = mon.split('-').map(Number), [y2, m2, d2] = sunday.split('-').map(Number)
  if (y1 !== y2) return `${d1} ${monthShort(m1)} ${be(y1)}–${d2} ${monthShort(m2)} ${be(y2)}`
  if (m1 !== m2) return `${d1} ${monthShort(m1)}–${d2} ${monthShort(m2)} ${be(y2)}`
  return `${d1}–${d2} ${monthShort(m2)} ${be(y2)}`
}
/** ชื่อไฟล์ที่อ่านออกเมื่อแชร์ในไลน์ — บอกชัดว่าแผ่นไหน ช่วงวันที่ไหน */
export const weekFileName = (sunday: string, kind: 'board' | 'detail' = 'board') => `รายงานประจำสัปดาห์${kind === 'board' ? '' : ' (ข้อมูลก่อนติดบอร์ด)'} ${weekSpanTh(sunday)}.pdf`
export const monthFileName = (year: number, month: number) => `บอร์ดรายเดือน ${monthName(month)} ${be(year)}.pdf`
export const yearFileName = (year: number) => `บอร์ดรายปี ${be(year)}.pdf`
