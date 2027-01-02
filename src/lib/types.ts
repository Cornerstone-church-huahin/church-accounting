import type { SharedItem } from './sync'

/** ทุกจำนวนเงินเป็นสตางค์ (จำนวนเต็ม) · ทุกวันที่เป็น YYYY-MM-DD (ค.ศ.) */

/** หมวดย่อยภายในกองทุน (เช่น พืชผัก โต๊ะจีน) — รายรับ/รายจ่ายของกองทุนระบุหมวดได้ แยกยอด/รายงานตามหมวด */
export interface FundSub { id: string; name: string; active: boolean; order: number; /** กิจกรรมของกองทุนที่หมวดนี้อยู่ (กองทุนโหมดกิจกรรม) */ actId?: string }
/** กิจกรรมในกองทุน (เช่น วันขอบคุณพระเจ้า คริสต์มาส): วันที่ = วันเริ่มกิจกรรม · ปิดกิจกรรมแล้วบันทึกเพิ่มไม่ได้ และมีคะแนนประเมิน 0-10 พร้อมเหตุผล */
/** อนุกรรมการจัดงาน (ทีมที่คณะกรรมการแต่งตั้ง): ใครทำหน้าที่อะไร */
export interface ActMember { id: string; name: string; duty?: string }
export interface ActGoal { id: string; text: string; done: boolean; doneDate?: string }
/** ประเมินผลกิจกรรม: ความพึงพอใจ 0–100 (แสดงเป็นขีดปรอทที่การ์ด) + ข้อดี/ข้อเสีย/สรุป */
export interface ActEval { score: number; pros?: string; cons?: string; summary?: string; /** คณะกรรมการประเมินเมื่อวันที่ */ evaluatedDate?: string; /** ความเห็นของคณะกรรมการต่อผลงานของอนุกรรมการ */ comment?: string }
/** มติที่ประชุมคณะกรรมการที่ตั้งอนุกรรมการจัดงาน */
export interface ActResolution { meeting?: string; date?: string; text?: string }
export interface FundActivity { id: string; name: string; /** วันเริ่มกิจกรรม */ date: string; /** วันสิ้นสุด (ไม่ใส่ = วันเดียวกับวันเริ่ม) */ endDate?: string; /** อนุกรรมการจัดงาน (ชื่อ + หน้าที่) — ทุกคนที่เปิดกิจกรรมเห็น แอดมินแก้ได้ */ team?: ActMember[]; /** มติคณะกรรมการที่ตั้งอนุกรรมการ (ประชุมครั้งที่/วันที่/มติ) */ resolution?: ActResolution; purpose?: string; /** (เลิกใช้) โน้ตอนุกรรมการแบบข้อความ — ใช้รายชื่อ team แทน */ committee?: string; note?: string; /** เป้าหมาย/ขั้นตอนของงาน: ทำแล้ว/ยังไม่ทำ */ goals?: ActGoal[]; eval?: ActEval; closed?: { date: string } }
/** รายการรับ/จ่ายที่ตั้งเองของแต่ละกองทุน (อิสระจากรายการของเงินหมุนเวียน) */
export interface FundItem { id: string; name: string }
export interface IncomeType extends SharedItem { name: string; order: number; active: boolean
  /** หมวดที่แสดงบนใบติดบอร์ด (ไม่แจ้งชื่อบุคคล) — ว่าง = ประเภทมาตรฐานใช้ชื่อตัวเอง · ประเภทที่เพิ่มเองรวมเป็น “ถวายอื่น ๆ” */ boardCat?: string
  /** รายการรับ / รายการจ่ายของกองทุนนี้ (ตั้งเอง ไม่ใช้รายการของเงินหมุนเวียน) */
  inItems?: FundItem[]; outItems?: FundItem[]
  /** หมวดย่อยของกองทุนนี้ (ไม่มี = กองทุนไม่แบ่งหมวด) */
  subs?: FundSub[]
  /** โหมดกิจกรรม: กองทุนแบ่งเป็นกิจกรรม แต่ละกิจกรรมมีหมวดของตัวเอง */
  actMode?: boolean
  activities?: FundActivity[]
  /** “เงินกิจกรรม”: เงินกิจกรรมแยกถาวรจากกองทุน (ไม่แสดงในรายการกองทุน ไม่ผูกยอดกับกองทุน) */
  standalone?: boolean
  /** ห้ามเปิดโหมดกิจกรรมให้เองอีก (กองทุนที่ย้ายกิจกรรมออกไปเงินกิจกรรมแล้ว) */
  noActAuto?: boolean
  /** เป็นกองทุนวัตถุประสงค์ (ไม่ตั้ง = เดาจากชื่อ เช่น "กองทุน…" "สร้างอาคาร") */
  fund?: boolean }
export interface BankAccount extends SharedItem { name: string; bank: string; last4: string
  /** operating = บัญชีหมุนเวียน · restricted = บัญชีเงินวัตถุประสงค์ */
  role?: 'operating' | 'restricted' }
/** หมวดในหน้า “แยกประเภท”: งบสมมติ (สตางค์) + คำที่ใช้จัดรายจ่ายจริงเข้าหมวด */
export interface PlanCfg { id: string; name: string; plan: number; /** แท่งแดง (สตางค์) ว่าง = 30,000 บาท */ red?: number; /** แท่งเขียว (สตางค์) ว่าง = ยังไม่แสดง */ green?: number; keys: string[]; /** รายรับที่ผูกกับหมวดนี้ (c:รหัสประเภทรายรับเงินหมุนเวียน · f:รหัสกองทุน) — ใช้คิดแท่งรายรับเฉลี่ย */ inc?: string[] }
export interface Settings extends SharedItem {
  /** หมวด+งบของหน้า “แยกประเภท” (แอดมินตั้งเอง · ว่าง = ค่าเริ่มต้น) */
  catPlan?: PlanCfg[]
  /** วันเริ่มนับรายจ่ายจริง (แท่งเขียว) ของหน้า “แยกประเภท” · ว่าง = 30 ธ.ค. 2569 */
  catStart?: string
  churchName: string
  /** พิกัดคริสตจักร (จุดเริ่มต้น-สิ้นสุดของรอบเยี่ยม ใช้วัดระยะไป-กลับ) */
  /** โหมดทดสอบการเยี่ยม (แอดมินเปิด): ไม่บังคับเช็คอิน/รูป ใช้พิกัดบ้านในทะเบียนแทน */
  visitTestMode?: boolean
  /** ค่าน้ำมันโดยประมาณ (บาทต่อกิโลเมตร) ใช้คำนวณในรายงานเส้นทาง · ว่าง = 3.5 */
  fuelPerKm?: number
  /** อัตราค่าน้ำมันรายคัน (บาท/กม.) — รหัสรถ → ราคา · ไม่ตั้ง = ใช้ fuelPerKm */
  vehicleFuel?: Record<string, number>
  /** ประวัติอัตราค่าน้ำมัน: อัตราเดิมที่ใช้กับวันที่ก่อน `before` (ไม่ให้ตัวเลขย้อนหลังเคลื่อนเมื่อปรับอัตรา) */
  fuelHist?: { before: string; fuelPerKm: number; vehicleFuel?: Record<string, number> }[]
  /** เจ้าของรถ: church = รถคริสตจักร (คริสตจักรจ่ายค่าน้ำมันเอง) · personal = รถส่วนตัว (เจ้าของสำรองจ่าย → คริสตจักรจ่ายคืนตามระยะจริง) */
  vehicleOwner?: Record<string, { kind: 'church' | 'personal'; name?: string }>
  /** ลำดับรายชื่อผู้ออกเยี่ยม/ผู้เดินทางในตัวเลือก (คนที่ออกบ่อยอยู่บน) — แอดมินจัดลำดับแล้วกดบันทึก */
  visitorOrder?: string[]
  churchLat?: number
  churchLng?: number
  /** ใบเบิกที่เกินจำนวนนี้ต้องอนุมัติ 2 ขั้น (ผู้ตรวจสอบ + แอดมิน) · ต่ำกว่าอนุมัติ 1 ขั้น */
  twoStepOver: number
  /** จำนวนวันที่ยอมให้วันที่ในสเตตเมนต์ต่างจากวันที่ในระบบเมื่อแนะนำการจับคู่ */
  matchDays: number
  /** จำไว้ว่าไฟล์สเตตเมนต์ของแต่ละบัญชีใช้คอลัมน์ไหน */
  csvMaps: Record<string, CsvMap>
  /** เกณฑ์ตรวจสมาชิก: เป็นสมาชิกครบกี่ปีถึงเป็นสมาชิกสมบูรณ์ · ไม่มานมัสการเกินกี่เดือนถือว่าขาด */
  memberMinYears?: number
  memberAbsentMonths?: number
  /** กติกาจัดกลุ่มสมาชิกตามอายุ (+เพศ): ว่าง = ใช้ค่าตั้งต้นที่เดาจากชื่อกลุ่ม */
  ageRules?: AgeRule[]
  /** ย้ายกลุ่มตามอายุอัตโนมัติเมื่อถึงช่วงวัย (ว่าง/true = เปิด · false = ปิด เสนอให้กดเอง) */
  ageAuto?: boolean
  /** เปลี่ยนสถานะอัตโนมัติ: คนใหม่มา ≥ 3 เดือน → ผู้ร่วมนมัสการ · ผู้ร่วมนมัสการต่อเนื่อง > 1 ปี → สมาชิกสำรอง (ว่าง/true = เปิด) */
  statusAuto?: boolean
  /** เกณฑ์ความถี่ของการเปลี่ยนสถานะอัตโนมัติ (ว่าง = ค่าตั้งต้น) */
  statusRules?: Partial<StatusRuleCfg>
  /** ข้อความสรุปสถานการณ์การเงินถึงผู้นำงาน (แอดมินเขียน แสดงบนหน้า ภาพรวม) */
  leaderNote?: { text: string; at: number }
}
/** เกณฑ์เปลี่ยนสถานะอัตโนมัติ: คนใหม่ → ผู้ร่วมนมัสการ (new…) · ผู้ร่วมนมัสการ → สมาชิกสำรอง (work…) */
export interface StatusRuleCfg {
  newMonths: number; newVisits: number; newMonthsPresent: number; newLastDays: number
  workMonths: number; workVisits: number; workMonthsPresent: number; workLastDays: number
}
/** กติกา 1 กลุ่ม: สมาชิกที่อายุ from–to ปี (และเพศตรง ถ้ากำหนด) ควรอยู่กลุ่มนี้ · on = เปิดใช้ */
export interface AgeRule { group: string; from: number; to: number; gender?: 'ชาย' | 'หญิง'; on: boolean }
export interface CsvMap { date: number; desc: number; credit: number; debit: number; amount: number; balance: number }

