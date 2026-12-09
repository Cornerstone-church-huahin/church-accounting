import type { PlanDoc } from './visitPlan'
import type { Visit } from './types'

/** ชื่อที่แสดงของการเยี่ยม (ตัดคำนำหน้า place:) */
export const visitName = (v: Pick<Visit, 'memberName'>) => v.memberName.replace(/^place:/, '')

/** เปลี่ยนชื่อการเยี่ยม — คงคำนำหน้า place: ไว้ถ้าเป็นการเยี่ยมสถานที่ ชื่อว่าง = ไม่เปลี่ยน */
export function renameVisit<T extends Pick<Visit, 'memberName'>>(v: T, name: string): T {
  const n = name.trim()
  if (!n || n === visitName(v)) return v
  return { ...v, memberName: v.memberName.startsWith('place:') ? `place:${n}` : n }
}

/** เปลี่ยนชื่อรายการในแผนวันเดียวกัน (id = memberId ของการเยี่ยม) — ไม่มีรายการ/ชื่อเดิมคืนค่าเดิม (undefined) */
export function renamePlanItem(doc: PlanDoc, memberId: string, name: string): PlanDoc | undefined {
  const n = name.trim()
  const it = doc.items.find((x) => x.id === memberId)
  if (!n || !it || it.name === n) return undefined
  return { ...doc, items: doc.items.map((x) => (x.id === memberId ? { ...x, name: n } : x)) }
}
