import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fmtBaht, fmtDate } from '../lib/money'
import { useBalances } from '../lib/useBalances'
import { incomeBeforeCutoff } from '../lib/balances'
import { useOpening } from '../lib/data'
import { can, canWork } from '../lib/access'
import { useRole } from '../lib/members'
import { useYear } from '../lib/year'
import Receive from './Receive'
import Summary from './Summary'
import Pay from './Pay'
import Record from './Record'
import SignBoard from './SignBoard'
import MonthBoard from './MonthBoard'
import YearBoard from './YearBoard'
import CategoryPlan from './CategoryPlan'
import Dashboard from './Dashboard'
import Adjust from './Adjust'
import BalanceStrip from '../components/BalanceStrip'
import WithdrawPrep from '../components/WithdrawPrep'
import DepositPrep from '../components/DepositPrep'
import DonorGifts from '../components/DonorGifts'
import TitheRegion from '../components/TitheRegion'

export type HomeTab = 'in' | 'out' | 'adj' | 'sum' | 'wd' | 'dep' | 'rec' | 'dash' | 'tab3' | 'tithe' | 'mboard' | 'yboard' | 'cat' | 'sign' | null
type Tab = HomeTab
const STEPS: { k: Exclude<Tab, null>; n: number; icon: string; name: string; /** ชื่อสั้นในแถบเมนูตอนเปิดเต็มจอ */ short: string; sub: string }[] = [
  { k: 'in', n: 1, icon: '💚', name: 'รับ', short: 'รับ', sub: 'ใบบันทึกการถวาย' },
  { k: 'out', n: 2, icon: '🔴', name: 'จ่าย', short: 'จ่าย', sub: 'ใบเบิก-จ่ายเงินสด' },
  { k: 'wd', n: 3, icon: '🏧', name: 'ฝาก/เบิก', short: 'ฝาก/เบิก', sub: 'ต้องฝาก/ต้องเบิก' },
  { k: 'adj', n: 4, icon: '🏦', name: 'ปรับ', short: 'ปรับ', sub: 'ตรวจกับสมุดบัญชี' },
  { k: 'sum', n: 5, icon: '📊', name: 'สรุป', short: 'สรุป', sub: 'สรุปและรายงาน' },
  { k: 'dep', n: 6, icon: '🧺', name: 'เตรียมนำฝาก', short: 'ฝาก', sub: 'นำเข้าบัญชีกองทุน' },
]

/** แท็บใต้ขั้นตอน 1–6: บันทึก (รับ+จ่ายหน้าเดียว) · แดชบอร์ด · แท็บ 3 (ว่างไว้ก่อน) — ไม่แทนที่ขั้นตอนเดิม */
const REC = { k: 'rec' as const, icon: '📝', name: 'บันทึก', short: 'บันทึก', sub: 'รับ + จ่าย ในหน้าเดียว' }

