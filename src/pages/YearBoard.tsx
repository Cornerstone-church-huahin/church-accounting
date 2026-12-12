import { useMemo, useRef } from 'react'
import PdfTools from '../components/PdfTools'
import { CumLine, GroupedBars, Legend } from '../components/StatCharts'
import { useBalances } from '../lib/useBalances'
import { useSettings } from '../lib/data'
import { computeSeries } from '../lib/seriesLedger'
import { rangeOf } from '../lib/weekLedger'
import { be, fmtBaht } from '../lib/money'
import { yearStory, yearTotals } from '../lib/yearBoard'

const m = (x: number) => fmtBaht(x, { dec: false })

/**
 * บอร์ดรายปี: สถิติและกราฟรายรับ-รายจ่ายของทั้งปีในแผ่นเดียว — ยอดรวม · แท่งรายเดือน · เส้นสะสมรายสัปดาห์ · ตารางรายเดือน
 * ใช้ตัวคำนวณเดียวกับหน้า “สรุป/แดชบอร์ด” (เงินหมุนเวียน) จึงตัวเลขตรงกัน
 */
export default function YearBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const { settings } = useSettings()
  const { input } = useBalances(year)
  const paper = useRef<HTMLDivElement>(null)
  const range = useMemo(() => rangeOf('year', year), [year])
  const months = useMemo(() => computeSeries({ ...input, range }, 'year'), [input, range])
  const monthsAll = useMemo(() => computeSeries({ ...input, range, withFunds: true }, 'year'), [input, range]) // รวมกองทุน
  const weeks = useMemo(() => computeSeries({ ...input, range }, 'month'), [input, range])
  const weeksAll = useMemo(() => computeSeries({ ...input, range, withFunds: true }, 'month'), [input, range])
  const inn = months.reduce((a, x) => a + x.inTotal, 0), out = months.reduce((a, x) => a + x.outTotal, 0)
  const allIn = monthsAll.reduce((a, x) => a + x.inTotal, 0), allOut = monthsAll.reduce((a, x) => a + x.outTotal, 0)
  const tot = yearTotals(inn, out, allIn, allOut)
  const fundIn = allIn - inn, fundOut = allOut - out
  const story = yearStory(tot, (n) => m(n))
  const church = settings.churchName.split(' ')[0]
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <PdfTools els={() => (paper.current ? [paper.current] : [])} file={`board-year-${year}.pdf`} title={`บอร์ดรายปี ${be(year)}`} label="บอร์ดรายปี" />
      <div ref={paper} style={{ background: '#fff', color: '#111', border: '1px solid #c3cbdb', borderRadius: 8, padding: 10, display: 'grid', gap: 10, marginTop: 8 }}>
        <div style={{ textAlign: 'center', background: '#1a2b4c', color: '#fff', borderRadius: 10, padding: '8px 6px', borderBottom: '5px solid #d4af37' }}>
          <div style={{ fontSize: 13 }}>{church}</div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>📊 บอร์ดสถิติรายรับ-รายจ่าย</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#ffd978' }}>ปี {be(year)}</div>
        </div>
        <div style={{ border: '2.5px solid #1a2b4c', borderRadius: 10, background: '#f4f7fd', padding: '6px 10px' }}>
          <b style={{ color: '#1a2b4c' }}>■ 1) เงินหมุนเวียน</b> <small className="muted">เงินที่คริสตจักรบริหารจัดการ ใช้จ่ายประจำ</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>รับ</span><span className="num">{m(inn)}</span><span>จ่าย</span><span className="num">{m(out)}</span><b>ผลต่าง (รับ − จ่าย)</b><b className="num" style={{ color: { n: tot.circNet, t: m(tot.circNet) }.n < 0 ? '#b3261e' : '#1b7f4b' }}>{{ n: tot.circNet, t: m(tot.circNet) }.t}</b></div>
        </div>
        <div style={{ border: '2.5px solid #b8860b', borderRadius: 10, background: '#fff8e6', padding: '6px 10px' }}>
          <b style={{ color: '#b8860b' }}>▲ 2) เงินกองทุน</b> <small className="muted">เงินวัตถุประสงค์ที่คริสตจักรเก็บรักษาไว้ ใช้ได้ตามวัตถุประสงค์ของกองทุน</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>รับเข้ากองทุน</span><span className="num">{m(fundIn)}</span><span>จ่ายออกจากกองทุน</span><span className="num">{m(fundOut)}</span><b>ผลต่าง (รับ − จ่าย)</b><b className="num" style={{ color: { n: tot.fundNet, t: m(tot.fundNet) }.n < 0 ? '#b3261e' : '#1b7f4b' }}>{{ n: tot.fundNet, t: m(tot.fundNet) }.t}</b></div>
        </div>
        <div style={{ border: '2.5px solid #1b7f4b', borderRadius: 10, background: '#eef9f1', padding: '6px 10px' }}>
          <b style={{ color: '#1b7f4b' }}>● ภาพรวมทั้งหมด (1 + 2)</b> <small className="muted">เงินหมุนเวียน + เงินกองทุน</small>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '1px 12px', fontSize: 14 }}><span>รวมรับ</span><span className="num">{m(allIn)}</span><span>รวมจ่าย</span><span className="num">{m(allOut)}</span><b>ผลต่างภาพรวม</b><b className="num" style={{ color: { n: tot.allNet, t: m(tot.allNet) }.n < 0 ? '#b3261e' : '#1b7f4b' }}>{{ n: tot.allNet, t: m(tot.allNet) }.t}</b></div>
        </div>
        <p style={{ margin: 0, padding: '6px 10px', border: '1.5px solid #1a2b4c', borderRadius: 8, background: '#fffbea', fontSize: 14, fontWeight: 700 }} role="status">💬 {story}</p>
        <section aria-label="กราฟรายเดือน">
          <b>รายรับ-รายจ่ายรายเดือน <small className="muted">(เฉพาะเงินหมุนเวียน)</small></b>
          <Legend /><GroupedBars buckets={months} height={200} />
        </section>
        <section aria-label="กราฟสะสมรายสัปดาห์">
          <b>ยอดสุทธิสะสมรายสัปดาห์ · เฉพาะเงินหมุนเวียน</b>
          <CumLine buckets={weeks} height={120} />
          <b>ยอดสุทธิสะสมรายสัปดาห์ · ภาพรวม (รวมกองทุน)</b>
          <CumLine buckets={weeksAll} height={120} />
        </section>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }} aria-label="ตารางรายเดือน">
          <thead><tr>{['เดือน', 'หมุนเวียน รับ', 'หมุนเวียน จ่าย', 'หมุนเวียน สุทธิ', 'กองทุน สุทธิ', 'ภาพรวม'].map((h) => <th key={h} style={{ border: '1px solid #9aa6bd', background: '#e8eef9', padding: 3 }}>{h}</th>)}</tr></thead>
          <tbody>
            {months.map((x, i) => { const a = monthsAll[i], fn = (a.inTotal - a.outTotal) - x.balance; const c = (v: number, bold = false) => <td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right', fontWeight: bold ? 700 : 400, color: v < 0 ? '#b3261e' : undefined }}>{m(v)}</td>; return <tr key={x.from}><td style={{ border: '1px solid #9aa6bd', padding: '2px 4px' }}>{x.label}</td>{c(x.inTotal)}{c(x.outTotal)}{c(x.balance, true)}{c(fn)}{c(a.inTotal - a.outTotal, true)}</tr> })}
            <tr style={{ fontWeight: 800 }}><td style={{ border: '1px solid #9aa6bd', padding: '2px 4px' }}>รวม</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right' }}>{m(inn)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right' }}>{m(out)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right' }}>{m(tot.circNet)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right' }}>{m(tot.fundNet)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 4px', textAlign: 'right' }}>{m(tot.allNet)}</td></tr>
          </tbody>
        </table>
        <p className="muted small" style={{ margin: 0 }}>เงินหมุนเวียนนับตามใบรับ-จ่ายรายสัปดาห์เดียวกับหน้า “สรุป” · เงินกองทุน = ส่วนต่างเมื่อรวมกองทุน · ไม่รวมเงินกิจกรรม ซึ่งแยกต่างหาก</p>
      </div>
    </div>
  )
}
