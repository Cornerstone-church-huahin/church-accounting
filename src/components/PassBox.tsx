import { useMemo, useState } from 'react'
import { useExpenseCats, useExpenses, useIncome, useIncomeTypes } from '../lib/data'
import { isPassExpense, isPassIncome } from '../lib/passThrough'
import { fmtBaht, fmtDate } from '../lib/money'

/** กล่อง “เงินผ่านบัญชี”: รับมา − คืนแล้ว = ค้างคืน (ไม่ใช่รายรับ/รายจ่าย ไม่นับในยอดอื่น) — ไม่มีรายการ = ไม่แสดง */
export default function PassBox() {
  const types = useIncomeTypes(), cats = useExpenseCats()
  const i1 = useIncome(2025), i2 = useIncome(2026), i3 = useIncome(2027)
  const e1 = useExpenses(2025), e2 = useExpenses(2026), e3 = useExpenses(2027)
  const [open, setOpen] = useState(false)
  const d = useMemo(() => {
    const uniq = <T extends { id: string; updated: number }>(l: T[]) => { const o = new Map<string, T>(); for (const x of l) { const p = o.get(x.id); if (!p || x.updated >= p.updated) o.set(x.id, x) } return [...o.values()] }
    const ins = uniq([...i1.items, ...i2.items, ...i3.items]).filter((x) => !x.deleted && !x.roundId && isPassIncome(types.list, x))
    const outs = uniq([...e1.items, ...e2.items, ...e3.items]).filter((x) => !x.deleted && !x.fundId && isPassExpense(cats.list, x))
    const rows = [
      ...ins.map((x) => ({ id: x.id, date: x.date, text: x.note || types.list.find((t) => t.id === x.typeId)?.name || 'รับเงินผ่านบัญชี', amt: x.amount, dir: 'in' as const, who: '' })),
      ...outs.map((x) => ({ id: x.id, date: x.paidDate ?? x.date, text: x.desc, amt: x.amount, dir: 'out' as const, who: x.biller || x.who || '', open: x.status !== 'paid' })),
    ].sort((a, b) => b.date.localeCompare(a.date))
    const inn = ins.reduce((s, x) => s + x.amount, 0), out = outs.reduce((s, x) => s + x.amount, 0)
    return { rows, inn, out, left: inn - out }
  }, [i1.items, i2.items, i3.items, e1.items, e2.items, e3.items, types.list, cats.list])
  if (d.rows.length === 0) return null
  return (
    <section className="no-print" aria-label="เงินผ่านบัญชี" style={{ border: '2px solid #64748b', background: '#f1f5f9', borderRadius: 10, padding: '8px 10px', margin: '8px 0' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
        <b>💳 เงินผ่านบัญชี {open ? '▼' : '▶'}</b> <span className="small muted">ไม่ใช่รายรับ/รายจ่าย · ไม่นับในยอดอื่น</span>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
          <span>รับมา <b>{fmtBaht(d.inn)}</b></span><span>คืนแล้ว <b>{fmtBaht(d.out)}</b></span>
          <span style={{ color: d.left > 0 ? '#b45309' : '#166534', fontWeight: 800 }}>{d.left > 0 ? `ค้างคืน ${fmtBaht(d.left)}` : d.left < 0 ? `คืนเกิน ${fmtBaht(-d.left)}` : '✓ คืนครบแล้ว'}</span>
        </div>
      </button>
      {open && (
        <ul className="list" style={{ marginTop: 6 }}>
          {d.rows.map((r) => (
            <li key={r.id} className="item"><span className="grow">{fmtDate(r.date)} · {r.text}<br /><span className="small muted">{r.dir === 'in' ? '⬇ รับเข้าบัญชี' : `⬆ คืนเงิน${r.who ? ` · ${r.who}` : ''}${'open' in r && r.open ? ' · ยังไม่จ่าย' : ''}`}</span></span><b style={{ color: r.dir === 'in' ? '#166534' : '#b91c1c' }}>{r.dir === 'in' ? '+' : '−'}{fmtBaht(r.amt)}</b></li>
          ))}
        </ul>
      )}
    </section>
  )
}