/** หน้าแรก 2 ส่วน: (1) ช่องเงินคริสตจักร 6 ช่อง (2) ปุ่มขั้นตอน 2×2 — กดขั้นตอนแล้วเปิดเต็มจอ (ซ่อนส่วนบน) เพื่อเห็นใบทันทีไม่ต้องเลื่อน · ‹ หน้าแรก กลับหน้าแรก */
/** tab/onTab: ให้หน้าที่ครอบ (งานเหรัญญิก) ควบคุมว่าเปิดขั้นตอนไหนอยู่ — ไม่ส่งมา = จัดการเอง */
export default function Home({ tab: tabProp, onTab }: { tab?: HomeTab; onTab?: (t: HomeTab) => void } = {}) {
  const { year } = useYear()
  const [tabState, setTabState] = useState<Tab>(null)
  const tab = tabProp !== undefined ? tabProp : tabState
  const setTab = (t: Tab) => { if (onTab) onTab(t); else setTabState(t) }
  const { balances: b, input, opening } = useBalances(year)
  const op = useOpening()
  const role = useRole()
  const showAllTiles = can(role, 'settings') || canWork(3, 'edit') // ไอคอนนอกจาก บันทึก/ฝาก-เบิก/เซ็น: เห็นเฉพาะแอดมินกับเหรัญญิก
  const skipped = incomeBeforeCutoff(input, opening)
  const [pick, setPick] = useState<number[]>([]) // รายการก่อนวันตัดยอดที่ผู้ใช้ติ๊กเลือกให้เป็นยอดยกมา (เริ่มต้นไม่เลือกอะไร)
  const DISMISS = 'acct.cutoff.dismissed'
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS) } catch { return null } })
  const pickSum = pick.reduce((a, i) => a + (skipped.items[i]?.amount ?? 0), 0)
  const full = tab !== null
  const stepBtn = (k: Exclude<Tab, null>) => {
    const x = STEPS.find((y) => y.k === k)!
    return (
      <button key={x.k} type="button" role="tab" aria-selected={false} className={`stepbtn stepbtn--${x.k}`} onClick={() => setTab(x.k)}>
        <span className="stepbtn__top"><i className="hn">{x.n}</i><span>{x.icon} {x.name}</span></span>
        <small>{x.sub}</small>
      </button>
    )
  }
  const inMeeting = useLocation().pathname.startsWith('/meeting') // ในห้องทำงานเองไม่ต้องมีปุ่มกลับเข้าห้องทำงาน
  return (
    <div className={inMeeting ? 'home--work' : undefined}>
      {!full && (
        <>
          {!inMeeting && <div className="page-head no-print"><h1>บัญชีคริสตจักรศิลาเอก</h1></div>}
          {!inMeeting && <Link to="/meeting" className="worknav no-print"><span aria-hidden="true">🧑‍🤝‍🧑</span><span className="grow"><b>ห้องทำงาน</b><br /><small>ตารางงาน · บันทึกโน้ต · งานเลขา · ทะเบียน · เหรัญญิก</small></span><span aria-hidden="true">›</span></Link>}
          {can(role, 'detail') && <>
          <BalanceStrip />
          </>}
          {skipped.count > 0 && dismissed !== String(skipped.total) && (
            <div className="card no-print" role="alert" style={{ margin: '8px 0', borderColor: '#c0392b' }}>
              <p className="small" style={{ margin: 0 }}>⚠️ มีรายรับเงินหมุนเวียน <b>{skipped.count} รายการ รวม {fmtBaht(skipped.total)} บาท</b> ลงวันที่ก่อนวันตัดยอดยกมา ({opening ? fmtDate(opening.date) : ''}) จึง<b>ไม่ถูกนับ</b>ในช่อง “หมุนเวียน” (ระบบถือว่าอยู่ในยอดยกมาแล้ว แต่ยอดยกมาเงินหมุนเวียนตอนนี้คือ {fmtBaht(b.own.opening)})</p>
              <p className="small" style={{ margin: '6px 0 2px' }}>ติ๊กรายการที่เป็นเงินตั้งต้นจริง ๆ (ไม่ติ๊ก = ไม่ถูกนับ ไม่เปลี่ยนยอดใด ๆ):</p>
              <div className="small" role="group" aria-label="รายการก่อนวันตัดยอด">{skipped.items.map((x, i) => <label key={i} className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={pick.includes(i)} onChange={(e) => setPick(e.target.checked ? [...pick, i] : pick.filter((k) => k !== i))} /><span className="grow">{fmtDate(x.date)} · {x.label}</span><b className="num">{fmtBaht(x.amount)}</b></label>)}</div>
              {opening && can(role, 'settings') && <button type="button" className="btn btn--gold" style={{ marginTop: 6 }} disabled={pickSum <= 0} onClick={() => { if (confirm(`เพิ่ม ${fmtBaht(pickSum)} บาท เข้ายอดยกมาเงินหมุนเวียน?\n(ยอดยกมาจะเป็น ${fmtBaht((opening.own ?? 0) + pickSum)} บาท · แก้กลับได้ที่ ตั้งค่า › ยอดยกมา)`)) { op.save({ ...opening, own: (opening.own ?? 0) + pickSum }); setPick([]) } }}>ใช้ที่เลือกเป็นยอดยกมาเงินหมุนเวียน (+{fmtBaht(pickSum)})</button>}
              <button type="button" className="mini" style={{ marginTop: 6 }} onClick={() => { try { localStorage.setItem(DISMISS, String(skipped.total)) } catch { /* ignore */ } setDismissed(String(skipped.total)) }}>ไม่ต้องเตือนยอดนี้อีก</button>
              <p className="muted small" style={{ margin: '6px 0 0' }}>หรือแก้วันที่ของรายการนั้นให้เป็นวันหลังวันตัดยอด · หรือแก้ยอดยกมาเองที่ ตั้งค่า › ยอดยกมา</p>
            </div>
          )}
          <p className="home-label home-label--steps no-print">ขั้นตอนทำบัญชีประจำสัปดาห์ <span>(แตะเพื่อเปิดเต็มจอ)</span></p>
          <div className="stepgrid no-print" role="tablist" aria-label="ขั้นตอน: รับ จ่าย ปรับ สรุป ต้องเบิก เตรียมนำฝาก">
            {/* บันทึกเป็นอันดับ 1 · ขั้นตอน ปรับ/เตรียมเบิก/สรุป/ฝาก · แดชบอร์ด · แท็บ 3 · แล้วตามด้วย รับ และ จ่าย (ทุกช่องขนาดเท่ากัน) */}
            <button type="button" className="stepbtn exttab exttab--rec" onClick={() => setTab('rec')} aria-label="บันทึก รับและจ่ายในหน้าเดียว"><span className="stepbtn__top"><span>{REC.icon} {REC.name}</span></span><small>รับ + จ่าย + ติดบอร์ด</small></button>
            {stepBtn('wd')}
            <button type="button" className="stepbtn exttab exttab--sign" onClick={() => setTab('sign')} aria-label="เซ็น/ติดบอร์ด (ต้นแบบ)"><span className="stepbtn__top"><span>✍️ เซ็น/ติดบอร์ด</span></span><small>ต้นแบบ · ผู้มีอำนาจลงนาม</small></button>
            {showAllTiles && <>
            {can(role, 'settings')
              ? <button type="button" className="stepbtn exttab exttab--3" onClick={() => setTab('tab3')} aria-label="โอนถวายรายบุคคล (แอดมิน)"><span className="stepbtn__top"><span>🙏 โอนถวาย</span></span><small>รายบุคคล · แอดมิน</small></button>
              : <button type="button" className="stepbtn exttab exttab--3" onClick={() => setTab('tab3')} aria-label="แท็บ 3"><span className="stepbtn__top"><span>📌 แท็บ 3</span></span><small>ว่างไว้ก่อน</small></button>}
            <button type="button" className="stepbtn exttab exttab--tithe" onClick={() => setTab('tithe')} aria-label="สิบลดและส่งภาค 7"><span className="stepbtn__top"><span>🕊️ สิบลด</span></span><small>ส่งภาค 7 · 10%</small></button>
            {(['sum', 'dep'] as const).map((k) => stepBtn(k))}
            <button type="button" className="stepbtn exttab exttab--dash" onClick={() => setTab('dash')} aria-label="แดชบอร์ด"><span className="stepbtn__top"><span>📈 แดชบอร์ด</span></span><small>ภาพรวมเงิน</small></button>
            <button type="button" className="stepbtn exttab exttab--mb" onClick={() => setTab('mboard')} aria-label="บอร์ดรายเดือน"><span className="stepbtn__top"><span>🗓️ บอร์ดรายเดือน</span></span><small>รวมทุกสัปดาห์ · พิมพ์ครั้งเดียว</small></button>
            {stepBtn('adj')}
            <button type="button" className="stepbtn exttab exttab--yb" onClick={() => setTab('yboard')} aria-label="บอร์ดรายปี"><span className="stepbtn__top"><span>📊 บอร์ดรายปี</span></span><small>สถิติ + กราฟทั้งปี</small></button>
            <button type="button" className="stepbtn exttab exttab--cat" onClick={() => setTab('cat')} aria-label="แยกประเภท"><span className="stepbtn__top"><span>🗂️ แยกประเภท</span></span><small>กราฟงบ เทียบจ่ายจริง</small></button>
            {(['in', 'out'] as const).map((k) => stepBtn(k))}
            </>}
          </div>
        </>
      )}
      {full && tab !== 'rec' && tab !== 'dash' && tab !== 'tab3' && tab !== 'tithe' && tab !== 'mboard' && tab !== 'yboard' && tab !== 'cat' && tab !== 'sign' && (
        <div className="fullbar no-print">
          <button type="button" className="fullbar__back" onClick={() => setTab(null)} aria-label="กลับหน้าแรก" title="กลับหน้าแรก">‹ 🏠</button>
          <div className="home-tabs home-tabs--mini" role="tablist" aria-label="ขั้นตอน: รับ จ่าย ปรับ สรุป ต้องเบิก เตรียมนำฝาก">
            <button type="button" role="tab" aria-selected={false} className="home-tab home-tab--rec" onClick={() => setTab('rec')} title={REC.name}><span>{REC.icon} {REC.short}</span></button>
            {STEPS.map((x) => <button key={x.k} type="button" role="tab" aria-selected={tab === x.k} className={`home-tab home-tab--${x.k}${tab === x.k ? ' on' : ''}`} onClick={() => setTab(x.k)} title={x.name}><span>{x.icon} {x.short}</span></button>)}
          </div>
        </div>
      )}
      <div className={full ? 'fullmode' : undefined}>
      {tab === 'rec' && <Record key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'dash' && <Dashboard key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'mboard' && <MonthBoard key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'sign' && <SignBoard key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'cat' && <CategoryPlan key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'yboard' && <YearBoard key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'tab3' && (can(role, 'settings') ? <DonorGifts key={year} year={year} onBack={() => setTab(null)} /> : <section className="card" aria-label="แท็บ 3"><button type="button" className="mini no-print" onClick={() => setTab(null)} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button><h2>📌 แท็บ 3</h2><p className="empty">ว่างไว้ก่อน — รอกำหนดหน้าที่</p></section>)}
      {tab === 'tithe' && <TitheRegion key={year} year={year} onBack={() => setTab(null)} />}
      {tab === 'in' && <Receive key={year} year={year} />}
      {tab === 'adj' && <Adjust key={year} year={year} />}
      {tab === 'sum' && <Summary key={year} year={year} />}
      {tab === 'out' && <Pay key={year} year={year} />}
      {tab === 'wd' && <WithdrawPrep key={year} year={year} />}
      {tab === 'dep' && <DepositPrep />}
      </div>
    </div>
  )
}
