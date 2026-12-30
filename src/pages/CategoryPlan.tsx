import { useMemo, useRef, useState } from 'react'
import ScaledPage from '../components/ScaledPage'
import PdfTools from '../components/PdfTools'
import Sheet from '../components/Sheet'
import { useBalances } from '../lib/useBalances'
import { useSettings, useExpenseCats, useIncome } from '../lib/data'
import { regionShare } from '../components/TitheRegion'
import { makeExpenseGroup } from '../lib/catalog'
import CatalogManager from '../components/CatalogManager'
import { useRole } from '../lib/members'
import { can } from '../lib/access'
import { outLinesOf } from '../lib/report'
import { rangeOf } from '../lib/weekLedger'
import { addDays, be, fmtBaht, todayISO } from '../lib/money'
import { computeSeries } from '../lib/seriesLedger'
import { DEFAULT_CAT_START, DEFAULT_RED, estimateYearly, groupPlanRows } from '../lib/categoryPlan'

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
          <div style={{ fontSize: 15 }}><b style={{ color: '#d64545' }}>■ แดง</b> = ที่ตั้งไว้ · <b style={{ color: '#1b8a4b' }}>■ เขียว</b> = จ่ายจริง (หน่วย: บาท)</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 250, borderBottom: '2px solid #14264a', paddingTop: 24, marginTop: 6 }}>
          {colV.map((x) => (
            <div key={x.n} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 4, height: '100%' }}>
              {[{ v: x.red, c: '#d64545' }, { v: x.green, c: '#1b8a4b' }].map((b, j) => b.v > 0 ? (
                <div key={j} style={{ flex: 1, maxWidth: 46, height: `${(b.v / cmax) * 100}%`, background: b.c, borderRadius: '4px 4px 0 0', position: 'relative' }}><span style={{ position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)', fontSize: 13, color: b.c, fontWeight: 700, whiteSpace: 'nowrap' }}>{m(b.v)}</span></div>
              ) : <div key={j} style={{ flex: 1, maxWidth: 46 }} />)}
            </div>))}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>{colV.map((x) => <div key={x.n} style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: 800 }}>{x.n}</div>)}</div>
        <table style={{ borderCollapse: 'collapse', width: '100%', marginTop: 10, fontSize: 14 }}>
          <thead><tr>{['#', 'หมวด', 'ประมาณการ/ปี', 'เฉลี่ย/เดือน', 'เฉลี่ย/สัปดาห์', 'จ่ายจริง'].map((h, i) => <th key={h} style={{ border: '1px solid #9aa6c0', background: '#e8edf8', padding: '3px 6px', textAlign: i === 1 ? 'left' : 'center', color: h === 'จ่ายจริง' ? '#1b8a4b' : h === 'ประมาณการ/ปี' ? '#d64545' : undefined }}>{h}</th>)}</tr></thead>
          <tbody>
            {colV.map((x) => <tr key={x.n}><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px', textAlign: 'center' }}>{x.n}</td><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px' }}>{x.name}</td><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px', textAlign: 'right', fontWeight: 700, color: '#d64545' }}>{m(x.red)}</td><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px', textAlign: 'right' }}>{m(Math.round(x.red / 12))}</td><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px', textAlign: 'right' }}>{m(Math.round(x.red / 52))}</td><td style={{ border: '1px solid #c3cbdb', padding: '2px 6px', textAlign: 'right', fontWeight: 700, color: '#1b8a4b' }}>{x.green ? m(x.green) : '—'}</td></tr>)}
            <tr style={{ fontWeight: 800 }}><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px' }} /><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px' }}>รวมทุกหมวด</td><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px', textAlign: 'right', color: '#d64545' }}>{m(colV.reduce((a, x) => a + x.red, 0))}</td><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px', textAlign: 'right' }}>{m(Math.round(colV.reduce((a, x) => a + x.red, 0) / 12))}</td><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px', textAlign: 'right' }}>{m(Math.round(colV.reduce((a, x) => a + x.red, 0) / 52))}</td><td style={{ border: '1px solid #9aa6c0', padding: '3px 6px', textAlign: 'right', color: '#1b8a4b' }}>{colV.reduce((a, x) => a + x.green, 0) ? m(colV.reduce((a, x) => a + x.green, 0)) : '—'}</td></tr>
          </tbody>
        </table>
      </div>
    </ScaledPage>
  )
}