export type Method = 'cash' | 'transfer'
/**
 * ชื่อเรียกเงินโอนที่ไม่ทราบวัตถุประสงค์ — ใช้คำเดียวกันทั้งระบบ (รายการ รายงาน ใบสรุป แบบฟอร์ม)
 * แก้ข้อความที่นี่ที่เดียว · ประเภท "Unkonw" ที่ตั้งเองในตั้งค่า ใช้ชื่อเดียวกันนี้
 */
export const UNKNOWN_INCOME_LABEL = 'โอน (ไม่แจ้งวัตถุประสงค์) Unkonw'
/** typeId ว่าง = โอนที่ยังไม่แยกวัตถุประสงค์ (UNKNOWN_INCOME_LABEL) — ใบถวายจริงลงเฉพาะยอดโอนรวม ไม่แยกตามประเภท */
export const UNSORTED = ''
export interface IncomeEntry extends SharedItem {
  date: string
  typeId: string
  amount: number
  method: Method
  /** true = เงินสดที่ส่งมอบโดยตรง (ไม่ได้หยอดตู้ถวาย) — ใช้เมื่อ method = cash · ว่าง = ตู้ถวาย (ข้อมูลเดิม) */
  hand?: boolean
  /** เลขอ้างอิงการโอน (ถ้าเป็นเงินโอน) */
  ref?: string
  accountId?: string
  note?: string
  /** เงินเข้าบัญชีที่ไม่มีสลิป/ไม่รู้ที่มา — นับเป็นรายรับไว้ก่อน แล้วให้ผู้บันทึกบัญชีระบุที่มาทีหลัง */
  unknown?: boolean
  /** เลขสมาชิกผู้ถวาย (ไม่ใช้ชื่อ) — ไม่แสดงในรายงาน */
  memberNo?: string
  /** ผู้ถวายจากทะเบียนสมาชิก (id) — ใช้ภายในเพื่อประเมิน/ติดตาม ไม่แสดงในรายงานและใบประกาศ */
  donorId?: string
  /** ชื่อผู้ถวาย ณ วันที่บันทึก (สำเนา) — เปลี่ยนชื่อในทะเบียนทีหลังไม่ย้อนมาเปลี่ยนรายการเก่า */
  donorName?: string
  /** รูปสลิปโอน (ในโฟลเดอร์ attachments ของ repo ข้อมูล) */
  slip?: { path: string; name: string }
  /** รูปสลิปที่ปิดชื่อผู้โอนและคิวอาร์แล้ว (สร้างให้ตอนบันทึก) — ไว้แชร์ได้ ต้นฉบับ slip เก็บไว้ภายใน */
  slipMasked?: { path: string; name: string }
  /** กรอบที่ใช้ปิดชื่อ/คิวอาร์/ตัดขอบ (พิกเซลของรูปต้นฉบับ) — เปิดปรับแก้ภายหลังได้ */
  maskBoxes?: { crop: { x: number; y: number; w: number; h: number }; name: { x: number; y: number; w: number; h: number } | null; qr: { x: number; y: number; w: number; h: number } | null }
  /** หมวดย่อยของกองทุน (ว่าง = ส่วนกลาง ยังไม่ระบุหมวด) */
  subId?: string
  /** บันทึกจากหน้ากองทุน: เป็นของโซนกองทุนล้วน ไม่ผ่านบัญชีหมุนเวียน → ไม่ขึ้นในใบ/สรุป/แฟ้มรายสัปดาห์ของบัญชีหมุนเวียน */
  fz?: boolean
  /** รูปหลักฐานหลายรูป (บิล/สลิป/รูปงาน) แนบในใบบันทึกการถวาย */
  photos?: { path: string; name: string }[]
  /** มาจากรอบนับวันอาทิตย์: แก้ที่หน้ารอบนับเท่านั้น */
  roundId?: string
  /** บันทึกจากช่องไหนในหน้าแรก: manual = บันทึกด้วยมือ · slip = สลิป */
  source?: 'manual' | 'slip'
  /** เวลาที่โอนตามสลิป (HH:mm) */
  time?: string
  /** เงินสด: จำนวนซอง · เงินโอน: จำนวนครั้งที่โอน (ไม่ใส่ = 1) */
  count?: number
}

export type RoundStatus = 'counting' | 'verified'
export interface Round extends SharedItem {
  date: string
  /** ยอดเงินสดที่นับได้แยกตามประเภทถวาย (typeId → สตางค์) */
  lines: Record<string, number>
  /** จำนวนซองในตู้ถวายแต่ละประเภท (typeId → จำนวนซอง) */
  envelopes?: Record<string, number>
  /** จำนวนธนบัตร/เหรียญแต่ละชนิด (มูลค่าบาท → จำนวน) — ไม่บังคับ ใช้ตรวจยอดเพิ่มเติม */
  denoms: Record<string, number>
  status: RoundStatus
  counter: { id: string; name: string }
  verifier?: { id: string; name: string; at: number }
  deposit?: { date: string; amount: number; accountId: string; slip?: string }
  note?: string
  /** สร้าง/อัปเดตจากไฟล์ใบบันทึกการถวายนี้ */
  sheetFileId?: string
}

/** incomeTypeIds = ประเภทรายรับที่เป็นเงินของงบนี้ (เช่น งบอาหาร ← กองทุนเพื่ออาหาร) ใช้แสดงแท่งรายรับสีเขียว */
export interface BudgetLine extends SharedItem { year: number; name: string; base: number; order: number; reserve?: boolean; incomeTypeIds?: string[]
  /** ยอดตั้งต้นที่แก้ได้อิสระ: เงินที่มีอยู่แล้ว (แท่งเขียว) และที่ใช้ไปแล้วก่อนเริ่มใช้ระบบ (แท่งแดง) */
  openingIn?: number; openingOut?: number
  /** กองทุน: เก็บแยกจากงบรายปี (ไฟล์ funds.json, year = 0) สะสมข้ามปี · base = เป้าหมาย · ownTypeId = ประเภทถวายที่สร้างให้ชื่อเดียวกับกองทุน */
  kind?: 'budget' | 'fund'; ownTypeId?: string }
/** บันทึกตรงในงบ: in = เงินเข้างบ (แท่งเขียว) · out = ใช้จ่าย (แท่งแดง) โดยไม่ผ่านใบเบิก */
export interface BudgetEntry extends SharedItem { year: number; lineId: string; kind: 'in' | 'out'; amount: number; date: string; note: string }
export type AdjKind = 'adjust' | 'emergency' | 'transfer'
export interface BudgetAdj extends SharedItem {
  year: number
  lineId: string
  /** บวก = เพิ่มงบ · ลบ = ลดงบ */
  delta: number
  kind: AdjKind
  reason: string
  date: string
  /** การโอนงบระหว่างหมวดมี 2 รายการที่ group เดียวกัน */
  group?: string
}

export type VoucherStatus = 'submitted' | 'approved' | 'paid' | 'rejected' | 'void'
export interface Attachment { path: string; name: string; kind: 'receipt' | 'quote' | 'other'; at: number; by: string }
export interface Approval { id: string; name: string; role: Role2; at: number; note?: string }
type Role2 = 'admin' | 'auditor' | 'bookkeeper' | 'viewer'
/** 1 ใบเบิกมีได้หลายรายการ (ตามใบเบิก-จ่ายเงินสดจริง) แต่ละรายการลงหมวดงบของตัวเอง */
/** cash = เงินสด · transfer = โอนจากบัญชีคริสตจักร (ไปจับคู่กับสเตตเมนต์) · advance = สำรองจ่ายโดยบุคคลแล้วเบิกคืน */
export type PayMethod = 'cash' | 'transfer' | 'advance'
export interface VoucherItem { desc: string; amount: number; lineId: string; method: PayMethod; ref?: string; /** รายการในหมวดรายจ่าย (ExpenseCat.id) */ catId?: string }
export interface Voucher extends SharedItem {
  no: string
  date: string
  requester: { id: string; name: string }
  /** ผู้รับเงิน/ร้านค้า (ถ้าทั้งใบจ่ายให้คนเดียว) */
  payee: string
  /** สรุปเรื่อง (ไม่บังคับ) */
  purpose: string
  /** รวมทุกรายการ (สตางค์) */
  amount: number
  /** ใบเก่า (รายการเดียว) ใช้ฟิลด์นี้ · ใบใหม่ใช้ items */
  lineId: string
  items?: VoucherItem[]
  status: VoucherStatus
  approvals: Approval[]
  rejected?: { name: string; reason: string; at: number }
  paid?: { date: string; method?: 'cash' | 'transfer' | 'cheque'; ref?: string; accountId?: string; by: string }
  attachments: Attachment[]
  /** ผู้ตรวจสอบยืนยันว่าใบเสร็จครบถ้วนถูกต้อง */
  receiptOk?: { name: string; at: number }
}

export interface StatementBatch extends SharedItem { accountId: string; filename: string; from: string; to: string; count: number; added: number; path?: string }
/** week = จับคู่หลายรายการธนาคารกับยอดโอนรวมของใบถวายวันอาทิตย์นั้น (refId = วันอาทิตย์) · voucher refId = id หรือ id#ลำดับรายการ */
export type MatchKind = 'deposit' | 'income' | 'voucher' | 'week' | 'other'
export interface StatementLine extends SharedItem {
  batchId: string
  accountId: string
  date: string
  desc: string
  credit: number
  debit: number
  balance?: number
  match?: { kind: MatchKind; refId: string; note?: string; by: string; at: number }
}

