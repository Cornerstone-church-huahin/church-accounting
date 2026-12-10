const D = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const U = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

/** อ่านเลขจำนวนเต็มไม่ติดลบเป็นคำไทย (รองรับระดับล้านซ้อนกัน) */
function intText(n: number): string {
  if (n === 0) return ''
  if (n >= 1_000_000) return intText(Math.floor(n / 1_000_000)) + 'ล้าน' + intText(n % 1_000_000)
  const s = String(n)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]), pos = s.length - 1 - i
    if (d === 0) continue
    if (pos === 1) out += d === 1 ? 'สิบ' : d === 2 ? 'ยี่สิบ' : D[d] + 'สิบ'
    else if (pos === 0) out += d === 1 && s.length > 1 ? 'เอ็ด' : D[d]
    else out += D[d] + U[pos]
  }
  return out
}

/** จำนวนเงิน (สตางค์) → ตัวอักษรไทย เช่น 2000000 → “สองหมื่นบาทถ้วน” */
export function bahtText(satang: number): string {
  const s = Math.max(0, Math.round(satang))
  const baht = Math.floor(s / 100), st = s % 100
  const b = baht === 0 ? 'ศูนย์' : intText(baht)
  return `${b}บาท${st === 0 ? 'ถ้วน' : `${intText(st)}สตางค์`}`
}
