/**
 * แชร์ไฟล์ผ่านเมนูแชร์ของเครื่องโดยตรง
 * เบราว์เซอร์อนุญาตให้เปิดเมนูแชร์ได้เฉพาะ “ทันทีหลังแตะปุ่ม” — แต่การสร้างรูป/PDF ใช้เวลา สิทธิ์นั้นจึงหมดอายุ (NotAllowedError)
 * กรณีนั้นแสดงปุ่ม “📤 แชร์เลย” ให้แตะอีกครั้ง แล้วเปิดเมนูแชร์ทันที (ไม่ต้องดาวน์โหลดแทน)
 */
export type ShareResult = 'shared' | 'cancelled' | 'failed'

export const canShareFiles = (files: File[]) => typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files })

const askTap = (files: File[], title: string): Promise<ShareResult> => new Promise((resolve) => {
  const wrap = document.createElement('div')
  wrap.setAttribute('role', 'dialog')
  wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit'
  const box = document.createElement('div')
  box.style.cssText = 'background:#fff;color:#14264a;border-radius:18px;padding:20px;max-width:360px;width:100%;text-align:center;display:flex;flex-direction:column;gap:12px;font-size:18px'
  const msg = document.createElement('div')
  msg.textContent = `พร้อมแชร์แล้ว (${files.length} ไฟล์) — แตะปุ่มเพื่อเปิดเมนูแชร์`
  const ok = document.createElement('button')
  ok.type = 'button'; ok.textContent = '📤 แชร์เลย'
  ok.style.cssText = 'font:inherit;font-weight:800;padding:14px;border-radius:14px;border:0;background:#d4af37;color:#14264a'
  const no = document.createElement('button')
  no.type = 'button'; no.textContent = 'ยกเลิก'
  no.style.cssText = 'font:inherit;padding:10px;border-radius:14px;border:1px solid #bbb;background:#fff;color:#14264a'
  const done = (r: ShareResult) => { wrap.remove(); resolve(r) }
  ok.onclick = async () => { try { await navigator.share({ files, title }); done('shared') } catch (e) { done((e as Error).name === 'AbortError' ? 'cancelled' : 'failed') } }
  no.onclick = () => done('cancelled')
  box.append(msg, ok, no); wrap.append(box); document.body.appendChild(wrap)
})

export async function shareFilesNow(files: File[], title: string): Promise<ShareResult> {
  if (!canShareFiles(files)) return 'failed'
  try { await navigator.share({ files, title }); return 'shared' } catch (e) {
    const n = (e as Error).name
    if (n === 'AbortError') return 'cancelled'
    if (n === 'NotAllowedError') return askTap(files, title)
    return 'failed'
  }
}
