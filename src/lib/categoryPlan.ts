import type { OutLine } from './report'
import type { PlanCfg } from './types'

/** หมวดรายจ่ายตามตารางงบประมาณ (หน้า “แยกประเภท”) — แสดงผล/ทดสอบเท่านั้น ไม่มีผลกับยอดเงินจริง */
/** งบสมมติตั้งต้นต่อหมวด = 50,000 บาท (เก็บเป็นสตางค์) */
export const DEFAULT_PLAN = 50000 * 100

/** ลำดับสำคัญ: ตรวจจากบนลงล่าง หมวดแรกที่มีคำตรงคือหมวดของรายการนั้น (ไม่ตรงเลย = “อื่น ๆ”) */
export const DEFAULT_PLAN_CFG: PlanCfg[] = [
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
].map((c) => ({ ...c, plan: DEFAULT_PLAN }))
/** แท่งแดงตั้งต้นต่อหมวด = 30,000 บาท (สตางค์) */
export const DEFAULT_RED = 30000 * 100
export const OTHER_ID = 'other'

export const catOf = (text: string, cfg: PlanCfg[] = DEFAULT_PLAN_CFG): PlanCfg | null => cfg.find((c) => c.keys.some((k) => k && text.includes(k))) ?? null

export interface PlanRow { id: string; name: string; plan: number | null; actual: number; lines: OutLine[] }

/** รวมรายจ่ายจริง (เงินหมุนเวียน จากฐานข้อมูลในแอป) เข้าหมวดตามคำในชื่อหมวด/รายการ · แสดงผลอย่างเดียว · plan/actual เป็นสตางค์ */
export function planRows(lines: OutLine[], cfg: PlanCfg[] = DEFAULT_PLAN_CFG): PlanRow[] {
  const rows: PlanRow[] = [...cfg.map((c) => ({ id: c.id, name: c.name, plan: c.plan, actual: 0, lines: [] as OutLine[] })), { id: OTHER_ID, name: 'อื่น ๆ', plan: null, actual: 0, lines: [] }]
  for (const l of lines) {
    const c = catOf(`${l.catLabel} ${l.desc}`, cfg)
    const r = rows.find((x) => x.id === (c?.id ?? OTHER_ID))!
    r.actual += l.amount; r.lines.push(l)
  }
  return rows
}
