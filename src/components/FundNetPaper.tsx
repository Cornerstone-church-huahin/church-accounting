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
  return (
    <>
      <SheetTitle color={TEAL} church={church} title="กองทุนที่ถูกยืม: เงินตั้งต้น · ถูกยืม · ใช้คืน · ยอดสุทธิ" sub={`ข้อมูล ณ ${fmtDate(asOf)}`} />
      <div style={{ ...keep, background: '#e6f4f1', border: `1.5px solid ${TEAL}`, borderRadius: 8, padding: '5px 10px', fontSize: 13, lineHeight: 1.45 }}>
        กองทุนที่เงินสดเป็น 0 เพราะ <b>ให้กองทุนอื่นยืมไป</b> ไม่ได้แปลว่าเงินหายหรือหมด — ยังมีสิทธิ์รับคืน · ส่วนกองทุนที่ยืมมาใช้จะมียอด <b>ต้องคืน</b> ติดอยู่
      </div>
      {(() => {
        const ln = (r: NetRow) => { const ls = loans.filter((l) => !l.deleted && l.lender.kind === 'fund' && l.lender.fundId === r.id); const out = ls.reduce((t, l) => t + l.principal, 0); return { out, back: ls.reduce((t, l) => t + l.repayments.reduce((u, x) => u + x.amount, 0), 0) } }
        const th: React.CSSProperties = { padding: '4px 6px', textAlign: 'right' }, td: React.CSSProperties = { padding: '4px 6px', textAlign: 'right', borderBottom: '1px solid #cfe3df' }
        return (
          <>
            <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8, color: TEAL }}>กองทุนที่ถูกยืมเงินไป</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead><tr style={{ ...keep, background: TEAL, color: '#fff', fontSize: 12.5 }}><th style={{ ...th, textAlign: 'left' }}>กองทุน</th><th style={th}>เงินตั้งต้น</th><th style={th}>ถูกยืม</th><th style={th}>ใช้คืน</th><th style={th}>ยอดสุทธิ<br /><span style={{ fontWeight: 400, fontSize: 10.5 }}>(ถูกยืม − ใช้คืน = ยังรอรับคืน)</span></th></tr></thead>
              <tbody>{lenders.length === 0 ? <tr><td colSpan={5} style={{ ...td, textAlign: 'center', color: '#777' }}>ไม่มีกองทุนที่ถูกยืม</td></tr> : lenders.map((r, i) => { const x = ln(r); return <tr key={r.id} style={{ ...keep, background: i % 2 ? '#f4faf8' : '#fff' }}><td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{r.name}</td><td style={{ ...td, color: r.opening ? '#111' : '#888' }}>{r.opening ? m(r.opening) : '–'}</td><td style={td}>{m(x.out)}</td><td style={{ ...td, color: x.back ? '#1b6b3a' : '#888', fontWeight: x.back ? 700 : 400 }}>{x.back ? m(x.back) : '–'}</td><td style={{ ...td, fontWeight: 800, color: '#b3261e' }}>{m(x.out - x.back)}</td></tr> })}</tbody>
              <tfoot><tr style={{ ...keep, background: '#dff1ed', fontWeight: 800 }}><td style={{ ...td, textAlign: 'left' }}>รวม</td><td style={td}>{m(lenders.reduce((t, r) => t + r.opening, 0))}</td><td style={td}>{m(lenders.reduce((t, r) => t + ln(r).out, 0))}</td><td style={td}>{m(lenders.reduce((t, r) => t + ln(r).back, 0))}</td><td style={{ ...td, color: '#b3261e' }}>{m(lenders.reduce((t, r) => t + ln(r).out - ln(r).back, 0))}</td></tr></tfoot>
            </table>
            {rows.some((r) => r.owed > 0) && <>
              <div style={{ fontWeight: 800, fontSize: 14, marginTop: 10, color: '#b3261e' }}>กองทุนที่ยืมมาใช้</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead><tr style={{ ...keep, background: '#b3261e', color: '#fff', fontSize: 12.5 }}><th style={{ ...th, textAlign: 'left' }}>กองทุน</th><th style={th}>เงินสดในกอง</th><th style={th}>ยืมมาทั้งหมด</th><th style={th}>คืนแล้ว</th><th style={th}>ยังต้องคืน</th></tr></thead>
                <tbody>{rows.filter((r) => r.owed > 0).map((r, i) => { const bs = loans.filter((l) => !l.deleted && l.borrower === r.id); const inn = bs.reduce((t, l) => t + l.principal, 0); const bk = bs.reduce((t, l) => t + l.repayments.reduce((u, x) => u + x.amount, 0), 0); return <tr key={r.id} style={{ ...keep, background: i % 2 ? '#fdf3f2' : '#fff' }}><td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{r.name}</td><td style={{ ...td, color: r.balance < 0 ? '#b3261e' : '#111' }}>{sg(r.balance)}</td><td style={td}>{m(inn)}</td><td style={{ ...td, color: bk ? '#1b6b3a' : '#888' }}>{bk ? m(bk) : '–'}</td><td style={{ ...td, fontWeight: 800, color: '#b3261e' }}>{m(r.owed)}</td></tr> })}</tbody>
              </table>
            </>}
          </>
        )
      })()}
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
      <div style={{ fontSize: 11, color: '#444', marginTop: 'auto', paddingBottom: 18 }}>ยอดสุทธิ = เงินที่ถูกยืมไป − เงินที่ใช้คืนแล้ว (ยังเป็นสิทธิ์ของกองทุนนั้น) · ตัวเลขชุดเดียวกับหน้ากองทุนและหนี้ภายใน ไม่แก้ยอดเงินจริง</div>
    </>
  )
}
