import { useRef, useState } from 'react'
import PdfTools from '../components/PdfTools'
import { BoardNotice } from './Record'
import { monthFileName, weekFileName } from '../lib/boardName'
import { be, monthName, monthOf, sundaysOf, todayISO } from '../lib/money'

/**
 * บอร์ดรายเดือน: เลือกเดือน → ได้ใบสำหรับติดบอร์ดของทุกสัปดาห์ในเดือนนั้นต่อกัน
 * กดดาวน์โหลด/แชร์/พิมพ์ครั้งเดียวได้ทุกแผ่น (ใบเดียวกับ “สำหรับติดบอร์ดประกาศ” รายสัปดาห์)
 */
export default function MonthBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const today = todayISO()
  const [m, setM] = useState(() => (Number(today.slice(0, 4)) === year ? monthOf(today) : 1))
  const refs = useRef<Record<string, { current: HTMLDivElement[] }>>({})
  const weeks = sundaysOf(year).filter((d) => monthOf(d) === m)
  const get = (d: string) => (refs.current[d] ??= { current: [] })
  const els = () => weeks.flatMap((d) => get(d).current.filter(Boolean))
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <h2 className="dash__h no-print">🗓️ บอร์ดรายเดือน · {monthName(m)} {be(year)}</h2>
      <div className="mboard__sel no-print" role="group" aria-label="เลือกเดือน">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => <button key={k} type="button" className={`mini${k === m ? ' on' : ''}`} aria-pressed={k === m} onClick={() => setM(k)}>{monthName(k).slice(0, 4)}</button>)}
      </div>
      {weeks.length === 0 ? <p className="empty">ไม่มีวันอาทิตย์ในเดือนนี้</p> : <>
        <PdfTools els={els} file={monthFileName(year, m)} title={`บอร์ด ${monthName(m)} ${be(year)}`} label={`บอร์ดรายเดือน ${monthName(m)}`} />
        <p className="muted small no-print" style={{ margin: '0.2rem 0' }}>มี {weeks.length} สัปดาห์ในเดือนนี้ — ปุ่มด้านบนรวมทุกแผ่นเป็นไฟล์เดียว · แต่ละแผ่นมีปุ่มของตัวเองให้ส่งทีละแผ่น</p>
        {weeks.map((d, i) => (
          <section key={d} aria-label={`สัปดาห์ที่ ${i + 1}`} style={{ marginBottom: 12 }}>
            <b className="no-print">📅 สัปดาห์ที่ {i + 1}</b>
            <PdfTools compact els={() => get(d).current.filter(Boolean)} file={weekFileName(d)} title={`บอร์ดสัปดาห์ที่ ${i + 1} ${monthName(m)} ${be(year)}`} label={`บอร์ดสัปดาห์ที่ ${i + 1}`} />
            <BoardNotice year={year} sunday={d} byCategory noTools pagesRef={get(d)} />
          </section>))}
      </>}
    </div>
  )
}
