/** แปลไทย → อังกฤษ: ลองตัวแปลในเบราว์เซอร์มือถือ/คอมก่อน (ข้อความไม่ออกนอกเครื่อง) ไม่ได้จึงใช้บริการแปลออนไลน์ (ต้องผ่านการยืนยันก่อน) */

/** ตัดข้อความยาวเป็นท่อน ≤ max ตัวอักษร (ตัดที่ช่องว่าง/วรรคตอนก่อน ไม่ได้จึงตัดตรง ๆ) */
export function splitChunks(t: string, max = 400): string[] {
  const out: string[] = []
  let rest = t
  while (rest.length > max) {
    const win = rest.slice(0, max)
    let cut = Math.max(win.lastIndexOf(' '), win.lastIndexOf('。'), win.lastIndexOf(','), win.lastIndexOf('.'))
    if (cut < max * 0.4) cut = max - 1
    out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1)
  }
  if (rest) out.push(rest)
  return out
}

type DeviceTranslator = { translate: (s: string) => Promise<string> }
interface TranslatorCtor { availability: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<string>; create: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<DeviceTranslator> }

async function deviceTranslator(): Promise<DeviceTranslator | null> {
  const T = (globalThis as unknown as { Translator?: TranslatorCtor }).Translator
  if (!T) return null
  try {
    const o = { sourceLanguage: 'th', targetLanguage: 'en' }
    if ((await T.availability(o)) === 'unavailable') return null
    return await T.create(o)
  } catch { return null }
}

async function online(t: string): Promise<string> {
  const parts: string[] = []
  for (const c of splitChunks(t)) {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(c)}&langpair=th|en`)
    if (!r.ok) throw new Error('บริการแปลออนไลน์ไม่ตอบสนอง')
    const j = (await r.json()) as { responseStatus?: number | string; responseData?: { translatedText?: string } }
    const tx = j.responseData?.translatedText ?? ''
    if (String(j.responseStatus) !== '200' || !tx || /^MYMEMORY WARNING/i.test(tx)) throw new Error('บริการแปลออนไลน์ใช้ไม่ได้ในตอนนี้ (อาจเกินโควตาวันนี้) — พิมพ์ภาษาอังกฤษเองหรือลองใหม่ภายหลัง')
    parts.push(tx)
  }
  return parts.join(' ')
}

/** แปลทีละบรรทัด (บรรทัดว่างคงไว้) · confirmOnline: ถามผู้ใช้ก่อนส่งข้อความออกไปบริการออนไลน์ (คืน false = ยกเลิก) */
export async function translateLines(lines: string[], confirmOnline: () => boolean): Promise<{ out: string[]; via: 'device' | 'online' } | null> {
  const dev = await deviceTranslator()
  if (!dev && !confirmOnline()) return null
  const out: string[] = []
  for (const ln of lines) {
    if (!ln.trim()) { out.push(ln); continue }
    out.push((dev ? await dev.translate(ln) : await online(ln)).trim())
  }
  return { out, via: dev ? 'device' : 'online' }
}
