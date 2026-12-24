import { DEFAULT_INCOME_TYPES } from './data'
import type { IncomeType } from './types'

/** ชื่อประเภทรายรับ: ถ้าประเภทถูกลบ/ปิดในตั้งค่า ใช้ชื่อมาตรฐานเดิม (เช่น tt5 = อาหารวันอาทิตย์) — ไม่แสดงคำว่า “รายการที่ถูกลบ” */
export const incomeTypeName = (types: Pick<IncomeType, 'id' | 'name'>[], id: string): string =>
  types.find((t) => t.id === id)?.name ?? DEFAULT_INCOME_TYPES.find((t) => t.id === id)?.name ?? 'รายรับอื่น ๆ'
