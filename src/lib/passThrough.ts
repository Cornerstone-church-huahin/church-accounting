import type { ExpenseCat, ExpenseEntry, IncomeEntry, IncomeType } from './types'

/**
 * เงินผ่านบัญชี (เช่น สมาชิกให้ยืมผ่านบัญชีแล้วคืน): บันทึกไว้เพื่อให้ตรงกับสมุดบัญชี แต่ไม่ใช่รายรับ/รายจ่ายของคริสตจักร
 * ระบบถือว่าเป็นเงินผ่านบัญชีเมื่อ “ชื่อประเภทรายรับ / ชื่อหมวดรายจ่าย / ข้อความรายการจ่าย” มีคำว่า “ผ่านบัญชี”
 * → ไม่นับในยอดรับ-จ่าย ใบสรุป บอร์ด และเงินหมุนเวียน (ยังจับคู่กับสมุดบัญชีได้ตามปกติ)
 */
const KEY = /ผ่านบัญชี/
export const isPassIncome = (types: Pick<IncomeType, 'id' | 'name'>[], x: Pick<IncomeEntry, 'typeId'>): boolean => KEY.test(types.find((t) => t.id === x.typeId)?.name ?? '')
export const isPassExpense = (cats: Pick<ExpenseCat, 'id' | 'name'>[] | undefined, x: Pick<ExpenseEntry, 'catId' | 'desc'>): boolean => KEY.test(x.desc ?? '') || (!!x.catId && KEY.test(cats?.find((c) => c.id === x.catId)?.name ?? ''))

/** เงินผ่านบัญชีของช่วงวันที่ (สตางค์): รับเข้า/คืนแล้ว ในช่วง + ค้างคืนสะสมถึงสิ้นช่วง */
export function passSummary(a: { income: IncomeEntry[]; expenses: ExpenseEntry[]; types: Pick<IncomeType, 'id' | 'name'>[]; cats?: Pick<ExpenseCat, 'id' | 'name'>[] }, range: { from: string; to: string }) {
  const ins = a.income.filter((x) => !x.deleted && !x.roundId && isPassIncome(a.types, x))
  const outs = a.expenses.filter((x) => !x.deleted && !x.fundId && isPassExpense(a.cats, x))
  const inR = (d: string) => d >= range.from && d <= range.to
  const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0)
  const inn = sum(ins.filter((x) => inR(x.date))), out = sum(outs.filter((x) => inR(x.date)))
  const left = sum(ins.filter((x) => x.date <= range.to)) - sum(outs.filter((x) => x.date <= range.to))
  return { inn, out, left }
}
/** ข้อความหนึ่งบรรทัดใต้ใบสรุป (ว่าง = สัปดาห์นี้ไม่มีเงินผ่านบัญชีและไม่มียอดค้าง) */
export function passNoteText(s: { inn: number; out: number; left: number }, fmt: (n: number) => string): string {
  if (s.inn === 0 && s.out === 0 && s.left === 0) return ''
  const tail = s.left > 0 ? `ค้างคืน ${fmt(s.left)}` : s.left < 0 ? `คืนเกิน ${fmt(-s.left)}` : 'คืนครบแล้ว'
  return `เงินผ่านบัญชี (ไม่ใช่รายรับ-รายจ่าย): รับเข้า ${fmt(s.inn)} · คืนแล้ว ${fmt(s.out)} · ${tail}`
}
