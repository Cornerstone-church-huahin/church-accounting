import { useMemo, useRef, useState } from 'react'
import { passSummary } from '../lib/passThrough'
import PdfTools from '../components/PdfTools'
import TotalPaper from '../components/TotalPaper'
import FundPaper from '../components/FundPaper'
import ScaledPage from '../components/ScaledPage'
import { useSettings } from '../lib/data'
import { Link, Navigate, useParams } from 'react-router-dom'
import FundPendingPanel from '../components/FundPendingPanel'
import Record from './Record'
import LoansPanel from '../components/LoansPanel'
import AdvancePay from '../components/AdvancePay'
import DebtBanner from '../components/DebtBanner'
import { can, canSeeActivityMoney } from '../lib/access'
import { useExpenses, useLoans } from '../lib/data'
import { useFundPending } from '../lib/useFundPending'
import { isFundType } from '../lib/funds'
import { loanBalance, repaidOf, summarizeLoans } from '../lib/loans'
import { useRole } from '../lib/members'
import { CumLine, Donut, GroupedBars, HBars, Legend } from '../components/StatCharts'
import { fmtBaht, fmtDate, addDays, todayISO } from '../lib/money'
import { computeSeries } from '../lib/seriesLedger'
import { useBalances } from '../lib/useBalances'
import { ownFrom } from '../lib/balances'
import { fundColorMap, OWN_COLOR } from '../lib/fundColors'
import { computeLedger, rangeOf } from '../lib/weekLedger'
import { useYear } from '../lib/year'
import { useFundAccounts } from './FundAccounts'

export type BalanceKind = 'own' | 'fund' | 'total' | 'indebt' | 'debt' | 'spare'
const KINDS: { k: BalanceKind; icon: string; title: string }[] = [
  { k: 'own', icon: '🏠', title: 'หมุนเวียน' }, { k: 'fund', icon: '💰', title: 'กองทุน' }, { k: 'total', icon: '🧮', title: 'รวมเงินสด' },
  { k: 'indebt', icon: '🔁', title: 'หนี้ภายใน' }, { k: 'debt', icon: '🧾', title: 'หนี้ภายนอก' }, { k: 'spare', icon: '🧑‍🤝‍🧑', title: 'รวมงาน' },
]
const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })

/** รายละเอียดเงินหมุนเวียน / กองทุน / รวม (เปิดจากแถบสามช่องใต้ชื่อบัญชีหน้าแรก) */
export default function BalancePage() {
  const { kind: raw } = useParams()
  const kind: BalanceKind = raw === 'fund' || raw === 'total' || raw === 'indebt' || raw === 'debt' || raw === 'spare' ? raw : 'own'
  const { year } = useYear()
  const { balances: b, input, opening } = useBalances(year)
  const passAll = passSummary(input, { from: '0000-01-01', to: '9999-12-31' })
  const loans = useLoans()
  const expenses = useExpenses(year)
  const role = useRole()
  const showAct = canSeeActivityMoney(role)
  const church = useSettings().settings.churchName.split(' ')[0]
  const totalPaper = useRef<HTMLDivElement | null>(null)
  const fundPaper = useRef<HTMLDivElement | null>(null)
  const [fundSheet, setFundSheet] = useState(false) // แผ่นรายงานกองทุนแบบเดียวกับรวมเงินสด (ส่งออกได้)
  const ext = loans.items.filter((l) => l.lender.kind === 'person')
  const inn = loans.items.filter((l) => l.lender.kind !== 'person')
  const sums = summarizeLoans(loans.items)
  const fundAcc = useFundAccounts()
  const { split: fsplit } = useFundPending(fundAcc.rows)
  const standIds = new Set(input.types.filter((t) => t.standalone).map((t) => t.id))
  const funds = b.funds.filter((f) => !standIds.has(f.id)) // เงินกิจกรรมแยกจากกองทุน
  const fundSum = b.fundTotal
  /** เงินสดที่มีอยู่ในมือจริง: กองที่ติดลบ = ไม่มีเงิน (นับเป็น 0 ไม่หักจากกองอื่น) — ส่วนติดลบรอเคลียร์ภายหลัง */
  const cash0 = (v: number) => Math.max(0, v)
  const cashTotal = cash0(b.own.balance) + funds.reduce((t, f) => t + cash0(f.balance), 0)
  const fc = fundColorMap(funds.map((f) => f.id))
  const dot = (c: string) => <i aria-hidden="true" style={{ display: 'inline-block', width: 11, height: 11, borderRadius: 3, background: c, marginRight: 6, verticalAlign: 'baseline' }} />
  const debt = sums.external
  const lenderNm = (l: { lender: { kind: string; fundId?: string } }) => (l.lender.kind === 'own' ? 'เงินหมุนเวียน' : fundNm(l.lender.fundId))
  const fundNm = (id?: string) => (id === 'own' ? 'เงินหมุนเวียน' : types.find((t) => t.id === id)?.name ?? '(ถูกลบ)')
  const types = input.types

  // รายเดือนของปีที่เลือก + ยอดสะสมต่อจากยอดตั้งต้น/ปีก่อน (เฉพาะรายรับ-รายจ่ายปกติ)
  const series = useMemo(() => {
    const yStart = `${year}-01-01`
    const from = ownFrom(opening)
    const before = from < yStart ? computeLedger({ ...input, range: { from, to: addDays(yStart, -1) } }) : null
    const base = (opening?.own ?? 0) + (before ? before.inSum.cash + before.inSum.transfer - before.outSum.cash - before.outSum.transfer - before.outSum.pending : 0)
    const bs = computeSeries({ ...input, range: rangeOf('year', year) }, 'year')
    const first = bs.findIndex((x) => x.inTotal > 0 || x.outTotal > 0)
    const lastI = bs.length - 1 - [...bs].reverse().findIndex((x) => x.inTotal > 0 || x.outTotal > 0)
    const cut = first < 0 ? [] : bs.slice(first, lastI + 1)
    return cut.map((x) => ({ ...x, cum: x.cum + base }))
  }, [input, opening, year])
  const today = todayISO()

  return (
    <>
      <div className="page-head"><h1>เงินคริสตจักร</h1><Link to="/" className="mini">‹ หน้าแรก</Link></div>
      <div className="subtabs no-print" role="tablist" aria-label="เงินหมุนเวียน กองทุน รวม" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {KINDS.map((x) => <Link key={x.k} role="tab" aria-selected={kind === x.k} className={`subtab-link${kind === x.k ? ' on' : ''}`} to={`/balance/${x.k}`}>{x.icon} {x.title}</Link>)}
      </div>
      {kind !== 'total' && <p className="muted small asof" style={{ textAlign: 'center' }}>ยอด ณ {fmtDate(today)}{opening ? ` · นับต่อจากยอดตั้งต้น ${fmtDate(opening.date)}` : ' · ยังไม่ได้ตั้งยอดยกมา (ตั้งค่า › ยอดยกมา)'}</p>}

      {kind === 'own' && (
        <>
        <section className="card fundbal" aria-label="เงินหมุนเวียน">
          <div className="fundbal__row" title="เงินที่ใช้บริหารงานประจำสัปดาห์/เดือน — ไม่รวมกองทุน ไม่รวมเงินยืม"><span className="small"><b>🏠 เงินหมุนเวียน</b> <span className="muted">(ไม่รวมกองทุน/เงินยืม)</span></span><b className="fundbal__amt">{fmtBaht(b.own.balance)} บาท</b></div>
          <p className="muted small" style={{ margin: 0 }} aria-label="ที่มาของเงินหมุนเวียน">
            ตั้งต้น {m(b.own.opening)} + รับปกติ {m(b.own.moneyIn)} − จ่ายปกติ {m(b.own.moneyOut)}
            {b.own.pending > 0 && <> − ค้างจ่าย {m(b.own.pending)}</>}
            {b.own.lent > 0 && <> − ให้กองทุนยืมไป {m(b.own.lent)}</>}
            {b.own.borrowed > 0 && <> + ยืมจากกองทุน {m(b.own.borrowed)}</>}
            {' '}= <b>{m(b.own.balance)}</b>
          </p>
          <DebtBanner loans={loans.items.filter((l) => l.borrower === 'own')} types={types} />
          <DebtBanner lent loans={loans.items.filter((l) => l.lender.kind === 'own')} types={types} />
        </section>
        <Record year={year} />
        <details className="card owncharts">
          <summary>📈 กราฟรายเดือน · เงินคงเหลือสะสม ปี {year + 543}</summary>
          <div className="stat-title">รายรับ-รายจ่ายรายเดือน ปี {year + 543}</div>
          <Legend />
          <GroupedBars buckets={series} height={200} />
          <div className="stat-title">เงินหมุนเวียนคงเหลือสะสม</div>
          <CumLine buckets={series} height={150} />
          {series.length === 0 && <p className="muted small">ยังไม่มีรายการรับ-จ่ายปกติในปีนี้</p>}
        </details>
        </>
      )}

      {kind === 'fund' && (
        <section className="card" aria-label="เงินกองทุน">
          <div className="no-print" style={{ margin: '0 0 6px' }}><button type="button" className="btn" onClick={() => setFundSheet((v) => !v)}>{fundSheet ? '✕ ปิดรายงานกองทุน' : '📄 รายงานกองทุน (ดูง่าย · ส่งออก PDF/รูป/พิมพ์)'}</button></div>
          {fundSheet && (
            <div style={{ margin: '0 0 10px' }}>
              <PdfTools compact mode="full" els={() => (fundPaper.current ? [fundPaper.current] : [])} file={`เงินกองทุน-${today}.pdf`} title="เงินกองทุน" label="รายงานเงินกองทุน" />
              <ScaledPage ref={fundPaper}>
                <FundPaper church={church} asOf={today} since={opening?.date} total={fundSum} inAccount={fundSum - fsplit.wait - fsplit.unw} waiting={fsplit.wait} unwithdrawn={fsplit.unw} act={showAct ? b.act : 0} funds={funds.map((f) => ({ id: f.id, name: f.name, balance: f.balance, opening: f.opening, moneyIn: f.moneyIn, moneyOut: f.moneyOut, color: fc[f.id] }))} />
              </ScaledPage>
            </div>
          )}
          <div className="cardhead cardhead--fund"><h2>💰 เงินกองทุน</h2><FundPendingPanel funds={fundAcc.rows} canWrite={can(role, 'statement')} /></div>
          <div className="fundsplit" role="status" aria-label="เงินกองทุนทั้งหมด แยกในบัญชี ถอนแล้ว และยังไม่ถอน">
            <div className="fundsplit__i fundsplit__i--all"><span>{showAct && fsplit.act !== 0 ? "รวมกองทุน (ไม่รวมเงินกิจกรรม)" : "รวมทุกกองทุน"}</span><b className="num">{fmtBaht(b.fundTotal)}</b></div>
            <div className="fundsplit__i fundsplit__i--acct"><span>ในบัญชีกองทุน</span><b className="num">{fmtBaht(b.fundTotal - fsplit.wait - fsplit.unw)}</b></div>
            <div className="fundsplit__i fundsplit__i--out"><span>ถอนแล้ว รอนำฝาก</span><b className="num">{fmtBaht(fsplit.wait)}</b></div>
            <div className="fundsplit__i fundsplit__i--no"><span>ยังไม่ถอน</span><b className="num">{fmtBaht(fsplit.unw)}</b></div>
          </div>
          {showAct && fsplit.act !== 0 && <p className="fundact" role="status" aria-label="เงินกิจกรรม">🎪 เงินกิจกรรม (รับ-จ่ายผ่านระหว่างจัดงาน แยกไว้ ไม่นับเป็นกองทุน): <b className="num">{fmtBaht(fsplit.act)}</b> บาท · รวมเงินสดยังนับครบ</p>}
          <details className="fundchart"><summary>📊 กราฟเปรียบเทียบแต่ละกองทุน</summary><HBars rows={funds.map((f) => ({ label: f.name, value: Math.max(0, f.balance), color: fc[f.id] }))} tone="in" /></details>
          <ul className="fundbars" aria-label="ยอดแต่ละกองทุน">
            {funds.map((f) => (
              <li key={f.id}>
                <Link to={`/funds/${f.id}`} style={{ borderLeft: `8px solid ${fc[f.id]}` }} className={`fundbar${f.balance < 0 ? ' fundbar--neg' : ''}`} aria-label={`${f.name} คงเหลือ ${m(f.balance)} บาท`}>
                  <span className="fundbar__top"><b>{dot(fc[f.id])}{f.name}</b><b className="num">{f.balance < 0 ? `−${m(-f.balance)}` : m(f.balance)}</b></span>
                  <span className="fundbar__sub">ตั้งต้น {m(f.opening)} · รับเข้า {m(f.moneyIn)} · จ่ายออก {m(f.moneyOut)}{f.balance < 0 ? ' · ติดลบ' : ''}{(fsplit.per.get(f.id)?.w ?? 0) > 0 && <b className="fundbar__chip fundbar__chip--out"> ⏳ ถอนแล้ว {m(fsplit.per.get(f.id)!.w)}</b>}{(fsplit.per.get(f.id)?.u ?? 0) > 0 && <b className="fundbar__chip fundbar__chip--no"> ☐ ยังไม่ถอน {m(fsplit.per.get(f.id)!.u)}</b>}</span>
                  <span className="fundbar__go" aria-hidden="true">›</span>
                </Link>
              </li>
            ))}
            <li className="fundbar fundbar--total"><span className="fundbar__top"><b>รวมกองทุน</b><b className="num">{fundSum < 0 ? `−${m(-fundSum)}` : m(fundSum)}</b></span><span className="fundbar__sub">ตั้งต้น {m(funds.reduce((s, f) => s + f.opening, 0))} · รับเข้า {m(funds.reduce((s, f) => s + f.moneyIn, 0))} · จ่ายออก {m(funds.reduce((s, f) => s + f.moneyOut, 0))}</span></li>
          </ul>
          <p className="small muted">แตะที่แถบกองทุนเพื่อดูรายรับ รายจ่าย บันทึกรายจ่าย และยอดคงเหลือสุดท้าย · <Link to="/funds">ดูทุกกองทุนในหน้าเดียว ›</Link></p>
        </section>
      )}

      {kind === 'total' && (
        <>
          <PdfTools compact mode="full" els={() => (totalPaper.current ? [totalPaper.current] : [])} file={`รวมเงินคริสตจักร-${today}.pdf`} title="รวมเงินคริสตจักร" label="รวมเงินคริสตจักร" />
          <TotalPaper church={church} asOf={today} since={opening?.date} total={cashTotal} own={b.own.balance} ownOpening={b.own.opening} ownColor={OWN_COLOR} funds={funds.map((f) => ({ id: f.id, name: f.name, balance: f.balance, color: fc[f.id], opening: f.opening }))} act={showAct ? b.act : 0} loans={loans.items} paperRef={(el) => { totalPaper.current = el }} />
        </>
      )}
      {kind === 'total' && (
        <section className="card" aria-label="รวมเงินทั้งหมด">
          <h2>🧮 รวมเงินคริสตจักร</h2>
          <p className="muted small" style={{ margin: 0 }}>เงินหมุนเวียน + เงินกองทุนทุกกอง (เงินกิจกรรมแสดงแยกต่างหาก)</p>
          <p className="bigfig">{fmtBaht(cashTotal)} บาท</p>
          <table className="tbl tbl--paper" aria-label="รวมเงินทั้งหมด">
            <tbody>
              <tr><td>{dot(OWN_COLOR)}🏠 เงินหมุนเวียน</td><td className="num">{m(cash0(b.own.balance))}</td></tr>
              {funds.map((f) => <tr key={f.id}><td>{dot(fc[f.id])}💰 {f.name}</td><td className="num">{m(cash0(f.balance))}</td></tr>)}
            </tbody>
            <tfoot><tr><td>รวมเงินสดที่มีอยู่ (ไม่รวมเงินกิจกรรม)</td><td className="num">{m(cashTotal)}</td></tr></tfoot>
          </table>
          {passAll.inn + passAll.out > 0 && (
            <div role="group" aria-label="กระทบยอดสมุดบัญชี" style={{ border: '2px solid #64748b', background: '#f1f5f9', borderRadius: 10, padding: '8px 10px', margin: '8px 0' }}>
              <b>🏦 กระทบยอดสมุดบัญชี (มีเงินผ่านบัญชี)</b>
              <table className="tbl tbl--paper" aria-label="กระทบยอดสมุดบัญชี"><tbody>
                <tr><td>เงินคริสตจักร (ตามตารางด้านบน)</td><td className="num">{m(cashTotal)}</td></tr>
                <tr><td>+ เงินผ่านบัญชีที่ค้างคืน (รับมา {fmtBaht(passAll.inn)} − คืนแล้ว {fmtBaht(passAll.out)})</td><td className="num">{m(passAll.left)}</td></tr>
              </tbody><tfoot><tr><td>= ยอดที่ควรเห็นในสมุดบัญชี</td><td className="num">{m(cashTotal + passAll.left)}</td></tr></tfoot></table>
              <p className="muted small" style={{ margin: '4px 0 0' }}>เงินผ่านบัญชีไม่ใช่รายรับ-รายจ่ายของคริสตจักร แต่เข้า-ออกบัญชีจริง จึงต้องรวมเมื่อเทียบกับสมุดบัญชี (ยังไม่รวมเงินกิจกรรม/เงินสดที่ถือไว้)</p>
            </div>
          )}
          {showAct && b.act !== 0 && <p className="healthact" role="status" aria-label="เงินกิจกรรม"><span><span aria-hidden="true">🎈</span> เงินกิจกรรม <small>(แยกต่างหาก ไม่รวมในยอดข้างบน)</small></span><b>{fmtBaht(b.act)} บาท</b></p>}
          <div className="stat-title">สัดส่วนเงินทั้งหมด (บาท · %)</div>
          <Donut rows={[{ label: 'เงินหมุนเวียน', value: Math.max(0, b.own.balance), color: OWN_COLOR }, ...funds.map((f) => ({ label: f.name, value: Math.max(0, f.balance), color: fc[f.id] }))].filter((r) => r.value > 0).sort((x, y) => y.value - x.value)} tone="in" />
          <p className="muted small">ยอดเหล่านี้คำนวณจากยอดตั้งต้น + รายการที่บันทึกในแอป ควรเทียบกับยอดในสมุดบัญชีธนาคารและเงินสดจริงที่ขั้น 3 ปรับ</p>
        </section>
      )}


      {kind === 'indebt' && (
        <section className="card" aria-label="หนี้ภายใน">
          <h2>🔁 หนี้ภายใน</h2>
          <p className="muted small" style={{ margin: 0 }}>เงินที่กองทุนให้ยืมกันเอง หรือกองทุน/เงินหมุนเวียนให้กันยืม — ผู้ให้ยืมถูกหักเงินออก กองทุนที่ยืมมาได้เงินสดเข้ามาจริง และมีแถบแดงเตือนว่าเป็นหนี้อยู่ ไม่หักลบกับหนี้จนกว่าจะบันทึกการคืน</p>
          <p className="bigfig">{fmtBaht(sums.fromFunds)} บาท</p>
          <div className="no-print" style={{ margin: '6px 0' }}>
            <LoansPanel part="form" store={loans} funds={types.filter((t) => t.active && !t.standalone && isFundType(t))} types={types} canWrite={can(role, 'statement')} only="fund" />
            <p className="small muted" style={{ margin: '4px 0 0' }}>บันทึกแล้วยอดเปลี่ยนทันที: ผู้ให้ยืมถูกหักเงินออก ผู้ยืมได้เงินเข้า (เงินหมุนเวียนยืมกองทุน = เงินหมุนเวียนเพิ่ม กองทุนนั้นลด) เมื่อบันทึกคืนก็ย้อนกลับ</p>
          </div>
          {inn.length === 0 ? <p className="muted">ยังไม่มีหนี้ภายใน</p> : (
            <table className="tbl tbl--paper" aria-label="รายการหนี้ภายใน">
              <thead><tr><th>วันที่ยืม</th><th>ผู้ให้ยืม → ผู้ยืม</th><th className="num">ยืม</th><th className="num">คืนแล้ว</th><th className="num">ค้างคืน</th></tr></thead>
              <tbody>{[...inn].sort((x, y) => x.date.localeCompare(y.date)).map((l) => <tr key={l.id}><td>{fmtDate(l.date)}</td><td>{lenderNm(l)} → <b>{l.borrower ? fundNm(l.borrower) : 'ไม่ระบุ'}</b>{l.purpose ? <><br /><span className="muted small">{l.purpose}</span></> : null}</td><td className="num">{m(l.principal)}</td><td className="num">{m(repaidOf(l))}</td><td className="num"><b>{m(loanBalance(l))}</b></td></tr>)}</tbody>
              <tfoot><tr><td colSpan={4}>รวมค้างคืน</td><td className="num">{m(sums.fromFunds)}</td></tr></tfoot>
            </table>
          )}
          {inn.some((l) => loanBalance(l) > 0) && <><div className="stat-title">ค้างคืนแยกตามผู้ให้ยืม (บาท)</div><HBars rows={inn.filter((l) => loanBalance(l) > 0).map((l) => ({ label: `${lenderNm(l)} → ${l.borrower ? fundNm(l.borrower) : 'ไม่ระบุ'}`, value: loanBalance(l) }))} tone="out" /></>}
          <AdvancePay loans={loans} expenses={expenses} types={types} year={year} ownBalance={b.own.balance} canWrite={can(role, 'statement') && can(role, 'voucherPay')} />
          <LoansPanel store={loans} funds={types.filter((t) => t.active && !t.standalone && isFundType(t))} types={types} canWrite={can(role, 'statement')} only="fund" part="list" title="เพิ่ม / บันทึกการคืน / แก้ไข" />
        </section>
      )}
      {kind === 'spare' && <Navigate to="/meeting" replace />}
      {kind === 'debt' && (
        <section className="card" aria-label="หนี้ภายนอก">
          <h2>🧾 หนี้ภายนอก</h2>
          <p className="muted small" style={{ margin: 0 }}>เงินที่ยืมจากบุคคลภายนอกและยังต้องคืน (ไม่รวมการยืมระหว่างกองทุนภายใน) — นับทุกปี ไม่ใช่เฉพาะปีนี้</p>
          <p className="bigfig">{fmtBaht(debt)} บาท</p>
          {ext.length === 0 ? <p className="muted">ยังไม่มีหนี้สินภายนอก</p> : (
            <table className="tbl tbl--paper" aria-label="รายการหนี้สินภายนอก">
              <thead><tr><th>วันที่ยืม</th><th>ผู้ให้ยืม → ผู้ยืม</th><th className="num">ยืม</th><th className="num">คืนแล้ว</th><th className="num">ค้างคืน</th></tr></thead>
              <tbody>{[...ext].sort((x, y) => x.date.localeCompare(y.date)).map((l) => <tr key={l.id}><td>{fmtDate(l.date)}</td><td>{l.lender.name || 'บุคคลภายนอก'}{l.borrower ? <> → <b>{l.borrower === 'own' ? 'เงินหมุนเวียน' : types.find((t) => t.id === l.borrower)?.name ?? '(ถูกลบ)'}</b></> : null}<br /><span className="muted small">{l.purpose}</span></td><td className="num">{m(l.principal)}</td><td className="num">{m(repaidOf(l))}</td><td className="num"><b>{m(loanBalance(l))}</b></td></tr>)}</tbody>
              <tfoot><tr><td colSpan={4}>รวมค้างคืน</td><td className="num">{m(debt)}</td></tr></tfoot>
            </table>
          )}
          {ext.some((l) => loanBalance(l) > 0) && <><div className="stat-title">ค้างคืนแยกตามผู้ให้ยืม (บาท)</div><HBars rows={ext.filter((l) => loanBalance(l) > 0).map((l) => ({ label: [l.lender.name || "บุคคลภายนอก", l.purpose].filter(Boolean).join(" · "), value: loanBalance(l) }))} tone="out" /></>}
          <LoansPanel store={loans} funds={types.filter((t) => t.active)} types={types} canWrite={can(role, 'statement')} only="person" title="เพิ่ม / บันทึกการคืน / แก้ไข" />
        </section>
      )}
    </>
  )
}