/** ไฟล์ใบบันทึกการถวายที่ถ่ายรูป/แนบมา (ให้ระบบอ่านภายหลัง) */
export interface SheetRowRead { label: string; typeId: string; envelopes?: number; amount: number }
export interface SheetFile extends SharedItem {
  date: string
  /** path ว่าง = โหมดทดลอง (ยังไม่เชื่อมออนไลน์ ไม่ได้เก็บรูป) */
  file: { path: string; name: string }
  note?: string
  /** ค่าที่ระบบอ่านจากใบ (ผู้ใช้ตรวจ/แก้แล้ว) — เงินสดเท่านั้น (สตางค์) */
  read?: { rows: SheetRowRead[]; writtenCash?: number }
}

/** หมวดรายจ่าย: kind group = หมวดหลัก (เช่น 3. ค่าสาธารณูปโภค) · item = รายการในหมวด (เช่น 3.1 ค่าไฟฟ้า) */
export interface ExpenseCat extends SharedItem {
  kind: 'group' | 'item'
  /** id ของหมวดหลัก (ของ group คือตัวเอง) */
  group: string
  code: string
  name: string
  order: number
  active: boolean
}

/** รายจ่ายนอกใบเบิก 3 ช่องทาง: manual = บันทึกด้วยมือ (จ่ายแล้ว) · bill = วางบิล (ค้างจ่ายจนกว่าจะจ่าย) · advance = สำรองจ่าย (ผู้สำรองจ่ายรอรับเงินคืน) */
/** รายชื่อผู้วางบิล/ผู้สำรองจ่าย ที่เรียกใช้ซ้ำได้ (เพิ่ม/แก้/ลบได้) */
export interface Person extends SharedItem { name: string }

export interface ExpenseEntry extends SharedItem {
  /** ระบบคำนวณให้อัตโนมัติ (ค่าน้ำมันรถส่วนตัว) — แก้/ลบที่รายการนี้ไม่ได้ ต้องแก้ที่รายการเดินทางต้นทาง */
  derived?: 'fuel'
  /** รายการบันทึกมือที่ระบุผู้วางบิล/สำรองจ่าย: วันที่จ่ายคืนผู้นั้นแล้ว (กด “จ่ายแล้ว” ในหน้าต้องเบิก) */
  reimbursed?: string
  /** ผู้สำรองจ่ายให้ก่อน (ยังไม่ได้เบิก) — ต้องคืนเงินคนนี้เมื่อเบิก · advOn = วันที่บันทึก */
  advBy?: string; advOn?: string
  /** รูปหลักฐานการสำรองจ่าย (สลิป/ใบเสร็จ) */
  advFiles?: { path: string; name: string }[]
  /** หมวดย่อยของกองทุน (เฉพาะรายจ่ายที่จ่ายจากกองทุน) */
  subId?: string
  /** ผู้วางบิล / ผู้สำรองจ่าย (ชื่อจากรายชื่อที่ตั้งไว้) — แสดงเป็นคอลัมน์หลังหมายเหตุในใบเบิก-จ่าย */
  biller?: string
  channel: 'manual' | 'bill' | 'advance'
  /** manual: วันที่จ่าย · bill: วันที่ในบิล · advance: วันที่สำรองจ่าย */
  date: string
  amount: number
  desc: string
  catId?: string
  /** จ่ายจากกองทุน (id ประเภทถวายที่เป็นกองทุน) — ไม่ใส่ = จ่ายจากเงินหมุนเวียนตามปกติ */
  fundId?: string
  /** bill: ผู้ออกบิล/ร้าน · advance: ผู้สำรองจ่าย · manual: ผู้รับเงิน */
  who?: string
  /** bill: วันครบกำหนด */
  due?: string
  /** จ่ายแล้ว (manual = จ่ายแล้วเสมอ) · bill/advance: open = ค้างจ่าย/รอคืนเงิน */
  status: 'open' | 'paid'
  paidDate?: string
  method?: 'cash' | 'transfer'
  ref?: string
  note?: string
  /** รูปบิล/ใบเสร็จ (path ว่าง = โหมดทดลอง ไม่ได้เก็บรูป) */
  file?: { path: string; name: string }
  /** รูปบิล/สลิปทั้งหมด (แนบได้หลายไฟล์) — file = ไฟล์แรกของรายการนี้ */
  files?: { path: string; name: string }[]
  /** หมายเหตุที่พิมพ์ในแถวใบเบิก-จ่ายเงินสด (พิมพ์อะไรก็ได้ เช่น ชื่อผู้สำรองจ่าย) — เดิมคือ "ผู้เบิกเงิน" */
  requester?: string
}

// ---------- สมุดบัญชี (ขั้น "ปรับ") ----------
export type PbKind = 'deposit' | 'withdraw' | 'in' | 'out' | 'other'
/** 1 บรรทัดในสมุดบัญชีที่อ่านจากรูป (จำนวนเงินเป็นสตางค์ บวกเสมอ — ฝาก/ถอนดูที่ kind) */
export interface PassbookLine extends SharedItem {
  date: string
  kind: PbKind
  amount: number
  /** ยอดคงเหลือหลังรายการนี้ ตามที่พิมพ์ในสมุด */
  balance?: number
  desc?: string
  /** ย้ายไปนับในสัปดาห์ (วันอาทิตย์) อื่น เช่น ธนาคารลงวันที่ฝากเป็นวันจันทร์ */
  week?: string
  /** ทิศทางเงิน (เข้า/ออก) — ใช้กับ kind 'other' เช่น ดอกเบี้ย (เข้า) ค่าธรรมเนียม/ภาษี (ออก) */
  dir?: 'in' | 'out'
  /** ผูกกับรายการในแอปแล้ว (income = ลงเป็นรายรับจากสมุด) หรือพักไว้ */
  link?: { kind: 'income' | 'park' | 'move' | 'loan'; id?: string }
  /** บรรทัดนี้อยู่ในสมุดบัญชีเล่มไหน */
  accountId?: string
}
/** รูปหน้าสมุดบัญชีที่สแกนในหน้า ปรับ (เก็บใน attachments/passbook/) */
export interface PassbookScan extends SharedItem {
  /** วันอาทิตย์ของสัปดาห์ที่สแกน */
  week: string
  path: string
  name: string
  by?: string
}
/** เงินกองทุนของสัปดาห์หนึ่งที่นำฝากเข้าบัญชีกองทุนแล้ว (id = `สัปดาห์:กองทุน`) · amount = ยอดที่ฝาก ณ ตอนกดยืนยัน */
export interface FundDeposit extends SharedItem {
  /** วันอาทิตย์ของสัปดาห์ */
  week: string
  fundId: string
  amount: number
  /** วันที่นำฝากจริง */
  on: string
}
/** เงินสดหมุนเวียนของสัปดาห์ที่นำฝากเข้าบัญชีแล้ว (id = `สัปดาห์:own`) — บันทึกประวัติเท่านั้น ไม่มีผลต่อยอดบัญชี */
export interface CashDeposit extends SharedItem { week: string; amount: number; on: string }
/** ปิดยอดสัปดาห์ (id = วันอาทิตย์ของสัปดาห์) หลังตรวจกับสมุดบัญชีแล้ว */
export interface WeekClose extends SharedItem {
  sunday: string
  bankBalance?: number
  note?: string
}

/** ย้ายเงินเข้ากองทุนวัตถุประสงค์ (เช่น ถอนเงินสดจากบัญชีหมุนเวียนแล้วฝากเข้าบัญชีวัตถุประสงค์) — ไม่ใช่รายรับ/รายจ่าย */
export interface FundMove extends SharedItem {
  date: string
  amount: number
  /** แบ่งเข้ากองทุนละเท่าไร (id ประเภทถวาย → สตางค์) */
  alloc: Record<string, number>
  fromLineId?: string
  toLineId?: string
  note?: string
}
/** ยอดยกมา ณ วันตัดยอด (id = 'opening') */
export interface Opening extends SharedItem {
  date: string
  /** ยอดเงินในแต่ละบัญชีธนาคาร (id บัญชี → สตางค์) */
  accounts: Record<string, number>
  cash: number
  /** เงินวัตถุประสงค์ที่ยังอยู่ในบัญชีหมุนเวียน ณ ตั้งต้น (id ประเภทถวาย → สตางค์) */
  unmoved: Record<string, number>
  /** ยอดตั้งต้นของแต่ละกองทุน (id ประเภทถวายที่เป็นกองทุน → สตางค์) */
  funds?: Record<string, number>
  /** เงินของคริสตจักรที่ไม่เกี่ยวกับกองทุน (สตางค์) */
  own?: number
}

/** เงินยืม (หนี้): ยืมจากบุคคลภายนอก หรือยืมระหว่างกองทุน — ไม่ใช่รายรับ และการคืนไม่ใช่รายจ่าย */
export interface LoanRepayment { id: string; date: string; amount: number; note?: string; /** จ่ายออกจากเงินหมุนเวียน (รายจ่ายหมวดใช้คืน) — กองทุนผู้ยืมไม่ถูกหักซ้ำ */ viaOwn?: boolean }
export interface Loan extends SharedItem {
  /** ผู้ให้ยืม: own = เงินหมุนเวียนของคริสตจักร · person = บุคคลภายนอก (ใส่ชื่อ) · fund = กองทุนในคริสตจักร (id ประเภทถวายที่เป็นกองทุน) */
  lender: { kind: 'person' | 'fund' | 'own'; name?: string; fundId?: string }
  /** ใช้ทำอะไร เช่น ทำสุสาน สร้างห้องพัก */
  purpose: string
  /** ผู้ยืม = เงินนี้ไปอยู่ที่ไหน: 'own' = เงินหมุนเวียนของคริสตจักร · id ประเภทถวาย (เช่น กองทุนสุสาน) · ไม่ใส่ = ไม่ระบุ */
  borrower?: string
  /** รหัสชุดรายการที่สร้างพร้อมกัน (จ่ายสวัสดิการผ่านเงินยืม: เงินยืม + การคืน + รายจ่าย) — ไว้ยกเลิกทั้งชุด */
  group?: string
  date: string
  /** เงินต้น (สตางค์) */
  principal: number
  repayments: LoanRepayment[]
  note?: string
}

