import { THEME_LABEL, getTheme, nextTheme, setTheme, type ThemePref } from '../lib/theme'
import { AppCredit } from './Credit'
import { MEETING_TABS } from '../lib/workTabs'
import { Navigate, NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import { can, isSolo, isWorkStaffOnly, myFunds, myWorks, rolesOf, READONLY_EVENT, setViewAs, viewAsMember, whoAmI } from '../lib/access'
import { useMembers, useMembership, useRole } from '../lib/members'
import { useActivityLog, useExpenseCats, useExpenses, useIncomeTypes, useLoans, useSettings, useTripLogs, useVisitPlans, useVouchers } from '../lib/data'
import { planPinSync } from '../lib/pinSync'
import { syncExpenseRepayments } from '../lib/expenseRepay'
import { tasksFor } from '../lib/ledger'
import { addDays, be, todayISO, yearOf } from '../lib/money'
import { refreshSharedGemini } from '../lib/gemini'
import { installFieldErrors } from '../lib/fieldErrors'
import { getSync, SYNC_EVENT } from '../lib/sync'
import ConnectGate from './ConnectGate'
import AutoRegroup from './AutoRegroup'
import { initialYear, saveYear, YearContext } from '../lib/year'
import OpenInChrome from './OpenInChrome'
import StartupNotice from './StartupNotice'
import SyncButton from './SyncButton'
import { IconBack, IconCalendar, IconChart, IconCoins, IconHome, IconMore, IconPeople, IconReceipt, IconWallet, Logo } from './Icons'

const FULL = [
  { to: '/', label: 'หน้าแรก', Icon: IconHome, end: true },
  { to: '/income', label: 'รายรับ', Icon: IconCoins, end: false },
  { to: '/rounds', label: 'อาทิตย์', Icon: IconCalendar, end: false },
  { to: '/vouchers', label: 'เบิกจ่าย', Icon: IconReceipt, end: false },
  { to: '/members', label: 'สมาชิก', Icon: IconPeople, end: false },
  { to: '/more', label: 'เพิ่มเติม', Icon: IconMore, end: false },
]
/** รายจ่ายหมวด “ใช้คืนกองทุน…” → บันทึกเป็นการใช้คืนในทะเบียนหนี้อัตโนมัติ (แอดมินเท่านั้น · ไม่นับซ้ำ) */
function RepaySync() {
  const y = yearOf(todayISO())
  const loans = useLoans(), ex = useExpenses(y), ex0 = useExpenses(y - 1), cats = useExpenseCats(), { list: types } = useIncomeTypes()
  useEffect(() => {
    const ch = syncExpenseRepayments(loans.items, [...ex0.items, ...ex.items], cats.list, (id) => types.find((t) => t.id === id)?.name ?? '')
    if (ch.length) loans.put(ch)
  }, [loans.items, ex.items, ex0.items, cats.list, types]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
/** ปักหมุดด่วน ⇄ ตารางงาน/การเยี่ยม: จุดที่ปักหมุด (7 วันล่าสุด) ขึ้นเป็นกิจกรรมที่ทำแล้วในตาราง และตามการแก้/ลบจุดอัตโนมัติ (ดู lib/pinSync) */
function PinSync() {
  const tl = useTripLogs(''), acts = useActivityLog(''), plans = useVisitPlans('')
  useEffect(() => {
    const r = planPinSync({ trips: tl.items, acts: acts.items, plans: plans.items, since: addDays(todayISO(), -7) })
    if (r.planPuts.length) plans.put(r.planPuts)
    if (r.putActs.length) acts.put(r.putActs)
    r.removeIds.forEach((id) => acts.remove(id))
  }, [tl.items, acts.items, plans.items]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
/** ผู้บันทึกการนมัสการ: เห็นเมนูเดียว */
const WORSHIP = [{ to: '/members', label: 'สมาชิก', Icon: IconPeople, end: false }]
const VIEW = [
  { to: '/', label: 'หน้าแรก', Icon: IconHome, end: true },
  { to: '/budget', label: 'งบประมาณ', Icon: IconWallet, end: false },
  { to: '/reports', label: 'รายงาน', Icon: IconChart, end: false },
  { to: '/more', label: 'เพิ่มเติม', Icon: IconMore, end: false },
]
const GATE_OPEN = ['/join', '/install', '/settings']
/** เฉพาะบิลด์สำหรับทดสอบ/พรีวิว (VITE_ALLOW_SOLO=1) ที่เปิดใช้งานได้โดยไม่เชื่อมต่อ · บิลด์ใช้งานจริงไม่มีค่านี้ */
const SOLO_OK = !!import.meta.env.VITE_ALLOW_SOLO || !!import.meta.env.VITE_EMBED
const ROOTS = ['/', '/income', '/rounds', '/vouchers', '/members', '/more', '/budget', '/reports']

/** ผู้ดูแลกองทุนที่ถูกมอบหมายหมวดของกิจกรรมเดียว → ใช้ชื่อกิจกรรมเป็นชื่อเมนู */
const keeperLabel = (t: { subs?: { id: string; actId?: string }[]; activities?: { id: string; name: string }[] } | undefined, subs?: string[]): string => {
  if (!t || !subs?.length) return ''
  const ids = [...new Set(subs.map((i) => t.subs?.find((q) => q.id === i)?.actId))]
  return ids.length === 1 && ids[0] ? t.activities?.find((a) => a.id === ids[0])?.name ?? '' : ''
}
export default function AppShell() {
  const { pathname } = useLocation()
  // งานที่กำลังใช้อยู่: จำไว้เมื่อเปิดหน้างาน (/meeting/N) แล้วคงไว้ตอนเข้าหน้ารายละเอียดนอกห้องทำงาน (เช่น กองทุน/ยอดเงิน) เพื่อมีปุ่มกลับหน้างาน · ล้างเมื่อกลับหน้าห้องทำงานหรือหน้าหลักของแอป
  const workCtx = useRef<number | null>(null)
  const wm = pathname.match(/^\/meeting\/(\d+)$/)
  if (wm) workCtx.current = Number(wm[1])
  else if (pathname.startsWith('/meeting') || ROOTS.includes(pathname)) workCtx.current = null
  const workBack = workCtx.current !== null && !pathname.startsWith('/meeting') ? MEETING_TABS.find((t) => t.n === workCtx.current) : undefined
  const navigate = useNavigate()
  const [, bumpSync] = useState(0)
  useEffect(() => { const f = () => bumpSync((n) => n + 1); window.addEventListener(SYNC_EVENT, f); return () => window.removeEventListener(SYNC_EVENT, f) }, [])
  const role = useRole()
  const ms = useMembership()
  const [year, setYearState] = useState(initialYear)
  const setYear = (y: number) => { setYearState(y); saveYear(y) }
  const [roToast, setRoToast] = useState(false)
  const [theme, setThemePref] = useState<ThemePref>(getTheme)
  const full = can(role, 'detail')
  // ผู้ใช้ทั่วไปที่แอดมินยังไม่ได้กำหนดห้องงาน/ตำแหน่งให้: ยังไม่เห็นอะไร (สิทธิ์ทั้งหมดมาจากห้องงาน × ตำแหน่ง)
  const isSignLink = pathname === '/sign' // หน้าเซ็นจากลิงก์: เห็นเฉพาะเอกสารที่ส่งให้ ไม่มีเมนู/ปุ่มไปหน้าอื่น
  const noRights = role === 'viewer' && !!getSync() && myWorks().length === 0 && pathname !== '/join' && !isSignLink
  // ผู้ดูแลกองทุน: เห็นเมนูเดียวคือกองทุนที่ได้รับมอบหมาย (เข้าหน้ากองทุนนั้นทันที ไม่เห็นกองทุนอื่น/หน้าอื่น)
  const fk = role === 'fundkeeper' ? myFunds() ?? [] : null
  const fundNames = useIncomeTypes().list
  // ผู้ที่มีไอคอนลงชื่อที่หัวแอปอยู่แล้ว (แอดมิน/ผู้บันทึกบัญชี) ไม่ต้องมีเมนูสมาชิกซ้ำที่แถบล่าง
  const FUNDTABS = (fk ?? []).map((f) => ({ to: `/funds/${f.id}`, label: keeperLabel(fundNames.find((t) => t.id === f.id), f.subs) || fundNames.find((t) => t.id === f.id)?.name.replace(/^กองทุน-?/, '') || 'กองทุน', Icon: IconWallet, end: false }))
  const BASE_TABS = fk ? FUNDTABS : role === 'worship' ? WORSHIP : full ? (can(role, 'registry') ? FULL.filter((t) => t.to !== '/members') : FULL) : VIEW
  // ผู้ดูแล/ผู้ช่วยงาน/ที่ปรึกษา: เมนูล่างเหลือ หน้าแรก + เพิ่มเติม (ไม่มี งบประมาณ/รายงาน)
  const TABS = !fk && role !== 'worship' && isWorkStaffOnly() ? BASE_TABS.filter((t) => t.to === '/' || t.to === '/more') : BASE_TABS

  useEffect(() => { document.documentElement.dataset.role = role }, [role])
  useEffect(() => {
    let t = 0
    const on = () => { setRoToast(true); window.clearTimeout(t); t = window.setTimeout(() => setRoToast(false), 3500) }
    window.addEventListener(READONLY_EVENT, on)
    return () => { window.removeEventListener(READONLY_EVENT, on); window.clearTimeout(t) }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  // ลิงก์เซ็นเอกสารที่เปิดบนเครื่องที่ยังไม่ได้เชื่อมต่อ: จำปลายทางไว้ → เชื่อมต่อ/อนุมัติแล้วเปิดหน้าเซ็นให้เลย
  useEffect(() => {
    try {
      if (pathname === '/sign' && !getSync()) localStorage.setItem('acct.pendingSign', location.hash.replace(/^#/, ''))
      else if (pathname === '/' && getSync() && role !== 'pending' && role !== 'paused') { const t = localStorage.getItem('acct.pendingSign'); if (t) { localStorage.removeItem('acct.pendingSign'); navigate(t, { replace: true }) } }
    } catch { /* ignore */ }
  }, [pathname, role, navigate])
  useEffect(() => { installFieldErrors() }, [])
  // ผู้ใช้ที่อนุมัติแล้ว (ไม่ใช่ผู้ดูอย่างเดียว/รออนุมัติ) ดึงรหัส Gemini ร่วมที่แอดมินแชร์ไว้
  const canRead = can(role, 'income') || can(role, 'voucherPay')
  useEffect(() => {
    if (!canRead) return
    const go = () => { void refreshSharedGemini() }
    go()
    window.addEventListener(SYNC_EVENT, go)
    window.addEventListener('online', go)
    return () => { window.removeEventListener(SYNC_EVENT, go); window.removeEventListener('online', go) }
  }, [canRead])

  const years = useMemo(() => { const y = yearOf(todayISO()); return [y + 1, y, y - 1, y - 2, y - 3, y - 4] }, [])
  if (!years.includes(year)) years.push(year)

  // เครื่องที่ยังไม่ได้เชื่อมต่อ (ไม่มีลิงก์เชิญ) ไม่แสดงหน้างานใดเลย: เห็นเฉพาะหน้าให้วางลิงก์เชิญ (ทั้ง Safari และแอปที่เพิ่มไว้หน้าจอโฮม)
  if (!SOLO_OK && !getSync() && !GATE_OPEN.includes(pathname)) return <ConnectGate />
  if (role === 'worship' && pathname !== '/members' && pathname !== '/join' && !isSignLink) return <Navigate to="/members" replace />
  if (fk) {
    const fid = pathname.match(/^\/funds\/([^/]+)$/)?.[1]
    const allowed = (fid && fk.some((f) => f.id === fid)) || pathname === '/join' || isSignLink
    if (!allowed && fk.length > 0) return <Navigate to={`/funds/${fk[0].id}`} replace />
    if (!allowed) return <p className="empty" role="status" style={{ margin: '2rem 1rem' }}>ยังไม่ได้รับมอบหมายกองทุน — แจ้งแอดมินให้กำหนดกองทุนที่ท่านดูแล แล้วเปิดแอปใหม่</p>
  }
  return (
    <YearContext.Provider value={{ year, setYear }}>
      <div className="app">
        <AutoRegroup />
        {getSync() && role !== 'pending' && role !== 'paused' && <StartupNotice />}
        <MigrateWorship />
        {!isSignLink && <header className="topbar">
          {/* โลโก้คริสตจักรซ้ายบน: หน้าหลัก ห้องงานทุกห้อง และหน้าที่ไม่มีที่ให้ย้อนกลับ (กดแล้วไปหน้าแรก) · หน้าอื่นเป็นปุ่มย้อนกลับ */}
          {ROOTS.includes(pathname) || pathname.startsWith('/meeting') || ((window.history.state as { idx?: number } | null)?.idx ?? 0) < 1 ? (
            <Link to="/" className="topbar__logo" aria-label="หน้าแรก บัญชีคริสตจักร"><Logo /></Link>
          ) : (
            <button type="button" className="icon-btn" onClick={() => navigate(-1)} aria-label="ย้อนกลับ"><IconBack /></button>
          )}
          <SyncButton />
          <span className="grow" />
          <button type="button" className="topbar__go" aria-label={`รูปแบบหน้าจอ: ${THEME_LABEL[theme].text} (แตะเพื่อสลับ สว่าง/มืด/ตามเครื่อง)`} title={`หน้าจอ: ${THEME_LABEL[theme].text} — แตะเพื่อสลับ`} onClick={() => { const n = nextTheme(theme); setThemePref(n); setTheme(n) }} style={{ fontSize: '1.25rem' }}><span aria-hidden="true">{THEME_LABEL[theme].icon}</span></button>
          <label className="sr-only" htmlFor="year-sel">ปีบัญชี</label>
          <select id="year-sel" className="topbar__year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[...years].sort((a, b) => b - a).map((y) => <option key={y} value={y}>ปี {be(y)}</option>)}
          </select>
        </header>}

        <OpenInChrome />
        {ms.needAdmin && (
          <section className="card role-first" role="alertdialog" aria-label="ตั้งแอดมินคนแรก">
            <h2>ยังไม่มีแอดมินของการใช้ร่วมกัน</h2>
            <p>เครื่องนี้คือ <b>เจ้าของ/แอดมินคนแรก</b> ใช่ไหม? แอดมินเชิญคน อนุมัติ กำหนดสิทธิ์ และลบคนได้ (เพิ่มแอดมินร่วมได้ภายหลัง)</p>
            <button type="button" className="btn btn--gold" onClick={ms.becomeAdmin}>✓ ใช่ ฉันเป็นแอดมิน</button>
          </section>
        )}
        {ms.noAdminYet && (
          <section className="card role-first" role="alert">
            <h2>ระบบยังไม่พร้อมรับคำขอ</h2>
            <p>ยังไม่มีแอดมินตั้งค่าระบบ แจ้งผู้ที่ส่งลิงก์ให้ตั้งค่าแอดมินคนแรกก่อน แล้วเปิดลิงก์อีกครั้ง</p>
            <button type="button" className="btn btn--ghost" onClick={ms.cancelRequest}>ยกเลิก</button>
          </section>
        )}
        {ms.removed && (
          <section className="card role-first" role="alert">
            <h2>คำขอไม่ได้รับอนุมัติ หรือท่านถูกนำออกจากการใช้ร่วมกัน</h2>
            <p>เครื่องนี้หยุดใช้ร่วมกับคนอื่น ถ้าต้องการกลับมา ให้ขอลิงก์เชิญใหม่จากแอดมิน</p>
            <button type="button" className="btn btn--ghost" onClick={ms.dismissRemoved}>รับทราบ</button>
          </section>
        )}
        {role === 'admin' && ms.pendingCount > 0 && <Link to="/settings" className="role-bar role-bar--req" role="status">🔔 มีผู้ขอร่วมใช้ <b>{ms.pendingCount} คน</b> รอคุณอนุมัติ — กดเพื่อดูชื่อและให้สิทธิ์</Link>}
        {role === 'admin' && <RepaySync />}
        {role === 'admin' && <PinSync />}
        {viewAsMember() && <div className="no-print" role="status" style={{ position: 'sticky', top: 0, zIndex: 50, background: '#fff3bf', color: '#1a1a1a', border: '2px solid #b45309', borderRadius: 10, margin: '0.4rem', padding: '0.6rem 0.8rem', fontSize: '1.05rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between' }}><span>👁 กำลังดูเสมือน <b>{viewAsMember()?.name}</b> (ดูอย่างเดียว บันทึกไม่ได้)</span><button type="button" onClick={() => { setViewAs(null); window.location.hash = '#/settings' }} style={{ background: '#b91c1c', color: '#fff', border: 0, borderRadius: 8, padding: '0.5rem 1rem', fontSize: '1.05rem', fontWeight: 700 }}>ออกจากโหมดจำลอง</button></div>}
        {roToast && <p className="role-toast" role="alert">🔒 สิทธิ์ของท่านทำรายการนี้ไม่ได้</p>}

        {role === 'paused' ? (
          <main className="main">
            <section className="card" role="alert">
              <h2>⏸ สิทธิ์ของท่านถูกพักไว้ชั่วคราว</h2>
              <p><b>ติดต่อแอดมิน</b> เพื่อเปิดสิทธิ์ให้ใช้งานอีกครั้ง (แอปตรวจให้อัตโนมัติ หรือกดปุ่มด้านล่าง)</p>
              <button type="button" className="btn btn--gold" onClick={ms.syncNow}>🔄 ตรวจว่าเปิดสิทธิ์แล้วหรือยัง</button>
            </section>
            <AppCredit />
          </main>
        ) : role === 'pending' ? (
          <main className="main">
            <section className="card" role="status" aria-live="polite">
              <h2>⏳ ส่งคำขอร่วมใช้แล้ว — รอแอดมินอนุมัติ</h2>
              <p>ชื่อที่ส่ง: <b>{ms.myName || '—'}</b> · เมื่อแอดมินอนุมัติและกำหนดสิทธิ์แล้ว ท่านจะใช้แอปได้ตามสิทธิ์นั้น (แอปตรวจให้อัตโนมัติ หรือกดปุ่มด้านล่าง)</p>
              <div className="row">
                <button type="button" className="btn btn--gold" onClick={ms.syncNow}>🔄 ตรวจว่าอนุมัติแล้วหรือยัง</button>
                <button type="button" className="btn btn--ghost" onClick={ms.cancelRequest}>ยกเลิกคำขอ</button>
              </div>
            </section>
            <AppCredit />
          </main>
        ) : (
          <main className="main">{workBack && !isSignLink && <Link to={`/meeting/${workBack.n}`} state={{ home: Date.now() }} className="mini workback no-print">🏠 หน้า{workBack.name}</Link>}{noRights ? <NoRights /> : <Outlet />}<AppCredit /></main>
        )}

        {!isSignLink && <nav className="bottomnav" aria-label="เมนูหลัก">
          <ul style={{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }}>
            {TABS.map(({ to, label, Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end}>
                  <Icon /><span>{label}</span>
                  {to === '/vouchers' && <TaskBadge year={year} />}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>}
      </div>
    </YearContext.Provider>
  )
}

/** จำนวนงานเบิกจ่ายที่ "ท่าน" ต้องทำ — แยกคอมโพเนนต์เพื่อไม่ให้ผู้ดูอย่างเดียวโหลดข้อมูลใบเบิก */
function TaskBadge({ year }: { year: number }) {
  const role = useRole()
  const v = useVouchers(year)
  const { settings } = useSettings()
  const n = tasksFor(role, whoAmI().id, v.items, settings.twoStepOver, isSolo()).length
  return n > 0 ? <b className="nav-badge" aria-label={`มี ${n} งานที่ท่านต้องทำ`}>{n}</b> : null
}

/** ยังไม่ได้รับสิทธิ์ห้องงานใดเลย */
function NoRights() {
  return (
    <section className="card" role="status" aria-label="ยังไม่ได้รับสิทธิ์">
      <h2 style={{ margin: 0 }}>ยังไม่ได้รับสิทธิ์ใช้งานห้องงาน</h2>
      <p style={{ margin: '0.4rem 0 0' }}>แจ้งแอดมินให้กำหนด <b>ห้องงาน</b> และ <b>ตำแหน่ง</b> ให้ท่าน แล้วกดปุ่ม “กดรีเฟรชเพื่ออัปเดต” ที่แถบด้านบน ไอคอนห้องงานจะขึ้นเองโดยไม่ต้องส่งลิงก์ใหม่</p>
    </section>
  )
}

/** แอดมินเปิดแอป: แปลงสิทธิ์เดิม “ผู้บันทึกการนมัสการ” เป็นผู้ช่วยงานของงานทะเบียน (แจ้งชื่อที่ถูกแปลง) */
function MigrateWorship() {
  const ms = useMembers()
  const [done, setDone] = useState<string[]>([])
  const tried = useRef('')
  useEffect(() => {
    if (!ms.isAdmin || (ms.sync.state !== 'ok' && ms.sync.state !== 'off')) return
    const sig = ms.all.filter((m) => !m.deleted && rolesOf(m).includes('worship')).map((m) => m.id).join(',')
    if (!sig || tried.current === sig) return
    tried.current = sig
    const names = ms.migrateWorship()
    if (names.length) setDone(names)
  }, [ms.isAdmin, ms.sync.state, ms.all]) // eslint-disable-line react-hooks/exhaustive-deps
  if (done.length === 0) return null
  return (
    <div className="no-print" role="status" style={{ background: '#e8f6ea', borderBottom: '1px solid #9bd2a4', padding: '0.4rem 0.8rem', fontSize: '0.92rem' }}>
      🔄 ย้ายสิทธิ์ “ผู้บันทึกการนมัสการ” เป็น <b>ผู้ช่วยงาน ห้องงานทะเบียน</b> แล้ว {done.length} คน: {done.join(', ')} <button type="button" className="mini" onClick={() => setDone([])}>ปิด</button>
    </div>
  )
}
