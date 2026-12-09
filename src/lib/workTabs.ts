/** ห้องทำงาน: แท็บ 1–18 (พัฒนาทีละแท็บ) ขนาดเดียวกับช่องเงินคริสตจักรหน้าแรก */
export const MEETING_TABS = [
  { n: 1, name: 'งานเลขา' }, { n: 2, name: 'งานทะเบียน' }, { n: 3, name: 'งานเหรัญญิก' }, { n: 4, name: 'งานอภิบาล' }, { n: 5, name: 'งานสุสาน' },
  { n: 6, name: 'งานนมัสการ' }, { n: 7, name: 'งานต่างชาติ' }, { n: 8, name: 'งานรวี' }, { n: 9, name: 'งานอนุชน' }, { n: 10, name: 'งานสตรี' },
  { n: 11, name: 'งานประกาศ' }, { n: 12, name: 'งานทรัพย์สิน' },
  { n: 13, name: 'งานมีเดีย' }, { n: 14, name: 'งานโรงครัว' }, { n: 15, name: 'งานเสริมสร้างผู้นำ' }, // 16–18 ยังไม่ได้ตั้งชื่อ (15 ยังเห็นเฉพาะแอดมิน)
  { n: 16, name: 'แท็บ 16' }, { n: 17, name: 'แท็บ 17' }, { n: 18, name: 'แท็บ 18' },
]

/** ปุ่ม “‹ หน้าแรก” ในหัวของทุกงาน: กลับหน้าแรก (ห้องทำงาน) เหมือนกันทุกงาน ทุกบทบาท */
export const workHomePath = (_works: number[]) => '/'
/** ห้องที่ยังไม่ได้ตั้งชื่อ (แท็บ 15–18): เห็นเฉพาะแอดมิน */
export const isUnnamedWork = (t: { name: string }) => /^แท็บ \d+$/.test(t.name) || t.name === 'งานเสริมสร้างผู้นำ'
/** ลำดับที่แสดงในหน้าห้องทำงาน (เลขงานยังเป็นเลขเดิม ใช้กับสิทธิ์/ข้อมูล): หลังงานอภิบาล = โรงครัว มีเดีย เสริมสร้างผู้นำ อนุชน รวี ทรัพย์สิน สุสาน */
export const TAB_ORDER = [1, 2, 3, 4, 14, 13, 15, 9, 8, 12, 5, 6, 7, 10, 11, 16, 17, 18]
const rank = (n: number) => { const i = TAB_ORDER.indexOf(n); return i < 0 ? 99 : i }
/** งานที่แสดงในหน้าเลือกงาน: กำหนดแล้ว = เฉพาะงานของตน · ไม่ได้กำหนด = ทุกงาน (แอดมิน/บัญชีที่เห็นรายละเอียดเท่านั้น: all) หรือไม่เห็นเลย · ห้องที่ยังไม่มีชื่อเห็นเฉพาะแอดมิน */
export const visibleWorks = (works: number[], opts: { all?: boolean; admin?: boolean } = {}) => {
  const { all = true, admin = true } = opts
  const base = (works.length ? MEETING_TABS.filter((t) => works.includes(t.n)) : all ? [...MEETING_TABS] : []).sort((a, b) => rank(a.n) - rank(b.n))
  return admin ? base : base.filter((t) => !isUnnamedWork(t))
}
