/** อ่านข้อความโน้ตเดิม “ส่งสิบลดภาค 7” (เดือน + วันที่ชำระ + ยอด) เป็นรายเดือน — ปีที่ไม่ได้เขียนไว้นับต่อเนื่องจากเดือนก่อนหน้า */
export interface ParsedPay { ym: string; paidDate?: string; amount: number; line: string }
/** ยอดรวมช่วงยาวที่ไม่แยกรายเดือน เช่น พ.ค. 2565 – ม.ค. 2566 */
export interface ParsedLump { from: string; to: string; amount: number; line: string }
export interface ParsedRegion { rows: ParsedPay[]; lumps: ParsedLump[]; account: { no?: string; name?: string; bank?: string }; skipped: string[] }

const MONTH_ALIASES = ([
  ['มกราคม', 1], ['กุมภาพันธ์', 2], ['มีนาคม', 3], ['เมษายน', 4], ['พฤษภาคม', 5], ['มิถุนายน', 6], ['กรกฎาคม', 7], ['สิงหาคม', 8], ['กันยายน', 9], ['ตุลาคม', 10], ['พฤศจิกายน', 11], ['ธันวาคม', 12],
  ['มค', 1], ['กพ', 2], ['มีค', 3], ['เมย', 4], ['พค', 5], ['มิย', 6], ['กค', 7], ['สค', 8], ['กย', 9], ['ตค', 10], ['พตค', 10], ['พย', 11], ['ธค', 12],
] as [string, number][]).sort((a, b) => b[0].length - a[0].length)
const MON = MONTH_ALIASES.map((x) => x[0]).join('|')
const monthIdx = (s: string) => MONTH_ALIASES.find((x) => x[0] === s)?.[1] ?? 0
/** ตัดจุดที่ไม่ใช่ทศนิยม (ม.ค. → มค) */
const norm = (s: string) => s.replace(/(?<!\d)\.|\.(?!\d)/g, '').replace(/\s+/g, ' ').trim()
const num = (s: string) => { const m = s.match(/[\d,]+(?:\.\d+)?/g); if (!m) return 0; return Math.round(parseFloat(m[m.length - 1].replace(/,/g, '')) * 100) }
const p2 = (n: number) => String(n).padStart(2, '0')

export function parseRegionText(text: string): ParsedRegion {
  const rows = new Map<string, ParsedPay>()
  const lumps: ParsedLump[] = []
  const skipped: string[] = []
  const account: ParsedRegion['account'] = {}
  const raw = text.split(/\r?\n/).map(norm).filter(Boolean)
  const lines: string[] = []
  for (let i = 0; i < raw.length; i++) {
    let cur = raw[i]
    if (/ยอดนำส่ง/.test(cur) && !/\d/.test(cur.replace(/10 ?ลด|สิบลด/g, '')) && i + 1 < raw.length) cur += ` ${raw[++i]}`
    lines.push(cur)
  }
  let st: { y: number; mo: number } | null = null
  for (const line of lines) {
    const no = /เลขบัญชี[^:：]*[:：]\s*(\d[\d-]*)/.exec(line); if (no) { account.no = no[1]; continue }
    const nm = /ชื่อบัญชี\s*[:：]\s*(.+)/.exec(line); if (nm) { account.name = nm[1].trim(); continue }
    const bk = /^ธนาคาร\s*(.+)/.exec(line); if (bk) { account.bank = bk[1].trim(); continue }
    const fy = /ประจำปี\s*(\d{4})/.exec(line); if (fy) { st = { y: Number(fy[1]), mo: 0 }; continue }
    if (/^_+$/.test(line) || /ปีงบ/.test(line)) continue
    if (/^\d/.test(line)) { // ยอดรวมช่วงยาว (เช่น 1 พค 65–มค 66) ไม่แยกรายเดือน เก็บเป็นยอดรวมช่วง
      const lm = new RegExp(`^\\d{1,2}\\s*(${MON})\\s*(\\d{2})\\s*-\\s*(${MON})\\s*(\\d{2})\\s*=\\s*([\\d,.]+)`).exec(line)
      if (lm) lumps.push({ from: `${2500 + Number(lm[2]) - 543}-${p2(monthIdx(lm[1]))}`, to: `${2500 + Number(lm[4]) - 543}-${p2(monthIdx(lm[3]))}`, amount: num(lm[5]), line })
      else skipped.push(line)
      continue
    }
    const m = new RegExp(MON).exec(line)
    if (!m) { skipped.push(line); continue }
    const mo = monthIdx(m[0])
    let rest = line.slice(m.index + m[0].length)
    let explicit = 0
    const yy = /^\s*(\d{2})(?![\d,.])/.exec(rest)
    if (yy && Number(yy[1]) >= 60 && Number(yy[1]) <= 80) { explicit = 2500 + Number(yy[1]); rest = rest.slice(yy[0].length) }
    let y = explicit
    if (!y) { if (!st) { skipped.push(line); continue } y = mo > st.mo ? st.y : st.y + 1 }
    st = { y, mo }
    let paidDate: string | undefined
    const pm = new RegExp(`ชำระ(?:วัน)?ที่\\s*(\\d{1,2})\\s*(${MON})`).exec(rest)
    if (pm) {
      const pmo = monthIdx(pm[2]); const py = pmo >= mo ? y : y + 1
      paidDate = `${py - 543}-${p2(pmo)}-${p2(Number(pm[1]))}`
      rest = rest.replace(pm[0], ' ')
    }
    const amount = num(rest.replace(/ชำระ\S*/g, ''))
    if (!(amount > 0)) { skipped.push(line); continue }
    const ym = `${y - 543}-${p2(mo)}`
    const prev = rows.get(ym)
    if (!prev || paidDate || !prev.paidDate) rows.set(ym, { ym, ...(paidDate ? { paidDate } : {}), amount, line })
  }
  return { rows: [...rows.values()].sort((a, b) => a.ym.localeCompare(b.ym)), lumps, account, skipped }
}
