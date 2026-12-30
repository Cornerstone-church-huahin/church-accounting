import { useMemo, useRef, useState } from 'react'
import ScaledPage from '../components/ScaledPage'
import PdfTools from '../components/PdfTools'
import Sheet from '../components/Sheet'
import { useBalances } from '../lib/useBalances'
import { useSettings } from '../lib/data'
import { useRole } from '../lib/members'
import { can } from '../lib/access'
import { outLinesOf } from '../lib/report'
import { rangeOf } from '../lib/weekLedger'
import { be, fmtBaht, newId, todayISO } from '../lib/money'
import { computeSeries } from '../lib/seriesLedger'
import { computeLedger } from '../lib/weekLedger'
import { fundYear } from '../lib/yearBoard'
import { DEFAULT_PLAN, DEFAULT_PLAN_CFG, DEFAULT_RED, planRows } from '../lib/categoryPlan'
import type { PlanCfg } from '../lib/types'

const m = (x: number) => fmtBaht(x, { dec: false })
const kfmt = (v: number) => (v >= 100000 ? `${Math.round(v / 100000) / 10}`.replace(/\.0$/, '') + 'k' : String(v / 100))
const baht = (s: string) => Math.max(0, parseInt(s.replace(/\D/g, ''), 10) || 0) * 100

type ColV = { n: number; name: string; red: number; green: number }
/** กราฟแท่งแนวตั้งบนกระดาษ A4 แนวนอน (สำหรับ PDF / รูป / พิมพ์) */
function ChartPaper({ paperRef, year, colV }: { paperRef: React.Ref<HTMLDivElement>; year: number; colV: ColV[] }) {
  const cmax = Math.max(1, ...colV.map((x) => Math.max(x.red, x.green)))
  return (
    <ScaledPage ref={paperRef} landscape noCredit className="a4page">
      <div style={{ padding: '22px 36px', color: '#111', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#14264a' }}>คริสตจักรศิลาเอก — บัญชีแยกประเภท ปี {be(year)}</div>
          <div style={{ fontSize: 15 }}><b style={{ color: '#d64545' }}>■ แท่งแดง</b> · <b style={{ color: '#1b8a4b' }}>■ แท่งเขียว</b> (หน่วย: บาท)</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 430, borderBottom: '2px solid #14264a', paddingTop: 24, marginTop: 6 }}>
          {colV.map((x) => (
            <div key={x.n} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4, height: '100%' }}>
              {[{ v: x.red, c: '#d64545' }, { v: x.green, c: '#1b8a4b' }].map((b, j) => b.v > 0 ? (
                <div key={j} style={{ flex: 1, maxWidth: 46, height: `${(b.v / cmax) * 100}%`, background: b.c, borderRadius: '4px 4px 0 0', position: 'relative' }}><span style={{ position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)', fontSize: 13, color: b.c, fontWeight: 700, whiteSpace: 'nowrap' }}>{m(b.v)}</span></div>
              ) : <div key={j} style={{ flex: 1, maxWidth: 46 }} />)}
            </div>))}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>{colV.map((x) => <div key={x.n} style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 800 }}>{x.n}</div>)}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 28, rowGap: 2, marginTop: 10, fontSize: 14 }}>
          {colV.map((x) => <div key={x.n} style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}><b style={{ minWidth: 22 }}>{x.n}.</b><span style={{ flex: 1 }}>{x.name}</span><b style={{ color: '#d64545' }}>{m(x.red)}</b><b style={{ color: '#1b8a4b', minWidth: 64, textAlign: 'right' }}>{x.green ? m(x.green) : '—'}</b></div>)}
        </div>
      </div>
    </ScaledPage>
  )
}

/**
 * แยกประเภท (ทดสอบ): กราฟแท่งคู่ต่อหมวดรายจ่าย — แดง = งบสมมติ (ตั้งต้น 50,000 บาททุกหมวด) · เขียว = รายจ่ายจริงของปีจากข้อมูลในแอป
 * แสดงผลอย่างเดียว ไม่บวก/ลบกับยอดเงินใด ๆ · แอดมินตั้งหมวด/งบได้ที่ปุ่ม “ตั้งค่า”
 */
