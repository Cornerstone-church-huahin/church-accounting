import { useMemo, useRef } from 'react'
import PdfTools from '../components/PdfTools'
import { CumLine, GroupedBars, Legend } from '../components/StatCharts'
import { useBalances } from '../lib/useBalances'
import { useLoans, useSettings } from '../lib/data'
import { loanBalance } from '../lib/loans'
import { computeSeries } from '../lib/seriesLedger'
import { rangeOf } from '../lib/weekLedger'
import { be, fmtBaht } from '../lib/money'
import { yearFileName } from '../lib/boardName'
import { fundYear, yearStory } from '../lib/yearBoard'

const m = (x: number) => fmtBaht(x, { dec: false })

/**
 * บอร์ดรายปี: สถิติและกราฟรายรับ-รายจ่ายของทั้งปีในแผ่นเดียว — ยอดรวม · แท่งรายเดือน · เส้นสะสมรายสัปดาห์ · ตารางรายเดือน
 * ใช้ตัวคำนวณเดียวกับหน้า “สรุป/แดชบอร์ด” (เงินหมุนเวียน) จึงตัวเลขตรงกัน
 */
export default function YearBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const { settings } = useSettings()
  const { input, balances: bal } = useBalances(year)
  const paper = useRef<HTMLDivElement>(null)
  const loans = useLoans()
  const range = useMemo(() => rangeOf('year', year), [year])
  const months = useMemo(() => computeSeries({ ...input, range }, 'year'), [input, range])
  const weeks = useMemo(() => computeSeries({ ...input, range }, 'month'), [input, range])
  const fy = useMemo(() => fundYear(bal.funds, input.types, year), [bal.funds, input.types, year])
  const fm = fy.monthly
  const inn = months.reduce((a, x) => a + x.inTotal, 0), out = months.reduce((a, x) => a + x.outTotal, 0)
  const fundIn = fy.total.inn, fundOut = fy.total.out
  const circNet = inn - out
  // เงินยืมที่ยังค้าง จัดกลุ่มตามผู้ยืม (กองทุน/เงินหมุนเวียน) — ผู้ให้ยืมที่เป็นบุคคลรวมเป็น “บุคคลภายนอก” ไม่แสดงชื่อ
  const debts = useMemo(() => {
    const m2 = new Map<string, { name: string; inner: number; outer: number }>()
    for (const l of loans.items) {
      if (l.deleted) continue
      const bal = loanBalance(l); if (bal <= 0) continue
      const key = l.borrower ?? '', name = key === 'own' ? 'เงินหมุนเวียน' : key ? bal_name(key) : '(ไม่ระบุ)'
      const r = m2.get(key) ?? { name, inner: 0, outer: 0 }
      if (l.lender.kind === 'person') r.outer += bal; else r.inner += bal
      m2.set(key, r)
    }
    return [...m2.values()]
    function bal_name(id: string) { return bal.funds.find((f) => f.id === id)?.name ?? 'กองทุนอื่น' }
  }, [loans.items, bal.funds])
  const story = yearStory({ circNet, fundBalance: bal.fundTotal, total: bal.total }, (n) => m(n))
  const church = settings.churchName.split(' ')[0]
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <PdfTools els={() => (paper.current ? [paper.current] : [])} file={yearFileName(year)} title={`บอร์ดรายปี ${be(year)}`} label="บอร์ดรายปี" />
      <div ref={paper} style={{ background: '#fff', color: '#111', border: '1px solid #c3cbdb', borderRadius: 8, padding: 10, display: 'grid', gap: 10, marginTop: 8 }}>
        <div style={{ textAlign: 'center', background: '#1a2b4c', color: '#fff', borderRadius: 10, padding: '8px 6px', borderBottom: '5px solid #d4af37' }}>
          <div style={{ fontSize: 13 }}>{church}</div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>📊 บอร์ดสถิติรายรับ-รายจ่าย</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#ffd978' }}>ปี {be(year)}</div>
        </div>
        <div style={{ border: '2.5px solid #1a2b4c', borderRadius: 10, background: '#f4f7fd', padding: '6px 10px' }}>
          <b style={{ color: '#1a2b4c' }}>■ 1) เงินหมุนเวียน</b> <small className="muted">เงินที่คริสตจักรบริหารจัดการ ใช้จ่ายประจำ</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>รับในปีนี้</span><span className="num">{m(inn)}</span><span>จ่ายในปีนี้</span><span className="num">{m(out)}</span><b>ผลต่างในปีนี้ (รับ − จ่าย)</b><b className="num" style={{ color: circNet < 0 ? '#b3261e' : '#1b7f4b' }}>{m(circNet)}</b></div>
        </div>
        <div style={{ border: '2.5px solid #b8860b', borderRadius: 10, background: '#fff8e6', padding: '6px 10px' }}>
          <b style={{ color: '#b8860b' }}>▲ 2) เงินกองทุน</b> <small className="muted">เงินวัตถุประสงค์ที่คริสตจักรเก็บรักษาไว้ (เก็บสะสมมาตั้งแต่ก่อนปีนี้)</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>เงินกองทุนยกมาต้นปี</span><span className="num">{m(fy.total.start)}</span><span>+ รับถวายเข้ากองทุนในปีนี้</span><span className="num">{m(fundIn)}</span><span>− จ่ายออกจากกองทุนในปีนี้</span><span className="num">{m(fundOut)}</span>{fy.total.other !== 0 && <><span>± เงินยืมระหว่างกอง/รายการอื่น</span><span className="num">{m(fy.total.other)}</span></>}<b>= เงินกองทุนคงเหลือจริง ณ วันนี้</b><b className="num" style={{ color: bal.fundTotal < 0 ? '#b3261e' : '#1b7f4b' }}>{m(bal.fundTotal)}</b></div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 6 }} aria-label="เงินกองทุนแยกรายกองทุน">
            <thead><tr>{['กองทุน', 'ยกมาต้นปี', 'รับ', 'จ่าย', 'ยืม ±', 'คงเหลือ'].map((h) => <th key={h} style={{ border: '1px solid #c9b46a', background: '#f6e3b0', padding: 2 }}>{h}</th>)}</tr></thead>
            <tbody>{fy.rows.filter((r) => r.start || r.inn || r.out || r.other || r.end).map((r) => <tr key={r.id}><td style={{ border: '1px solid #c9b46a', padding: '1px 4px' }}>{r.name}</td>{[r.start, r.inn, r.out, r.other, r.end].map((v, i) => <td key={i} className="num" style={{ border: '1px solid #c9b46a', padding: '1px 4px', textAlign: 'right', fontWeight: i === 4 ? 700 : 400, color: v < 0 ? '#b3261e' : undefined }}>{m(v)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <div style={{ border: '2.5px solid #1b7f4b', borderRadius: 10, background: '#eef9f1', padding: '6px 10px' }}>
          <b style={{ color: '#1b7f4b' }}>● ภาพรวมเงินสดทั้งหมด ณ วันนี้</b> <small className="muted">เงินหมุนเวียน + เงินกองทุน</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>เงินหมุนเวียนคงเหลือ</span><span className="num">{m(bal.own.balance)}</span><span>เงินกองทุนคงเหลือ</span><span className="num">{m(bal.fundTotal)}</span><b>รวมเงินสดทั้งหมด</b><b className="num" style={{ color: bal.total < 0 ? '#b3261e' : '#1b7f4b' }}>{m(bal.total)}</b></div>
        </div>
        {debts.length > 0 && (
          <section style={{ border: '2px solid #5b3a8c', borderRadius: 10, background: '#f6f0fc', padding: '6px 10px' }} aria-label="เงินยืมที่ยังค้าง">
            <b style={{ color: '#5b3a8c' }}>🔗 เงินยืมที่ยังค้าง</b> <small className="muted">เงินก้อนที่นำมาใช้จ่าย (เช่น ก่อสร้าง) ส่วนหนึ่งเป็นเงินยืม ยังต้องคืน</small>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 4 }}>
              <thead><tr>{['ผู้ยืม', 'ยืมจากกองทุนอื่น/เงินหมุนเวียน', 'ยืมจากบุคคลภายนอก', 'รวมค้าง'].map((h) => <th key={h} style={{ border: '1px solid #b9a6d6', background: '#e7dcf6', padding: 2 }}>{h}</th>)}</tr></thead>
              <tbody>
                {debts.map((r) => <tr key={r.name}><td style={{ border: '1px solid #b9a6d6', padding: '1px 4px' }}>{r.name}</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right' }}>{m(r.inner)}</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right' }}>{m(r.outer)}</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right', fontWeight: 700 }}>{m(r.inner + r.outer)}</td></tr>)}
                <tr style={{ fontWeight: 800 }}><td style={{ border: '1px solid #b9a6d6', padding: '1px 4px' }}>รวม</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right' }}>{m(debts.reduce((a, r) => a + r.inner, 0))}</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right' }}>{m(debts.reduce((a, r) => a + r.outer, 0))}</td><td className="num" style={{ border: '1px solid #b9a6d6', padding: '1px 4px', textAlign: 'right' }}>{m(debts.reduce((a, r) => a + r.inner + r.outer, 0))}</td></tr>
              </tbody>
            </table>
          </section>)}
        <p style={{ margin: 0, padding: '6px 10px', border: '1.5px solid #1a2b4c', borderRadius: 8, background: '#fffbea', fontSize: 14, fontWeight: 700 }} role="status">💬 {story}</p>
        <section aria-label="กราฟรายเดือน">
          <b>รายรับ-รายจ่ายรายเดือน <small className="muted">(เฉพาะเงินหมุนเวียน)</small></b>
          <Legend /><GroupedBars buckets={months} height={200} />
        </section>
        <section aria-label="กราฟสะสมรายสัปดาห์">
          <b>ยอดสุทธิสะสมรายสัปดาห์ในปีนี้ · เฉพาะเงินหมุนเวียน</b>
          <CumLine buckets={weeks} height={130} />
        </section>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }} aria-label="ตารางรายเดือน">
          <thead><tr>{['เดือน', 'หมุนเวียน รับ', 'หมุนเวียน จ่าย', 'หมุนเวียน สุทธิ', 'กองทุน รับถวาย', 'กองทุน จ่ายออก'].map((h) => <th key={h} style={{ border: '1px solid #9aa6bd', background: '#e8eef9', padding: 3 }}>{h}</th>)}</tr></thead>
          <tbody>
            {months.map((x, i) => { const c = (v: number, bold = false) => <td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right', fontWeight: bold ? 700 : 400, color: v < 0 ? '#b3261e' : undefined }}>{m(v)}</td>; return <tr key={x.from}><td style={{ border: '1px solid #9aa6bd', padding: '2px 4px' }}>{x.label}</td>{c(x.inTotal)}{c(x.outTotal)}{c(x.balance, true)}{c(fm[i].inn)}{c(fm[i].out)}</tr> })}
            <tr style={{ fontWeight: 800 }}>{[['รวม', 0], [m(inn), 1], [m(out), 1], [m(circNet), 1], [m(fundIn), 1], [m(fundOut), 1]].map(([v, r], i) => <td key={i} className={r ? 'num' : undefined} style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: r ? 'right' : undefined }}>{v}</td>)}</tr>
          </tbody>
        </table>
        <p className="muted small" style={{ margin: 0 }}>เงินคงเหลือตรงกับช่อง หมุนเวียน/กองทุน/รวมเงินสด หน้าแรก · เงินกองทุนในตารางไม่นับยอดยกมา เงินยืมระหว่างกอง และเงินกิจกรรม (แยกต่างหาก)</p>
      </div>
    </div>
  )
}
