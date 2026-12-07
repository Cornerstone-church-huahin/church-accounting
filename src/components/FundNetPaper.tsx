import SheetTitle from './SheetTitle'
import { fmtBaht, fmtDate } from '../lib/money'
import { loanBalance } from '../lib/loans'
import type { Loan } from '../lib/types'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const sg = (x: number) => `${x < 0 ? '−' : ''}${m(Math.abs(x))}`
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
const TEAL = '#0f766e'
export interface NetRow { id: string; name: string; opening: number; balance: number; lent: number; owed: number; net: number; /** คืนแล้ว: ได้รับคืนจากผู้ยืม (+) หรือคืนให้ผู้ให้ยืมไปแล้ว (−) */ repaid: number; /** เพิ่ม/ลดจากเงินตั้งต้นถึงตอนนี้ */ change: number }

/** คำนวณยอดสุทธิต่อกองทุน: เงินสดในกอง + ให้ยืมไปรอรับคืน − ยืมมาต้องคืน (เงินยืมจากบุคคล/กองทุน) */
export function netRows(funds: { id: string; name: string; opening: number; balance: number }[], loans: Loan[], asOf?: string): NetRow[] {
  return funds.map((f) => {
    const lent = loans.filter((l) => !l.deleted && l.lender.kind === 'fund' && l.lender.fundId === f.id).reduce((s, l) => s + loanBalance(l, asOf), 0)
    const owed = loans.filter((l) => !l.deleted && l.borrower === f.id).reduce((s, l) => s + loanBalance(l, asOf), 0)
    const paid = (l: Loan) => l.repayments.filter((x) => !asOf || x.date <= asOf).reduce((t, x) => t + x.amount, 0)
    const repaid = loans.filter((l) => !l.deleted && l.lender.kind === 'fund' && l.lender.fundId === f.id).reduce((s, l) => s + paid(l), 0) - loans.filter((l) => !l.deleted && l.borrower === f.id).reduce((s, l) => s + paid(l), 0)
    return { id: f.id, name: f.name, opening: f.opening, balance: f.balance, lent, owed, net: f.balance + lent - owed, repaid, change: f.balance - f.opening }
  })
}

/**
 * แผ่นใหม่ (ทดลองดู ไม่แทนแผ่นเดิม): "ยอดสิทธิ์ของกองทุนรวมเงินที่ให้ยืมไป" — กองทุนที่ถูกยืมเงินจนเหลือ 0 ยังมีสิทธิ์รับคืน ·
 * กองทุนที่ยืมมาใช้ มียอดต้องคืน · พร้อมเรื่องเล่ารายกองทุนที่ให้ยืม
 */
