/** หน่วยที่เลือกได้ในรายการวัตถุดิบ */
export const FOOD_UNITS = ['ขวด', 'ถุง', 'ห่อ', 'รัง', 'กระป๋อง', 'กล่อง', 'แพ็ก', 'ชิ้น', 'ฟอง', 'กก.', 'ลิตร', 'กระปุก'] as const

/** ตัวอย่างเริ่มต้น (ใส่ให้ครั้งแรก — เพิ่ม/ลบเองได้) */
export const DEFAULT_INGREDIENTS: { name: string; unit: string }[] = [
  { name: 'กะปิ', unit: 'กระปุก' }, { name: 'น้ำปลา', unit: 'ขวด' }, { name: 'น้ำตาลทราย', unit: 'ถุง' }, { name: 'เกลือ', unit: 'ถุง' },
  { name: 'ซีอิ๊วขาว', unit: 'ขวด' }, { name: 'ซอสหอยนางรม', unit: 'ขวด' }, { name: 'น้ำมันพืช', unit: 'ขวด' }, { name: 'ข้าวสาร', unit: 'ถุง' },
  { name: 'ไข่ไก่', unit: 'รัง' }, { name: 'พริกแกง', unit: 'ห่อ' },
]

/** เพิ่มรายการที่เลือก: ชื่อเดิม+หน่วยเดิม = เพิ่มจำนวนทีละ 1 ไม่สร้างแถวซ้ำ */
export function addNeed<T extends { id: string; name: string; unit: string; qty: number }>(list: T[], name: string, unit: string): { id: string; qty: number } | null {
  const hit = list.find((x) => x.name === name && x.unit === unit)
  return hit ? { id: hit.id, qty: hit.qty + 1 } : null
}
