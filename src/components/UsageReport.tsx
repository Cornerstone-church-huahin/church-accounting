import { Link } from 'react-router-dom'
import { useActivityLog, useCalendar, useExpenses, useFoodSlots, useIncome, useRoomChat, useTripLogs, useVisits } from '../lib/data'
import { countRecent, rankUsage, USAGE_DAYS } from '../lib/usageReport'
import { MEETING_TABS } from '../lib/workTabs'

const WORKS = MEETING_TABS.filter((t) => t.n <= 15)

/** แท็บ 16 › รายงานผลการใช้งานของแต่ละงาน: แถบยาวบอกเปอร์เซ็นต์ งานที่ใช้งานจริงมากสุดอยู่บน (แผ่นแนวตั้งแบบ A4) */
export default function UsageReport() {
  const now = Date.now()
  const year = new Date().getFullYear()
  const cal = useCalendar().list
  const chat = useRoomChat().list
  const income = useIncome(year).items
  const expenses = useExpenses(year).items
  const visits = useVisits(true).items
  const acts = useActivityLog().items
  const trips = useTripLogs().items
  const food = useFoodSlots().items

  const counts = new Map<number, number>()
  const add = (n: number, v: number) => counts.set(n, (counts.get(n) ?? 0) + v)
  for (const w of WORKS) {
    add(w.n, countRecent(cal.filter((x) => x.tab === w.n), now))
    add(w.n, countRecent(chat.filter((x) => x.n === w.n), now))
  }
  add(3, countRecent(income, now) + countRecent(expenses, now))
  add(4, countRecent(visits, now) + countRecent(acts, now) + countRecent(trips, now))
  add(14, countRecent(food, now))
  const rows = rankUsage(WORKS, counts)
  const total = rows.reduce((s, r) => s + r.count, 0)
  const today = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <>
      <div className="page-head no-print"><h1>📈 รายงานผลการใช้งาน</h1><Link to="/" className="mini">‹ หน้าแรก</Link></div>
      <div className="a4page" style={{ background: '#fff', color: '#14213d', maxWidth: 640, margin: '0 auto', padding: '1.2rem 1rem', border: '1px solid #d9d4c7', borderRadius: 10 }}>
        <h2 style={{ textAlign: 'center', margin: 0 }}>รายงานผลการใช้งานของแต่ละงาน</h2>
        <p style={{ textAlign: 'center', margin: '0.2rem 0 0.8rem', fontSize: '0.9rem' }}>ย้อนหลัง {USAGE_DAYS} วัน · ณ วันที่ {today}</p>
        <p style={{ margin: '0 0 0.8rem', fontSize: '0.85rem', color: '#555' }}>แถบยาวแสดงสัดส่วนการใช้งานจริง (บันทึก/แก้ไขข้อมูลในแอป) เทียบกับงานที่ใช้งานมากที่สุด ซึ่งเป็น 100% — เรียงจากมากไปน้อย</p>
        {total === 0 && <p className="empty">ยังไม่มีการใช้งานในช่วงนี้</p>}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {rows.map((r, i) => (
            <li key={r.n}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.95rem' }}>
                <span>{i + 1}. {r.name}</span>
                <span>{r.pct}% <small style={{ fontWeight: 400, color: '#666' }}>({r.count} ครั้ง)</small></span>
              </div>
              <div role="progressbar" aria-valuenow={r.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.name} ${r.pct}%`} style={{ height: 14, background: '#e8e4d8', borderRadius: 7, overflow: 'hidden' }}>
                <div style={{ width: `${r.pct}%`, height: '100%', background: r.pct >= 60 ? '#1f8a4c' : r.pct >= 25 ? '#d4a017' : '#c4332a', borderRadius: 7 }} />
              </div>
            </li>
          ))}
        </ol>
        <p style={{ margin: '0.9rem 0 0', fontSize: '0.8rem', color: '#666' }}>นับจาก: ปฏิทินงาน · แชทห้องงาน · งานเหรัญญิก (รายรับ/รายจ่าย) · งานอภิบาล (เยี่ยม/กิจกรรม/เที่ยวรถ) · งานโรงครัว (ตารางถวาย)</p>
      </div>
    </>
  )
}
