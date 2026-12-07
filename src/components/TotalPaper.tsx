import ScaledPage from './ScaledPage'
import SheetTitle from './SheetTitle'
import { Donut } from './StatCharts'
import { fmtBaht, fmtDate } from '../lib/money'
import { loanBalance } from '../lib/loans'
import type { Loan } from '../lib/types'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
export interface TotalRow { id: string; name: string; balance: number; color: string; /** เงินตั้งต้น (0 = ไม่มี แสดง –) */ opening?: number }

/** แผ่น A4 "รวมเงินคริสตจักร" สำหรับส่งออก (PDF/รูป) — ตัวเลขและกราฟเดียวกับหน้ารวมเงินสด · ไม่มีชื่อบุคคล */
export default function TotalPaper({ church, asOf, since, total, own, ownOpening, ownColor, funds, act, loans, paperRef }: { loans: Loan[]; church: string; asOf: string; since?: string; total: number; own: number; ownOpening: number; ownColor: string; funds: TotalRow[]; act: number; paperRef: (el: HTMLDivElement | null) => void }) {
  const rows0 = [{ id: 'own', name: '🏠 เงินหมุนเวียน', balance: own, color: ownColor, opening: ownOpening }, ...funds.map((f) => ({ ...f, name: `💰 ${f.name}` }))]
  const rows = rows0 // สีกองทุนเดียวกับหน้าจอในแอป
  const pie = [{ label: 'เงินหมุนเวียน', value: Math.max(0, own), color: ownColor }, ...funds.map((f) => ({ label: f.name, value: Math.max(0, f.balance), color: f.color }))].filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  /** ถูกยืม = เงินที่กองทุนนี้ให้ยืมไปทั้งหมด · ใช้คืน = ได้รับคืนแล้ว (+) หรือคืนให้ผู้ให้ยืมไปแล้ว (−) · ยอดสุทธิ = เงินคงเหลือตอนนี้ */
  const lend = (id: string) => { const ls = loans.filter((l) => !l.deleted && l.lender.kind === 'fund' && l.lender.fundId === id); const out = ls.reduce((t, l) => t + l.principal, 0); const back = ls.reduce((t, l) => t + l.repayments.reduce((u, x) => u + x.amount, 0), 0); return { out, back, wait: ls.reduce((t, l) => t + loanBalance(l, asOf), 0) } }
  const borrow = (id: string) => { const bs = loans.filter((l) => !l.deleted && l.borrower === id); return { paid: bs.reduce((t, l) => t + l.repayments.reduce((u, x) => u + x.amount, 0), 0), owe: bs.reduce((t, l) => t + loanBalance(l, asOf), 0) } }
  const calc = (r: { id: string }) => { const l = lend(r.id), b = borrow(r.id); return { out: l.out, back: l.back, wait: l.wait, owe: b.owe } } // ใช้คืนแสดงเฉพาะฝั่งผู้ให้ยืม (ได้รับคืน) ฝั่งผู้ยืมไม่แสดงซ้ำ
  const sum = pie.reduce((s, r) => s + r.value, 0) || 1
  return (
    <ScaledPage ref={paperRef}>
      <>
        <SheetTitle color="#1a2b4c" church={church} title="เงินหมุนเวียนและเงินกองทุนคริสตจักร" sub={`ยอด ณ ${fmtDate(asOf)}${since ? ` · นับต่อจากยอดตั้งต้น ${fmtDate(since)}` : ''}`} />
        <div style={{ textAlign: 'center', fontSize: 13 }}>เงินหมุนเวียน + เงินกองทุนทุกกอง (เงินกิจกรรมแสดงแยกต่างหาก)</div>
        <div style={{ textAlign: 'center', fontSize: 40, fontWeight: 800, color: '#1a2b4c', margin: '4px 0' }}>{fmtBaht(total)} <span style={{ fontSize: 20 }}>บาท</span></div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
          <thead><tr style={{ ...keep, background: '#1a2b4c', color: '#fff', fontSize: 13 }}><th style={{ padding: '3px 6px', textAlign: 'left' }}>รายการ</th><th style={{ padding: '3px 6px', textAlign: 'right' }}>เงินตั้งต้น</th><th style={{ padding: '3px 6px', textAlign: 'right' }}>ถูกยืม</th><th style={{ padding: '3px 6px', textAlign: 'right' }}>ใช้คืน</th><th style={{ padding: '3px 6px', textAlign: 'right' }}>ยอดสุทธิ</th></tr></thead>
          {(() => {
            const rowOf = (r: typeof rows[number]) => <tr key={r.id} style={{ ...keep, borderBottom: '1px solid #bbb' }}><td style={{ padding: '4px 6px' }}><i style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, background: r.color, marginRight: 8, ...keep }} />{r.name}{calc(r).wait > 0 && <div style={{ fontSize: 10.5, fontWeight: 400, color: '#0f766e', marginLeft: 20 }}>ยังรอรับคืน {m(calc(r).wait)} บาท</div>}{calc(r).owe > 0 && <div style={{ fontSize: 10.5, fontWeight: 400, color: '#b3261e', marginLeft: 20 }}>ยังต้องคืน {m(calc(r).owe)} บาท</div>}</td><td style={{ padding: '4px 6px', textAlign: 'right', color: r.opening ? '#111' : '#888' }}>{r.opening ? m(r.opening) : '–'}</td><td style={{ padding: '4px 6px', textAlign: 'right', color: calc(r).out ? '#111' : '#888' }}>{calc(r).out ? m(calc(r).out) : '–'}</td><td style={{ padding: '4px 6px', textAlign: 'right', color: calc(r).back > 0 ? '#1b6b3a' : '#888', fontWeight: calc(r).back ? 700 : 400 }}>{calc(r).back ? `${calc(r).back > 0 ? '+' : '−'}${m(Math.abs(calc(r).back))}` : '–'}</td><td style={{ padding: '4px 6px', textAlign: 'right', fontWeight: 700, color: r.balance + calc(r).wait < 0 ? '#b3261e' : '#111' }}>{r.balance + calc(r).wait < 0 ? '−' : ''}{m(Math.abs(r.balance + calc(r).wait))}</td></tr>
            const zone = (txt: string, bg: string, fg: string) => <tr style={{ ...keep, background: bg }}><td colSpan={5} style={{ padding: '4px 6px', fontWeight: 800, fontSize: 14, color: fg, borderTop: `3px solid ${fg}` }}>{txt}</td></tr>
            const own0 = rows.find((r) => r.id === 'own')
            const fl = rows.filter((r) => r.id !== 'own')
            const shown = fl.filter((r) => !(r.balance < 0 && calc(r).owe > 0))
            const fsum = (f: (r: typeof rows[number]) => number) => fl.reduce((t, r) => t + f(r), 0)
            const back = fsum((r) => calc(r).back)
            return (
              <>
                <tbody>
                  {zone('🏠 เงินหมุนเวียน — เงินใช้จ่ายประจำ', '#e7ecf8', '#1a2b4c')}
                  {own0 && rowOf(own0)}
                </tbody>
                <tbody>
                  {zone('💰 เงินกองทุน — เงินวัตถุประสงค์เฉพาะ แยกจากเงินหมุนเวียน', '#fbf3dc', '#8a6a00')}
                  {shown.map((r) => rowOf(r))}
                  <tr style={{ ...keep, background: '#fbf3dc', fontWeight: 800 }}><td style={{ padding: '4px 6px' }}>รวมเงินกองทุน</td><td style={{ padding: '4px 6px', textAlign: 'right' }}>{m(fsum((r) => r.opening ?? 0))}</td><td style={{ padding: '4px 6px', textAlign: 'right' }}>{m(fsum((r) => calc(r).out))}</td><td style={{ padding: '4px 6px', textAlign: 'right' }}>{back ? `+${m(back)}` : '–'}</td><td style={{ padding: '4px 6px', textAlign: 'right' }}>{m(fsum((r) => r.balance))}</td></tr>
                </tbody>
              </>
            )
          })()}
          <tfoot><tr style={{ ...keep, background: '#eef1f7', fontWeight: 800 }}><td style={{ padding: '5px 6px' }}>รวมทั้งหมด = เงินหมุนเวียน + เงินกองทุน (ไม่รวมเงินกิจกรรม)</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(rows.reduce((t, r) => t + (r.opening ?? 0), 0))}</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(rows.reduce((t, r) => t + calc(r).out, 0))}</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{(() => { const v = rows.reduce((t, r) => t + calc(r).back, 0); return v ? `${v > 0 ? '+' : '−'}${m(Math.abs(v))}` : '–' })()}</td><td style={{ padding: '5px 6px', textAlign: 'right' }}>{m(total)}</td></tr></tfoot>
        </table>
        <div style={{ fontSize: 11, color: '#555', marginTop: 3 }}>ยอดสุทธิของกองทุนที่ให้ยืมรวมเงินที่รอรับคืนไว้แล้ว (เช่น สวัสดิการ 200,000 − ใช้คืน 5,000 = 195,000) จึงอาจมากกว่าเงินสดจริงในกอง · แถวรวมล่างสุดคือเงินสดจริงของคริสตจักร</div>
        {act !== 0 && <div style={{ ...keep, border: '2px solid #b3261e', background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '5px 10px', marginTop: 6, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>🎈 เงินกิจกรรม (แยกต่างหาก ไม่รวมในยอดข้างบน)</span><span>{fmtBaht(act)} บาท</span></div>}
        <div style={{ fontWeight: 800, fontSize: 15, marginTop: 8, borderBottom: '2px solid #111' }}>สัดส่วนเงินทั้งหมด (บาท · %)</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 6 }}>
          <div style={{ flex: 'none', ...keep }}><Donut rows={pie} tone="in" size={260} legend={false} /></div>
          <div style={{ flex: 1, fontSize: 14 }}>{pie.map((r) => <div key={r.label} style={{ ...keep, display: 'flex', alignItems: 'center', gap: 6, padding: '3px 0', borderBottom: '1px solid #ddd' }}><i style={{ width: 12, height: 12, borderRadius: 3, background: r.color, flex: 'none', ...keep }} /><span style={{ flex: 1 }}>{r.label}</span><b>{m(r.value)}</b><span style={{ width: 52, textAlign: 'right' }}>{((r.value / sum) * 100).toFixed(1)}%</span></div>)}</div>
        </div>
        <div style={{ fontSize: 11.5, color: '#444', marginTop: 'auto' }}>ยอดคำนวณจากยอดตั้งต้น + รายการที่บันทึกในแอป ควรเทียบกับยอดในสมุดบัญชีธนาคารและเงินสดจริงที่ขั้น 3 ปรับ · ถูกยืม = ให้กองทุนอื่นยืมไป · ใช้คืน = ได้รับคืนแล้ว</div>
      </>
    </ScaledPage>
  )
}
