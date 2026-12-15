import { useMemo, useState } from 'react'
import { useBalances } from '../lib/useBalances'
import { outLinesOf } from '../lib/report'
import { rangeOf } from '../lib/weekLedger'
import { be, fmtBaht } from '../lib/money'
import { planRows } from '../lib/categoryPlan'

const m = (x: number) => fmtBaht(x, { dec: false })

/**
 * แยกประเภท (ทดสอบ): กราฟแท่งคู่ต่อหมวดรายจ่าย — แดง = งบสมมติ (ตั้งต้น 50,000 ทุกหมวด) · เขียว = รายจ่ายจริงของปีที่ดึงมาใส่ตามหมวด
 * แสดงผลอย่างเดียว ไม่บวก/ลบกับยอดเงินใด ๆ
 */
export default function CategoryPlan({ year, onBack }: { year: number; onBack?: () => void }) {
  const { input } = useBalances(year)
  const [plan, setPlan] = useState(50000)
  const rows = useMemo(() => planRows(outLinesOf(rangeOf('year', year), input), plan), [input, year, plan])
  const max = Math.max(plan, ...rows.map((r) => r.actual), 1)
  const totPlan = rows.filter((r) => r.cat.id !== 'other').length * plan
  const totAct = rows.reduce((a, r) => a + r.actual, 0)
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <h2 className="dash__h">🗂️ แยกประเภท · รายจ่ายปี {be(year)}</h2>
      <p className="muted small" role="note">ทดสอบการแสดงผลเท่านั้น — ไม่บวก/ลบกับเงินจริงใด ๆ · <b style={{ color: '#c0392b' }}>■ แดง</b> = งบสมมติต่อหมวด · <b style={{ color: '#1b8a4b' }}>■ เขียว</b> = รายจ่ายจริงที่ดึงมาใส่ตามหมวด</p>
      <label className="small" style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>งบสมมติต่อหมวด (บาท)
        <input className="input" style={{ maxWidth: 140 }} inputMode="numeric" value={plan} onChange={(e) => setPlan(Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))} />
      </label>
      <div role="img" aria-label="กราฟแท่งแยกประเภท งบสมมติ (แดง) เทียบรายจ่ายจริง (เขียว)" style={{ display: 'grid', gap: 10, margin: '10px 0' }}>
        {rows.map((r) => (
          <div key={r.cat.id}>
            <div className="row row--between small"><b>{r.cat.name}</b><span className="muted">จริง {m(r.actual)}{r.cat.id !== 'other' ? ` / งบ ${m(r.plan)}` : ''}</span></div>
            {r.cat.id !== 'other' && <div style={{ height: 14, background: '#fdecea', borderRadius: 4, marginTop: 3 }}><div style={{ width: `${(r.plan / max) * 100}%`, height: '100%', background: '#d64545', borderRadius: 4 }} /></div>}
            <div style={{ height: 14, background: '#e6f4ea', borderRadius: 4, marginTop: 3 }}><div style={{ width: `${(r.actual / max) * 100}%`, height: '100%', background: '#1b8a4b', borderRadius: 4 }} /></div>
          </div>))}
      </div>
      <p className="small"><b>รวม</b> งบสมมติ {m(totPlan)} · รายจ่ายจริง {m(totAct)} บาท</p>
      <h3 style={{ margin: '14px 0 4px' }}>รายการที่ดึงมาใส่แต่ละหมวด <small className="muted">(ใช้ตรวจว่าจัดหมวดถูกไหม)</small></h3>
      {rows.filter((r) => r.lines.length).map((r) => (
        <details key={r.cat.id} style={{ marginBottom: 4 }}>
          <summary>{r.cat.name} · {r.lines.length} รายการ · {m(r.actual)}</summary>
          <ul className="list small">{r.lines.map((l) => <li key={l.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{l.desc}{l.catLabel ? <span className="muted"> · {l.catLabel}</span> : null}</span><b className="num">{fmtBaht(l.amount)}</b></li>)}</ul>
        </details>))}
      <p className="muted small">จัดหมวดจากคำในชื่อรายการ เช่น “เงินเดือน” → ตอบแทน ศบ. · “น้ำมัน” → ค่าเดินทาง · ที่ไม่เข้าหมวดไหนอยู่ใน “อื่น ๆ”</p>
    </div>
  )
}
