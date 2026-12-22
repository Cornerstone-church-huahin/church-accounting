/** ยานพาหนะของทีมเยี่ยม (แท็บทดลอง): แต่ละคันมีสีเส้นทางของตัวเอง */
export interface Vehicle { id: string; name: string; color: string; img: string }
const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './'
export const VEHICLES: Vehicle[] = [
  { id: 'pickup', name: 'รถกระบะส้ม', color: '#e8710a', img: `${base}vehicles/pickup.jpg` },
  { id: 'jazz', name: 'รถเก๋งขาว (แจ๊ซ)', color: '#ffffff', img: `${base}vehicles/jazz.jpg` },
  { id: 'van', name: 'รถตู้ขาว', color: '#1a56db', img: `${base}vehicles/van.jpg` },
  { id: 'suv', name: 'รถ SUV แดง', color: '#d32f2f', img: `${base}vehicles/suv.jpg` },
]
/** อัตราค่าน้ำมัน (บาท/กม.) ของรถคันนั้น: ตั้งรายคัน → ใช้ค่านั้น ไม่ตั้ง → ใช้ค่ากลาง */
export const vehicleRate = (map: Record<string, number> | undefined, id: string, fallback: number): number => (typeof map?.[id] === 'number' && map[id] >= 0 ? map[id] : fallback)
/** อัตราของรถคันนั้น ณ วันที่ date: ถ้ามีการปรับอัตราทีหลัง วันก่อนหน้าใช้อัตราเดิม (ไม่เคลื่อนย้อนหลัง) */
type RateSet = { fuelPerKm?: number; vehicleFuel?: Record<string, number>; fuelHist?: { before: string; fuelPerKm: number; vehicleFuel?: Record<string, number> }[] }
export const rateOn = (s: RateSet, id: string, date: string): number => {
  const h = (s.fuelHist ?? []).filter((x) => date < x.before).sort((a, b) => (a.before < b.before ? -1 : 1))[0]
  if (h) return vehicleRate(h.vehicleFuel, id, h.fuelPerKm)
  return vehicleRate(s.vehicleFuel, id, typeof s.fuelPerKm === 'number' && s.fuelPerKm >= 0 ? s.fuelPerKm : 3.5)
}
/** ก่อนบันทึกอัตราใหม่: เก็บอัตราเดิมไว้ใช้กับวันก่อนวันนี้ (วันที่ today เป็นวันเริ่มใช้อัตราใหม่) — บันทึกซ้ำภายในวันเดียวกันไม่ทับอัตราเดิม */
export const withFuelHist = (s: RateSet, patch: Partial<RateSet>, today: string): Partial<RateSet> => {
  const hist = s.fuelHist ?? []
  if (hist.some((x) => x.before === today)) return patch
  const oldBase = typeof s.fuelPerKm === 'number' && s.fuelPerKm >= 0 ? s.fuelPerKm : 3.5
  const same = (a?: Record<string, number>, b?: Record<string, number>) => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {})
  const nb = patch.fuelPerKm ?? oldBase, nv = patch.vehicleFuel ?? s.vehicleFuel
  if (nb === oldBase && same(nv, s.vehicleFuel)) return patch
  return { ...patch, fuelHist: [...hist, { before: today, fuelPerKm: oldBase, ...(s.vehicleFuel ? { vehicleFuel: s.vehicleFuel } : {}) }] }
}
/** เจ้าของรถ: ค่าเริ่มต้น รถตู้ = ของคริสตจักร · คันอื่น = รถส่วนตัว (ตั้งเปลี่ยนได้) */
/** ค่าน้ำมันของ 1 รอบ/1 เที่ยว ปัดเป็นบาทเต็มตั้งแต่ต้นทาง — ทุกหน้าและบัญชีรวมจากตัวเลขที่ปัดแล้วนี้ */
export const fuelBaht = (meters: number, ratePerKm: number): number => Math.round((meters / 1000) * ratePerKm)
export const vehicleOwner = (map: Record<string, { kind: 'church' | 'personal'; name?: string }> | undefined, id: string): { kind: 'church' | 'personal'; name?: string } => map?.[id] ?? { kind: id === 'van' ? 'church' : 'personal' }
/** สีสำหรับตัวหนังสือ/ขอบบนพื้นขาว (สีขาวมองไม่เห็น จึงใช้เทาน้ำเงินแทน) */
export const inkOf = (c: string): string => (c.toLowerCase() === '#ffffff' ? '#7b8aa8' : c)
/** ตัวเลือก “ไม่ใช้รถ” (เช่น กิจกรรมในคริสตจักร · ใช้รถคนอื่นที่ไม่เบิกน้ำมัน): ไม่ขึ้นเส้นทาง ไม่คิดระยะ/ค่าน้ำมัน */
export const NO_CAR = 'none'
/** กิจกรรมที่ไม่ได้ระบุรถ = ไม่ใช้รถ (ค่าเริ่มต้น) — แอดมินเลือกรถทีหลังได้ */
export const actVehicle = (a: { vehicle?: string }): string => a.vehicle || NO_CAR
export const vehicleLabel = (id?: string): string => (id === NO_CAR ? 'ไม่ใช้รถ' : vehicleOf(id)?.name ?? (id || 'ไม่ระบุรถ'))
export const vehicleOf = (id?: string): Vehicle | undefined => VEHICLES.find((v) => v.id === id)