/** ทะเบียนสมาชิกคริสตจักร (ไม่ใช่ผู้ใช้แอป) · ไฟล์เดียว ข้ามปี */
export type Gender = 'ชาย' | 'หญิง'
export type MemberOverride = 'incomplete' | 'resigned' | 'deceased' | 'removed'
export interface ChurchMember extends SharedItem {
  name: string
  nick?: string
  code?: string
  tel?: string
  /** LINE ID และ Facebook (ชื่อเพจ/โปรไฟล์ หรือลิงก์) — สมาชิกกรอกเองผ่านแบบฟอร์ม ไม่บังคับ */
  lineId?: string
  facebook?: string
  /** อาชีพ/ความสามารถ และงานรับใช้ที่เต็มใจช่วยคริสตจักร + วันที่สะดวก — สมาชิกกรอกเองผ่านแบบฟอร์ม */
  /** นำเข้าข้อมูลจากแบบฟอร์มที่สมาชิกกรอกเองครั้งล่าสุดเมื่อ (ms) · ใช้ตามว่าใครอัปเดตข้อมูลแล้ว */
  formAt?: number
  skills?: string
  serve?: string[]
  serveDays?: string[]
  group?: string
  note?: string
  /** ชื่อเดิมก่อนแอปจัดวงเล็บออกจากชื่อ (ไว้กู้คืน) */
  nameOrig?: string
  /** สถานะตามทะเบียน เช่น สมาชิกสมบูรณ์ · เสียชีวิต · สิ้นสภาพ */
  status?: string
  /** วันที่เข้าเป็นสมาชิก (คริสตจักรรับเป็นสมาชิก) YYYY-MM-DD */
  since?: string
  /** วันที่มาร่วมนมัสการครั้งแรก (โดยประมาณ) YYYY-MM-DD — คนละอย่างกับวันที่รับเป็นสมาชิก */
  firstWorship?: string
  /** ล็อกกลุ่ม: ระบบไม่เสนอเปลี่ยนกลุ่มตามอายุให้คนนี้ */
  groupLock?: boolean
  /** ระบบย้ายกลุ่มตามอายุอัตโนมัติครั้งล่าสุด: จากกลุ่มไหน เมื่อไร (ไว้แสดงผลและคืนกลุ่มเดิม) */
  groupMoved?: { from: string; at: number }
  /** วันที่เปลี่ยนมาเป็นสถานะปัจจุบัน (YYYY-MM-DD) — ไว้นับระยะเวลาของสถานะ เช่น ผู้ร่วมนมัสการต่อเนื่องเกิน 1 ปี */
  statusAt?: string
  /** ระบบเปลี่ยนสถานะอัตโนมัติครั้งล่าสุด: จากสถานะไหน เมื่อไร เพราะอะไร */
  statusMoved?: { from: string; at: number; why: string }
  /** กำหนดสถานะเอง (ล็อก): ระบบอัตโนมัติไม่เปลี่ยนสถานะให้ · why = เหตุผล เช่น ศิษยาภิบาล · skipAudit = ไม่ตรวจการนมัสการ (เช่น ไม่ถูกลงชื่อ) */
  statusLock?: { why?: string; skipAudit?: boolean }
  /** วันเกิด YYYY-MM-DD (ค.ศ.) */
  birth?: string
  /** เพศ: ชาย / หญิง (ว่าง = ไม่ระบุ) */
  gender?: Gender
  /** เพศนี้มาจากการเดาของแอป (ยังไม่มีใครยืนยัน) · ค่า = ความมั่นใจ · ลบออกเมื่อผู้ใช้ยืนยัน/แก้เอง */
  genderGuess?: 'high' | 'mid' | 'low'
  /** สมัครสมาชิกแล้ว (คอลัมน์ “สมัคร” ในทะเบียนเดิม) */
  applied?: boolean
  /** ชื่อไฟล์รูปในทะเบียนเดิม (ยังไม่ได้อัปโหลดรูปเข้าแอป) */
  photo?: string
  /** ที่อยู่รูปที่อัปโหลดแล้ว (ใน repo ข้อมูล) */
  photoPath?: string
  /** ที่อยู่ปัจจุบัน (สมาชิกกรอกเองในแบบฟอร์ม) */
  address?: string
  /** พิกัดบ้าน (ละติจูด/ลองจิจูด · องศาทศนิยม) — แอดมิน/ผู้บันทึกทะเบียนเป็นคนบันทึก แสดงบนแผนที่ของงานอภิบาล */
  lat?: number
  lng?: number
  /** พิกัดที่ทำงาน (เข้าอัตโนมัติเมื่อ “เช็คอินที่ทำงาน” จากตารางเยี่ยม · ใช้คนละตัวกับพิกัดบ้าน) */
  /** จุดนัดพบ/สถานที่ที่เคยพบสมาชิกนอกบ้าน (เข้าอัตโนมัติเมื่อ “เช็คอินที่สถานที่”) */
  placeLat?: number
  placeLng?: number
  placeName?: string
  workLat?: number
  workLng?: number
  /** ผู้ดูแลกำหนดผลตรวจเอง (ว่าง = ตามการคำนวณ) */
  override?: MemberOverride
}
/** บันทึกลงชื่อนมัสการ 1 วัน (id = วันที่) · ไฟล์รายปี */
export interface Attendance extends SharedItem { date: string; ids: string[] }

/** ลงชื่อนมัสการ 1 คน × 1 วัน (id = วัน_รหัสสมาชิก → คนเดียวกันวันเดียวกันซ้ำไม่ได้ และหลายเครื่องไม่ทับกัน) · ไฟล์รายปี */
export interface CheckIn extends SharedItem {
  date: string
  /** รหัสภายในของสมาชิก */
  mid: string
  /** เวลาที่ลงชื่อ HH:MM */
  tm?: string
  /** ชื่อผู้บันทึก (จากรายชื่อผู้บันทึกที่แอดมินตั้งไว้) */
  rec?: string
  /** ชื่อผู้ที่ยกเลิกรายการนี้ (ใช้ตอน deleted) */
  delBy?: string
}
/** ผู้บันทึกลงชื่อ (ผู้ช่วยงาน) — แอดมินเพิ่ม/แก้/ลบได้ ไม่ต้องมีบัญชีในแอป */
export interface Recorder extends SharedItem { name: string }

// ---------- ปฏิทินงาน (ห้องทำงาน) ----------
/** กิจกรรมในปฏิทินงาน · tab = เลขแท็บของห้องทำงาน (1–12) ที่เป็นเจ้าของ · 0 = ทั่วไป */
export interface CalEvent extends SharedItem { date: string; title: string; tab: number; time?: string; note?: string; /** ผู้บันทึก (id/ชื่อ) — แก้ไข/ลบได้เฉพาะผู้บันทึกและแอดมิน */ recId?: string; rec?: string
  /** เวลาสิ้นสุด (HH:MM) — time คือเวลาเริ่ม · ไม่มี time = ตลอดวัน */
  end?: string
  /** ทำซ้ำ (เริ่มนับจาก date) */
  repeat?: Repeat
  /** วันที่อื่นที่เกิดกิจกรรมเดียวกัน (เลือกเองหลายวัน เช่น 23, 24, 25, 26) นอกจาก date */
  extra?: string[]
  /** วันที่ที่ยกเว้นออกจากชุดที่ทำซ้ำ (ลบเฉพาะวันนั้น) */
  exdates?: string[]
  /** แผนงานประจำปี: แสดงในใบแผนงาน · ผู้รับผิดชอบ (ข้อความ) · งบประมาณต่อครั้ง (สตางค์) · ทำเสร็จแล้ว (ขีดฆ่าวันที่) */
  plan?: boolean; lead?: string; budget?: number; done?: boolean }

/** คลังเอกสารงานเลขา: เก็บไฟล์สำเร็จรูป (PDF/รูป/เอกสาร) ที่เลขาทำมาแล้ว แยกตามหมวด · เปิดดู ดาวน์โหลด แชร์ได้ — ไม่ร่างเอกสารในแอป */
export type DocAccess = 'ทั่วไป' | 'ภายใน' | 'ลับ'
export interface DocFinal { v: number; at: number; by: string; no: string; date: string; title: string; body: string }
export interface DocFile { path: string; name: string; type: string; size: number }
export interface DocItem extends SharedItem {
  title: string; category: string; no: string; date: string; access: DocAccess
  /** ไฟล์สำเร็จรูป */ file?: DocFile
  /** หมายเหตุ/คำค้น (ไม่บังคับ) */ note?: string
  /** (เวอร์ชันเก่า) ประเภท · ร่าง · เอกสารที่ออกในแอป — คงไว้ให้ค้นหาได้ ไม่แสดงให้แก้แล้ว */ kind?: string; draft?: string; finals?: DocFinal[]
}
/** แชทห้องงาน ↔ แอดมิน: n = เลขห้องงาน · fromAdmin = แอดมินเป็นผู้เขียน (ไม่ใช่คนในห้อง) · byId/by = ผู้เขียน */
export interface ChatMsg extends SharedItem { n: number; text: string; at: number; fromAdmin: boolean; byId: string; by: string }
/** หมวดเอกสาร (รายชื่อที่แก้ไข/ลบได้) */
/** prefix = ตัวย่อเลขที่ของหมวด เช่น ปศอ → เลขที่ ปศอ.001, ปศอ.002 … (นับต่อเรื่อย ๆ ตามตัวย่อ) */
export interface DocCategory extends SharedItem { name: string; prefix?: string }

/** ตั้งค่าใบแผนงานประจำปี (รายการเดียว id = plan-settings): คำขวัญประจำปี */
export interface PlanSettings extends SharedItem { motto: string }
/** ทำซ้ำแบบ Google: ทุก every วัน/สัปดาห์/เดือน/ปี · สัปดาห์เลือกวันได้หลายวัน (0=อาทิตย์) · เดือนเลือก วันที่เดิม / วันที่ n ของเดือน (เช่น พฤหัสที่ 3) / วันสุดท้าย · สิ้นสุดด้วยวันที่หรือจำนวนครั้ง */
export interface Repeat { freq: 'day' | 'week' | 'month' | 'year'; every: number; days?: number[]; by?: 'date' | 'nth' | 'last'; until?: string; count?: number }

