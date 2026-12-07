import SheetTitle from './SheetTitle'
import { Donut } from './StatCharts'
import { fmtBaht, fmtDate } from '../lib/money'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
/** โทนอุ่น (ทอง-ส้ม-น้ำตาล-แดง) ประจำแผ่นกองทุน — ต่างจากแผ่นรวมเงินที่เป็นโทนเย็น */
const WARM = ['#8a6a00', '#d9660a', '#c4332a', '#c99a14', '#a0522d', '#e8a33d', '#7a3b0e', '#d97b66', '#b8860b', '#e07a1f', '#9c2f2f', '#f0c04a']
export interface FundPaperRow { id: string; name: string; balance: number; opening: number; moneyIn: number; moneyOut: number; color: string }

/** แผ่น A4 "เงินกองทุน" หน้าตาเดียวกับแผ่นรวมเงินคริสตจักร: ยอดรวมใหญ่ · ตารางกองทุน (ตั้งต้น/รับเข้า/จ่ายออกใต้ชื่อ) · เงินกิจกรรมแยก · วงกลมสัดส่วน — ไม่มีชื่อบุคคล */
export default function FundPaper({ church, asOf, since, total, inAccount, waiting, unwithdrawn, funds: fundsIn, act }: { church: string; asOf: string; since?: string; total: number; inAccount: number; waiting: number; unwithdrawn: number; funds: FundPaperRow[]; act: number }) {
  const funds = fundsIn.map((f, i) => ({ ...f, color: WARM[i % WARM.length] }))
  const pie = funds.map((f) => ({ label: f.name, value: Math.max(0, f.balance), color: f.color })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  const sum = pie.reduce((s, r) => s + r.value, 0) || 1
  return (
    <>
      <SheetTitle color="#8a6a00" church={church} title="เงินกองทุนคริสตจักร" sub={`ยอด ณ ${fmtDate(asOf)}${since ? ` · นับต่อจากยอดตั้งต้น ${fmtDate(since)}` : ''}`} />
      <div style={{ textAlign: 'center', fontSize: 13 }}>เงินกองทุนทุกกอง (เงินกิจกรรมแสดงแยกต่างหาก)</div>
      <div style={{ textAlign: 'center', fontSize: 40, fontWeight: 800, color: '#8a6a00', margin: '2px 0' }}>{fmtBaht(total)} <span style={{ fontSize: 20 }}>บาท</span></div>
      <div style={{ display: 'flex', gap: 6 }}>
        {[['ในบัญชีกองทุน', inAccount, '#8a6a00'], ['ถอนแล้ว รอนำฝาก', waiting, '#8a6a00'], ['ยังไม่ถอน', unwithdrawn, '#b3261e']].map(([l, v, c]) => <div key={l as string} style={{ ...keep, flex: 1, border: `2px solid ${c}`, borderRadius: 8, padding: '3px 4px', textAlign: 'center' }}><div style={{ fontSize: 11.5 }}>{l}</div><div style={{ fontSize: 17, fontWeight: 800, color: c as string }}>{m(v as number)}</div></div>)}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15, marginTop: 6 }}>
        <thead><tr style={{ ...keep, background: '#8a6a00', color: '#fff', fontSize: 13 }}><th style={{ padding: '3px 6px', textAlign: 'left' }}>กองทุน</th><th style={{ padding: '3px 6px', textAlign: 'right', width: '24%' }}>เงินตั้งต้น</th><th style={{ padding: '3px 6px', textAlign: 'right', width: '24%' }}>คงเหลือตอนนี้</th></tr></thead>
        <tbody>{funds.map((f) => <tr key={f.id} style={{ ...keep, borderBottom: '1px solid #bbb' }}>
          <td style={{ padding: '2px 6px' }}><i style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, background: f.color, marginRight: 8, ...keep }} />💰 {f.name}<div style={{ fontSize: 11, color: '#555', marginLeft: 20 }}>เปลี่ยนแปลงระหว่างทาง: รับเข้า {m(f.moneyIn)} · จ่ายออก {m(f.moneyOut)}{f.balance < 0 ? ' · ติดลบ' : ''}</div></td>
          <td style={{ padding: '3px 6px', textAlign: 'right', color: f.opening ? '#111' : '#888' }}>{f.opening ? m(f.opening) : '–'}</td>
          <td style={{ padding: '3px 6px', textAlign: 'right', fontWeight: 700, color: f.balance < 0 ? '#b3261e' : '#111' }}>{f.balance < 0 ? '−' : ''}{m(Math.abs(f.balance))}</td>
        </tr>)}</tbody>
        <tfoot><tr style={{ ...keep, background: '#fbf3dc', fontWeight: 800 }}><td style={{ padding: '5px 6px' }}>รวมกองทุนทั้งหมด (ไม่รวมเงินกิจกรรม)</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(funds.reduce((t, f) => t + f.opening, 0))}</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(total)}</td></tr></tfoot>
      </table>
      {act !== 0 && <div style={{ ...keep, border: '2px solid #b3261e', background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '5px 10px', marginTop: 6, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>🎈 เงินกิจกรรม (แยกต่างหาก ไม่รวมในยอดข้างบน)</span><span>{fmtBaht(act)} บาท</span></div>}
      <div style={{ fontWeight: 800, fontSize: 15, marginTop: 8, borderBottom: '2px solid #111' }}>สัดส่วนเงินกองทุน (บาท · %)</div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
        <div style={{ flex: 'none', ...keep }}><Donut rows={pie} tone="in" size={200} legend={false} /></div>
        <div style={{ flex: 1, fontSize: 14 }}>{pie.map((r) => <div key={r.label} style={{ ...keep, display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0', borderBottom: '1px solid #ddd' }}><i style={{ width: 12, height: 12, borderRadius: 3, background: r.color, flex: 'none', ...keep }} /><span style={{ flex: 1 }}>{r.label}</span><b>{m(r.value)}</b><span style={{ width: 52, textAlign: 'right' }}>{((r.value / sum) * 100).toFixed(1)}%</span></div>)}</div>
      </div>
      <div style={{ fontSize: 11, color: '#444', marginTop: 'auto', paddingBottom: 18 }}>ยอดคำนวณจากยอดตั้งต้น + รายการที่บันทึกในแอป ควรเทียบกับสมุดบัญชีธนาคารและเงินสดจริง · กองทุนที่ติดลบคือใช้ไปก่อนเงินเข้า</div>
    </>
  )
}