export default function CategoryPlan({ year, onBack }: { year: number; onBack?: () => void }) {
  const { input, balances: bal } = useBalances(year)
  const role = useRole()
  const { settings, save } = useSettings()
  const isAdmin = can(role, 'settings')
  const cfg = settings.catPlan?.length ? settings.catPlan : DEFAULT_PLAN_CFG
  const [edit, setEdit] = useState<PlanCfg[] | null>(null)
  const [pdf, setPdf] = useState(false)
  const paperRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => planRows(outLinesOf(rangeOf('year', year), input), cfg), [input, year, cfg])
  const totPlan = rows.reduce((a, r) => a + (r.plan ?? 0), 0)
  const totAct = rows.reduce((a, r) => a + r.actual, 0)
  // รายรับจริงของปี (เงินหมุนเวียน อัปเดตตามข้อมูลล่าสุดในแอป) + เฉลี่ยต่อเดือน → คาดทั้งปี เทียบกับงบรวม
  const incActual = useMemo(() => computeSeries({ ...input, range: rangeOf('year', year) }, 'year').reduce((a, x) => a + x.inTotal, 0), [input, year])
  const today = todayISO(), y0 = `${year}-01-01`, y1 = `${year}-12-31`
  const daysYear = Math.round((Date.parse(y1) - Date.parse(y0)) / 864e5) + 1
  const daysDone = today > y1 ? daysYear : today < y0 ? 0 : Math.round((Date.parse(today) - Date.parse(y0)) / 864e5) + 1
  const perMonth = daysDone ? Math.round(incActual / (daysDone / (daysYear / 12))) : 0
  const incYear = daysDone ? Math.round((incActual / daysDone) * daysYear) : 0
  const gap = incYear - totPlan
  // แหล่งรายรับจริงของปี: เงินหมุนเวียนแยกตามประเภทรายรับ · กองทุนแยกตามกองทุน (รับถวายเข้ากองทุน ไม่รวมเงินยืม)
  const sources = useMemo(() => {
    const L = computeLedger({ range: rangeOf('year', year), ...input, withFunds: false })
    const byKey = new Map(L.incRows.map((r) => [r.key, r.cash.amt + r.transfer.amt]))
    const fy = fundYear(bal.funds, input.types, year)
    const fids = new Set(bal.funds.map((f) => f.id))
    const circ = input.types.filter((t) => !t.standalone && !fids.has(t.id) && (t.active || (byKey.get(t.id) ?? 0) > 0)).map((t) => ({ id: `c:${t.id}`, label: t.name, kind: 'หมุนเวียน', amount: byKey.get(t.id) ?? 0 }))
    const fnd = fy.rows.map((r) => ({ id: `f:${r.id}`, label: r.name, kind: 'กองทุน', amount: r.inn }))
    return [...circ, ...fnd]
  }, [input, bal.funds, year])
  /** ยังไม่เคยตั้งค่าผูก = ผูกอัตโนมัติ: ชื่อหมวดตรงกับกองทุนไหน (เช่น อาหาร → กองทุน-อาหาร) ดึงจากกองทุนนั้น · ไม่ตรงกองทุนใดเลย = ดึงจากรายรับเงินหมุนเวียนทั้งหมด */
  const incOf = (c?: PlanCfg): string[] => {
    if (!c) return []
    if (c.inc) return c.inc
    const toks = c.name.replace(/[()/]/g, ' ').split(/\s+/).map((t) => t.replace(/^ค่า/, '')).filter((t) => t.length >= 3 && !/^ศบ/.test(t))
    const funds = sources.filter((x) => x.kind === 'กองทุน' && toks.some((t) => x.label.includes(t)))
    return funds.length ? funds.map((x) => x.id) : sources.filter((x) => x.kind !== 'กองทุน').map((x) => x.id)
  }
  const upd = (i: number, patch: Partial<PlanCfg>) => setEdit((e) => (e ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const done = () => {
    const clean = (edit ?? []).map((c) => ({ ...c, name: c.name.trim(), keys: c.keys.map((k) => k.trim()).filter(Boolean) })).filter((c) => c.name)
    save({ catPlan: clean.map((c) => ({ ...c, keys: c.keys.length ? c.keys : [c.name] })) })
    setEdit(null)
  }
  const colV = cfg.map((c, i) => ({ n: i + 1, name: c.name, red: c.red ?? DEFAULT_RED, green: c.green ?? 0 }))
  const cmax = Math.max(1, ...colV.map((x) => Math.max(x.red, x.green)))
  const chartBlock = (
    <section className="card" aria-label="กราฟแท่งแนวตั้งแยกประเภท" style={{ margin: '8px 0' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', fontSize: 13 }}><b>ปี {be(year)}</b><span><b style={{ color: '#d64545' }}>■</b> แดง</span><span><b style={{ color: '#1b8a4b' }}>■</b> เขียว</span></div>
      <div role="img" aria-label="กราฟแท่งแนวตั้ง แดงและเขียวต่อหมวด" style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 230, margin: '6px 0 0', borderBottom: '2px solid #14264a', paddingTop: 16 }}>
        {colV.map((x) => (
          <div key={x.n} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 2, height: '100%' }}>
            {[{ v: x.red, c: '#d64545' }, { v: x.green, c: '#1b8a4b' }].map((b, j) => b.v > 0 ? (
              <div key={j} style={{ flex: 1, maxWidth: 22, height: `${(b.v / cmax) * 100}%`, background: b.c, borderRadius: '3px 3px 0 0', position: 'relative' }}><span style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', fontSize: 9, color: b.c, fontWeight: 700, whiteSpace: 'nowrap' }}>{kfmt(b.v)}</span></div>
            ) : <div key={j} style={{ flex: 1, maxWidth: 22 }} />)}
          </div>))}
      </div>
      <div style={{ display: 'flex', gap: 4 }}>{colV.map((x) => <div key={x.n} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 700 }}>{x.n}</div>)}</div>
      <ol className="small" style={{ margin: '8px 0 0', paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 2 }}>
        {colV.map((x) => <li key={x.n} style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}><b style={{ minWidth: 20 }}>{x.n}.</b><span style={{ flex: 1 }}>{x.name}</span><span style={{ color: '#d64545', fontWeight: 700 }}>{m(x.red)}</span><span style={{ color: '#1b8a4b', fontWeight: 700, minWidth: 56, textAlign: 'right' }}>{x.green ? m(x.green) : '—'}</span></li>)}
      </ol>
      <button type="button" className="btn btn--block" style={{ marginTop: 8 }} onClick={() => setPdf(true)}>📄 ไฟล์กราฟ (PDF · รูป · พิมพ์)</button>
      {pdf && <Sheet title="📄 กราฟบัญชีแยกประเภท" onClose={() => setPdf(false)}>
        <PdfTools els={() => (paperRef.current ? [paperRef.current] : [])} file={`บัญชีแยกประเภท-${year}`} title="กราฟบัญชีแยกประเภท" label="กราฟบัญชีแยกประเภท" mode="landscape" />
        <ChartPaper paperRef={paperRef} year={year} colV={colV} />
      </Sheet>}
    </section>
  )
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <div className="row row--between" style={{ alignItems: 'center' }}>
        <h2 className="dash__h" style={{ margin: 0 }}>🗂️ แยกประเภท · ปี {be(year)}</h2>
        {isAdmin && !edit && <button type="button" className="mini" onClick={() => setEdit(cfg.map((c) => ({ ...c, keys: [...c.keys], inc: incOf(c) })))}>⚙️ ตั้งค่า</button>}
      </div>
      <p className="muted small" role="note">แสดงผลอย่างเดียว ไม่บวก/ลบกับเงินจริงใด ๆ · <b style={{ color: '#d64545' }}>■ แดง</b> = ค่าที่ตั้งไว้ (ตั้งต้น 30,000 บาททุกหมวด) · <b style={{ color: '#1b8a4b' }}>■ เขียว</b> = ค่าที่แอดมินตั้งเพิ่ม (ยังไม่ตั้ง = ไม่แสดงแท่ง) · แก้ได้ที่ปุ่ม “ตั้งค่า”</p>
      {chartBlock}
      {edit ? (
        <section className="card" aria-label="ตั้งค่าหมวดและงบ">
          <p className="small"><b>ตั้งค่าหมวดและงบ</b> (เฉพาะแอดมิน) — ชื่อหมวด · งบ (บาท) · คำที่ใช้จัดรายจ่ายเข้าหมวด (คั่นด้วยเครื่องหมายจุลภาค “,”)</p>
          {edit.map((c, i) => (
            <div key={c.id} style={{ borderTop: '1px solid var(--line)', padding: '8px 0', display: 'grid', gap: 6 }}>
              <input className="input" aria-label="ชื่อหมวด" value={c.name} onChange={(e) => upd(i, { name: e.target.value })} />
              <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                <label className="small" htmlFor={`cr-${c.id}`}>แดง</label>
                <input id={`cr-${c.id}`} className="input" style={{ maxWidth: 100 }} inputMode="numeric" value={String((c.red ?? DEFAULT_RED) / 100)} onChange={(e) => upd(i, { red: baht(e.target.value) })} />
                <label className="small" htmlFor={`cg-${c.id}`}>เขียว</label>
                <input id={`cg-${c.id}`} className="input" style={{ maxWidth: 100 }} inputMode="numeric" placeholder="ว่าง" value={c.green ? String(c.green / 100) : ''} onChange={(e) => upd(i, { green: baht(e.target.value) || undefined as unknown as number })} />
                <span className="grow" />
                <button type="button" className="mini" disabled={i === 0} aria-label="ย้ายขึ้น" onClick={() => setEdit((e) => { const a = [...(e ?? [])]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return a })}>↑</button>
                <button type="button" className="mini" disabled={i === edit.length - 1} aria-label="ย้ายลง" onClick={() => setEdit((e) => { const a = [...(e ?? [])]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; return a })}>↓</button>
                <button type="button" className="mini" onClick={() => { if (confirm(`ลบหมวด “${c.name}” ?\n(รายจ่ายหมวดนี้จะไปอยู่ใน “อื่น ๆ”)`)) setEdit((e) => (e ?? []).filter((_, j) => j !== i)) }}>🗑️ ลบ</button>
              </div>
              <details><summary className="small">รายรับที่ผูกกับหมวดนี้ ({(c.inc ?? []).length} รายการ) — ใช้คิดแท่งรายรับสีเขียว</summary>
                <div style={{ display: 'grid', gap: 4, padding: '4px 0' }}>{sources.map((x) => <label key={x.id} className="small row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={(c.inc ?? []).includes(x.id)} onChange={(e) => upd(i, { inc: e.target.checked ? [...(c.inc ?? []), x.id] : (c.inc ?? []).filter((y) => y !== x.id) })} />{x.kind === 'กองทุน' ? '▲ กองทุน' : '■ หมุนเวียน'} · {x.label}</label>)}</div>
              </details>
              <input className="input" aria-label="คำที่ใช้จัดหมวด" placeholder="คำที่ใช้จัดหมวด เช่น เงินเดือน, ตอบแทน" value={c.keys.join(', ')} onChange={(e) => upd(i, { keys: e.target.value.split(/[,，]/).map((k) => k.replace(/^\s+/, '')) })} />
            </div>))}
          <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--ghost" onClick={() => setEdit((e) => [...(e ?? []), { id: newId('cp'), name: 'หมวดใหม่', plan: DEFAULT_PLAN, keys: [] }])}>＋ เพิ่มหมวด</button>
            <button type="button" className="btn btn--ghost" onClick={() => { if (confirm('คืนค่าเริ่มต้น (หมวดตามตารางเดิม งบ 50,000 ทุกหมวด)?')) setEdit(DEFAULT_PLAN_CFG.map((c) => ({ ...c, keys: [...c.keys], inc: incOf(c) }))) }}>↺ คืนค่าเริ่มต้น</button>
            <span className="grow" />
            <button type="button" className="btn" onClick={() => setEdit(null)}>ยกเลิก</button>
            <button type="button" className="btn btn--gold" onClick={done}>บันทึก</button>
          </div>
        </section>
      ) : null}
      <p className="small"><b>รวม</b> งบสมมติ {m(totPlan)} · รายจ่ายจริง {m(totAct)} บาท</p>
      <details style={{ margin: '8px 0' }}><summary><b>รายรับจริงเทียบงบรวม (รายละเอียด)</b></summary>
      <section className="card" aria-label="รายรับจริงเทียบงบรวม" style={{ margin: '8px 0' }}>
        <b>ทั้งปี {be(year)}</b>
        {[
          { l: 'รายรับจริง (ถึงวันนี้)', v: incActual, c: '#1b8a4b', bg: '#e6f4ea' },
          { l: 'รายรับแบบค่าเฉลี่ย (เดือนละ ' + m(perMonth) + ' → ทั้งปี)', v: incYear, c: '#7bc79a', bg: '#e6f4ea' },
          { l: 'งบรวมทุกหมวด', v: totPlan, c: '#2563c9', bg: '#e8f0fb' },
          { l: 'จ่ายจริงรวม', v: totAct, c: '#d64545', bg: '#fdecea' },
        ].map((x) => {
          const mx = Math.max(1, incActual, incYear, totPlan, totAct)
          return <div key={x.l} style={{ marginTop: 6 }}><div className="row row--between small"><span>{x.l}</span><b>{m(x.v)}</b></div><div style={{ height: 14, background: x.bg, borderRadius: 4, marginTop: 2 }}><div style={{ width: `${(x.v / mx) * 100}%`, height: '100%', background: x.c, borderRadius: 4 }} /></div></div>
        })}
        <p className="small" style={{ margin: '8px 0 0' }}>{daysDone === 0 ? 'ยังไม่ถึงปีนี้ จึงยังคาดรายรับไม่ได้' : gap >= 0 ? `✅ งบรวมไม่เกินรายรับที่คาด — เหลือ ${m(gap)} บาท` : `⚠️ งบรวมเกินรายรับที่คาด ${m(-gap)} บาท — ลองลดงบบางหมวด`}</p>
        <p className="muted small" style={{ margin: 0 }}>รายรับแบบค่าเฉลี่ย = รายรับจริงเฉลี่ยต่อวัน × ทั้งปี · เปลี่ยนตามรายรับจริงทุกครั้งที่บันทึกใหม่</p>
      </section>
      </details>
      <h3 style={{ margin: '14px 0 4px' }}>รายการที่ดึงมาใส่แต่ละหมวด <small className="muted">(ใช้ตรวจว่าจัดหมวดถูกไหม)</small></h3>
      {rows.filter((r) => r.lines.length).map((r) => (
        <details key={r.id} style={{ marginBottom: 4 }}>
          <summary>{r.name} · {r.lines.length} รายการ · {m(r.actual)}</summary>
          <ul className="list small">{r.lines.map((l) => <li key={l.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{l.desc}{l.catLabel ? <span className="muted"> · {l.catLabel}</span> : null}</span><b className="num">{fmtBaht(l.amount)}</b></li>)}</ul>
        </details>))}
      <p className="muted small">จัดหมวดจากคำในชื่อรายการ — ที่ไม่เข้าหมวดไหนอยู่ใน “อื่น ๆ” · แอดมินแก้คำได้ที่ปุ่ม ตั้งค่า</p>
    </div>
  )
}
