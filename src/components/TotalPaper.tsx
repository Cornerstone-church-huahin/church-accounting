import SheetTitle from './SheetTitle'
import { Donut } from './StatCharts'
import { fmtBaht, fmtDate } from '../lib/money'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
/** โทนเย็น (น้ำเงิน-เขียวอมฟ้า-ม่วง) ประจำแผ่นรวมเงิน — ต่างจากแผ่นกองทุนที่เป็นโทนอุ่น */
const COOL = ['#2563eb', '#0ea5e9', '#14b8a6', '#8b5cf6', '#22c55e', '#06b6d4', '#6366f1', '#38bdf8', '#2dd4bf', '#a78bfa', '#4ade80', '#60a5fa']
export interface TotalRow { id: string; name: string; balance: number; color: string; /** เงินตั้งต้น (0 = ไม่มี แสดง –) */ opening?: number }

/** แผ่น A4 "รวมเงินคริสตจักร" สำหรับส่งออก (PDF/รูป) — ตัวเลขและกราฟเดียวกับหน้ารวมเงินสด · ไม่มีชื่อบุคคล */
export default function TotalPaper({ church, asOf, since, total, own, ownOpening, ownColor, funds, act, paperRef }: { church: string; asOf: string; since?: string; total: number; own: number; ownOpening: number; ownColor: string; funds: TotalRow[]; act: number; paperRef: (el: HTMLDivElement | null) => void }) {
  const cool = (i: number) => COOL[i % COOL.length]
  const rows0 = [{ id: 'own', name: '🏠 เงินหมุนเวียน', balance: own, color: ownColor, opening: ownOpening }, ...funds.map((f) => ({ ...f, name: `💰 ${f.name}` }))]
  const rows = rows0.map((r, i) => ({ ...r, color: cool(i) }))
  const colorOf = new Map(rows.map((r) => [r.name.replace(/^[^ ]+ /, ''), r.color]))
  const pie = [{ label: 'เงินหมุนเวียน', value: Math.max(0, own), color: cool(0) }, ...funds.map((f) => ({ label: f.name, value: Math.max(0, f.balance), color: colorOf.get(f.name) ?? f.color }))].filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  const sum = pie.reduce((s, r) => s + r.value, 0) || 1
  return (
    <div className="no-print" aria-hidden="true" style={{ position: 'absolute', left: -10000, top: 0 }}>
      <div ref={paperRef} className="a4page">
        <SheetTitle color="#1a2b4c" church={church} title="เงินหมุนเวียนและเงินกองทุนคริสตจักร" sub={`ยอด ณ ${fmtDate(asOf)}${since ? ` · นับต่อจากยอดตั้งต้น ${fmtDate(since)}` : ''}`} />
        <div style={{ textAlign: 'center', fontSize: 13 }}>เงินหมุนเวียน + เงินกองทุนทุกกอง (เงินกิจกรรมแสดงแยกต่างหาก)</div>
        <div style={{ textAlign: 'center', fontSize: 40, fontWeight: 800, color: '#1a2b4c', margin: '4px 0' }}>{fmtBaht(total)} <span style={{ fontSize: 20 }}>บาท</span></div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
          <thead><tr style={{ ...keep, background: '#1a2b4c', color: '#fff', fontSize: 13 }}><th style={{ padding: '3px 6px', textAlign: 'left' }}>รายการ</th><th style={{ padding: '3px 6px', textAlign: 'right', width: '24%' }}>เงินตั้งต้น</th><th style={{ padding: '3px 6px', textAlign: 'right', width: '24%' }}>คงเหลือตอนนี้</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} style={{ ...keep, borderBottom: '1px solid #bbb' }}><td style={{ padding: '4px 6px' }}><i style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, background: r.color, marginRight: 8, ...keep }} />{r.name}</td><td style={{ padding: '4px 6px', textAlign: 'right', color: r.opening ? '#111' : '#888' }}>{r.opening ? m(r.opening) : '–'}</td><td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 700, color: r.balance < 0 ? '#b3261e' : '#111' }}>{r.balance < 0 ? '−' : ''}{m(Math.abs(r.balance))}</td></tr>)}</tbody>
          <tfoot><tr style={{ ...keep, background: '#eef1f7', fontWeight: 800 }}><td style={{ padding: '5px 6px' }}>รวมทั้งหมด (ไม่รวมเงินกิจกรรม)</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(rows.reduce((t, r) => t + (r.opening ?? 0), 0))}</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(total)}</td></tr></tfoot>
        </table>
        {act !== 0 && <div style={{ ...keep, border: '2px solid #b3261e', background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '5px 10px', marginTop: 6, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>🎈 เงินกิจกรรม (แยกต่างหาก ไม่รวมในยอดข้างบน)</span><span>{fmtBaht(act)} บาท</span></div>}
        <div style={{ fontWeight: 800, fontSize: 15, marginTop: 8, borderBottom: '2px solid #111' }}>สัดส่วนเงินทั้งหมด (บาท · %)</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
          <div style={{ flex: 'none', ...keep }}><Donut rows={pie} tone="in" size={260} legend={false} /></div>
          <div style={{ flex: 1, fontSize: 14 }}>{pie.map((r) => <div key={r.label} style={{ ...keep, display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0', borderBottom: '1px solid #ddd' }}><i style={{ width: 12, height: 12, borderRadius: 3, background: r.color, flex: 'none', ...keep }} /><span style={{ flex: 1 }}>{r.label}</span><b>{m(r.value)}</b><span style={{ width: 52, textAlign: 'right' }}>{((r.value / sum) * 100).toFixed(1)}%</span></div>)}</div>
        </div>
        <div style={{ fontSize: 11.5, color: '#444', marginTop: 'auto' }}>ยอดคำนวณจากยอดตั้งต้น + รายการที่บันทึกในแอป ควรเทียบกับยอดในสมุดบัญชีธนาคารและเงินสดจริงที่ขั้น 3 ปรับ</div>
      </div>
    </div>
  )
}
