import { Link } from 'react-router-dom'
import { canSeeActivityMoney, canSeeBalances } from '../lib/access'
import { useLoans } from '../lib/data'
import { summarizeLoans } from '../lib/loans'
import { useRole } from '../lib/members'
import { LEVEL_UI, TARGET_WEEKS, TREND_UI } from '../lib/churchHealth'
import { fmtBaht } from '../lib/money'
import { useChurchHealth } from '../lib/useChurchHealth'
import { useYear } from '../lib/year'
import Record from '../pages/Record'

/** ปุ่มเดียวในหน้างาน: แสดงสถานะการเงินสด ๆ (สี + ใช้ได้กี่สัปดาห์) แตะเข้าหน้าสถานะ */
export function HealthButton({ n }: { n: number }) {
  const { year } = useYear()
  const { health: h } = useChurchHealth(year)
  const ui = LEVEL_UI[h.level]
  return (
    <nav className="acctlinks no-print" aria-label="สถานะการเงินคริสตจักร">
      <Link to={`/meeting/${n}/health`} className={`healthbtn healthbtn--${h.level}`}>
        <span aria-hidden="true">🩺</span> <b>สถานะการเงินคริสตจักร</b>
        <span className="healthbtn__s">{ui.icon} {ui.title}{h.weeks !== null ? ` · พอใช้ ${h.weeks >= 99 ? '99+' : Math.floor(h.weeks)} สัปดาห์` : ''}</span>
      </Link>
    </nav>
  )
}

/** หน้าสถานะการเงินคริสตจักร: ใบสรุปใบเดียวสำหรับผู้นำทุกงาน — เห็นสุขภาพการเงิน เป้าสำรอง แนวโน้ม และทางช่วยกัน · ตัวเลขเงินเห็นเฉพาะผู้มีสิทธิ์ · ไม่มีชื่อผู้ถวาย/รายคน */
export default function ChurchHealth({ n, name }: { n: number; name: string }) {
  const { year } = useYear()
  const { health: h, own, fund, act } = useChurchHealth(year)
  const ls = summarizeLoans(useLoans().items)
  const ui = LEVEL_UI[h.level]
  const myRole = useRole()
  const nums = canSeeBalances(myRole)
  const showAct = canSeeActivityMoney(myRole)
  const pct = Math.round(h.progress * 100)
  const wk = h.weeks === null ? null : Math.floor(h.weeks)
  return (
    <>
      <div className="page-head no-print">
        <h1>🩺 สถานะการเงิน</h1>
        <span className="page-head__tools"><Link to={`/meeting/${n}/all`} className="mini" aria-label="ภาพรวมรายรับ-รายจ่าย (ดูอย่างเดียว)">📊 ภาพรวม</Link><Link to={`/meeting/${n}`} className="mini">‹ {name}</Link></span>
      </div>
      <aside className="no-print devnote devnote--health" role="note" aria-label="หมายเหตุ: อยู่ระหว่างพัฒนา">
        🚧 <b>หมายเหตุ: อยู่ระหว่างพัฒนา</b> · ความสมบูรณ์ประมาณ <b>95%</b> · ตัวเลขและข้อความบางส่วนอาจคลาดเคลื่อน · คาดว่าใช้งานได้เต็มระบบตั้งแต่ <b>1 มกราคม 2570</b>
      </aside>
      <div className="healthstack">
      <section className={`card healthcard healthcard--compact healthcard--${h.level}`} aria-label="สถานะการเงินคริสตจักร">
        <div className="healthcard__top"><span className="healthcard__icon" aria-hidden="true">{ui.icon}</span><div><b className="healthcard__title">{ui.title}</b><p className="healthcard__msg">{ui.message}</p></div></div>
        <div className="healthmeter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`เงินสำรองหมุนเวียน ${pct}% ของเป้า ${TARGET_WEEKS} สัปดาห์`}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="small" style={{ margin: '0.2rem 0 0' }}>เงินสำรองหมุนเวียน {wk === null ? 'ยังไม่มีรายจ่ายให้เทียบ' : `พอใช้ ${wk} สัปดาห์`} · เป้าหมาย {TARGET_WEEKS} สัปดาห์ ({pct}%) · {TREND_UI[h.trend]}</p>
      </section>
      {nums && (<>
        {showAct && <section className="healthact" role="status" aria-label={`เงินกิจกรรม ${fmtBaht(act)} บาท`}>
          <span><span aria-hidden="true">🎈</span> เงินกิจกรรม <small>(แยกจากกองทุน)</small></span><b>{fmtBaht(act)} บาท</b>
        </section>}
        <section className="card healthnums healthnums--compact" aria-label="ตัวเลขเงินคริสตจักร">
          <div><small>🏠 เงินหมุนเวียน</small><b>{fmtBaht(own, { dec: false })}</b></div>
          <div><small>💰 เงินกองทุน</small><b>{fmtBaht(fund, { dec: false })}</b></div>
          <div><small>🧮 รวม</small><b>{fmtBaht(own + fund, { dec: false })}</b></div>
        </section>
        <section className="card healthnums healthnums--compact" aria-label="หนี้สินและภาระ">
          <Link to="/balance/indebt" className="healthnums__i"><small>🔁 หนี้ภายใน</small><b>{fmtBaht(ls.fromFunds, { dec: false })}</b></Link>
          <Link to="/balance/debt" className="healthnums__i"><small>🧾 หนี้ภายนอก</small><b>{fmtBaht(ls.external, { dec: false })}</b></Link>
          <Link to="/land" className="healthnums__i"><small>🏞️ ภาระที่ดิน</small><b>6,000,000</b></Link>
        </section>
      </>)}
      <details className="card healthtipsbox" aria-label="เราช่วยกันได้อย่างไร">
        <summary><b>🤝 เราช่วยกันได้อย่างไร</b></summary>
        <ul className="healthtips">{ui.tips.map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
      </div>
      <Record year={year} readOnly boardOnly={false} sheetsOnly={n !== 3} />
    </>
  )
}
