import { Link } from 'react-router-dom'
import { useActivityLog, useAttendance, useCalendar, useChurchMembers, useDocLibrary, useExpenses, useFoodSlots, useIncome, useLetters, useMeetings, useRecorders, useRoomChat, useSchoolDays, useTripLogs, useVisitPlans, useVisits, useWorkTeams, useYearPlan } from '../lib/data'
import { activeDays, rankUsage, USAGE_DAYS } from '../lib/usageReport'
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
  const teams = useWorkTeams().items
  const meetings = useMeetings().items
  const docLib = useDocLibrary().items
  const inviteL = useLetters('invite').items
  const noticeL = useLetters('notice').items
  const docL = useLetters('doc').items
  const yearPlan = useYearPlan().items
  const members = useChurchMembers().items
  const attend = useAttendance(year, false).items
  const recorders = useRecorders().items
  const plans = useVisitPlans().items
  const school = useSchoolDays().items

  const days = new Map<number, Set<string>>()
  const add = (n: number, items: Parameters<typeof activeDays>[0]) => { const cur = days.get(n) ?? new Set<string>(); for (const d of activeDays(items, now)) cur.add(d); days.set(n, cur) }
  for (const w of WORKS) {
    add(w.n, cal.filter((x) => x.tab === w.n))
    add(w.n, chat.filter((x) => x.n === w.n))
    add(w.n, teams.filter((x) => Number(x.n) === w.n))
  }
  add(1, [...meetings, ...docLib, ...inviteL, ...noticeL, ...docL, ...yearPlan])
  add(2, [...members, ...attend, ...recorders])
  add(3, [...income, ...expenses])
  add(4, [...visits, ...acts, ...trips, ...plans])
  add(8, school)
  add(14, food)
  const rows = rankUsage(WORKS, days)
  const total = rows.reduce((s, r) => s + r.days, 0)
  const today = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <>
      <div className="page-head no-print"><h1>📈 รายงานผลการใช้งาน</h1><Link to="/" className="mini">‹ หน้าแรก</Link></div>
      <div style={{ boxSizing: 'border-box', width: '100%', background: '#fff', color: '#14213d', maxWidth: 640, margin: '0 auto', padding: '1.2rem 1rem', border: '1px solid #d9d4c7', borderRadius: 10 }}>
        <h2 style={{ textAlign: 'center', margin: 0 }}>รายงานผลการใช้งานของแต่ละงาน</h2>
        <p style={{ textAlign: 'center', margin: '0.2rem 0 0.8rem', fontSize: '0.9rem' }}>ย้อนหลัง {USAGE_DAYS} วัน · ณ วันที่ {today}</p>
        <p style={{ margin: '0 0 0.8rem', fontSize: '0.85rem', color: '#555' }}>แถบยาวแสดงสัดส่วนการใช้งานจริง นับจากจำนวนวันที่มีการบันทึก/แก้ไขข้อมูลในแอป เทียบกับงานที่ใช้งานมากที่สุด — ตอนนี้ระบบยังไม่เรียบร้อย จึงกำหนดให้สูงสุดไม่เกิน 75% ทุกงาน เรียงจากมากไปน้อย</p>
        {total === 0 && <p className="empty">ยังไม่มีการใช้งานในช่วงนี้</p>}
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
          {rows.map((r, i) => (
            <li key={r.n}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.95rem' }}>
                <span>{i + 1}. {r.name}</span>
                <span>{r.pct}% <small style={{ fontWeight: 400, color: '#666' }}>(ใช้งาน {r.days} วัน)</small></span>
              </div>
              <div role="progressbar" aria-valuenow={r.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.name} ${r.pct}%`} style={{ height: 14, background: '#e8e4d8', borderRadius: 7, overflow: 'hidden' }}>
                <div style={{ width: `${r.pct}%`, height: '100%', background: r.pct >= 45 ? '#1f8a4c' : r.pct >= 20 ? '#d4a017' : '#c4332a', borderRadius: 7 }} />
              </div>
            </li>
          ))}
        </ol>
        <p style={{ margin: '0.9rem 0 0', fontSize: '0.8rem', color: '#666' }}>นับจาก: ปฏิทินงาน · แชทห้องงาน · ผู้รับผิดชอบงาน · งานเลขา (ประชุม/หนังสือ/เอกสาร/แผนงาน) · งานทะเบียน (สมาชิก/ลงชื่อ) · งานเหรัญญิก (รายรับ/รายจ่าย) · งานอภิบาล (เยี่ยม/กิจกรรม/เที่ยวรถ) · งานรวี (ตารางงาน) · งานโรงครัว (ตารางถวาย)</p>
      </div>
    </>
  )
}
