import { FUEL_CAT, FUEL_LABEL } from './fuelCharges'
import type { OutLine } from './report'
import type { ExpenseCat, PlanCfg } from './types'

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

export interface GroupRow { id: string; name: string; red: number; actual: number; lines: OutLine[] }
/** หมวดระบบเก่า (จ่ายด้วยมือ ไม่มีการคำนวณ) — ไม่นำมาประเมิน แดง = 0 และรายการใหม่ไปรวมกับแท่งน้ำมันอัตโนมัติ */
export const LEGACY_ZERO_NAMES = ['น้ำมันเยี่ยมสมาชิก']
/** วันเริ่มนับรายจ่ายจริง (แท่งเขียว) ตั้งต้น = วันที่ใช้ระบบประมาณการนี้ */
export const DEFAULT_CAT_START = '2026-12-30'
/**
 * แยกประเภท = หมวดรายจ่ายจริงของแอป (ExpenseCat หมวดหลักที่ใช้งาน) — ชื่อและหมวดตรงกับตอนบันทึกรายจ่ายเสมอ
 * actual(เขียว) = รายจ่ายจริงของ lines ที่ส่งมา · red = ค่าที่ตั้งไว้ → ไม่มี = ค่าประเมินจากประวัติ (defaults) → ไม่มี = 30,000
 * mergeLegacy: หมวดน้ำมันระบบเก่ารวมเข้าแท่ง “ค่าน้ำมัน กิจกรรมและเยี่ยมสมาชิก” (แท่งน้ำมันเดียว) และไม่แสดงหมวดเก่า
 * รายการที่ไม่อยู่ในหมวดหลักใด ๆ (เช่น ยังไม่ระบุหมวด) แสดงเป็นแถวของตัวเองท้ายตาราง
 */
export function groupPlanRows(lines: OutLine[], cats: ExpenseCat[], cfg: PlanCfg[], opts: { mergeLegacy?: boolean; defaults?: Record<string, number> } = {}): GroupRow[] {
  const groups = cats.filter((c) => c.kind === 'group' && c.active && !/ผ่านบัญชี/.test(c.name)).sort((a, b) => a.order - b.order)
  const red = (id: string) => cfg.find((c) => c.id === id)?.red ?? opts.defaults?.[id] ?? DEFAULT_RED
  const isLegacy = (name: string) => LEGACY_ZERO_NAMES.includes(name)
  const rows: GroupRow[] = groups.filter((g) => !(opts.mergeLegacy && isLegacy(g.name))).map((g) => ({ id: g.id, name: g.name, red: red(g.id), actual: 0, lines: [] }))
  const legacyIds = new Set(groups.filter((g) => isLegacy(g.name)).map((g) => g.id))
  if (opts.mergeLegacy && !rows.some((r) => r.id === FUEL_CAT)) rows.push({ id: FUEL_CAT, name: FUEL_LABEL, red: red(FUEL_CAT), actual: 0, lines: [] })
  for (const l of lines) {
    const key = opts.mergeLegacy && legacyIds.has(l.catKey) ? FUEL_CAT : l.catKey
    let r = rows.find((x) => x.id === key)
    if (!r) { r = { id: key, name: l.catLabel, red: red(key), actual: 0, lines: [] }; rows.push(r) }
    r.actual += l.amount; r.lines.push(l)
  }
  return rows
}

const DAY = 864e5
/** หมวดที่เริ่มมีข้อมูลทีหลัง (ระบบคำนวณอัตโนมัติ) — นับจำนวนวันจากรายการแรกของหมวดนั้นเอง */
export const OWN_SPAN_IDS = ['__fuel']
/**
 * ประเมินงบรายปีของแต่ละหมวดจากประวัติรายจ่ายจริง: รายจ่ายในหมวด ÷ จำนวนวันที่มีข้อมูล (นับจากรายการแรกถึงวันนี้/สิ้นปี) × 365
 * ปัดขึ้นเป็นพันบาท · หมวดที่ยังไม่มีรายจ่ายเลย = ไม่ประเมิน (คงค่าเดิม) · หมวดเก่าใน LEGACY_ZERO_NAMES = 0
 */
export function estimateYearly(rows: { id: string; name?: string; actual: number; lines: { date: string }[] }[], today: string, yearEnd: string): { est: Record<string, number>; days: number } {
  const dates = rows.filter((r) => !LEGACY_ZERO_NAMES.includes(r.name ?? '')).flatMap((r) => r.lines.map((l) => l.date)).sort()
  if (!dates.length) return { est: {}, days: 0 }
  const end = today < yearEnd ? today : yearEnd
  const span = (from: string) => Math.max(1, Math.round((Date.parse(end) - Date.parse(from)) / DAY) + 1)
  const days = span(dates[0]!)
  const est: Record<string, number> = {}
  for (const r of rows) {
    if (LEGACY_ZERO_NAMES.includes(r.name ?? '')) { est[r.id] = 0; continue }
    if (r.actual <= 0) continue
    const d = OWN_SPAN_IDS.includes(r.id) ? span(r.lines.map((l) => l.date).sort()[0]!) : days
    est[r.id] = Math.ceil(((r.actual / d) * 365) / 100000) * 100000
  }
  return { est, days }
}
