import type { Announcement } from './types'

export const ALL_WORKS = 0
const key = (n: number) => `acct.ann.read.${n}`

/** ข่าวที่ส่งถึงงาน n (รวมข่าวถึงทุกงาน) ใหม่สุดอยู่บน */
export const forWork = (items: Announcement[], n: number) => items.filter((x) => !x.deleted && (x.works.includes(ALL_WORKS) || x.works.includes(n))).sort((a, b) => b.at - a.at)

/** รหัสข่าวที่เครื่องนี้อ่านแล้ว (แยกตามงาน) */
export function readIds(n: number): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key(n)) ?? '[]') as string[]) } catch { return new Set() }
}
export function markRead(n: number, ids: string[]) {
  try { localStorage.setItem(key(n), JSON.stringify([...new Set([...readIds(n), ...ids])])) } catch { /* ignore */ }
}
export const unreadOf = (list: Announcement[], read: Set<string>) => list.filter((x) => !read.has(x.id))

/** ข่าวที่ต้องเด้งตอนเปิดแอป: ส่งถึงทุกงาน + ติ๊กเด้ง · ใหม่สุดอยู่บน */
export const popupNotices = (items: Announcement[]) => items.filter((x) => !x.deleted && x.popup && x.works.includes(ALL_WORKS)).sort((a, b) => b.at - a.at)
const seenKey = (id: string) => `acct.ann.popup.${id}`
/** เปิดแอปครั้งนี้ (แท็บ/รอบนี้) เห็นข่าวนี้แล้วหรือยัง */
export const popupSeen = (id: string): boolean => { try { return sessionStorage.getItem(seenKey(id)) === '1' } catch { return false } }
export const markPopupSeen = (ids: string[]) => { try { for (const id of ids) sessionStorage.setItem(seenKey(id), '1') } catch { /* ignore */ } }
