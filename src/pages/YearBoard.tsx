import { useMemo, useRef } from 'react'
import PdfTools from '../components/PdfTools'
import { CumLine, GroupedBars, Legend } from '../components/StatCharts'
import { useBalances } from '../lib/useBalances'
import { useSettings } from '../lib/data'
import { computeSeries } from '../lib/seriesLedger'
import { rangeOf } from '../lib/weekLedger'
import { be, fmtBaht } from '../lib/money'

const m = (x: number) => fmtBaht(x, { dec: false })

/**
 * บอร์ดรายปี: สถิติและกราฟรายรับ-รายจ่ายของทั้งปีในแผ่นเดียว — ยอดรวม · แท่งรายเดือน · เส้นสะสมรายสัปดาห์ · ตารางรายเดือน
 * ใช้ตัวคำนวณเดียวกับหน้า “สรุป/แดชบอร์ด” (เงินหมุนเวียน) จึงตัวเลขตรงกัน
 */
export default function YearBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const { settings } = useSettings()
  const { input } = useBalances(year)
  const paper = useRef<HTMLDivElement>(null)
  const months = useMemo(() => computeSeries({ ...input, range: rangeOf('year', year) }, 'year'), [input, year])
  const weeks = useMemo(() => computeSeries({ ...input, range: rangeOf('year', year) }, 'month'), [input, year])
  const inn = months.reduce((a, x) => a + x.inTotal, 0), out = months.reduce((a, x) => a + x.outTotal, 0)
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, textAlign: 'center' }}>
          <div style={{ border: '1px solid #1b8a4b', borderRadius: 8, padding: 4 }}><small>รับทั้งปี</small><br /><b style={{ color: '#1b8a4b' }}>{m(inn)}</b></div>
          <div style={{ border: '1px solid #b3261e', borderRadius: 8, padding: 4 }}><small>จ่ายทั้งปี</small><br /><b style={{ color: '#b3261e' }}>{m(out)}</b></div>
          <div style={{ border: '1px solid #1a2b4c', borderRadius: 8, padding: 4 }}><small>สุทธิ</small><br /><b style={{ color: inn - out < 0 ? '#b3261e' : '#1a2b4c' }}>{m(inn - out)}</b></div>
        </div>
        <section aria-label="กราฟรายเดือน">
          <b>รายรับ-รายจ่ายรายเดือน</b>
          <Legend /><GroupedBars buckets={months} height={200} />
        </section>
        <section aria-label="กราฟสะสมรายสัปดาห์">
          <b>ยอดสุทธิสะสมรายสัปดาห์ตลอดปี</b>
          <CumLine buckets={weeks} height={140} />
        </section>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }} aria-label="ตารางรายเดือน">
          <thead><tr>{['เดือน', 'รับ', 'จ่าย', 'สุทธิ'].map((h) => <th key={h} style={{ border: '1px solid #9aa6bd', background: '#e8eef9', padding: 3 }}>{h}</th>)}</tr></thead>
          <tbody>
            {months.map((x) => <tr key={x.from}><td style={{ border: '1px solid #9aa6bd', padding: '2px 5px' }}>{x.label}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', color: '#1b8a4b' }}>{m(x.inTotal)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', color: '#b3261e' }}>{m(x.outTotal)}</td><td className="num" style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', fontWeight: 700 }}>{m(x.balance)}</td></tr>)}
            <tr><td style={{ border: '1px solid #9aa6bd', padding: '2px 5px', fontWeight: 800 }}>รวม</td><td style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', fontWeight: 800 }}>{m(inn)}</td><td style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', fontWeight: 800 }}>{m(out)}</td><td style={{ border: '1px solid #9aa6bd', padding: '2px 5px', textAlign: 'right', fontWeight: 800 }}>{m(inn - out)}</td></tr>
          </tbody>
        </table>
        <p className="muted small" style={{ margin: 0 }}>เฉพาะเงินหมุนเวียน นับตามใบรับ-จ่ายรายสัปดาห์เดียวกับหน้า “สรุป”</p>
      </div>
    </div>
  )
}
