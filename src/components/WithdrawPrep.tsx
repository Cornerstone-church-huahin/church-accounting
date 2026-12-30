import { useMemo, useState } from 'react'
import WeekBar from './WeekBar'
import { can, getMe } from '../lib/access'
import { useAdvMarks, useCashDeposits, useExpenses, useFuelPaid } from '../lib/data'
import { useBalances } from '../lib/useBalances'
import { useFundPending } from '../lib/useFundPending'
import { useRole } from '../lib/members'
import { fmtBaht, fmtDate, sheetSunday, sundaysOf, todayISO, weekRange } from '../lib/money'
import { maskPending } from '../lib/maskPay'
import { groupByPerson } from '../lib/groupPerson'
import { useWeekWithdraw, type WithdrawItem } from '../lib/useWeekWithdraw'
import Sheet from './Sheet'
import PersonField from './PersonField'
import StoredImage from './StoredImage'
import { compressImage } from '../lib/image'
import { cacheImage } from '../lib/imageCache'
import { getSync, putBinary } from '../lib/sync'

/** สีประจำคน (พื้นอ่อน + แถบซ้ายเข้ม) — ทุกคนที่มีชื่อได้สีของตัวเอง ไม่ซ้ำกัน (ซ้ำสีเมื่อมีเกิน 12 คนในสัปดาห์เดียว) */
const TONES = [['#e7f0ff', '#2f6fdd'], ['#fff0dc', '#e08a1e'], ['#e6f6ea', '#2e9d52'], ['#f5e8fb', '#9b4fc7'], ['#fde8e8', '#d64545'], ['#e3f5f7', '#1a98a8'], ['#fff9c4', '#c9a400'], ['#fce4ec', '#d81b60'], ['#e8eaf6', '#3949ab'], ['#efebe9', '#8d6e63'], ['#f1f8e9', '#7cb342'], ['#e0f2f1', '#00796b']]
const DONE_BG = '#e9f7ee'
/** กล่องสรุป “ต้องคืนผู้สำรองจ่าย” — ปิดไว้ก่อน (ผู้สำรองจ่ายไม่กระทบยอดต้องเบิก) */
const SHOW_ADV_TOTALS = false

/** "ต้องเบิก": ต้องเบิกเงินเท่าไรในสัปดาห์นี้ — แยกเงินหมุนเวียน / เงินกองทุน (เก็บไว้เตรียมนำฝาก) ชุดข้อมูลเดียวกับช่อง หมายเหตุ·ต้องเบิก ในใบเบิก-จ่าย
 *  รายการหมุนเวียนกด “✓ เบิกแล้ว” ได้ (ติ๊กถูกเขียว ย้ายออกจากยอดคงค้าง) และ “↩ ยกเลิก” ได้ถ้ากดผิด */