/**
 * แยกประเภท (ทดสอบ): กราฟแท่งคู่ต่อหมวดรายจ่าย — แดง = งบสมมติ (ตั้งต้น 50,000 บาททุกหมวด) · เขียว = รายจ่ายจริงของปีจากข้อมูลในแอป
 * แสดงผลอย่างเดียว ไม่บวก/ลบกับยอดเงินใด ๆ · แอดมินตั้งหมวด/งบได้ที่ปุ่ม “ตั้งค่า”
 */
export default function CategoryPlan({ year, onBack }: { year: number; onBack?: () => void }) {
  const { input } = useBalances(year)
  const role = useRole()
  const { settings, save } = useSettings()
  const cats = useExpenseCats()
  const incPrev = useIncome(year - 1)
  const incNow = useIncome(year)
  const isAdmin = can(role, 'settings')
  const cfg = useMemo(() => settings.catPlan ?? [], [settings.catPlan])
  const [edit, setEdit] = useState<Record<string, number> | null>(null)
  const [pdf, setPdf] = useState(false)
  const [estMsg, setEstMsg] = useState('')
  const paperRef = useRef<HTMLDivElement>(null)
  const start = settings.catStart || DEFAULT_CAT_START
  const [editStart, setEditStart] = useState('')
  /** ประวัติก่อนวันเริ่มนับ → ใช้ประเมินแท่งแดง (ถัวเฉลี่ยเป็นรายปี) */
  const hist = useMemo(() => {
    const before = addDays(start, -1)
    const base = groupPlanRows(outLinesOf({ from: '2000-01-01', to: before }, input), input.cats, cfg)
    const e = estimateYearly(base, before, before)
    /** หมวด “สิบลด” (ส่งภาค) = 10% ของสิบลดที่รับปีก่อน (ไม่มี → ใช้ปีนี้) */
    const tithe = (items: { typeId: string; amount: number; deleted?: boolean }[]) => items.filter((x) => x.typeId === 'tt1' && !x.deleted).reduce((a, x) => a + x.amount, 0)
    const t = tithe(incPrev.items) || tithe(incNow.items)
    const est = { ...e.est }
    if (t > 0) for (const c of cats.list) if (c.kind === 'group' && c.active && /^สิบลด/.test(c.name.trim())) est[c.id] = Math.ceil(regionShare(t) / 100000) * 100000
    return { ...e, est, before }
  }, [input, start, cfg, incPrev.items, incNow.items, cats.list])
  /** แท่งเขียว = รายจ่ายจริงตั้งแต่วันเริ่มนับถึงสิ้นปีที่ดู (ยังไม่มีรายจ่ายหลังวันเริ่ม = 0) */
  const rows = useMemo(() => groupPlanRows(outLinesOf({ from: start, to: `${year}-12-31` }, input), input.cats, cfg, { mergeLegacy: true, defaults: hist.est }), [input, year, cfg, start, hist])
  const totPlan = rows.reduce((a, r) => a + r.red, 0)
  const totAct = rows.reduce((a, r) => a + r.actual, 0)
  // รายรับจริงของปี + เฉลี่ยต่อเดือน → คาดทั้งปี เทียบกับผลรวมแท่งแดง
  const incActual = useMemo(() => computeSeries({ ...input, range: rangeOf('year', year) }, 'year').reduce((a, x) => a + x.inTotal, 0), [input, year])
  const today = todayISO(), y0 = `${year}-01-01`, y1 = `${year}-12-31`
  const daysYear = Math.round((Date.parse(y1) - Date.parse(y0)) / 864e5) + 1
  const daysDone = today > y1 ? daysYear : today < y0 ? 0 : Math.round((Date.parse(today) - Date.parse(y0)) / 864e5) + 1
  const perMonth = daysDone ? Math.round(incActual / (daysDone / (daysYear / 12))) : 0
  const incYear = daysDone ? Math.round((incActual / daysDone) * daysYear) : 0
  const gap = incYear - totPlan
  const done = () => {
    save({ catStart: editStart || start, catPlan: [...rows.map((r) => ({ id: r.id, name: r.name, plan: 0, keys: [] as string[], red: edit?.[r.id] ?? r.red }))] })
    setEdit(null)
  }
  /** เพิ่ม/แก้ชื่อ/ลบ หมวดรายจ่ายจริงของแอป (ชุดเดียวกับหน้ารายจ่าย) — ไม่แก้รายการที่บันทึกไว้แล้ว */
  const catOps = {
    add: (name: string) => { const g = makeExpenseGroup(cats.list, name); if (typeof g === 'string') return { error: g }; return cats.put([g]) ? { id: g.id } : { error: 'สิทธิ์ของท่านเพิ่มไม่ได้' } },
    rename: (id: string, cur: string) => { const n = prompt('แก้ชื่อหมวด (ชื่อเก่าในรายการที่บันทึกไว้แล้วจะแสดงตามชื่อใหม่ของหมวด)', cur)?.trim(); const x = cats.byId(id); if (n && x && n !== cur) cats.put([{ ...x, name: n }]) },
    remove: (id: string, nm: string) => { const used = rows.find((r) => r.id === id)?.lines.length ?? 0; if (confirm(`ลบหมวด “${nm}” ?${used ? `\n(มีรายจ่ายปีนี้ ${used} รายการในหมวดนี้ — ยังอยู่ครบ แต่จะไปอยู่ใน “ยังไม่ระบุหมวด”)` : ''}`)) cats.remove(id) },
  }
  const catItems = rows.filter((r) => cats.list.some((c) => c.id === r.id)).map((r) => ({ id: r.id, name: r.name }))
  /** เรียงจากประมาณการมากสุดไปน้อยสุด (เท่ากันดูที่จ่ายจริง แล้วชื่อ) — ทั้งแท่งกราฟและรายการ · ระหว่างแก้เลขในหน้าตั้งค่า กราฟเรียงใหม่ทันที (แสดงตัวอย่าง) แต่ช่องกรอกอยู่ที่เดิม ไม่เด้งหนี */
  const colV = rows.map((r) => ({ ...r, red: edit?.[r.id] ?? r.red })).sort((x, y) => y.red - x.red || y.actual - x.actual || x.name.localeCompare(y.name)).map((r, i) => ({ n: i + 1, name: r.name, red: r.red, green: r.actual }))
  const cmax = Math.max(1, ...colV.map((x) => Math.max(x.red, x.green)))
  const chartBlock = (
    <section className="card" aria-label="กราฟแท่งแนวตั้งแยกประเภท" style={{ margin: '8px 0' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', fontSize: 13 }}><b>ปี {be(year)}</b><span><b style={{ color: '#d64545' }}>■</b> แดง = ที่ตั้งไว้</span><span><b style={{ color: '#1b8a4b' }}>■</b> เขียว = จ่ายจริง</span></div>
      <div role="img" aria-label="กราฟแท่งแนวตั้ง แดงและเขียวต่อหมวด" style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 230, margin: '6px 0 0', borderBottom: '2px solid #14264a', paddingTop: 16 }}>
        {colV.map((x) => (
          <div key={x.n} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 2, height: '100%' }}>
            {[{ v: x.red, c: '#d64545' }, { v: x.green, c: '#1b8a4b' }].map((b, j) => b.v > 0 ? (
              <div key={j} style={{ flex: 1, maxWidth: 22, height: `${(b.v / cmax) * 100}%`, background: b.c, borderRadius: '3px 3px 0 0', position: 'relative' }}><span style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', fontSize: 9, color: b.c, fontWeight: 700, whiteSpace: 'nowrap' }}>{kfmt(b.v)}</span></div>
            ) : <div key={j} style={{ flex: 1, maxWidth: 22 }} />)}
          </div>))}
      </div>
      <div style={{ display: 'flex', gap: 4 }}>{colV.map((x) => <div key={x.n} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 700 }}>{x.n}</div>)}</div>
      <div style={{ margin: '10px 0 0', fontSize: 12, color: '#555', display: 'flex', gap: 6 }}><span style={{ flex: 1 }}>หมวด</span><span style={{ width: 84, textAlign: 'right', color: '#d64545', fontWeight: 700 }}>ประมาณการ/ปี</span><span style={{ width: 70, textAlign: 'right', color: '#1b8a4b', fontWeight: 700 }}>จ่ายจริง</span></div>
      <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
        {colV.map((x) => (
          <li key={x.n} style={{ padding: '5px 0', borderTop: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 15 }}>
              <b style={{ minWidth: 22 }}>{x.n}.</b><span style={{ flex: 1, fontWeight: 600 }}>{x.name}</span>
              <b style={{ width: 84, textAlign: 'right', color: '#d64545' }}>{m(x.red)}</b>
              <b style={{ width: 70, textAlign: 'right', color: '#1b8a4b' }}>{x.green ? m(x.green) : '—'}</b>
            </div>
            <div style={{ fontSize: 12, color: '#666', paddingLeft: 28 }}>เฉลี่ย เดือนละ <b>{m(Math.round(x.red / 12))}</b> · สัปดาห์ละ <b>{m(Math.round(x.red / 52))}</b> บาท</div>
          </li>))}
        <li style={{ padding: '6px 0', borderTop: '2px solid #14264a' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 15 }}><b style={{ flex: 1, paddingLeft: 28 }}>รวมทุกหมวด</b><b style={{ width: 84, textAlign: 'right', color: '#d64545' }}>{m(totPlan)}</b><b style={{ width: 70, textAlign: 'right', color: '#1b8a4b' }}>{totAct ? m(totAct) : '—'}</b></div>
          <div style={{ fontSize: 12, color: '#666', paddingLeft: 28 }}>เฉลี่ย เดือนละ <b>{m(Math.round(totPlan / 12))}</b> · สัปดาห์ละ <b>{m(Math.round(totPlan / 52))}</b> บาท</div>
        </li>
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
        {isAdmin && !edit && <button type="button" className="mini" onClick={() => { setEdit(Object.fromEntries(rows.map((r) => [r.id, r.red]))); setEditStart(''); setEstMsg('') }}>⚙️ ตั้งค่า</button>}
      </div>
      <p className="muted small" role="note">แสดงผลอย่างเดียว ไม่บวก/ลบกับเงินจริงใด ๆ · <b style={{ color: '#d64545' }}>■ แดง</b> = ค่าที่ตั้งไว้ (ตั้งต้น 30,000 บาท/หมวด) · <b style={{ color: '#1b8a4b' }}>■ เขียว</b> = รายจ่ายจริงตั้งแต่วันเริ่มนับ (เพิ่มเองทุกครั้งที่บันทึกรายจ่าย) · ชื่อหมวดตรงกับหน้ารายจ่าย</p>
      {chartBlock}
      {edit ? (
        <section className="card" aria-label="ตั้งค่าแท่งแดง">
          <p className="small"><b>ตั้งค่าแท่งแดง</b> (เฉพาะแอดมิน) — ชื่อหมวดมาจาก “หมวดรายจ่าย” ของแอปโดยตรง (เพิ่ม/แก้ชื่อหมวดได้ที่หน้ารายจ่าย แล้วหน้านี้ตามเอง) · แท่งเขียว = รายจ่ายจริง คำนวณเอง</p>
          <div className="row" style={{ gap: 6, alignItems: 'center', margin: '4px 0' }}><label className="small" htmlFor="cp-start">วันเริ่มนับรายจ่ายจริง (เขียว)</label><input id="cp-start" type="date" className="input" style={{ maxWidth: 170 }} value={editStart || start} onChange={(e) => setEditStart(e.target.value)} /></div>
          {rows.map((r) => (
            <div key={r.id} className="row" style={{ gap: 6, alignItems: 'center', borderTop: '1px solid var(--line)', padding: '6px 0' }}>
              <span className="grow small">{r.name}</span>
              <label className="small" htmlFor={`cr-${r.id}`}>แดง</label>
              <input id={`cr-${r.id}`} className="input" style={{ maxWidth: 110 }} inputMode="numeric" value={String((edit[r.id] ?? r.red) / 100)} onChange={(e) => setEdit({ ...edit, [r.id]: baht(e.target.value) })} />
              <span className="small">บาท</span>
            </div>))}
          <div style={{ borderTop: '1px solid var(--line)', marginTop: 8, paddingTop: 6 }}>
            <p className="small"><b>เพิ่ม / แก้ชื่อ / ลบ หมวด</b> — ชุดเดียวกับหมวดรายจ่ายในหน้ารายจ่าย เห็นหมวดซ้ำให้ลบหรือแก้ชื่อได้ที่นี่ (รายการที่บันทึกไว้แล้วไม่ถูกแก้)</p>
            <CatalogManager bare noun="หมวดรายจ่าย" items={catItems} ops={catOps} />
          </div>
          {estMsg && <p className="small" role="status" style={{ color: '#1b7a3a', fontWeight: 700 }}>{estMsg}</p>}
          <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--ghost" onClick={() => { const { est, days } = hist; setEdit(Object.fromEntries(rows.map((r) => [r.id, est[r.id] ?? DEFAULT_RED]))); setEstMsg(days ? `ประเมินจากประวัติถึง ${hist.before} (${days} วัน · ถัวเฉลี่ย × 365 ปัดขึ้นเป็นพัน) — แก้ตัวเลขได้ แล้วกดบันทึก` : 'ยังไม่มีประวัติรายจ่ายให้ประเมิน') }}>📈 ประเมินจากประวัติรายจ่าย</button>
            <button type="button" className="btn btn--ghost" onClick={() => setEdit(Object.fromEntries(rows.map((r) => [r.id, DEFAULT_RED])))}>คืนค่าเริ่มต้น 30,000</button>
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
      <h3 style={{ margin: '14px 0 4px' }}>รายจ่ายจริงแต่ละหมวด <small className="muted">(ตรวจว่าตรงกับที่บันทึก)</small></h3>
      {rows.filter((r) => r.lines.length).map((r) => (
        <details key={r.id} style={{ marginBottom: 4 }}>
          <summary>{r.name} · {r.lines.length} รายการ · {m(r.actual)}</summary>
          <ul className="list small">{r.lines.map((l) => <li key={l.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{l.desc}{l.catLabel ? <span className="muted"> · {l.catLabel}</span> : null}</span><b className="num">{fmtBaht(l.amount)}</b></li>)}</ul>
        </details>))}
      <p className="muted small">หมวดและชื่อตรงกับ “หมวดรายจ่าย” ที่ใช้ตอนบันทึกรายจ่าย — อยากได้หมวดเพิ่ม ให้เพิ่มที่ตัวจัดการหมวดรายจ่าย (⚙️ ในฟอร์มรายจ่าย) แล้วหน้านี้จะเพิ่มแท่งให้เอง · ไม่แก้รายการที่บันทึกไว้แล้ว</p>
    </div>
  )
}
