import type { FundAccount } from './fundAccounts'
import { activitySubIds } from './fundActs'
import type { IncomeType } from './types'

/** ข้อความอธิบายบอร์ดรายปี: เงินหมุนเวียน vs เงินกองทุน vs ภาพรวมเงินสด (หน่วย: สตางค์) */
export interface YearStory { /** รับ−จ่ายหมุนเวียนในปีนี้ */ circNet: number; /** เงินกองทุนคงเหลือจริง ณ วันนี้ (ตรงกับช่อง “กองทุน” หน้าแรก) */ fundBalance: number; /** รวมเงินสดทั้งหมด ณ วันนี้ (ตรงกับช่อง “รวมเงินสด”) */ total: number }

const LOAN = /^(ln|lr|lb|lq|lp):/
/**
 * การเคลื่อนไหวเงินกองทุนรายเดือนของปี: รับถวายเข้ากองทุน / จ่ายออกจากกองทุน
 * ไม่นับเงินยืมระหว่างกอง และไม่นับเงินกิจกรรม (แยกต่างหาก) — ไม่รวมยอดยกมา
 */
export function fundMonthly(funds: FundAccount[], types: IncomeType[], year: number): { inn: number; out: number }[] {
  const subs = activitySubIds(types)
  const res = Array.from({ length: 12 }, () => ({ inn: 0, out: 0 }))
  for (const f of funds) {
    const act = subs.get(f.id)
    for (const mv of f.moves) {
      if (LOAN.test(mv.key) || (mv.subId && act?.has(mv.subId)) || !mv.date.startsWith(`${year}-`)) continue
      const m = Number(mv.date.slice(5, 7)) - 1
      if (mv.amount > 0) res[m].inn += mv.amount; else res[m].out -= mv.amount
    }
  }
  return res
}

/** ประโยคสรุปให้พี่น้องอ่านเข้าใจ — เปลี่ยนตามตัวเลขจริง ไม่พูดเกินความจริง */
export function yearStory(s: YearStory, fmt: (n: number) => string): string {
  const abs = (n: number) => fmt(Math.abs(n))
  if (s.circNet < 0) {
    return s.fundBalance > 0
      ? `ปีนี้เงินหมุนเวียนรับน้อยกว่าจ่าย ${abs(s.circNet)} บาท แต่เงินกองทุนยังเหลือ ${abs(s.fundBalance)} บาท ช่วยพยุงอยู่ ภาพรวมเงินสดทั้งหมดจึงยังมี ${abs(s.total)} บาท`
      : `ปีนี้เงินหมุนเวียนรับน้อยกว่าจ่าย ${abs(s.circNet)} บาท และเงินกองทุนไม่เหลือแล้ว ภาพรวมเงินสดทั้งหมดเหลือ ${abs(s.total)} บาท`
  }
  return `ปีนี้เงินหมุนเวียนรับมากกว่าจ่าย ${abs(s.circNet)} บาท เงินกองทุนคงเหลือ ${abs(s.fundBalance)} บาท ภาพรวมเงินสดทั้งหมด ${abs(s.total)} บาท`
}