// ---------- บันทึกโน้ต (ห้องทำงาน) ----------
/** เสียงที่อัดไว้ในโน้ต (ไฟล์อยู่ใน repo ข้อมูลที่ path นี้) */
export interface NoteClip { path: string; type: string; secs: number }
export interface Note extends SharedItem { title: string; body: string; clips?: NoteClip[]; date: string; recId?: string; rec?: string }

// ---------- ผู้รับผิดชอบแต่ละงาน (ห้องทำงาน) ----------
/** รายชื่อผู้รับผิดชอบของงานหนึ่ง เรียงตามลำดับที่แอดมินจัด (เช่น เลขา · รองเลขา · ครูศาสนกิจ) */
export interface TeamMember { role: string; name: string }
export interface WorkTeam extends SharedItem { n: number; people: TeamMember[] }
/** วาระ 2 ปีของแต่ละงาน (ห้องทำงาน): วันเริ่ม/สิ้นสุด (ISO) — แอดมินตั้ง */
export interface WorkTerm extends SharedItem { n: number; start: string; end: string; /** ความยาววาระ (ปี) */ years?: number }

// ---------- ตารางเยี่ยม (งานอภิบาล) ----------
/** แผนเยี่ยมของ 1 วัน (id = plan-วันที่): รายชื่อสมาชิกที่จะไปเยี่ยม เรียงตามเส้นทาง/ลำดับที่จะไปก่อน-หลัง · แอดมิน ผู้ดูแล ผู้ช่วย แก้ร่วมกันได้ */
export interface VisitPlan extends SharedItem { date: string; /** บรรทัดกิจกรรมที่ระบบเติมจากปักหมุดด่วน (“ภาค|ข้อความ”) — ลบจุดปักแล้วเอาบรรทัดออกให้ */ pinLines?: string[]; items: { id: string; name: string; /** กลุ่มที่ (1, 2, …) */ g?: number; /** ภาคของวัน: เช้า/บ่าย/ค่ำ (ตารางเยี่ยมรายสัปดาห์) */ slot?: 'เช้า' | 'บ่าย' | 'ค่ำ' | 'day' }[]; /** ข้อความเพิ่มเติมรายภาค (เช่น เตรียมสถานที่งาน) ที่ไม่ใช่การเยี่ยมสมาชิก */ slotNotes?: Partial<Record<'เช้า' | 'บ่าย' | 'ค่ำ', string>>; /** (เลิกใช้) ข้อความคอลัมน์คงที่ของสัปดาห์ */ fixedText?: string; /** ข้อความช่วงเช้า/กิจกรรมประจำของวันนั้น (คอลัมน์ 2 ของตารางเยี่ยม) */ dayText?: string; /** สถานที่/โครงการที่ไปเยี่ยมในแต่ละภาค (ไม่ผูกกับรายชื่อ เช่น โครงการโคโค่) */ places?: Partial<Record<'เช้า' | 'บ่าย' | 'ค่ำ' | 'day', string[]>>; /** ข้อพระคัมภีร์ท้ายตาราง (เก็บในเอกสาร id = weekmeta-วันที่วันจันทร์) */ verse?: string; /** จำนวนกลุ่ม */ groups?: number; /** รายชื่อที่ลบออกจากรายการเยี่ยมพร้อมสาเหตุ (เก็บเป็นข้อมูล) */ dropped?: { id: string; name: string; g: number; reason: string; at: number }[]; /** ข้อมูลเตรียมเยี่ยมที่ส่งไปหน้า “บันทึกการเยี่ยม” แล้ว (at = เวลาที่ส่ง) */ prep?: { at: number; items: { id: string; name: string; g: number }[] }; /** 2 = แบบกำหนดจุดเยี่ยมด้วยปุ่ม ＋ (ไม่มี = แผนแบบกลุ่มเดิม ถือว่ายังไม่กำหนดจุด) */ v?: number; /** ชื่อสถานที่/โซนของแต่ละกลุ่ม (คีย์ = เลขกลุ่ม) */ names?: Record<string, string> }
/** รายชื่อผู้ออกเยี่ยมที่เพิ่มเอง (hide = ซ่อนชื่อที่มาจากทีมงานอภิบาล) */
export interface VisitorName extends SharedItem { name: string; hide?: boolean }
/** บันทึกการเยี่ยม 1 ครั้ง: วันที่ · สมาชิกที่เยี่ยม · เหตุผล/หมายเหตุ · ผู้เยี่ยม (ลงชื่อ) */
export interface Visit extends SharedItem { date: string; /** ยานพาหนะที่ใช้ออกเยี่ยม (แท็บทดลอง) — รหัสใน lib/vehicles */ vehicle?: string; /** ชื่อสถานที่ที่ไปเยี่ยมจุดนั้น (เช่น The Pine Plus) — แต่ละจุดกรอกใหม่ได้ */ place?: string; /** จุดเยี่ยมที่ (จากตะกร้าเตรียมเยี่ยม) */ stop?: number; /** ไปแล้วไม่พบ/ไม่อยู่บ้าน (บันทึกหมายเหตุได้ ไม่ต้องมีรูป) */ absent?: boolean; memberId: string; memberName: string; reason: string; detail?: string; visitor: string; /** รูปการเยี่ยม 1–2 รูป (ที่อยู่ในที่เก็บข้อมูล) */ photos?: string[]; /** เช็คอินตำแหน่งที่บ้านตอนเยี่ยม (บังคับกับการเยี่ยมใหม่) · acc = ความคลาดเคลื่อน (เมตร) */ checkin?: { lat: number; lng: number; acc?: number; at: number; /** work = เช็คอินที่ทำงาน (ไม่ใช้เป็นพิกัดบ้าน) */ kind?: 'home' | 'work' | 'place'; /** จำลองจากพิกัดบ้านในทะเบียน (โหมดทดสอบ) ไม่ใช่การเช็คอินจริง */ sim?: boolean; /** แอดมินกรอก/แก้ให้ภายหลัง */ manual?: boolean }; /** หลักฐานรูป: เวลา+พิกัดตอนถ่ายของแต่ละรูป (กล้องในแอปเท่านั้น ไม่มีการเลือกรูปจากคลังภาพ) */ photoProof?: { path: string; at: number; lat: number; lng: number; acc?: number; src: 'live' | 'camera-file' }[] }

// ---------- งานโรงครัว › ตารางถวายอาหาร ----------
/** ผู้ถวายอาหารของวันอาทิตย์หนึ่ง: date = วันอาทิตย์ (ISO) · id = food-{date} (วันละหนึ่งรายการ) */
export interface FoodSlot extends SharedItem { date: string; donor: string; /** ผู้ถวายที่เลือกจากรายชื่อ (ใช้รวมในแดชบอร์ดผู้ถวาย) */ donorId?: string; occasion: string; /** จำนวนเงินที่ถวาย (สตางค์) */ amount?: number; /** สถานะ: จอง / จ่ายแล้ว */ status?: 'booked' | 'paid'; /** วิธีถวาย: transfer = โอนเข้าบัญชีคริสตจักร (นับเป็นรายรับเงินหมุนเวียนเมื่อ “จ่ายแล้ว”) · cash/ไม่มี = เงินสดให้แม่ครัวหรือรายการเดิม (รายงานอย่างเดียว ไม่เข้าบัญชี) */ way?: 'cash' | 'transfer'; /** หมายเหตุเพิ่มเติม */ note?: string; /** ที่อยู่รูปสลิปที่แนบ (รุ่นเก่า 1 รูป — ใช้ slips แทน; slip = รูปแรก) */ slip?: string; /** รูปสลิปทั้งหมด (แนบได้หลายรูป) */ slips?: string[] }

/** บัญชีธนาคารรับถวายอาหาร (แสดงท้ายตารางถวายอาหาร) — รายการเดียว id = food-pay */
export interface FoodPay extends SharedItem { bank: string; accName: string; accNo: string; note: string }

// ---------- ข่าวจากแอดมินถึงแต่ละงาน (กระดิ่ง) ----------
/** ข่าวที่แอดมินส่งถึงงาน: works = เลขงานที่รับ (0 = ทุกงาน) · at = เวลาที่ส่ง */
export interface Announcement extends SharedItem { text: string; works: number[]; at: number; /** เด้งเป็นหน้าต่างทุกครั้งที่เปิดแอป (ถึงทุกงาน) จนกว่าจะลบข่าว */ popup?: boolean }

