import { useMemo, useState } from 'react'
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
import { DEFAULT_PLAN, DEFAULT_PLAN_CFG, planRows } from '../lib/categoryPlan'
import type { PlanCfg } from '../lib/types'

const m = (x: number) => fmtBaht(x, { dec: false })
const baht = (s: string) => Math.max(0, parseInt(s.replace(/\D/g, ''), 10) || 0) * 100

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
  const avgOf = (c?: PlanCfg) => { const tot = incOf(c).reduce((a, id) => a + (sources.find((x) => x.id === id)?.amount ?? 0), 0); return daysDone ? Math.round((tot / daysDone) * daysYear) : 0 }
  const linked = (c?: PlanCfg) => incOf(c).some((id) => sources.some((x) => x.id === id))
  const max = Math.max(1, ...rows.map((r) => Math.max(r.plan ?? 0, r.actual, avgOf(cfg.find((c) => c.id === r.id)))))
  const upd = (i: number, patch: Partial<PlanCfg>) => setEdit((e) => (e ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const done = () => {
    const clean = (edit ?? []).map((c) => ({ ...c, name: c.name.trim(), keys: c.keys.map((k) => k.trim()).filter(Boolean) })).filter((c) => c.name)
    save({ catPlan: clean.map((c) => ({ ...c, keys: c.keys.length ? c.keys : [c.name] })) })
    setEdit(null)
  }
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack} aria-label="กลับหน้างานเหรัญญิก">‹ กลับ</button>}
      <div className="row row--between" style={{ alignItems: 'center' }}>
        <h2 className="dash__h" style={{ margin: 0 }}>🗂️ แยกประเภท · ปี {be(year)}</h2>
        {isAdmin && !edit && <button type="button" className="mini" onClick={() => setEdit(cfg.map((c) => ({ ...c, keys: [...c.keys], inc: incOf(c) })))}>⚙️ ตั้งค่า</button>}
      </div>
      <p className="muted small" role="note">ทดสอบการแสดงผลเท่านั้น — ไม่บวก/ลบกับเงินจริงใด ๆ · <b style={{ color: '#1b8a4b' }}>■ เขียว</b> = รายรับเฉลี่ยทั้งปี (ดึงจากบัญชีจริง) · <b style={{ color: '#2563c9' }}>■ น้ำเงิน</b> = งบสมมติ · <b style={{ color: '#c0392b' }}>■ แดง</b> = จ่ายจริง (ดึงจากข้อมูลในแอป อัปเดตเรื่อย ๆ)</p>
      {edit ? (
        <section className="card" aria-label="ตั้งค่าหมวดและงบ">
          <p className="small"><b>ตั้งค่าหมวดและงบ</b> (เฉพาะแอดมิน) — ชื่อหมวด · งบ (บาท) · คำที่ใช้จัดรายจ่ายเข้าหมวด (คั่นด้วยเครื่องหมายจุลภาค “,”)</p>
          {edit.map((c, i) => (
            <div key={c.id} style={{ borderTop: '1px solid var(--line)', padding: '8px 0', display: 'grid', gap: 6 }}>
              <input className="input" aria-label="ชื่อหมวด" value={c.name} onChange={(e) => upd(i, { name: e.target.value })} />
              <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                <label className="small" htmlFor={`cp-${c.id}`}>งบ</label>
                <input id={`cp-${c.id}`} className="input" style={{ maxWidth: 140 }} inputMode="numeric" value={String(c.plan / 100)} onChange={(e) => upd(i, { plan: baht(e.target.value) })} />
                <span className="small">บาท</span>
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
      <div role="img" aria-label="กราฟแท่งแยกประเภท งบสมมติ (น้ำเงิน) เทียบจ่ายจริง (แดง)" style={{ display: 'grid', gap: 10, margin: '10px 0' }}>
        {rows.map((r) => {
          const c = cfg.find((x) => x.id === r.id), avg = avgOf(c), hasInc = linked(c)
          const bar = (v: number, fg: string, bg: string) => <div style={{ height: 11, background: bg, borderRadius: 3, marginTop: 2 }}><div style={{ width: `${(v / max) * 100}%`, height: '100%', background: fg, borderRadius: 3 }} /></div>
          return (
            <div key={r.id}>
              <div className="small" style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}><b>{r.name}</b><span className="muted">{hasInc ? <span style={{ color: '#1b8a4b' }}>รับ {m(avg)} · </span> : null}{r.plan !== null ? <span style={{ color: '#2563c9' }}>งบ {m(r.plan)} · </span> : null}<span style={{ color: '#c0392b' }}>จ่าย {m(r.actual)}</span></span></div>
              {hasInc && bar(avg, '#1b8a4b', '#e6f4ea')}
              {r.plan !== null && bar(r.plan, '#2563c9', '#e8f0fb')}
              {bar(r.actual, '#d64545', '#fdecea')}
              {r.plan !== null && !hasInc && <span className="muted small" style={{ fontSize: 11 }}>ยังไม่ผูกรายรับ{isAdmin ? ' (ตั้งค่า)' : ''}</span>}
            </div>)
        })}
      </div>
      <p className="small"><b>รวม</b> งบสมมติ {m(totPlan)} · รายจ่ายจริง {m(totAct)} บาท</p>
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
