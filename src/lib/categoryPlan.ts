import type { OutLine } from './report'

/** หมวดรายจ่ายตามตารางงบประมาณ (หน้า “แยกประเภท”) — แสดงผล/ทดสอบเท่านั้น ไม่มีผลกับยอดเงินจริง */
export interface PlanCat { id: string; name: string; /** คำที่พบในชื่อหมวด/รายการจ่ายจริง แล้วนับเข้าหมวดนี้ */ keys: string[] }

/** ลำดับสำคัญ: ตรวจจากบนลงล่าง รายการแรกที่ตรงคือหมวดของรายการนั้น (ไม่ตรงเลย = “อื่น ๆ”) */
export const PLAN_CATS: PlanCat[] = [
  { id: 'welfare', name: 'สวัสดิการ ศบ. (ประกันสุขภาพ)', keys: ['สวัสดิการ', 'ประกันสุขภาพ'] },
  { id: 'stipend', name: 'ตอบแทน ศบ.', keys: ['เงินเดือน', 'ตอบแทน', 'ศบ.'] },
  { id: 'travel', name: 'ค่าเดินทาง', keys: ['เดินทาง', 'น้ำมัน', 'ค่ารถ', 'ทางด่วน'] },
  { id: 'region', name: '10% ส่งภาค', keys: ['ส่งภาค', '10%'] },
  { id: 'utility', name: 'สาธารณูปโภค', keys: ['สาธารณูปโภค', 'ค่าไฟ', 'ค่าน้ำ', 'ประปา', 'อินเตอร์เน็ต', 'อินเทอร์เน็ต', 'โทรศัพท์'] },
  { id: 'food', name: 'ค่าอาหาร', keys: ['อาหาร'] },
  { id: 'office', name: 'สำนักงาน', keys: ['สำนักงาน', 'อุปกรณ์', 'เครื่องเขียน'] },
  { id: 'develop', name: 'ค่าพัฒนาบุคลากร / ทุนการศึกษา', keys: ['พัฒนา', 'ทุนการศึกษา', 'อบรม', 'สัมมนา'] },
  { id: 'announce', name: 'การประกาศ', keys: ['ประกาศ', 'โฆษณา', 'ป้าย'] },
  { id: 'church', name: 'ค่าคริสตจักร', keys: ['คริสตจักร', 'ซ่อมบำรุง'] },
]
export const OTHER_CAT: PlanCat = { id: 'other', name: 'อื่น ๆ', keys: [] }
/** งบสมมติตั้งต้นต่อหมวด (บาท) */
export const DEFAULT_PLAN = 50000

export const catOf = (text: string): PlanCat => PLAN_CATS.find((c) => c.keys.some((k) => text.includes(k))) ?? OTHER_CAT

export interface PlanRow { cat: PlanCat; plan: number; actual: number; lines: OutLine[] }

/** รวมรายจ่ายจริง (เงินหมุนเวียน) เข้าหมวดตามคำในชื่อหมวด/รายการ · แสดงผลอย่างเดียว */
export function planRows(lines: OutLine[], plan = DEFAULT_PLAN): PlanRow[] {
  const cats = [...PLAN_CATS, OTHER_CAT]
  const rows: PlanRow[] = cats.map((cat) => ({ cat, plan, actual: 0, lines: [] }))
  for (const l of lines) {
    const c = catOf(`${l.catLabel} ${l.desc}`)
    const r = rows.find((x) => x.cat.id === c.id)!
    r.actual += l.amount; r.lines.push(l)
  }
  return rows
}
