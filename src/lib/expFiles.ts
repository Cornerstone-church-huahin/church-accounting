import type { ExpenseEntry } from './types'

type F = { path: string; name: string }
/** ไฟล์แนบทั้งหมดของรายจ่าย (รายการเก่ามีไฟล์เดียวใน file · รุ่นใหม่เก็บหลายไฟล์ใน files) */
export const expFiles = (e: Pick<ExpenseEntry, 'file' | 'files'> | null | undefined): F[] => (e?.files?.length ? e.files : e?.file ? [e.file] : [])
/** ฟิลด์ที่ใส่ในรายการเมื่อบันทึก: files = ทั้งหมด · file = ไฟล์แรก (ให้ส่วนอื่นที่อ่านค่าเดิมยังใช้ได้) */
export const filesField = (fs: F[]): Partial<Pick<ExpenseEntry, 'file' | 'files'>> => (fs.length ? { file: fs[0], files: fs } : {})