// ---------- ศูนย์จัดการประชุม (งานเลขา) ----------
export type MtKind = 'กรรมการ' | 'ผู้มีสิทธิ์ลงคะแนน' | 'ผู้เข้าร่วมอื่น'
export type MtRsvp = 'ตอบรับ' | 'ลา' | 'ยังไม่ตอบ'
export type MtAttend = 'มา' | 'ลา' | 'ไม่มา'
export interface MtPerson { id: string; name: string; kind: MtKind; /** ตำแหน่ง (กรรมการ) หรือหมายเหตุ/บทบาท (ผู้สังเกตการณ์) */ role?: string; /** หมายเหตุของกรรมการ (เช่น ลาป่วย มาสาย) */ note?: string; /** ตอบรับ/ลา หลังแจ้งประชุม */ rsvp?: MtRsvp; /** มาจริงในวันประชุม */ att?: MtAttend }
export type MtResult = 'เห็นชอบ' | 'ไม่เห็นชอบ' | 'เลื่อนพิจารณา' | 'มีเงื่อนไข'
export interface MtMinute { summary?: string; proposal?: string; result?: MtResult; condition?: string; yes?: number; no?: number; abstain?: number; assignee?: string; due?: string; /** ผู้รับผิดชอบทำเสร็จแล้ว */ done?: boolean }
export type MtGroup = 'แจ้งเพื่อทราบ' | 'รับรองรายงาน' | 'ติดตามงาน' | 'เรื่องเสนอพิจารณา'
export type MtPurpose = 'ทราบ' | 'หารือ' | 'ขอมติ'
export interface MtAgenda { id: string; title: string; /** หัวข้อย่อยที่ดึงจากหนังสือแจ้ง: เลขในหนังสือ (เช่น 5.1) + ชื่อตอนดึงล่าสุด — ใช้อัปเดตชื่อตามหนังสือเมื่อยังไม่ถูกแก้เอง */ src?: string; srcTitle?: string; /** ติ๊กว่าวาระนี้บันทึกเสร็จแล้ว (แถบเปลี่ยนเป็นสีเขียว พับเนื้อหา แล้วไปวาระต่อไป) */ done?: boolean; /** หัวข้อย่อยของวาระ (เช่น 5.1) = id ของวาระแม่ */ parentId?: string; group: MtGroup; purpose: MtPurpose; docs?: string; /** ยกมาจากการประชุมครั้งก่อน */ carried?: boolean; minute?: MtMinute }
export interface MtDraft { at: number; by: string; note: string; /** สำเนารายงาน ณ ตอนบันทึกฉบับ */ text: string }
export type MtApproval = 'รับรองโดยไม่แก้ไข' | 'รับรองโดยมีการแก้ไข' | 'ยังไม่รับรอง'
/** ข้อมูลการประชุม 1 ครั้ง — ใช้ร่วมทุกขั้นตั้งแต่สร้างจนเก็บเอกสาร */
/** รายชื่อคณะธรรมกิจประจำ (ตำแหน่ง + ชื่อ) — ใช้เป็นรายชื่อตั้งต้นของทุกการประชุม แก้ไขเพิ่มลดได้ */
export interface CommitteeMember extends SharedItem { name: string; role: string; order: number }
export interface Meeting extends SharedItem {
  name: string; no: number; year: number; type: 'ปกติ' | 'พิเศษ'
  date: string; time: string; place: string; chair: string; secretary: string
  /** วัน-เวลา-สถานที่มาจากหนังสือแจ้ง (auto) หรือผู้ใช้แก้เอง (manual) */ whenSrc?: 'auto' | 'manual'
  /** วันปิดรับเรื่องเสนอ */ deadline?: string
  people: MtPerson[]; agenda: MtAgenda[]
  agendaOk?: { by: string; at: number }
  notice?: { channels: string[]; body?: string; sentAt?: number; ref?: string }
  /** หนังสือแจ้งการประชุมของการประชุมนี้ (ฉบับในหน้า หนังสือแจ้งการประชุม) */
  noticeLetterId?: string
  /** ลายนิ้วมือของรายการวาระในหนังสือแจ้งที่ดึงเข้าบันทึกประชุมล่าสุด (ดึงใหม่เมื่อหนังสือเปลี่ยน) */
  noticeAgendaSig?: string
  /** บันทึกการประชุม ส่วนที่ 1 (รายชื่อผู้เข้าประชุม) เสร็จแล้ว → ไปส่วนที่ 2 (วาระ) */
  rosterDone?: { at: number }
  /** บันทึกการประชุม (ส่วนที่ 2) เสร็จแล้ว → ส่งต่อไปรายงานการประชุม (ไอคอนที่ 3) */
  minutesDone?: { at: number }
  /** ส่วนที่ 2 (วาระ) และส่วนที่ 3 (เลิกประชุม) ของบันทึกการประชุมเสร็จแล้ว */
  agendaDone?: { at: number }
  closeDone?: { at: number }
  /** การ์ดลำดับงานที่การประชุมนี้สังกัด (เช่น สามัญ / วิสามัญ แยกกัน) · ไม่มี = ของเดิมก่อนแยกการ์ด (อยู่การ์ดประชุมใบแรก) */
  flowId?: string
  prep?: Record<string, boolean>
  /** จำนวนผู้มีสิทธิ์ขั้นต่ำเพื่อครบองค์ประชุม (ไม่ระบุ = มากกว่าครึ่งหนึ่งของกรรมการ+ผู้มีสิทธิ์ลงคะแนน) */
  quorumMin?: number
  opened?: { chair: string; time: string; agendaConfirmed: boolean; at: number }
  closed?: { time: string; next?: string; nextDate?: string; nextTime?: string }
  drafts?: MtDraft[]
  toChair?: { at: number }
  chairOk?: { by: string; at: number; /** ฉบับร่างที่ประธานตรวจ (เวลาบันทึก) — มีฉบับใหม่กว่าต้องตรวจใหม่ */ draftAt?: number }
  distributed?: { at: number; channel: string }
  objections?: string[]
  queuedNext?: boolean
  approval?: { result: MtApproval; date: string; atNo: string; edits?: string }
  signs?: { role: string; name: string; img?: string }[]
  /** ลงนามบนกระดาษแล้ว (ไม่ใช้ลายเซ็นในระบบ) */ paperSigned?: boolean
  /** ระดับเอกสาร: ทั่วไป · ภายใน (กรรมการ) · ลับ (แอดมินเท่านั้น) */ access?: 'ทั่วไป' | 'ภายใน' | 'ลับ'
  archived?: { at: number }
  /** รายงานฉบับสมบูรณ์ที่เก็บในคลังเอกสาร (ส่งซ้ำ = ทับฉบับเดิม) */ reportDocId?: string
  /** เช็คลิสต์ลำดับงานบนหน้าศูนย์ (ติ๊กเอง บอกว่าทำถึงขั้นไหน · ไม่ใช่ข้อมูลของขั้น) */
  flow?: number[]
}
/** หัวจดหมาย/ท้ายจดหมายของคริสตจักร (รูปที่ผู้ดูแลอัปโหลด เก็บใน repo ข้อมูลส่วนตัว) */
export interface Letterhead extends SharedItem { header?: { path: string }; footer?: { path: string } }

/** ขั้นหนึ่งของลำดับงาน · id คงที่เพื่อให้ติ๊กไม่หายเมื่อแก้ชื่อ · to = ลิงก์ไปทำต่อในแอป */
export interface FlowStep { id: string; t: string; hint?: string; to?: string; toLabel?: string; /** ช่วยพิเศษในหน้าเช็คลิสต์: number = ดึงเลขที่ถัดไปจากคลังเอกสาร · date = ตั้งวันที่เบื้องต้น */ kind?: 'number' | 'date' }
/** ลำดับงาน (การ์ดในงานเลขา › ลำดับงาน): ชื่อ ขั้นตอน และขั้นที่ติ๊กแล้ว · แอดมิน/ผู้มีสิทธิ์เพิ่ม แก้ ลบได้ */
export interface FlowTicks extends SharedItem { ticks: string[]; title?: string; icon?: string; steps?: FlowStep[]; /** ติ๊กขั้นสุดท้ายแล้วส่งต่อไปคลังเอกสาร */ toLibrary?: boolean; created?: number; /** วันที่เบื้องต้นของหนังสือ (ขั้นที่ kind = date) */ date?: string }

/** หนังสือเชิญร่วมงาน (ฉบับที่กำลังทำ): ข้อมูลทุกช่องของหน้าเดียว · id = draft */
/** วาระการประชุม: k = 'r' คือ “เรื่อง” (เลขเรื่องที่นับใหม่ใต้แต่ละวาระ) · ไม่มี k = วาระ */
export interface AgendaItem { t: string; k?: 'r'; /** เพิ่งเพิ่ม ยังไม่ได้ลากวาง: ยังไม่มีเลขลำดับ (ลากเมื่อไรจึงได้เลข) */ u?: boolean }
/** ข้อความภาษาอังกฤษของหนังสือ (ช่องที่เหลือ เช่น เลขที่/วันที่ ใช้ร่วมกับฉบับไทย) */
export interface LetterEn { subject?: string; to?: string; attach?: string; body?: string; verse?: string; agenda?: string[]; proceed?: string; bless?: string; signName?: string; signRole?: string; contact?: string; signLName?: string; addr?: string; signLRole?: string; signRName?: string; signRRole?: string }
export interface InviteLetter extends SharedItem { /** แบบลงนามของฉบับนี้ (ไม่ระบุ = ตามค่าตั้งต้นของชนิดหนังสือ) */ signMode?: 'single' | 'double'; /** ผู้ใช้แก้เลขที่เอง: ระบบไม่เลื่อนเลขนี้อัตโนมัติ */ noPin?: boolean; /** ส่งถึง: ชื่อสั้นของผู้รับ (เช่น นพพร) ใช้ตั้งชื่อหนังสือในรายการและคลังเอกสาร */ toName?: string; /** หนังสือทั่วไป (ชนิด doc): ชื่อหมวดในคลังเอกสารที่ฉบับนี้สังกัด · เลขที่รันตามตัวย่อของหมวด */ category?: string; no: string; date: string; subject: string; to: string; /** สิ่งที่ส่งมาด้วย · แสดงบนหนังสือเมื่อ showAttach = true (ต้องพิมพ์ข้อความเอง) */ attach?: string; showAttach?: boolean; body: string; /** วาระการประชุม (หนังสือแจ้งการประชุม): เรียงตามลำดับ แสดงเป็นข้อ 1. 2. 3. ใต้เนื้อหา */ agenda?: (string | AgendaItem)[]; /** ข้อพระคัมภีร์ (หนังสือแจ้งการประชุม): ข้อความ + อ้างอิง แสดงกลางหน้าใต้ประโยคปิดเรื่อง */ verse?: string; /** เลขเอกสารในคลังที่ส่งไปแล้ว (ส่งซ้ำ = ทับฉบับเดิม) */ docId?: string; /** ลงลายเซ็นแล้ว: ผู้กดลงนาม + ภาพรวมข้อความตอนลงนาม (แก้หนังสือหลังลงนามแล้วลายเซ็นถูกถอน) */ signed?: { at: number; by: string; snap: string }; /** แจ้งประธานตรวจสอบแล้ว (กดแชร์ลิงก์) */ notified?: { at: number; by: string }; /** ประธานอนุมัติแล้ว (หนังสือที่เลขาลงนามเอง: ต้องอนุมัติก่อนจึงลงลายเซ็นได้) · แก้หนังสือหลังอนุมัติ = ถอนการอนุมัติ */ approved?: { at: number; by: string; snap: string }; /** ระดับการเข้าถึงในคลังเอกสารตอนส่งเข้าคลัง (ตั้งต้น ภายใน) */ access?: DocAccess; /** ภาษาที่แสดง/พิมพ์/ส่งออก (ไม่ระบุ = ไทย) */ lang?: 'th' | 'en'; /** ฉบับภาษาอังกฤษ (แปลจากฉบับไทยแล้วแก้ได้เอง) */ en?: LetterEn }
/** ค่าตั้งต้นของคริสตจักรสำหรับหนังสือเชิญ: หัวจดหมาย · ข้อความปิดท้าย/ลงนาม · ข้อมูลติดต่อท้ายกระดาษ (แก้ได้ ใช้กับทุกฉบับทันที) · id = settings */
export interface InviteSettings extends SharedItem { /** แบบลงนาม: single = คนเดียวด้านขวา (เดิม) · double = สองด้าน ซ้าย-ขวา */ signMode?: 'single' | 'double'; /** แบบสองด้าน: ด้านซ้าย ชื่อ/ตำแหน่ง/รูปลายเซ็น */ signLName?: string; signLRole?: string; signLImg?: string; /** แบบสองด้าน: ด้านขวา ชื่อ/ตำแหน่ง (รูปลายเซ็นใช้ signImg) */ signRName?: string; signRRole?: string; /** รูปลายเซ็นผู้ลงนาม (PNG โปร่งใส data URL) */ signImg?: string; /** ชื่อ/ตำแหน่ง/ข้อมูลติดต่อฉบับอังกฤษ (ใช้กับใบสำคัญรับเงินถวายสองภาษา) */ purposes?: { th: string; en: string }[]; prefixes?: { th: string; en: string }[]; signNameEn?: string; signRoleEn?: string; contactEn?: string; /** ตัวย่อเลขที่หนังสือ (เช่น ศอช → ศอช.001) */ numPrefix?: string; thName: string; enName: string; addr: string; proceed: string; bless: string; signName: string; signRole: string; contact: string }

