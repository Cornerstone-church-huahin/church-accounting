import type { ExpenseCat, ExpenseEntry, IncomeEntry, IncomeType } from './types'

/**
 * เงินผ่านบัญชี (เช่น สมาชิกให้ยืมผ่านบัญชีแล้วคืน): บันทึกไว้เพื่อให้ตรงกับสมุดบัญชี แต่ไม่ใช่รายรับ/รายจ่ายของคริสตจักร
 * ระบบถือว่าเป็นเงินผ่านบัญชีเมื่อ “ชื่อประเภทรายรับ / ชื่อหมวดรายจ่าย / ข้อความรายการจ่าย” มีคำว่า “ผ่านบัญชี”
 * → ไม่นับในยอดรับ-จ่าย ใบสรุป บอร์ด และเงินหมุนเวียน (ยังจับคู่กับสมุดบัญชีได้ตามปกติ)
 */
const KEY = /ผ่านบัญชี/
export const isPassIncome = (types: Pick<IncomeType, 'id' | 'name'>[], x: Pick<IncomeEntry, 'typeId'>): boolean => KEY.test(types.find((t) => t.id === x.typeId)?.name ?? '')
export const isPassExpense = (cats: Pick<ExpenseCat, 'id' | 'name'>[] | undefined, x: Pick<ExpenseEntry, 'catId' | 'desc'>): boolean => KEY.test(x.desc ?? '') || (!!x.catId && KEY.test(cats?.find((c) => c.id === x.catId)?.name ?? ''))