export default function FundNetPaper({ church, asOf, rows, loans, nameOf }: { church: string; asOf: string; rows: NetRow[]; loans: Loan[]; nameOf: (id?: string) => string }) {
  const lenders = rows.filter((r) => r.lent > 0)
  const totNet = rows.reduce((s, r) => s + r.net, 0), totCash = rows.reduce((s, r) => s + r.balance, 0)
  return (
    <>
      <SheetTitle color={TEAL} church={church} title="ยอดสิทธิ์ของแต่ละกองทุน (รวมเงินที่ให้ยืมไป)" sub={`ข้อมูล ณ ${fmtDate(asOf)}`} />
      <div style={{ ...keep, background: '#e6f4f1', border: `1.5px solid ${TEAL}`, borderRadius: 8, padding: '5px 10px', fontSize: 13, lineHeight: 1.45 }}>
        กองทุนที่เงินสดเป็น 0 เพราะ <b>ให้กองทุนอื่นยืมไป</b> ไม่ได้แปลว่าเงินหายหรือหมด — ยังมีสิทธิ์รับคืน · ส่วนกองทุนที่ยืมมาใช้จะมียอด <b>ต้องคืน</b> ติดอยู่
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, marginTop: 6 }}>
        <thead><tr style={{ ...keep, background: TEAL, color: '#fff', fontSize: 11.5 }}>
          <th style={{ padding: '3px 4px', textAlign: 'left' }}>กองทุน</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>เงินตั้งต้น</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>คืนแล้ว</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>เพิ่ม/ลด<br />จากตั้งต้น</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>เงินสด<br />ในกอง</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>ให้ยืม(+)/ยืม(−)<br />รอรับ/ต้องคืน</th><th style={{ padding: '3px 4px', textAlign: 'right' }}>= ยอดสิทธิ์</th>
        </tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id} style={{ ...keep, background: i % 2 ? '#f4faf8' : '#fff', borderBottom: '1px solid #cfe3df' }}>
          <td style={{ padding: '3px 4px', fontWeight: 700 }}>{r.name}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', color: r.opening ? '#111' : '#888' }}>{r.opening ? m(r.opening) : '–'}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', color: r.repaid > 0 ? '#1b6b3a' : r.repaid < 0 ? '#b3261e' : '#888', fontWeight: r.repaid ? 700 : 400 }}>{r.repaid ? `${r.repaid > 0 ? '+' : '−'}${m(Math.abs(r.repaid))}` : '–'}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', color: r.change < 0 ? '#b3261e' : r.change > 0 ? '#1b6b3a' : '#888' }}>{r.change ? `${r.change > 0 ? '+' : '−'}${m(Math.abs(r.change))}` : '–'}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', color: r.balance < 0 ? '#b3261e' : '#111' }}>{sg(r.balance)}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', fontWeight: 700 }}>{r.lent || r.owed ? <>{r.lent ? <span style={{ color: TEAL }}>+{m(r.lent)}</span> : null}{r.lent && r.owed ? ' ' : ''}{r.owed ? <span style={{ color: '#b3261e' }}>−{m(r.owed)}</span> : null}</> : <span style={{ color: '#888', fontWeight: 400 }}>–</span>}</td>
          <td style={{ padding: '3px 4px', textAlign: 'right', fontWeight: 800, color: r.net < 0 ? '#b3261e' : '#111' }}>{sg(r.net)}</td>
        </tr>)}</tbody>
        <tfoot><tr style={{ ...keep, background: '#dff1ed', fontWeight: 800 }}><td style={{ padding: '4px 4px' }}>รวมทุกกองทุน</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>{m(rows.reduce((s, r) => s + r.opening, 0))}</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>{sg(rows.reduce((s, r) => s + r.repaid, 0))}</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>{sg(rows.reduce((s, r) => s + r.change, 0))}</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>{sg(totCash)}</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>+{m(rows.reduce((s, r) => s + r.lent, 0))} −{m(rows.reduce((s, r) => s + r.owed, 0))}</td><td style={{ padding: '4px 4px', textAlign: 'right' }}>{sg(totNet)}</td></tr></tfoot>
      </table>
      {lenders.length > 0 && <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8, color: TEAL }}>เรื่องเงินที่ให้ยืมไป</div>}
      {lenders.map((r) => {
        const ls = loans.filter((l) => !l.deleted && l.lender.kind === 'fund' && l.lender.fundId === r.id)
        const out = ls.reduce((s, l) => s + l.principal, 0), back = ls.reduce((s, l) => s + l.repayments.reduce((t, x) => t + x.amount, 0), 0)
        return (
          <div key={r.id} style={{ ...keep, border: `1.5px solid ${TEAL}`, borderRadius: 8, padding: '5px 9px', margin: '4px 0', fontSize: 13, lineHeight: 1.5 }}>
            <b>{r.name}</b>: ให้ยืมไปทั้งหมด <b>{m(out)}</b> · คืนมาแล้ว <b style={{ color: '#1b6b3a' }}>{m(back)}</b> · <b style={{ color: '#b3261e' }}>ยังรอรับคืน {m(out - back)}</b>
            {ls.map((l) => <div key={l.id} style={{ fontSize: 12, color: '#333', marginLeft: 8 }}>• {fmtDate(l.date)} ให้ <b>{nameOf(l.borrower)}</b> ยืม {m(l.principal)}{l.repayments.map((x) => ` · คืน ${m(x.amount)} (${fmtDate(x.date)})`).join('')}</div>)}
          </div>
        )
      })}
      <div style={{ fontSize: 11, color: '#444', marginTop: 'auto', paddingBottom: 18 }}>คืนแล้ว + คือได้รับคืนจากผู้ยืม − คือคืนให้ผู้ให้ยืมไปแล้ว · ยอดสิทธิ์ = เงินสดในกอง + ให้ยืมไปรอรับคืน − ยืมมาต้องคืน · ตัวเลขชุดเดียวกับหน้ากองทุนและหนี้ภายใน ไม่แก้ยอดเงินจริง</div>
    </>
  )
}