/** สมุดส่วนตัวของแอดมินต่อหนึ่งงาน: gain = สิ่งที่แบ่งเบาได้/ประโยชน์ที่ได้ (มีน้ำหนักและสถานะ) · note = บันทึกอิสระรายวัน */
export type GainStatus = 'todo' | 'part' | 'done'
export interface AdminNote extends SharedItem { work: number; kind: 'gain' | 'note'; title: string; detail?: string; weight?: number; status?: GainStatus; hours?: number; date?: string }

/** เที่ยวงานนอกเหนือการเยี่ยม (เช่น สัมมนาที่ประจวบ · ไปรับของที่กรุงเทพ): รถคันไหนได้ค่าน้ำมันคันนั้น */
export interface TripLog extends SharedItem { date: string; vehicle: string; title: string; /** ชื่อปลายทาง/สถานที่ */ place?: string; /** ระยะรวมที่นับค่าน้ำมัน (กม.) */ km: number; roundTrip: boolean; /** รูปถ่ายประกอบ (ไม่บังคับ) */ photos?: string[]; /** จุดแวะระหว่างทาง (เช็คอินแล้ว เรียงตามเวลา) */ stops?: { lat: number; lng: number; name: string; at: number; /** ผู้บันทึกจุดนี้ (ปักหมุดด่วน) */ by?: string; /** รูปแนบของจุด */ photos?: string[] }[]; /** ระยะแวะเพิ่มที่กรอกเอง (กม.) */ extraKm?: number; /** รูปแนบของจุดแรก (dest) */ destPhotos?: string[]; /** สำเนารอบเดียวกันสำหรับรถคันที่สอง (แอดมินเพิ่ม) = รหัสรอบต้นฉบับ · ไม่สร้างกิจกรรมซ้ำ */ shareOf?: string; /** ผู้เพิ่มรถคันที่สองนี้ (ชื่อ) */ shareBy?: string; /** ปักหมุดด่วน (แท็บ 7): รอบที่สร้างจากปุ่มปักหมุด · closed = จบรอบแล้ว (กลับถึงคริสตจักร) */ qp?: boolean; closed?: boolean; /** เริ่มรอบใหม่: จุดแรกของรอบนี้ตัดรอบทันที (แม้ห่างจากจุดก่อนหน้าไม่ถึง 3 ชม.) — ต้องตั้งต้นที่คริสตจักรใหม่ */ fresh?: boolean; /** ผู้ที่เดินทางในรอบนั้น (ชื่อจากรายชื่อผู้ออกเยี่ยม/ทะเบียนสมาชิก) */ riders?: string[]; /** เวลาที่เช็คอินปลายทาง */ destAt?: number; /** ปลายทาง (ถ้าระบุพิกัด) */ dest?: { lat: number; lng: number }; by: string; at: number }

/** บันทึกกิจกรรมที่ทำแล้ว (งานอภิบาล): กิจกรรมช่วงเช้า/ภาคเช้า-บ่าย-ค่ำ ที่ติ๊กว่า “ทำแล้ว” จึงขึ้นรายงาน */
export interface ActivityLog extends SharedItem { date: string; slot: string; text: string; by: string; at: number; /** รูปถ่ายยืนยันว่าทำกิจกรรมแล้ว */ photos?: string[]; /** พิกัดที่ถ่ายรูป (เช็คอิน) */ checkin?: { lat: number; lng: number; acc?: number }; /** ยานพาหนะที่ใช้ไปทำกิจกรรม (แอดมินกำหนด · ใช้แยกสี/ค่าน้ำมันในรายงานเส้นทางแท็บทดลอง) */ vehicle?: string; /** รถคันที่สองขึ้นไปที่เดียวกัน (เพิ่มรถในเส้นทางเดิม) — ระบบเติมจากรอบที่ร่วมเส้นทาง */ extraCars?: { vehicle: string; doers?: string[] }[]; /** ผู้ไปทำกิจกรรม (แอดมินระบุ · เลือกจากทะเบียนสมาชิก) */ doers?: string[]; /** ไปทำที่ไหน */ place?: string; /** หมายเหตุของผู้ทำ */ note?: string; /** สร้างอัตโนมัติจากปักหมุดด่วน = รหัสรอบการเดินทาง (ไม่นับซ้ำในเส้นทาง/ค่าน้ำมัน) */ qp?: string }

/** ตารางงานรวี: รายการสอน/งานของวันหนึ่ง (อังคาร–อาทิตย์) พร้อมผู้รับผิดชอบ และบันทึกระหว่างวัน */
export interface SchoolItem { id: string; /** หน้าที่ตามแม่แบบ: อาจารย์ · พี่เลี้ยงประจำ · ครูหมุนเวียนที่ลงสอนสัปดาห์นั้น */ role?: 'lead' | 'helpers' | 'duty'; /** เวลา เช่น 09:00-10:00 */ time: string; /** ชั้น/วิชา/งาน */ title: string; /** ครูผู้รับผิดชอบ (หลายคนได้) */ teachers: string[]; done?: { at: number; by: string }; /** หมายเหตุของรายการ (บันทึกตอนทำ) */ note?: string }
export interface SchoolLogEntry { id: string; at: number; by: string; text: string }
export interface SchoolDay extends SharedItem { date: string; items: SchoolItem[]; logs: SchoolLogEntry[]; /** วันอาทิตย์: ครูหมุนเวียนที่ลงสอนสัปดาห์นี้ (ล็อกไว้ ไม่เปลี่ยนตามการหมุนในภายหลัง) */ duty?: string[] }
/** แม่แบบรายการวันอาทิตย์ */
export interface SchoolTpl { id: string; time: string; title: string; role: 'lead' | 'helpers' | 'duty' | 'none' }
/** ตั้งค่างานรวี (รายการเดียว id = cfg): ทีมครู + การหมุนเวียน + แม่แบบวันอาทิตย์ */
export interface SchoolCfg extends SharedItem { /** ผู้ดูแลงานรวี (ฝ่ายธรรมกิจ) อย่างน้อย 1 คน — ควบคุมดูแลและตรวจสอบทั้งหมด */ overseers?: string[]; /** อาจารย์ฝ่ายอภิบาล (ประจำ) */ lead: string[]; /** ครูพี่เลี้ยงประจำ (เต้น/อยู่ร่วมกัน/กิจกรรม) */ helpers: string[]; /** ครูหมุนเวียน เรียงตามลำดับการหมุน */ pool: string[]; /** ลงสอนกี่คนต่อสัปดาห์ */ perWeek: number; /** วันอาทิตย์ที่เริ่มหมุนกลุ่มแรก */ anchor: string; tpl: SchoolTpl[] }
/** รายชื่อครูงานรวีที่เพิ่มไว้เลือกซ้ำ */
export interface SchoolTeacher extends SharedItem { name: string }

/** ตารางกำหนดการของกิจกรรม (เช่น วันคริสต์มาส วันขอบคุณพระเจ้า): กิจกรรมหนึ่งมีได้หลายตาราง */
export interface ActTableRow { id: string; cells: string[]; /** วันที่ของแถว (ตารางรายวัน) ใช้ต่อวันถัดไป */ date?: string }
export interface ActTable extends SharedItem { actId: string; title: string; kind: 'daily' | 'stage' | 'free'; order: number; cols: string[]; rows: ActTableRow[] }

/** แผนงานประจำปี (ตารางเหมือนป้ายนิมิตประจำปี): แถววันอาทิตย์สร้างอัตโนมัติ เก็บเฉพาะแถวที่แก้/เพิ่ม · id yp-head-<ปี> = หัวตาราง (text=ชื่อ owner=คำบรรยาย) */
export interface YearPlanRow extends SharedItem { year: number; date: string; seq: number; text?: string; owner?: string; budget?: string; done?: boolean; /** ข้อความแทนชื่อวัน เช่น “เสาร์ - จันทร์” */ dayText?: string; /** ข้อความแทนวันที่ เช่น “05 - 07” */ dateText?: string }