export default function WithdrawPrep({ year }: { year: number }) {
  const role = useRole()
  const canPay = can(role, 'voucherPay')
  const sundays = useMemo(() => sundaysOf(year), [year])
  const [sunday, setSunday] = useState(() => { const s = sheetSunday(todayISO()); return sundays.includes(s) ? s : (sundays.filter((d) => d <= todayISO()).pop() ?? sundays[0]) })
  const w = useWeekWithdraw(year, sunday)
  const exp = useExpenses(year)
  const fuelPaid = useFuelPaid()
  const marks = useAdvMarks()
  const detail = can(role, 'detail')
  const circ = detail ? w.circ : maskPending(w.circ)
  const done = detail ? w.paid : maskPending(w.paid)
  const rows = useMemo(() => groupByPerson([...circ, ...done].map((x) => ({ ...x, person: x.person }))), [circ, done])
  const [msg, setMsg] = useState('')
  const [adv, setAdv] = useState<{ person: string; who: string; sel: Record<string, boolean>; kept: { path: string; name: string }[]; picks: File[]; busy?: boolean } | null>(null) // บันทึกผู้สำรองจ่ายให้ก่อน (ติ๊กได้หลายรายการ)
  // ฝากแล้ว: หมุนเวียน = บันทึกประวัติรายสัปดาห์ · กองทุน = ใช้ชุดเดียวกับแท็บ “เตรียมนำฝาก” (ยอดเข้ากองทุนตั้งแต่ตอนบันทึกรับแล้ว ปุ่มนี้ไม่บวกลบซ้ำ)
  const bal = useBalances(year)
  const fp = useFundPending(bal.balances.funds)
  const cash = useCashDeposits()
  const canDep = can(role, 'statement')
  const cid = `${sunday}:own`
  const cdep = cash.items.find((x) => x.id === cid && !x.deleted)
  const circLeft = cdep ? Math.max(0, w.depositCirc - cdep.amount) : w.depositCirc
  const wkRows = fp.sum.rows.filter((r) => r.week === sunday && r.kind !== 'direct-unwithdrawn')
  const fundRec = wkRows.reduce((a, r) => a + r.recorded, 0)
  const fundLeft = wkRows.reduce((a, r) => a + r.pending, 0)
  const olderRows = fp.sum.waiting.filter((r) => r.week < sunday)
  const olderTotal = olderRows.reduce((a, r) => a + r.pending, 0)
  const depRec = (r: { key: string; week: string; fundId: string; recorded: number }) => ({ id: r.key, updated: 0, week: r.week, fundId: r.fundId, amount: r.recorded, on: todayISO() })
  const depDone = (ok: boolean, t: string) => setMsg(ok ? t : 'บันทึกไม่ได้ (ไม่มีสิทธิ์)')

  const setPaid = (it: WithdrawItem, paid: boolean) => {
    if (!it.id) return
    const today = todayISO()
    let ok = false
    if (it.fuel) ok = fuelPaid.put([{ id: it.id, paidDate: paid ? today : '', deleted: !paid, updated: 0 }])
    else {
      const e = exp.items.find((x) => x.id === it.id)
      if (!e) { setMsg('ไม่พบรายการนี้ในปีบัญชีที่เลือก'); return }
      ok = it.kind === 'manual'
        ? exp.put([{ ...e, reimbursed: paid ? today : undefined, updated: 0 }])
        : exp.put([paid ? { ...e, status: 'paid', paidDate: today, method: e.method ?? 'cash', updated: 0 } : { ...e, status: 'open', paidDate: undefined, updated: 0 }])
    }
    setMsg(ok ? (paid ? `✓ บันทึกว่าเบิกแล้ว: ${it.person ? `${it.person} — ` : ''}${it.desc}` : `↩ ยกเลิกแล้ว: ${it.desc} กลับเป็นรอเบิก`) : 'บันทึกไม่ได้ (ไม่มีสิทธิ์จ่ายเงิน)')
  }
  const markOf = (id?: string) => (id ? marks.items.find((m) => m.id === id && !m.deleted) : undefined)
  /** รายการที่ติ๊กสำรองจ่ายได้: รายการหมุนเวียนที่ยังไม่เบิก (ไม่รวมเงินให้ยืม) */
  const advList = circ.filter((x) => !!x.id && x.kind !== 'loan')
  /** เปิดแผ่นบันทึกผู้สำรองจ่าย ของรายการทั้งหมดที่ “ผู้รับเงิน” คนนี้ต้องเบิก */
  const openAdv = (person: string) => {
    const mine = advList.filter((x) => x.person === person)
    const marked = mine.find((x) => x.advBy)
    const sel: Record<string, boolean> = {}
    for (const x of mine) sel[x.id!] = marked ? x.advBy === marked.advBy : true
    setAdv({ person, who: marked?.advBy ?? getMe()?.name ?? '', sel, kept: markOf(marked?.id)?.files ?? [], picks: [] })
  }
  const personList = adv ? advList.filter((x) => x.person === adv.person) : []
  const saveAdv = async (clear = false) => {
    if (!adv) return
    const ids = personList.map((x) => x.id!).filter((id) => adv.sel[id] && (!clear || markOf(id)))
    if (!clear && ids.length === 0) { setMsg('ติ๊กรายการที่สำรองจ่ายอย่างน้อย 1 รายการ'); return }
    const files = [...adv.kept]
    if (!clear && adv.picks.length) {
      setAdv({ ...adv, busy: true })
      try {
        for (const f of adv.picks) {
          const { data, ext } = await compressImage(f, 1200, 0.8)
          const path = `attachments/advance/adv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.${ext}`
          const cfg = getSync(); if (cfg) await putBinary(cfg, path, data, 'หลักฐานสำรองจ่าย')
          await cacheImage(path, data); files.push({ path, name: f.name })
        }
      } catch (err) { setAdv({ ...adv, busy: false }); setMsg(err instanceof Error ? err.message : 'แนบรูปไม่สำเร็จ'); return }
    }
    const today = todayISO()
    // ติ๊ก = ผู้สำรองจ่ายคนนี้ · เดิมเป็นของคนนี้แต่เอาติ๊กออก (หรือกดยกเลิก) = ลบ
    const wasMine = personList.filter((x) => markOf(x.id)?.by === adv.who && !adv.sel[x.id!]).map((x) => x.id!)
    const ok = marks.put([
      ...ids.map((id) => (clear ? { id, by: '', on: today, deleted: true, updated: 0 } : { id, by: adv.who, on: markOf(id)?.on ?? today, ...(files.length ? { files } : {}), updated: 0 })),
      ...(clear ? [] : wasMine.map((id) => ({ id, by: '', on: today, deleted: true, updated: 0 }))),
    ])
    setMsg(ok ? (clear ? `ยกเลิกการบันทึกผู้สำรองจ่าย ${ids.length} รายการ` : `🙋 บันทึกแล้ว: ${adv.who} สำรองจ่าย ${ids.length} รายการ${files.length ? ` (แนบรูป ${files.length})` : ''} — ต้องคืนเงินเมื่อเบิก`) : 'บันทึกไม่ได้ (ไม่มีสิทธิ์)')
    if (ok) setAdv(null); else setAdv({ ...adv, busy: false })
  }
  /** ต้องคืนผู้สำรองจ่าย: รวมยอดที่ยังไม่เบิกแยกรายคน */
  const advTotals = useMemo(() => { const m = new Map<string, number>(); for (const x of circ) if (x.advBy) m.set(x.advBy, (m.get(x.advBy) ?? 0) + x.amount); return [...m.entries()] }, [circ])
  const copy = async () => {
    const lines = [`ฝาก/เบิกประจำสัปดาห์ ${weekRange(sunday)}`, `💚 ต้องฝาก ${fmtBaht(w.depositTotal)} บาท (หมุนเวียน ${fmtBaht(w.depositCirc)} + กองทุน ${fmtBaht(w.depositFund)})`, `📋 ต้องเบิก`, `■ เงินหมุนเวียน (ยังไม่เบิก) ${fmtBaht(w.totalC)} บาท`, ...rows.flatMap((r, i) => [`  ${r.item.done ? '✅' : '⏳'} ${r.item.person ? `${r.item.person} — ` : ''}${r.item.desc} ${fmtBaht(r.item.amount)}`, ...(r.multi && rows[i + 1]?.g !== r.g ? [`    = รวม ${r.item.person} ${fmtBaht(r.total)}`] : [])]), ...(w.fund.length ? [`▲ เงินกองทุน (เตรียมนำฝาก) ${fmtBaht(w.totalF)} บาท`, ...w.fund.map((x) => `  - ${x.name} ${fmtBaht(x.amount)}`)] : []), `รวมต้องเบิก (ยังไม่เบิก) ${fmtBaht(w.total)} บาท${w.totalPaid > 0 ? ` · เบิกแล้ว ${fmtBaht(w.totalPaid)} บาท` : ''}`]
    try { await navigator.clipboard.writeText(lines.join('\n')); setMsg('คัดลอกแล้ว — นำไปวางใน LINE ได้เลย') } catch { setMsg('คัดลอกไม่สำเร็จ') }
  }
  const nDone = done.length, nAll = circ.filter((x) => x.kind !== 'loan').length + nDone
  return (
    <div aria-label="ต้องเบิกประจำสัปดาห์">
      <WeekBar sunday={sunday} sundays={sundays} onChange={setSunday} />
      <div className="prep__hero" role="status" aria-label="ต้องฝาก" style={{ background: '#1f6b4a' }}>
        <span>💚 ต้องฝากสัปดาห์นี้ (เงินสดรายรับ)</span>
        <b className="num">{fmtBaht(circLeft + fundLeft)} <small>บาท</small></b>
        <div className="prep__split"><span className="prep__chip prep__chip--circ">■ หมุนเวียน {fmtBaht(circLeft)}</span><span className="prep__chip prep__chip--fund">▲ กองทุน {fmtBaht(fundLeft)}</span></div>
        <span className="small">เงินโอนเข้าบัญชีแล้ว ไม่ต้องฝาก · ยอดที่เห็น = ที่ยังไม่ได้กด “ฝากแล้ว”</span>
        <div style={{ display: 'grid', gap: 6, marginTop: 6, textAlign: 'left', fontSize: 14 }}>
          {w.depositCirc > 0 && (
            <div role="group" aria-label="สถานะฝาก เงินหมุนเวียน" style={{ background: '#fff', color: '#1a2b4c', borderRadius: 10, padding: '6px 10px' }}>
              <b>■ เงินหมุนเวียน</b> {cdep
                ? <>✅ ฝากแล้ว <span style={{ fontSize: 14, fontWeight: 600, color: '#6b7a90' }}>{fmtBaht(cdep.amount)}</span> บาท เมื่อ {fmtDate(cdep.on)}{canDep && <> <button type="button" className="mini" onClick={() => cash.remove(cid)}>↩ ยกเลิก</button></>}{circLeft > 0 && <> · ยังไม่ได้ฝากเพิ่ม {fmtBaht(circLeft)}</>}</>
                : <>⏳ รอฝาก <b>{fmtBaht(w.depositCirc)}</b> บาท{canDep && <> <button type="button" className="mini" aria-label="ฝากแล้ว เงินหมุนเวียน" onClick={() => depDone(cash.put([{ id: cid, updated: 0, week: sunday, amount: w.depositCirc, on: todayISO() }]), `✓ บันทึกว่าฝากเงินหมุนเวียน ${fmtBaht(w.depositCirc)} บาทแล้ว`)}>✓ ฝากแล้ว</button></>}</>}
            </div>)}
          {(wkRows.length > 0 || olderTotal > 0) && (
            <div role="group" aria-label="สถานะฝาก เงินกองทุน" style={{ background: '#fff8e6', color: '#5a4300', borderRadius: 10, padding: '6px 10px' }}>
              <b>▲ เงินกองทุน</b> {wkRows.length > 0 && (fundLeft === 0
                ? <>✅ ฝากแล้ว <span style={{ fontSize: 14, fontWeight: 600, color: '#6b7a90' }}>{fmtBaht(fundRec)}</span> บาท{wkRows[0].depositedOn ? ` เมื่อ ${fmtDate(wkRows[0].depositedOn)}` : ''}{canDep && <> <button type="button" className="mini" onClick={() => { wkRows.forEach((r) => fp.deposits.remove(r.key)) }}>↩ ยกเลิก</button></>}</>
                : <>⏳ เตรียมฝาก <b>{fmtBaht(fundLeft)}</b> บาท (ถือเงินสดไว้ · ยอดเข้ากองทุนแล้ว)</>)}
              {canDep && fundLeft > 0 && <> <button type="button" className="mini" aria-label="ฝากแล้ว เงินกองทุนสัปดาห์นี้" onClick={() => depDone(fp.deposits.put(wkRows.filter((r) => r.pending > 0).map(depRec)), `✓ บันทึกว่าฝากเงินกองทุนสัปดาห์นี้ ${fmtBaht(fundLeft)} บาทแล้ว`)}>✓ ฝากแล้ว สัปดาห์นี้</button></>}
              {canDep && olderTotal > 0 && <div style={{ marginTop: 4 }}>ยังมีกองทุนค้างฝากจากสัปดาห์ก่อน {fmtBaht(olderTotal)} บาท ({olderRows.length} รายการ) <button type="button" className="mini" aria-label="ฝากแล้ว ทุกสัปดาห์ที่ค้าง" onClick={() => { if (window.confirm(`ทำเครื่องหมายว่าฝากแล้วทุกสัปดาห์ที่ค้างถึงสัปดาห์นี้ รวม ${fmtBaht(olderTotal + fundLeft)} บาท?`)) depDone(fp.deposits.put([...olderRows, ...wkRows.filter((r) => r.pending > 0)].map(depRec)), `✓ บันทึกว่าฝากเงินกองทุนที่ค้างทั้งหมด ${fmtBaht(olderTotal + fundLeft)} บาทแล้ว`) }}>✓ ฝากแล้ว ทั้งหมดที่ค้าง</button></div>}
            </div>)}
        </div>
      </div>
      <div className="prep__hero" role="status" aria-label="รวมต้องเบิก">
        <span>📋 รอเบิกสัปดาห์นี้ (ยังไม่ได้เบิก)</span>
        <b className="num">{fmtBaht(w.total)} <small>บาท</small></b>
        <div className="prep__split"><span className="prep__chip prep__chip--circ">■ หมุนเวียน {fmtBaht(w.totalC)}</span><span className="prep__chip prep__chip--fund">▲ กองทุน {fmtBaht(w.totalF)}</span>{w.totalPaid > 0 && <span className="prep__chip" style={{ background: '#dff3e6', color: '#1b6b3a' }}>✅ เบิกแล้ว {fmtBaht(w.totalPaid)}</span>}</div>
        {nAll > 0 && <span className="small">เบิกแล้ว {nDone} จาก {nAll} รายการ</span>}
      </div>
      <section className="prep__zone prep__zone--circ" aria-label="ต้องเบิก เงินหมุนเวียน">
        <h3>■ เงินหมุนเวียน <span className="num">ยังไม่เบิก {fmtBaht(w.totalC)}</span></h3>
        {SHOW_ADV_TOTALS && advTotals.length > 0 && (
          <div role="status" aria-label="ต้องคืนผู้สำรองจ่าย" style={{ border: '2px solid #e08a1e', background: '#fff6e6', borderRadius: 10, padding: '6px 10px', margin: '4px 0 8px' }}>
            <b>🙋 ต้องคืนเงินผู้สำรองจ่าย (ยังไม่ได้เบิก)</b>
            {advTotals.map(([n, v]) => <div key={n} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{n}</span><b>{fmtBaht(v)} บาท</b></div>)}
          </div>
        )}
        <table className="sheetpaper prep__tbl" style={{ tableLayout: 'fixed', width: '100%' }}>
          <colgroup><col style={{ width: '6%' }} /><col style={{ width: '30%' }} /><col style={{ width: '26%' }} /><col style={{ width: '19%' }} /><col style={{ width: '19%' }} /></colgroup>
          <thead><tr><th>ที่</th><th>รายการ</th><th>สถานะ</th><th>จำนวนเงิน</th><th>รวมต่อคน</th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const it = r.item
              const [bg, bar] = r.g >= 0 ? TONES[r.g % TONES.length] : ['', '']
              const st: React.CSSProperties = it.done ? { background: DONE_BG } : r.g >= 0 ? { background: bg } : { background: '#fff' }
              const canMark = canPay && !!it.id && it.kind !== 'loan'
              return (
                <tr key={i} style={st} data-done={it.done ? '1' : undefined}>
                  <td style={{ textAlign: 'center', ...(r.g >= 0 ? { borderLeft: `5px solid ${bar}` } : {}) }}>{i + 1}</td>
                  <td onClick={canMark && it.person && !it.done ? () => openAdv(it.person) : undefined} style={canMark && it.person && !it.done ? { cursor: 'pointer' } : undefined} title={canMark && it.person && !it.done ? 'แตะเพื่อบันทึก/แก้ผู้สำรองจ่าย' : undefined}>{it.person && <b>{it.person} — </b>}{it.desc}{it.advBy && <><br /><small style={{ color: '#7a3b00', fontWeight: 700 }}>🙋 {it.advBy} สำรองจ่ายให้ก่อน</small></>}</td>
                  <td style={{ textAlign: 'center' }}>
                    {it.kind === 'loan' ? <span className="muted">ให้ยืม</span> : it.done
                      ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center', justifyContent: 'center', lineHeight: 1.2 }}><b style={{ color: '#1b6b3a', fontSize: 13 }}>✅ เบิกแล้ว</b>{it.paidDate && <small className="muted">{fmtDate(it.paidDate)}</small>}{canMark && <button type="button" className="mini" style={{ whiteSpace: 'nowrap', minHeight: 0, padding: '0 6px', fontSize: 11 }} aria-label={`ยกเลิกเบิกแล้ว ${it.desc}`} onClick={() => setPaid(it, false)}>↩ ยกเลิก</button>}</div>
                      : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'center', justifyContent: 'center', lineHeight: 1.2 }}>{canMark
                        ? <button type="button" className="btn btn--gold" style={{ padding: '2px 10px', fontSize: 13, minHeight: 0, lineHeight: 1.3, whiteSpace: 'nowrap' }} aria-label={`รอเบิก — แตะเมื่อเบิกแล้ว: ${it.desc}`} onClick={() => setPaid(it, true)}>⏳ รอเบิก</button>
                        : <b style={{ color: '#b25e00', fontSize: 13 }}>⏳ รอเบิก</b>}</div>}
                  </td>
                  <td className="num" style={it.done ? { color: '#1b6b3a' } : undefined}><b>{fmtBaht(it.amount)}</b>{it.done && <> ✓</>}</td>
                  {r.span > 0 && <td className="num" rowSpan={r.span} style={{ verticalAlign: 'middle', textAlign: 'center', ...(r.g >= 0 ? { background: bg, borderLeft: `3px solid ${bar}`, fontWeight: 800 } : {}) }}>{it.person ? <>{r.multi && <small style={{ display: 'block', fontWeight: 400 }}>{r.span} รายการ</small>}{fmtBaht(r.total)}</> : <span className="muted">—</span>}</td>}
                </tr>)
            })}
            {rows.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: 'center' }}>สัปดาห์นี้ไม่มีรายการเงินหมุนเวียนที่ต้องเบิก</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan={3}>⏳ ยังไม่เบิก</td><td className="num">{fmtBaht(w.totalC)}</td><td /></tr>
            {w.totalPaid > 0 && <tr><td colSpan={3} style={{ color: '#1b6b3a' }}>✅ เบิกแล้ว</td><td className="num" style={{ color: '#1b6b3a' }}>{fmtBaht(w.totalPaid)}</td><td /></tr>}
            {w.totalPaid > 0 && <tr><td colSpan={3}>รวมเงินหมุนเวียนทั้งสัปดาห์</td><td className="num">{fmtBaht(w.totalC + w.totalPaid)}</td><td /></tr>}
          </tfoot>
        </table>
        {!canPay && <p className="muted small" style={{ margin: '4px 0 0' }}>ผู้บันทึกบัญชี/แอดมินแตะ “รอเบิก” เพื่อบันทึก “เบิกแล้ว” ได้ · ท่านดูได้อย่างเดียว</p>}
      </section>
      <section className="prep__zone prep__zone--fund" aria-label="ต้องเบิก เงินกองทุน">
        <h3>▲ เงินกองทุน — เตรียมนำฝากเข้าบัญชีกองทุน <span className="num">รวม {fmtBaht(w.totalF)}</span></h3>
        <table className="sheetpaper prep__tbl"><thead><tr><th>ที่</th><th>กองทุน</th><th>จำนวนเงิน</th></tr></thead>
          <tbody>
            {w.fund.map((x, i) => <tr key={i}><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{x.name}</td><td className="num"><b>{fmtBaht(x.amount)}</b></td></tr>)}
            {w.fund.length === 0 && <tr><td colSpan={3} className="muted" style={{ textAlign: 'center' }}>สัปดาห์นี้ไม่มีเงินกองทุน</td></tr>}
          </tbody>
          <tfoot><tr><td colSpan={2}>รวมเงินกองทุน</td><td className="num">{fmtBaht(w.totalF)}</td></tr></tfoot>
        </table>
      </section>
      {adv && (
        <Sheet title={`🙋 สำรองจ่ายให้ ${adv.person}`} onClose={() => setAdv(null)}>
          <PersonField id="adv-who" label="ผู้สำรองจ่าย (คนที่ออกเงินให้ก่อน)" value={adv.who} onChange={(v) => setAdv({ ...adv, who: v })} />
          <div className="field">
            <b>ติ๊กรายการที่ {adv.who || 'ผู้สำรองจ่าย'} สำรองจ่ายให้ก่อน</b>
            <div className="row" style={{ gap: 6, margin: '4px 0' }}>
              <button type="button" className="mini" onClick={() => setAdv({ ...adv, sel: Object.fromEntries(personList.map((x) => [x.id!, true])) })}>เลือกทั้งหมด</button>
              <button type="button" className="mini" onClick={() => setAdv({ ...adv, sel: {} })}>ไม่เลือกเลย</button>
              <span className="small muted">เลือกแล้ว {personList.filter((x) => adv.sel[x.id!]).length}/{personList.length} · รวม {fmtBaht(personList.filter((x) => adv.sel[x.id!]).reduce((s, x) => s + x.amount, 0))} บาท</span>
            </div>
            <ul className="list" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {personList.map((x) => { const m = markOf(x.id); return (
                <li key={x.id} className="item"><label className="row" style={{ gap: 8, alignItems: 'center', width: '100%' }}>
                  <input type="checkbox" style={{ width: 22, height: 22 }} checked={!!adv.sel[x.id!]} onChange={(e) => setAdv({ ...adv, sel: { ...adv.sel, [x.id!]: e.target.checked } })} />
                  <span className="grow">{x.desc}{(x.was || (!x.adv && x.person)) ? <small className="muted"> · {x.adv ? x.was : x.person}</small> : null}{m && m.by !== adv.who && <><br /><small style={{ color: '#b45309' }}>ตอนนี้บันทึกว่า {m.by} สำรองจ่าย</small></>}</span>
                  <b>{fmtBaht(x.amount)}</b>
                </label></li>) })}
            </ul>
          </div>
          <div className="field"><label htmlFor="adv-file">รูปหลักฐานที่สำรองจ่าย (สลิป/ใบเสร็จ · เลือกได้หลายรูป · ใช้กับทุกรายการที่ติ๊ก)</label>
            <input id="adv-file" className="input" type="file" accept="image/*" multiple disabled={adv.busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; setAdv({ ...adv, picks: [...adv.picks, ...fs] }) }} />
            {adv.picks.length > 0 && <p className="small">เลือกรูปใหม่ {adv.picks.length} รูป (แนบเมื่อกดบันทึก) <button type="button" className="mini" onClick={() => setAdv({ ...adv, picks: [] })}>ล้าง</button></p>}
            {adv.kept.map((f) => <div key={f.path} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6, marginTop: 6 }}><StoredImage path={f.path} alt="หลักฐานสำรองจ่าย" /><button type="button" className="mini" onClick={() => setAdv({ ...adv, kept: adv.kept.filter((k) => k.path !== f.path) })}>เอารูปนี้ออก</button></div>)}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn btn--gold" disabled={!adv.who || adv.busy} onClick={() => void saveAdv(false)}>{adv.busy ? 'กำลังบันทึก…' : '💾 บันทึก'}</button>
            <button type="button" className="btn" disabled={adv.busy || !personList.some((x) => adv.sel[x.id!] && markOf(x.id))} onClick={() => void saveAdv(true)}>ยกเลิกการสำรองจ่ายของรายการที่ติ๊ก</button>
          </div>
        </Sheet>
      )}
      <button type="button" className="btn btn--gold" onClick={() => void copy()}>📋 คัดลอกยอดไปวางใน LINE</button>
      {msg && <p className="note" role="status">{msg}</p>}
      <p className="muted small">ตัวเลขชุดเดียวกับช่อง “หมายเหตุ · ต้องเบิก” ท้ายใบเบิก-จ่ายเงินสด · แตะชื่อรายการ = บันทึก/แก้ผู้สำรองจ่าย · แตะ “⏳ รอเบิก” เมื่อเบิกเงินให้คนนั้นแล้ว (จะเปลี่ยนเป็น “✅ เบิกแล้ว”) (กดผิดกด “↩ ยกเลิก” ได้) · เงินกองทุนเก็บไว้เป็นเงินสด รอจนได้จำนวนเหมาะสมจึงนำเข้าบัญชี (ไปที่ 🧺 เตรียมนำฝาก)</p>
    </div>
  )
}
