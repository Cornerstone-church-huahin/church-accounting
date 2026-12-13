import type { FundAccount } from './fundAccounts'
import { activitySubIds } from './fundActs'
import type { IncomeType } from './types'

/** ข้อความอธิบายบอร์ดรายปี: เงินหมุนเวียน vs เงินกองทุน vs ภาพรวมเงินสด (หน่วย: สตางค์) */
export interface YearStory { /** รับ−จ่ายหมุนเวียนในปีนี้ */ circNet: number; /** เงินกองทุนคงเหลือจริง ณ วันนี้ (ตรงกับช่อง “กองทุน” หน้าแรก) */ fundBalance: number; /** รวมเงินสดทั้งหมด ณ วันนี้ (ตรงกับช่อง “รวมเงินสด”) */ total: number }

const LOAN = /^(ln|lr|lb|lq|lp):/
export interface FundYearRow { id: string; name: string; /** ยอดยกมาต้นปี (ยอดตั้งต้น + รายการก่อนปีนี้) */ start: number; /** รับถวายในปี */ inn: number; /** จ่ายออกในปี */ out: number; /** เงินยืมระหว่างกอง/รายการลงวันที่หลังสิ้นปี (ไม่ใช่รับถวาย-จ่ายปกติ) */ other: number; /** คงเหลือ = start + inn − out + other */ end: number }
/**
 * สรุปเงินกองทุนของปี แยกรายกองทุน: ยกมาต้นปี + รับถวาย − จ่ายออก ± เงินยืมระหว่างกอง = คงเหลือ
 * ไม่นับเงินกิจกรรม (แยกต่างหาก) → ผลรวม end ตรงกับช่อง “กองทุน” หน้าแรก
 * monthly = รับ/จ่ายของแต่ละเดือนในปี (ไม่นับเงินยืมระหว่างกอง)
 */
export function fundYear(funds: FundAccount[], types: IncomeType[], year: number): { rows: FundYearRow[]; monthly: { inn: number; out: number }[]; total: Omit<FundYearRow, 'id' | 'name'> } {
  const subs = activitySubIds(types)
  const monthly = Array.from({ length: 12 }, () => ({ inn: 0, out: 0 }))
  const rows: FundYearRow[] = funds.map((f) => {
    const act = subs.get(f.id)
    let start = f.opening, inn = 0, out = 0, other = 0
    for (const mv of f.moves) {
      if (mv.subId && act?.has(mv.subId)) continue
      const y = Number(mv.date.slice(0, 4))
      if (y < year) start += mv.amount
      else if (y > year || LOAN.test(mv.key)) other += mv.amount
      else {
        const m = Number(mv.date.slice(5, 7)) - 1
        if (mv.amount > 0) { inn += mv.amount; monthly[m].inn += mv.amount } else { out -= mv.amount; monthly[m].out -= mv.amount }
      }
    }
    return { id: f.id, name: f.name, start, inn, out, other, end: start + inn - out + other }
  })
  const sum = (k: 'start' | 'inn' | 'out' | 'other' | 'end') => rows.reduce((a, r) => a + r[k], 0)
  return { rows, monthly, total: { start: sum('start'), inn: sum('inn'), out: sum('out'), other: sum('other'), end: sum('end') } }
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

/** ความเคลื่อนไหวเงินกองทุนในช่วงวันที่ (เช่น 1 สัปดาห์): รับ/จ่าย (ไม่นับเงินยืมระหว่างกอง/เงินกิจกรรม) และผลของเงินยืม */
export function fundRange(funds: FundAccount[], types: IncomeType[], from: string, to: string): { inn: number; out: number; loan: number } {
  const subs = activitySubIds(types)
  let inn = 0, out = 0, loan = 0
  for (const f of funds) {
    const act = subs.get(f.id)
    for (const mv of f.moves) {
      if ((mv.subId && act?.has(mv.subId)) || mv.date < from || mv.date > to) continue
      if (LOAN.test(mv.key)) loan += mv.amount
      else if (mv.amount > 0) inn += mv.amount
      else out -= mv.amount
    }
  }
  return { inn, out, loan }
}
