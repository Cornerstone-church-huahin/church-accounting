/**
 * คำนำหน้า/ตำแหน่งที่แปลได้แน่นอน (ไทย → อังกฤษ) สำหรับใบสำคัญรับเงินถวายแบบสองภาษา
 * ชื่อบุคคลแปลเองไม่ได้ ต้องพิมพ์ชื่ออังกฤษที่ถูกต้องเอง (ระบบจำไว้เป็นค่าตั้งต้นได้)
 */
const DICT: [RegExp, string][] = [
  [/ประธานคณะธรรมกิจคริสตจักรศิลาเอก/g, 'Chairman of the Church Council, Cornerstone Church'],
  [/ประธานคณะธรรมกิจ/g, 'Chairman of the Church Council'],
  [/ประธานธรรมกิจ/g, 'Chairman of the Church Council'],
  [/เลขานุการคริสตจักร/g, 'Church Secretary'],
  [/ผู้ปกครอง/g, 'Elder'],
  [/มน\./g, 'Elder '],
  [/อนุศาสนาจารย์/g, 'Chaplain'],
  [/อสจ\./g, 'Chaplain '],
  [/ศิษยาภิบาล/g, 'Pastor'],
  [/ติดต่อ/g, 'Contact'],
  [/โทร\./g, 'Tel.'],
]
/** แปลเฉพาะคำที่รู้จัก · ส่วนที่เหลือคงเป็นไทย */
export const knownThaiToEn = (t: string) => DICT.reduce((s, [re, en]) => s.replace(re, en), t).replace(/\s{2,}/g, ' ').trim()
/** ยังมีตัวอักษรไทยค้างอยู่ไหม (ต้องแปล/พิมพ์เพิ่ม) */
export const hasThai = (t: string) => /[ก-๙]/.test(t)
