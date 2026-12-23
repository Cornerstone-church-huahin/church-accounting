import { useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import Home, { type HomeTab } from './Home'
import Members from './Members'
import { IconNote } from '../components/Icons'
import WorkTeam from '../components/WorkTeam'
import WorkTerm from '../components/WorkTerm'
import { APP_CREDIT } from '../lib/credit'
import MeetingCenter from './MeetingCenter'
import PastoralMembers from '../components/PastoralMembers'
import VisitTimetable from '../components/VisitTimetable'
import YearPlan from '../components/YearPlan'
import { AdminZone, CheckInTile, MemberHomesMap, VisitHub, VisitLab, useCanViewVisits } from '../components/AdminVisitTools'
import SchoolTimetable from '../components/SchoolTimetable'
import YouthTimetable from '../components/YouthTimetable'
import GraveAccount from '../components/GraveAccount'
import GraveTools from '../components/GraveTools'
import { useVisitPlans, useVisits } from '../lib/data'
import { todayISO } from '../lib/money'
import AnnualPlan from '../components/AnnualPlan'
import InviteLetterPage, { InviteLetterList } from '../components/InviteLetter'
import AdminNotes from '../components/AdminNotes'
import { FlowPage, WorkflowMenu } from '../components/WorkFlow'
import DocLibrary from '../components/DocLibrary'
import FoodRoster from '../components/FoodRoster'
import WorkCalendar from '../components/WorkCalendar'
import MediaPlan from '../components/MediaPlan'
import { can, getMe, isRegistryHelper, myWorks } from '../lib/access'
import { useMembers, useRole } from '../lib/members'
import { canRole, canWork, myRole } from '../lib/access'
import { useYear } from '../lib/year'
import AccountTabs from '../components/AccountTabs'
import ChurchHealth, { HealthButton } from '../components/ChurchHealth'
import WorkBell from '../components/WorkBell'
import AnnounceAdmin from '../components/AnnounceAdmin'
import BalanceStrip from '../components/BalanceStrip'
import Receive from './Receive'
import Pay from './Pay'
import UsageReport from '../components/UsageReport'
import OverviewView from '../components/OverviewView'
import { MEETING_TABS, visibleWorks, workHomePath } from '../lib/workTabs'

/** ปุ่มเปิด/ปิดตารางงานไว้บนสุดของแต่ละหน้า — เปิดดูได้โดยไม่ไปแตะข้อมูล/หน้าเดิมของงานนั้น */
function CalToggle({ n, defaultOpen = false }: { n: number; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="caltoggle no-print">
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>📅 ตารางงาน {open ? '▴' : '▾'}</button>
      {open && <WorkCalendar tab={n} />}
    </div>
  )
}

/**
 * หัวของทุกงาน: ชื่องาน + ปุ่ม ‹ หน้าแรก ตำแหน่งเดียวกันทุกงาน (กลับหน้าแรก = ห้องทำงาน)
 * แอดมิน → กลับหน้าเลือกงานทั้งหมด · ผู้รับผิดชอบงานเดียว (เลขา อนุชน ฯลฯ) → กลับหน้าหลักของงานตัวเอง (เริ่มใหม่ตั้งแต่ต้น)
 */
/** ไฮไลท์ประจำงาน (โรงครัว/มีเดีย/เสริมสร้างผู้นำ): ข้อความสั้นใต้หัวข้อ */
const HIGHLIGHTS: Record<number, string> = {
  14: 'บริหารจัดการคิวถวายอาหารรายสัปดาห์อย่างเป็นระบบ — ติดตามรายการอาหาร จำนวนผู้รับใช้ และสรุปภาพรวมความเพียงพอในแต่ละอาทิตย์ เพื่อการวางแผนและประเมินผลประจำไตรมาสที่ 1 (ม.ค. – มี.ค.)',
  13: 'ศูนย์กลางประสานงานทีมมีเดีย — ติดตามสถานะการผลิตสื่อ ภาพ เสียง และออนไลน์ในแต่ละสัปดาห์ พร้อมเก็บข้อมูลวัดผลการทำงานจริงตลอดไตรมาสที่ 1 (ม.ค. – มี.ค.)',
  15: 'ยกระดับศักยภาพผู้รับใช้และผู้นำคริสตจักร — บันทึกเป้าหมายการเรียนรู้ การลงมือปฏิบัติ และประเมินผลความก้าวหน้าของผู้นำแต่ละด้านตลอดไตรมาสที่ 1 (ม.ค. – มี.ค.)',
}
function WorkHighlight({ n }: { n: number }) {
  const t = HIGHLIGHTS[n]
  return t ? <p className="no-print" role="note" style={{ margin: '0.3rem 0 0.6rem', padding: '0.5rem 0.7rem', background: '#fff8dc', border: '1px solid #e0c36a', borderRadius: 10, fontSize: '0.95rem', lineHeight: 1.5 }}>✨ <b>ไฮไลท์:</b> {t}</p> : null
}
function WorkHead({ n, name, back, extra }: { n: number; name: string; /** ปุ่มพิเศษของห้อง (วางใต้กล่องวาระ เหนือทางลัดวันเกิด/รายงาน) */ extra?: React.ReactNode; /** เปิดขั้นตอนอยู่ในงาน: ปุ่มกลับเป็น หน้าแรกของงาน (ปิดขั้นตอน) แทนหน้าแรกของแอป */ back?: () => void }) {
  const role = useRole() // สิทธิ์/งานที่รับผิดชอบเปลี่ยนเมื่อรายชื่อซิงก์ → วาดใหม่
  const to = workHomePath(myWorks())
  return (
    <>
      <div className="page-head no-print">
        <h1>{name}</h1>
        {can(role, 'settings') && <Link to={`/meeting/${n}/admin`} className="topbar__go" aria-label="สมุดส่วนตัวแอดมิน" title="สมุดส่วนตัวแอดมิน (เห็นเฉพาะแอดมิน)">📔</Link>}
        <WorkBell n={n} />
        {back ? <button type="button" className="mini" onClick={back} aria-label="ไปหน้าแรกของงาน">‹ {name}</button> : myWorks().length === 1 ? null : <Link to={to} state={{ home: Date.now() }} className="mini">‹ หน้าแรก</Link>}
      </div>
      <WorkHighlight n={n} />
      <WorkTeam n={n} name={name} />
      <p className="no-print devnote" role="note" aria-label="หมายเหตุ: อยู่ระหว่างการพัฒนา">
        🚧 <b>อยู่ระหว่างการพัฒนา</b> · {APP_CREDIT}
      </p>
      <WorkTerm n={n} name={name} />
      {extra}
    </>
  )
}

/** รูปแบบมาตรฐานของงานที่ยังไม่มีข้อมูล: บนสุดปุ่ม 📅 ตารางงาน แล้วช่องแท็บ 1–6 — กดช่องไหนเปิดหน้าเต็มของแท็บนั้น (ว่างไว้ก่อน รอพัฒนา) */
/** โครงมาตรฐานของทุกงานที่ยังไม่พัฒนา (รวมงานใหม่): ช่องแรก “รวมสมาชิก” (ทะเบียนชุดเดียวกันทุกงาน) + แท็บว่างรอพัฒนา */
/** แท็บที่ยังไม่ได้สร้าง (“แท็บ 2”…) ไม่แสดงให้ผู้ใช้สับสน */
const isPlaceholderTab = (l: string) => /^แท็บ \d+$/.test(l)
const DEFAULT_LABELS = ['รวมสมาชิก', 'แท็บ 2', 'แท็บ 3', 'แท็บ 4', 'แท็บ 5', 'แท็บ 6']
const TAB_ICONS = ['📋', '📝', '📂', '🗂️', '📌', '📎']
/** ไอคอนของแท็บที่ตั้งชื่อแล้ว */
const NAMED_ICONS: Record<string, string> = { 'งาน/การเยี่ยม (ใหม่)': '🆕', 'ตารางงานรวี': '🗓️', 'แผนงานมีเดีย': '🎬', 'ตารางงานอนุชน': '🗓️', 'บัญชีค่าสุสาน': '⚰️', 'สมาชิก': '👥', 'รวมสมาชิก': '👥', 'งาน/การเยี่ยม': '🗓️', 'บ้านสมาชิก': '🗺️', 'บันทึกเยี่ยม': '📍', 'รายงานเยี่ยม': '📊', 'ถวายมื้อพิเศษ': '🍽️', 'แผนประจำปี': '📅', 'คลังเอกสาร': '🗄️', 'ลำดับงาน': '📋' }
/** ชื่อแท็บของแต่ละงาน (ที่ยังไม่มีข้อมูล) — งานเลขา: การประชุม · งานอภิบาล: สมาชิก / ตารางเยี่ยม */
const WORK_LABELS: Record<number, string[]> = {
  1: ['รวมสมาชิก', 'แท็บ 2', 'แท็บ 3', 'สร้างเอกสาร', 'คลังเอกสาร', 'แผนประจำปี'],
  4: ['รวมสมาชิก', 'บ้านสมาชิก', 'งาน/การเยี่ยม', 'แท็บ 4', 'แท็บ 5', 'แท็บ 6'],
  8: ['รวมสมาชิก', 'ตารางงานรวี', 'แท็บ 3', 'แท็บ 4', 'แท็บ 5', 'แท็บ 6'],
  5: ['รวมสมาชิก', 'บัญชีค่าสุสาน', 'แท็บ 3', 'แท็บ 4', 'แท็บ 5', 'แท็บ 6'],
  9: ['รวมสมาชิก', 'ตารางงานอนุชน', 'แท็บ 3', 'แท็บ 4', 'แท็บ 5', 'แท็บ 6'],
  13: ['รวมสมาชิก', 'แผนงานมีเดีย'], // งานมีเดีย: ไม่แสดงแท็บเปล่า
  14: ['รวมสมาชิก', 'ถวายมื้อพิเศษ'], // งานโรงครัว: ไม่แสดงแท็บเปล่า 4–6
}
/** ความคืบหน้าการพัฒนา: จำนวนแท็บ (จาก 6) ที่ตั้งชื่อ/มีหน้าใช้งานแล้ว — งานที่มีหน้าพิเศษระบุเองตรงนี้ */
const DEV_FIXED: Record<number, number> = { 2: 1, 3: 6 }
export const devDone = (n: number) => DEV_FIXED[n] ?? (WORK_LABELS[n] ?? DEFAULT_LABELS).filter((l) => !/^แท็บ \d+$/.test(l)).length
const labelsOf = (n: number) => WORK_LABELS[n] ?? DEFAULT_LABELS
const iconOf = (label: string, i: number) => NAMED_ICONS[label] ?? TAB_ICONS[i % TAB_ICONS.length]
const TILE_TONES = ['own', 'fund', 'total', 'indebt', 'debt', 'land'] as const

/** หน้าหลักของงาน: ปุ่มตารางงาน + ช่องแท็บ (ลิงก์ไปหน้าเต็มของแต่ละแท็บ ไม่มีเมนูรกบนหน้าลึก) */
function WorkMenu({ n, name }: { n: number; name: string }) {
  const role = useRole()
  const canRoute = useCanViewVisits()
  const showCheckIn = n === 4 && (role === 'admin' || canWork(4, 'edit') || canWork(4, 'view'))
  return (
    <>
      <WorkHead n={n} name={name} />
      <HealthButton n={n} />
      <CalToggle n={n} />
      <nav className="balance-tiles tiletabs no-print" aria-label={`หมวด${name}`}>
        {labelsOf(n).map((l, i) => (isPlaceholderTab(l) ? null : (
          <Link key={l} to={`/meeting/${n}/${i + 1}`} className={`btile btile--${TILE_TONES[i % TILE_TONES.length]}`}>
            <small aria-hidden="true">{iconOf(l, i)}</small><b>{l}</b>
          </Link>
        )))}
        {showCheckIn && <CheckInTile />}
        {n === 4 && canRoute && <Link to="/meeting/4/3/5?solo=1" className="btile btile--fund"><small aria-hidden="true">🧭</small><b>เส้นทางรถ</b></Link>}
      </nav>
      {n === 4 && <AdminZone />}
    </>
  )
}

/** แถบไอคอนเล็กเลขแท็บ (วางไว้แทนบรรทัดชื่องานใต้หัวข้อ ไม่กินพื้นที่เพิ่ม): กดสลับไปแท็บอื่นของงานเดียวกันได้ทันที */
function TabIcons({ n, active, upTo, text = false, right }: { n: number; active: number; upTo: number; text?: boolean; /** ปุ่มพิเศษชิดขวาของแถวไอคอน */ right?: React.ReactNode }) {
  const labels = labelsOf(n)
  return (
    <nav className={`tabicons no-print${text ? ' tabicons--txt' : ''}`} aria-label="ทางลัดแท็บของงานนี้">
      {labels.slice(0, upTo).map((l, i) => (isPlaceholderTab(l) ? null : (
        <Link key={l} to={`/meeting/${n}/${i + 1}`} replace className={`tabicons__i${i + 1 === active ? ' on' : ''}`} aria-label={`${i + 1} ${l}`} aria-current={i + 1 === active ? 'page' : undefined} title={l}>
          <i aria-hidden="true">{i + 1}</i><span aria-hidden="true">{iconOf(l, i)}</span>{text && <em aria-hidden="true">{l}</em>}
        </Link>
      )))}
      {right && <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>{right}</span>}
    </nav>
  )
}

/** งานอภิบาล: ทางลัด 3 หน้าที่เกี่ยวกับการเยี่ยม (วางแผน → บันทึก → รายงาน) แสดงเป็นแถบยาวมีข้อความ ใช้สลับหน้ากันเอง ไม่ต้องกลับเมนูหน้าแรก */
const PASTORAL_PAGES = [
  { id: 'plan', to: '/meeting/4/3', label: 'วางแผน', title: 'วางแผนเยี่ยม', icon: '📅' },
  { id: 'group', to: '/meeting/4/group', label: 'จัดกลุ่ม', title: 'จัดกลุ่มเยี่ยม', icon: '🧺' },
  { id: 'record', to: '/meeting/4/record', label: 'บันทึก/เช็คอิน', title: 'บันทึก/เช็คอิน', icon: '📍' },
  { id: 'report', to: '/meeting/4/report', label: 'รายงาน', title: 'รายงานเยี่ยม', icon: '📊' },
] as const
type PastoralStep = (typeof PASTORAL_PAGES)[number]['id']
/** หน้าแรกของงานอภิบาล (ตารางเยี่ยม): เปิดมาเห็นตารางสัปดาห์ แตะช่องเพื่อใส่คน/สถานที่/บันทึกการเยี่ยม */
function TimetableGate({ mode = 'plan' }: { mode?: 'plan' | 'record' }) {
  const role = useRole()
  return canRole(role, 'detail') || canWork(4, 'view') ? <VisitTimetable mode={mode} /> : <p className="empty">ไม่มีสิทธิ์ดูตารางเยี่ยม</p>
}
function SchoolGate() {
  const role = useRole()
  if (!(canRole(role, 'detail') || canWork(8, 'view'))) return <p className="empty">ไม่มีสิทธิ์ดูตารางงานรวี</p>
  return <SchoolTimetable canEdit={canRole(role, 'settings') || canWork(8, 'calendar')} />
}
function YouthGate() {
  const role = useRole()
  if (!(canRole(role, 'detail') || canWork(9, 'view'))) return <p className="empty">ไม่มีสิทธิ์ดูตารางงานอนุชน</p>
  return <YouthTimetable canEdit={canRole(role, 'settings') || canWork(9, 'calendar')} />
}
function GraveGate() {
  const role = useRole()
  if (!(canRole(role, 'detail') || canWork(5, 'view'))) return <p className="empty">ไม่มีสิทธิ์ดูบัญชีค่าสุสาน</p>
  return <GraveAccount canEdit={role === 'admin'} />
}
function HomesGate() {
  const role = useRole()
  return canRole(role, 'detail') || canWork(4, 'view') ? <MemberHomesMap embedded /> : <p className="empty">ไม่มีสิทธิ์ดูแผนที่บ้านสมาชิก</p>
}
function PastoralBar({ active }: { active: PastoralStep }) {
  const done = useVisits(true).list.filter((v) => v.date === todayISO() && !v.absent && !v.memberId.startsWith('place:')).length // บันทึกเยี่ยมแล้ว (วันนี้) → ป้ายเขียวที่ขั้นรายงาน
  const n = useVisitPlans().of(todayISO()).items.length // จำนวนคนในตะกร้า (ตัวเลขเดียวกัน) ขึ้นที่ขั้นจัดกลุ่มและขั้นบันทึกทุกหน้า
  return (
    <nav className="tabicons tabicons--txt tabicons--arrow tabicons--four no-print" aria-label="วางแผน บันทึก รายงาน">
      {PASTORAL_PAGES.filter((x) => x.id !== 'group').map((x, i) => ( // ขั้น “จัดกลุ่ม” เดิมเลิกใช้ในแถบ (ตารางเยี่ยมทำแทน)
        <Link key={x.id} to={x.to} replace className={`tabicons__i${x.id === active ? ' on' : ''}`} aria-label={x.id === 'record' ? `${x.label} ${n} คน` : x.id === 'report' && done > 0 ? `${x.label} เยี่ยมแล้ว ${done} คน` : x.label} aria-current={x.id === active ? 'page' : undefined}>
          <i aria-hidden="true">{i + 1}</i><span aria-hidden="true">{x.icon}</span><em aria-hidden="true">{x.label}</em>
          {(x.id === 'record') && n > 0 && <b className="tabicons__n" aria-hidden="true"><u>👤</u>{n}</b>}
          {(x.id === 'report') && done > 0 && <b className="tabicons__n tabicons__n--ok" aria-hidden="true"><u>👤</u>{done}</b>}
        </Link>
      ))}
    </nav>
  )
}

/** หน้าเต็มของแท็บหนึ่ง (ว่างไว้ก่อน รอพัฒนา) — ปุ่มบนขวากลับไปหน้าหลักของงาน */
function WorkPage({ n, name, k, s, raw }: { n: number; name: string; k: number; s?: number; raw?: string }) {
  const label = labelsOf(n)[k - 1]
  // งานเลขา › การประชุม = ศูนย์จัดการประชุม (เมนู 10 ขั้น · มีหัวและปุ่มกลับของตัวเอง)
  if (n === 1 && label === 'สร้างเอกสาร') return raw === 'invite' ? <InviteLetterList /> : raw === 'notice' ? <InviteLetterList kind="notice" /> : raw?.startsWith('cat-') ? <InviteLetterList key={raw} kind="doc" cat={raw.slice(4)} /> : raw?.startsWith('dl-') ? <InviteLetterPage key={raw} id={raw.slice(3)} kind="doc" /> : raw?.startsWith('notice-') ? <InviteLetterPage key={raw} id={raw.slice(7)} kind="notice" /> : raw?.startsWith('invite-') ? <InviteLetterPage key={raw} id={raw.slice(7)} /> : raw?.startsWith('f-') ? <FlowPage id={raw.slice(2)} /> : raw === undefined ? <WorkflowMenu /> : <MeetingCenter step={raw === 'meeting' ? undefined : s} />
  if (!label) return <><WorkHead n={n} name={name} /><p className="empty">ไม่พบแท็บนี้</p></>
  const isMembers = label === 'รวมสมาชิก' // หน้า “รวมสมาชิก” ใช้ร่วมกัน: งานเลขา (แท็บ 4) · งานอภิบาล · งานอนุชน // หน้า “สมาชิก” (งานอภิบาลและงานอนุชนใช้หน้าเดียวกัน)
  return (
    <>
      <div className={`page-head no-print${isMembers ? ' page-head--tight' : ''}`}>
        <h1>{NAMED_ICONS[label] ? `${NAMED_ICONS[label]} ` : ''}{label}</h1>
        {n === 4 && k === 3 && <Link to="/meeting/4/stats" className="mini" aria-label="สถิติงานเยี่ยม">📈 สถิติ</Link>}
        <Link to={`/meeting/${n}`} className="mini">‹ {name}</Link>
      </div>
      <WorkHighlight n={n} />
      {n === 4 ? (k === 3 ? <PastoralBar active="plan" /> : null) : n === 14 || n === 13 ? null : <TabIcons n={n} active={k} upTo={6} right={n === 5 && label === 'บัญชีค่าสุสาน' ? <GraveTools /> : undefined} />}
      {isMembers ? <PastoralMembers work={n} /> : n === 4 && k === 3 ? <TimetableGate /> : n === 4 && k === 2 ? <HomesGate /> : n === 8 && label === 'ตารางงานรวี' ? <SchoolGate /> : n === 9 && label === 'ตารางงานอนุชน' ? <YouthGate /> : n === 5 && label === 'บัญชีค่าสุสาน' ? <GraveGate /> : n === 13 && label === 'แผนงานมีเดีย' ? <MediaPlan canEdit={canWork(13, 'edit') || canRole(myRole(), 'detail')} /> : n === 14 && label === 'ถวายมื้อพิเศษ' ? <FoodRoster /> : n === 1 && label === 'แผนประจำปี' ? <AnnualPlan /> : n === 1 && label === 'คลังเอกสาร' ? <DocLibrary /> : <section className="card" aria-label={`${name} ${label}`}><p className="empty">{label} — ยังว่าง (รอพัฒนา)</p></section>}
    </>
  )
}

/** งานทะเบียน: แถบการเงิน/ตารางงานอยู่เฉพาะหน้าเมนูสมาชิก · เข้าไปในตรวจสอบ/ทะเบียนแล้วซ่อนเพื่อให้มีที่แสดงรายชื่อ */
function RegistryBody() {
  const [inMenu, setInMenu] = useState(true)
  return <>{inMenu && <><HealthButton n={2} /><CalToggle n={2} /></>}<Members registry onMenu={setInMenu} /></>
}

const TONE = ['own', 'fund', 'total', 'indebt', 'debt', 'spare'] as const

/** กดปุ่ม 🏠 หน้างาน = เปลี่ยน key เพื่อเริ่มหน้าของงานนั้นใหม่ตั้งแต่ต้น */
export default function Meeting() {
  const { n } = useParams()
  const { k, s } = useParams()
  const home = (useLocation().state as { home?: number } | null)?.home ?? 0
  return <MeetingRoom key={`${n ?? 'hub'}-${k ?? ''}-${s ?? ''}-${home}`} />
}

/** บัญชีรับ / บัญชีจ่ายของทุกงาน: ดูใบรายสัปดาห์ได้ ย้อนสัปดาห์ได้ แต่แก้ไขไม่ได้และไม่มีทางไปโหมดอื่น */
function AccountView({ n, name, kind }: { n: number; name: string; kind: 'in' | 'out' | 'all' }) {
  const { year } = useYear()
  if (kind === 'all') {
    return (
      <>
        <div className="page-head no-print">
          <h1>📊 ภาพรวมรายรับ-รายจ่าย</h1>
          <Link to={`/meeting/${n}`} className="mini">‹ {name}</Link>
        </div>
        <OverviewView key={year} year={year} />
      </>
    )
  }
  return (
    <>
      <AccountTabs n={n} active={kind} />
      <div className="page-head no-print">
        <h1>{kind === 'in' ? '💚 บัญชีรับ' : '🔴 บัญชีจ่าย'}</h1>
        <Link to={`/meeting/${n}`} className="mini">‹ {name}</Link>
      </div>
      <p className="muted small no-print" style={{ margin: '0 0 0.2rem' }}>ดูอย่างเดียว · ย้อนดูแต่ละสัปดาห์ได้ด้วยลูกศร</p>
      {kind === 'in' ? <Receive key={year} year={year} view /> : <Pay key={year} year={year} view />}
    </>
  )
}

function MeetingRoom() {
  const { n, k, s } = useParams()
  const [step, setStep] = useState<HomeTab>(null) // งานเหรัญญิก: ขั้นตอนที่เปิดอยู่ (รับ จ่าย ปรับ …)
  const tab = MEETING_TABS.find((x) => String(x.n) === n)
  if (n && !tab) return <><div className="page-head"><h1>โหมดประชุม</h1><Link to="/meeting" className="mini">‹ โหมดประชุม</Link></div><p className="empty">ไม่พบแท็บนี้</p></>
  // งานเหรัญญิก = หน้าแรกบัญชีทั้งหมด (เงินคริสตจักร + ขั้นตอน รับ/จ่าย/ปรับ/สรุป) · งานทะเบียน = หน้าสมาชิกทั้งหมด (เปิดที่แท็บ ลงชื่อ)
  // งานเหรัญญิก = หน้าแรกบัญชีทั้งหมด (เหมือนเดิมทุกอย่าง) · งานทะเบียน = หน้าสมาชิกทั้งหมด (เปิดที่แท็บ ลงชื่อ) — ทุกหน้ามีปุ่ม 📅 ตารางงานไว้บนสุด
  if (tab?.n === 16) return <UsageReport />
  if (tab && k === 'admin') return <AdminNotes n={tab.n} name={tab.name} />
  if (tab && k === 'health') return <ChurchHealth n={tab.n} name={tab.name} />
  if (tab && (k === 'in' || k === 'out' || k === 'all')) return <AccountView n={tab.n} name={tab.name} kind={k} />
  if (tab?.n === 3 && k === 'members') return <><div className="page-head page-head--tight no-print"><h1>👥 รวมสมาชิก</h1><Link to="/meeting/3" className="mini">‹ {tab.name}</Link></div><PastoralMembers work={3} /></>
  if (tab?.n === 3 && (step === 'rec' || step === 'dash' || step === 'tab3' || step === 'mboard' || step === 'yboard' || step === 'cat')) return <Home tab={step} onTab={setStep} /> // หน้า “บันทึก”: ไม่แสดงหัวงาน/ตารางงาน — เฉพาะแผ่นรับ-จ่าย
  if (tab?.n === 3) return <><WorkHead n={tab.n} name={tab.name} back={step ? () => setStep(null) : undefined} extra={step ? undefined : <Link to="/meeting/3/members" className="memtile no-print" aria-label="รวมสมาชิก"><span aria-hidden="true">👥</span> รวมสมาชิก <small>ทะเบียนสมาชิกทั้งหมด</small></Link>} /><CalToggle n={3} /><Home tab={step} onTab={setStep} /></>
  if (tab?.n === 2) return isRegistryHelper() ? <Members registry /> : <><WorkHead n={tab.n} name={tab.name} /><RegistryBody /></>
  if (tab?.n === 4 && (k === 'route' || k === 'stats' || k === 'record' || k === 'report' || k === 'group')) return <VisitHub step={{ group: '1', record: '2', report: '3', stats: '4', route: '5' }[k]} />
  if (tab?.n === 4 && k === 'lab') return <VisitLab step={s} />
  if (tab?.n === 4 && k === 'year') return <YearPlan />
  if (tab?.n === 4 && (k === 'new' || k === '3')) return <VisitHub step={s} />
  if (tab?.n === 4 && k === 'homes') return <HomesGate />
  // ลิงก์เก่า /meeting/1/1/… (หนังสือที่แชร์ไปแล้ว) ย้ายมาช่อง 4
  if (tab && k) return <WorkPage n={tab.n} name={tab.name} k={tab.n === 1 && k === '1' && s !== undefined ? 4 : Number(k)} s={s === undefined ? undefined : Number(s)} raw={s} />
  if (tab) return <WorkMenu n={tab.n} name={tab.name} />
  return <Hub />
}

/** หน้าเลือกงาน: แอดมินเห็นทุกงาน · ผู้รับผิดชอบงานเดียวถูกพาเข้าหน้าหลักของงานตนเลย */
function Hub({ home }: { home?: boolean }) {
  const role = useRole()
  const works = myWorks()
  const mem = useMembers()
  const meId = getMe()?.id
  const iAmSigner = !!meId && mem.members.some((x) => x.id === meId && x.signer && !x.deleted) // แอดมินเปิด “ผู้เซ็น” ให้ → มีปุ่มเซ็น/ติดบอร์ดหน้าแรก
  // ผู้ดูแลงานเดียว: เข้าหน้าแรกแล้วเข้าห้องงานของตัวเองทันที (ไม่ผ่านหน้า "ห้องทำงานคริสตจักร" ที่เป็นของแอดมิน/หลายงาน)
  const shown = visibleWorks(works, { all: role === 'admin' || can(role, 'detail'), admin: role === 'admin' })
  if (works.length === 1 && shown.length === 1 && !iAmSigner) return <Navigate to={`/meeting/${works[0]}`} replace />
  return (
    <div className={home ? `hubhome${can(role, 'settings') ? ' hubhome--cal' : ''}` : undefined}>
      <div className="page-head"><h1>🧑‍🤝‍🧑 ห้องทำงานคริสตจักร</h1>{can(role, 'settings') && <AnnounceAdmin />}<Link to="/meeting/notes" className="topbar__go" aria-label="บันทึกโน้ต" title="บันทึกโน้ต"><IconNote /></Link></div>
      {home && can(role, 'settings') && <CalToggle n={1} />}
      {home && iAmSigner && <Link to="/signs" className="btile btile--fund" style={{ display: 'block', textAlign: 'center', margin: '8px 0', padding: '14px' }}><b>✍️ เซ็น/ติดบอร์ด</b><br /><small>เอกสารที่รอให้ท่านเซ็น</small></Link>}
      {home && <BalanceStrip compact />}
      <p className="home-label">เลือกแท็บ <span>(ทุกงานมีปุ่ม “ตารางงาน” ไว้บนสุด · งานเหรัญญิกและงานทะเบียนพร้อมใช้ · งานอื่นมีแท็บ 1–6 รอพัฒนา)</span></p>
      <nav className={`balance-tiles${home ? ' hubgrid' : ''}`} aria-label="โหมดประชุม แท็บ 1 ถึง 18">
        {shown.map((t) => {
          const d = devDone(t.n)
          return (
            <Link key={t.n} to={`/meeting/${t.n}`} className={`btile btile--${TONE[(t.n - 1) % TONE.length]}`} aria-label={`${t.n} ${t.name} · พัฒนาแล้ว ${d} จาก 6 แท็บ`}>
              <span className="btile__top"><small>{t.n}</small><b>{t.name}</b></span>
              <span className="btile__prog" aria-hidden="true"><span className="btile__meter"><i style={{ width: `${(d / 6) * 100}%` }} /></span><span className="btile__pct">{Math.round((d / 6) * 100)}%</span></span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

/** หน้าแรก = ห้องทำงาน (แท็บ 1–18) มีแถบเงินคริสตจักร 6 ช่องอยู่บนสุด · หน้าบัญชีเดิม (รับ จ่าย ปรับ สรุป เตรียมเบิก เตรียมนำฝาก) อยู่ที่ แท็บ 3 งานเหรัญญิก */
export function HomeHub() { return <Hub home /> }