/** บันทึกว่าจ่ายคืนค่าน้ำมันรายการอัตโนมัติ (id = รหัสรายการ fuel:...) แล้วเมื่อวันที่ */
export interface FuelPaid extends SharedItem { paidDate: string }
/** ผู้สำรองจ่ายให้ก่อนของรายการต้องเบิก (id = รหัสรายการจ่าย/ค่าน้ำมัน) — ต้องคืนเงินคนนี้เมื่อเบิก */
export interface AdvMark extends SharedItem { by: string; on: string; files?: { path: string; name: string }[] }

/** ประเภทของการโอนถวายรายบุคคล */
export type GiftKind = 'weekly' | 'tithe' | 'thanks' | 'building' | 'welfare' | 'project' | 'loan' | 'other'
/** ประวัติการโอนถวายรายบุคคล (เห็นเฉพาะแอดมิน) — เก็บแยกจากบัญชีรายรับ ไม่เปลี่ยนยอดบัญชี · อ้างผู้ถวายด้วยรหัสสมาชิก */
export interface DonorGift extends SharedItem {
  /** รหัสสมาชิก เช่น 1357 */
  code: string
  date: string
  time?: string
  /** สตางค์ */
  amount: number
  kind: GiftKind
  /** เลขที่รายการในสลิป (ใช้กันบันทึกซ้ำ) */
  ref?: string
  note?: string
  /** ชื่อโครงการ/งานพิเศษ (ใช้กับประเภท project เช่น งานขอบคุณพระเจ้า คริสต์มาส ค่าแอร์) */
  project?: string
  /** แหล่งที่มา: xlsx = นำเข้าจากไฟล์บันทึกเดิม (ไม่มีเลขที่รายการ) · ไม่มี = จากสลิป */
  src?: 'xlsx' | 'live' | 'food' | 'rcpt'
  /** เลขที่ใบรับเงินถวายที่ออกแล้ว (เฉพาะรายการ src = rcpt: ล็อกเลขไว้ ออกซ้ำได้เลขเดิม · ไม่นับเป็นเงินถวาย) */
  rno?: string
  /** ประวัติการส่งใบโมทนา (เฉพาะรายการ src = rcpt): เวลา + วิธี (แชร์ PDF/แชร์รูป/ดาวน์โหลด/พิมพ์/บันทึก) */
  sent?: { at: number; how: string }[]
  /** รายละเอียดรายการที่พิมพ์ตอนบันทึกรายรับ (เฉพาะ live ไม่เก็บซ้ำ) ใช้เป็นหัวข้อในใบโมทนา */
  detail?: string
  /** ไฟล์ใบรับเงินถวายที่บันทึกไว้ (PDF + รูป) ใน repo ข้อมูลส่วนตัว (เฉพาะ src = rcpt) */
  rfiles?: { pdf: string; img: string; at: number }
  /** รูปสลิป/หลักฐานของรายรับจริง (เฉพาะรายการ live ที่ดึงมาแสดง ไม่เก็บซ้ำ) */
  photos?: { path: string; name: string }[]
}

/** ผู้ถวายภายนอก (ยังไม่มีรหัสสมาชิก): รหัสภายในขึ้นต้น X · เป็นบุคคลหรือกลุ่ม (เช่น กลุ่มอนุชน) · ย้ายเป็นรหัสจริงภายหลังได้ */
/** ผู้ถวาย (เลือกตอนบันทึกรายรับ · เพิ่มเองได้) — เก็บเป็นข้อมูลภายใน ไม่แสดงในรายงาน/ใบติดบอร์ด */
export interface Donor extends SharedItem { name: string; nick?: string; tel?: string; note?: string }
/** ส่งสิบลด 10% ให้ภาค 7 รายเดือน: มีสลิปแนบ = จ่ายแล้ว (บันทึกติดตามอย่างเดียว ไม่กระทบยอดเงิน) · id = region7-YYYY-MM */
export interface RegionPay extends SharedItem {
  ym: string; slips: string[]; paidDate?: string; note?: string
  /** ยอดที่จ่ายจริง (สตางค์) — จากประวัติเดิมหรือที่บันทึก */
  amount?: number
  /** ประวัติเดิมที่นำเข้า (ไม่มีสลิป) ยืนยันว่าจ่ายแล้ว */
  legacyPaid?: boolean
  /** ยอดรวมช่วงยาว: สิ้นสุดเดือน (YYYY-MM) */
  toYm?: string
  /** รายจ่ายที่สร้างจากการบันทึกจ่ายส่งภาค (ลบรายจ่าย = เดือนนี้กลับเป็นยังไม่ส่ง) · ผู้สำรองจ่าย */
  expId?: string; advBy?: string
  /** รายการตั้งค่าบัญชีภาค 7 (id = region7-cfg) */
  bank?: string; accName?: string; accNo?: string
}
export interface DonorExt extends SharedItem { code: string; name: string; group?: boolean }

/** ตารางงานอนุชน (แยกจากงานอภิบาล): กิจกรรมในช่อง วัน × ภาค (เช้า/บ่าย/ค่ำ) · ทำแล้ว + จำนวนเยาวชนที่มา */
export type YouthKind = 'worship' | 'band' | 'play' | 'bible' | 'care' | 'camp' | 'other'
export type YouthSlot = 'เช้า' | 'บ่าย' | 'ค่ำ'
export interface YouthItem { id: string; slot: YouthSlot; kind: YouthKind; /** ชื่อกิจกรรม */ title: string; /** เวลา (ไม่บังคับ) เช่น 18.30 */ time?: string; place?: string; /** ผู้รับผิดชอบ/พี่เลี้ยง (หลายคนได้) */ leaders: string[]; note?: string; done?: { at: number; by: string }; /** จำนวนเยาวชนที่มา */ attend?: number }
export interface YouthDay extends SharedItem { date: string; items: YouthItem[] }

/** ไฟล์แนบหลักฐานของบัญชีค่าสุสาน (สัญญาผ่อน สัญญาโอน ใบเสร็จ) — เก็บในที่เก็บข้อมูล */
export interface GraveFile { path: string; name: string; type: string; size: number; /** หมายเหตุของไฟล์นี้ (เช่น รูปอะไร ใครถือ) */ note?: string }
/** บัญชีค่าสุสาน (งานสุสาน): ผู้ซื้อ/ผู้จองที่ผ่อนชำระ · ราคาเป็นสตางค์ (ไม่กำหนด = ไม่คิดยอดค้าง) */
export interface GravePerson extends SharedItem { no?: number; name: string; /** ยอดที่ตกลงไว้ (สตางค์) */ price?: number; note?: string; tel?: string; /** จำนวนงวดที่ตกลง */ terms?: number; /** งวดละ (สตางค์) */ each?: number; /** เดือนเริ่ม/สิ้นสุดที่ตกลง YYYY-MM (ค.ศ.) */ start?: string; end?: string; /** ไฟล์แนบ (สัญญาผ่อน/สัญญาโอน ฯลฯ ไม่จำกัดจำนวน) */ files?: GraveFile[] }
/** การชำระ 1 ครั้ง: เดือนที่ชำระ ym = YYYY-MM (ค.ศ.) · จำนวนเป็นสตางค์ */
export interface GravePay extends SharedItem { personId: string; ym: string; /** วันที่ในเดือน (ไม่บังคับ) */ day?: number; amount: number; note?: string; /** event = บันทึกเหตุการณ์ (เช่น เปลี่ยนสิทธิ์) ไม่มีจำนวนเงิน ไม่นับเป็นการชำระ */ kind?: 'event'; /** รูปใบเสร็จ (รุ่นเก่า 1 ไฟล์ — ใช้ files แทน) */ receipt?: string; /** ไฟล์แนบของการชำระครั้งนี้ (ใบเสร็จ สลิป ฯลฯ ไม่จำกัดจำนวน) */ files?: GraveFile[] }

/** ผู้ถวาย (งานสุสาน): ถวายให้คริสตจักร ไม่ใช่ค่าซื้อสุสาน — ใช้รายงานเท่านั้น ไม่กระทบยอดผู้ซื้อ/เงินคงเหลือ */
/** ผู้สำรองจ่ายแทนงานสุสาน: บุคคลที่ออกเงินสำรองค่าใช้จ่ายสุสานไปก่อน + การคืนเงินแต่ละครั้ง (รายงานเท่านั้น ไม่เกี่ยวกับยอดบัญชีการเงิน) */
/** ห้องไลน์ของงานมีเดีย (ลิงก์เข้ากลุ่ม · แอดมินเพิ่ม/แก้ได้) */
export interface MediaLine extends SharedItem { name: string; url: string }
/** แผนงานมีเดีย: 1 งาน 4 ขั้น (1 ประชุม 2 ถ่ายทำ 3 ตัดต่อ 4 โพสต์) · steps = จำนวนขั้นที่ทำแล้วตามลำดับ (0–4) · week ว่าง = งานตัดต่อใหญ่ประจำเดือน */
export interface MediaJob extends SharedItem { /** YYYY-MM */ month: string; /** วันอาทิตย์ของสัปดาห์ YYYY-MM-DD · '' = งานใหญ่ประจำเดือน */ week: string; title: string; who?: string; due?: string; steps: number; note?: string; /** หลักฐานการโพสต์: ลิงก์โพสต์ + รูปที่เก็บไว้ */ postLink?: string; postFiles?: { path: string; name: string }[] }
export interface GraveAdvance extends SharedItem { who: string; /** วันที่สำรองจ่าย YYYY-MM-DD */ date: string; /** จำนวนที่สำรอง (สตางค์) */ amount: number; desc?: string; note?: string; /** การคืนเงิน (แก้ไขภายหลังได้) */ repays?: { id: string; date: string; amount: number; note?: string }[]; files?: GraveFile[] }
export interface GraveDonor extends SharedItem { name: string; tel?: string; /** เงื่อนไข/ข้อตกลงของการถวาย (เช่น การยกมอบที่ดิน สุสานพิเศษ) */ conditions?: string; note?: string; files?: GraveFile[] }
/** การถวาย 1 ครั้ง: เดือนที่ถวาย ym = YYYY-MM (ค.ศ.) · จำนวนเป็นสตางค์ */
export interface GraveGift extends SharedItem { donorId: string; ym: string; day?: number; amount: number; note?: string; files?: GraveFile[] }
