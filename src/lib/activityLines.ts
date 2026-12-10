/** แยกข้อความกิจกรรมเป็นรายการ (ทีละบรรทัด · ตัดเลขนำหน้า เช่น “1.” “2)” ออก) */
export const activityLines = (text: string | undefined): string[] =>
  (text ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*\d+\s*[.)\-:]\s*/, '').trim()).filter(Boolean)

/** กิจกรรมที่บันทึกแล้วนี้ ยังอยู่ในแผนของวัน/ช่วงนั้นหรือไม่ (ลบรายการออกจากแผนแล้ว = ไม่นับในรายงาน เส้นทาง ค่าน้ำมัน สถิติ) */
export const isActPlanned = (a: { slot: string; text: string }, doc: { slotNotes?: Partial<Record<string, string>>; dayText?: string }): boolean =>
  activityLines(a.slot === 'day' ? doc.dayText : doc.slotNotes?.[a.slot]).includes(a.text)

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
/** รหัสรายการกิจกรรมที่คงที่ (วัน + ช่วง + ข้อความ) ใช้ติ๊ก “ทำแล้ว” */
export const activityId = (date: string, slot: string, line: string) => `act-${date}-${slot}-${hash(line)}`

/** กิจกรรมนอกสถานที่ (ใช้รถ) เก็บเป็นบรรทัดที่ขึ้นต้น “🚗 ” — บรรทัดอื่น = กิจกรรมในสถานที่ */
export const OUT_PREFIX = '🚗 '
export const isOutLine = (l: string) => l.startsWith(OUT_PREFIX)
/** แยกข้อความกิจกรรมของช่องเป็น ในสถานที่ / นอกสถานที่ (นอกสถานที่คงคำนำหน้า 🚗 ไว้) */
export const splitActs = (text: string | undefined) => { const all = activityLines(text); return { inn: all.filter((l) => !isOutLine(l)), out: all.filter(isOutLine) } }
/** ประกอบกลับ: lines ของประเภทที่กำลังแก้ + ของอีกประเภท (ใส่คำนำหน้า 🚗 ให้ถ้าเป็นนอกสถานที่) */
export const joinActs = (inn: string[], out: string[]) => [...inn, ...out.map((l) => (isOutLine(l) ? l : OUT_PREFIX + l))].join('\n')
