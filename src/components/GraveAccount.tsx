import { useMemo, useState } from 'react'
import MoneyInput from './MoneyInput'
import GraveFiles from './GraveFiles'
import Sheet from './Sheet'
import { useRole } from '../lib/members'
import { useGravePays, useGravePeople } from '../lib/data'
import { fmtBaht, newId, todayISO } from '../lib/money'
import { installments, ledger, makeYm, monthTotals, parseGraveSheets, payDate, summarize, TH_MONTHS, ymLabel } from '../lib/grave'
import type { GraveFile, GravePay, GravePerson } from '../lib/types'

/** ไฟล์แนบของการชำระ (รวมใบเสร็จรุ่นเก่า 1 ไฟล์) */
const payFiles = (p: GravePay): GraveFile[] => p.files ?? (p.receipt ? [{ path: p.receipt, name: 'ใบเสร็จ', type: 'image/jpeg', size: 0 }] : [])
const b = (satang: number) => fmtBaht(satang, { dec: satang % 100 !== 0 })
const curBe = () => Number(todayISO().slice(0, 4)) + 543
type Sort = 'no' | 'left' | 'name'

/** อ่านไฟล์ Excel บัญชีสุสานเดิม (ทุกชีตที่ชื่อเป็นปี พ.ศ.) */
async function readGraveFile(file: File) {
  const { default: readXlsxFile, readSheetNames } = await import('read-excel-file')
  const names = (await readSheetNames(file)).filter((n) => /^\d{4}$/.test(n))
  const sheets = []
  for (const name of names) sheets.push({ name, rows: (await readXlsxFile(file, { sheet: name })) as unknown[][] })
  return parseGraveSheets(sheets)
}

/**
 * บัญชีค่าสุสาน (งานสุสาน): ผู้ซื้อแต่ละคน ชำระกี่ครั้ง เดือนไหน เท่าไหร่ รวมแล้วเท่าไหร่ ยังขาดเท่าไหร่
 * เพิ่ม/แก้/ลบได้ · ข้อมูลจริงเก็บในที่เก็บข้อมูลส่วนตัวผ่านการซิงก์ ไม่อยู่ในโค้ด
 */
export default function GraveAccount({ canEdit }: { canEdit: boolean }) {
  const people = useGravePeople(), paysStore = useGravePays()
  const live = useMemo(() => people.items.filter((x) => !x.deleted), [people.items])
  const allRecs = useMemo(() => paysStore.items.filter((x) => !x.deleted), [paysStore.items])
  const pays = useMemo(() => allRecs.filter((x) => x.kind !== 'event'), [allRecs])
  const eventsOf = useMemo(() => { const m = new Map<string, GravePay[]>(); for (const e of allRecs) if (e.kind === 'event') m.set(e.personId, [...(m.get(e.personId) ?? []), e]); return m }, [allRecs])
  const projStart = useMemo(() => pays.reduce((m, x) => (!m || x.ym < m ? x.ym : m), ''), [pays])
  const byPerson = useMemo(() => { const m = new Map<string, GravePay[]>(); for (const p of pays) m.set(p.personId, [...(m.get(p.personId) ?? []), p]); return m }, [pays])
  const sums = useMemo(() => new Map(live.map((p) => [p.id, summarize(p, byPerson.get(p.id) ?? [])])), [live, byPerson])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('no')
  const [open, setOpen] = useState<string | null>(null)
  const [pform, setPform] = useState<{ person: string; pay: GravePay | null; ym?: string; kind?: 'event' } | null>(null)
  const [viewFiles, setViewFiles] = useState<{ title: string; files: GraveFile[] } | null>(null)
  const [eform, setEform] = useState<GravePerson | 'new' | null>(null)
  const [msg, setMsg] = useState('')
  const [cfg, setCfg] = useState(false)
  const admin = useRole() === 'admin'
  const rows = useMemo(() => {
    const f = live.filter((p) => !q.trim() || p.name.includes(q.trim()))
    return [...f].sort((a, c) => sort === 'left' ? (sums.get(c.id)!.left - sums.get(a.id)!.left) || a.name.localeCompare(c.name) : sort === 'name' ? a.name.localeCompare(c.name) : (a.no ?? 9999) - (c.no ?? 9999) || a.name.localeCompare(c.name))
  }, [live, q, sort, sums])
  const tot = useMemo(() => { let paid = 0, left = 0, done = 0, priced = 0; for (const p of live) { const s = sums.get(p.id)!; paid += s.paid; left += s.left; if (p.price) { priced++; if (s.done) done++ } } return { paid, left, done, priced } }, [live, sums])
  const months = useMemo(() => monthTotals(pays), [pays])

  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = await readGraveFile(f)
      const newP = r.people.filter((p) => !people.items.some((x) => x.id === p.id)), newY = r.pays.filter((p) => !paysStore.items.some((x) => x.id === p.id))
      if (!newP.length && !newY.length) return setMsg('ไฟล์นี้นำเข้าไว้ครบแล้ว ไม่มีรายการใหม่')
      if (!confirm(`นำเข้า ผู้ซื้อ ${newP.length} คน · การชำระ ${newY.length} รายการ?\n(รายการที่มีอยู่แล้วจะไม่ถูกทับ · ราคาตั้งต้นเป็นค่าที่ระบบเดาจากยอดชำระ ตรวจและแก้ไขได้)`)) return
      people.put(newP); paysStore.put(newY)
      setMsg(`✓ นำเข้าแล้ว ผู้ซื้อ ${newP.length} คน · การชำระ ${newY.length} รายการ — ตรวจ “ราคา” ของแต่ละคนอีกครั้ง`)
    } catch { setMsg('อ่านไฟล์ไม่ได้ — ใช้ไฟล์ .xlsx ที่มีชีตชื่อปี พ.ศ. (เช่น 2567)') }
  }
  const delPerson = (p: GravePerson) => { if (!confirm(`ลบ “${p.name}” และรายการชำระทั้งหมดของคนนี้?`)) return; for (const y of allRecs.filter((x) => x.personId === p.id)) paysStore.remove(y.id); people.remove(p.id); setOpen(null) }

  const sel = open ? live.find((x) => x.id === open) : undefined
  return (
    <section aria-label="บัญชีค่าสุสาน">
      <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.3fr 1.2fr', gap: 4, margin: '0.2rem 0' }}>
        <div className="card" style={{ margin: 0, padding: '4px 6px', textAlign: 'center', lineHeight: 1.2 }}><small className="muted">ผู้ซื้อ</small><br /><b style={{ fontSize: 18 }}>{live.length}</b><small className="muted"> คน · ครบ {tot.done}/{tot.priced}</small></div>
        <div className="card" style={{ margin: 0, padding: '4px 6px', textAlign: 'center', lineHeight: 1.2 }}><small className="muted">รับแล้ว ({pays.length} ครั้ง)</small><br /><b style={{ fontSize: 17, color: '#0b6b2e' }}>{b(tot.paid)}</b></div>
        <div className="card" style={{ margin: 0, padding: '4px 6px', textAlign: 'center', lineHeight: 1.2 }}><small className="muted">ยังขาดรวม</small><br /><b style={{ fontSize: 17, color: tot.left ? '#a4262c' : '#0b6b2e' }}>{b(tot.left)}</b></div>
      </div>
      <div className="row" style={{ gap: 6, alignItems: 'center', margin: '0.25rem 0' }}>
        <input className="input grow" aria-label="ค้นชื่อ" placeholder="🔎 ค้นหาชื่อ" style={{ border: '2px solid #14264a', fontSize: 17, minWidth: 0 }} value={q} onChange={(e) => setQ(e.target.value)} />
        {canEdit && <button type="button" className="mini" style={{ fontSize: 18 }} aria-label="เพิ่มผู้ซื้อ" title="เพิ่มผู้ซื้อ" onClick={() => setEform('new')}>＋</button>}
        {admin && <button type="button" className="mini" style={{ fontSize: 18 }} aria-label="ตั้งค่า" title="ตั้งค่า" onClick={() => setCfg(true)}>⚙️</button>}
      </div>
      <div className="row" style={{ gap: 4, margin: '0 0 0.3rem' }}>
        {([['no', 'ตามลำดับ'], ['left', 'ขาดมากสุด'], ['name', 'ก-ฮ']] as [Sort, string][]).map(([k, l]) => <button key={k} type="button" className="mini" style={sort === k ? { background: '#14264a', color: '#fff' } : undefined} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}
      </div>
      {cfg && admin && (
        <Sheet title="⚙️ ตั้งค่าบัญชีค่าสุสาน" onClose={() => setCfg(false)}>
          <p className="muted small" style={{ margin: 0 }}>นำเข้าข้อมูลเดิมจากไฟล์ Excel (ชีตชื่อปี พ.ศ.) · รายการที่มีอยู่แล้วจะไม่ถูกทับ</p>
          <label className="btn btn--gold btn--block" style={{ cursor: 'pointer', textAlign: 'center' }}>📥 นำเข้าจากไฟล์ Excel เดิม<input type="file" accept=".xlsx" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; setCfg(false) }} /></label>
        </Sheet>)}
      {msg && <p className="small" role="status" style={{ margin: '0.2rem 0' }}>{msg}</p>}
      {live.length === 0 && <p className="empty">ยังไม่มีข้อมูล{canEdit ? ' — กด ＋ เพิ่มผู้ซื้อ หรือ ⚙️ ตั้งค่า เพื่อนำเข้าจากไฟล์ Excel (แอดมิน)' : ''}</p>}
      {rows.map((p) => {
        const s = sums.get(p.id)!
        return (
          <button key={p.id} type="button" className="card" style={{ display: 'block', width: '100%', textAlign: 'left', margin: '0 0 6px', border: `2px solid ${!p.price ? '#d6dbe8' : s.done ? '#1e8e3e' : '#c4332a'}`, background: !p.price ? undefined : s.done ? '#f1faf4' : '#fff5f4' }} onClick={() => setOpen(p.id)}>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              <b style={{ flex: 1, minWidth: 0 }}>{p.no ? `${p.no}. ` : ''}{p.name}</b>
              {p.price ? <span style={{ background: '#14264a', color: '#fff', borderRadius: 999, padding: '2px 10px', fontWeight: 800, whiteSpace: 'nowrap' }}>ตกลง {b(p.price)}</span> : <small className="muted">ยังไม่กำหนดยอดที่ตกลง</small>}
            </div>
            <div className="row row--between" style={{ marginTop: 4, alignItems: 'baseline' }}>
              <span className="small">ชำระแล้ว <b style={{ color: '#0b6b2e' }}>{b(s.paid)}</b> บาท · {s.count} ครั้ง</span>
              {p.price ? (s.done ? <b style={{ color: '#0b6b2e' }}>✓ ครบแล้ว{s.over ? ` (เกิน ${b(s.over)})` : ''}</b> : <b style={{ color: '#a4262c', fontSize: 17 }}>ยังขาด {b(s.left)} บาท</b>) : null}
            </div>
            {s.last && <small className="muted">ชำระล่าสุด {ymLabel(s.last)}</small>}
            {p.note && <div className="small" style={{ color: '#555' }}>📝 {p.note}</div>}
            {(p.files?.length ?? 0) > 0 && <small className="muted"> 📎 {p.files!.length} ไฟล์</small>}
            {p.price ? <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: '#e5e8ef', marginTop: 4 }}><div style={{ height: 6, borderRadius: 3, width: `${Math.min(100, Math.round((s.paid / p.price) * 100))}%`, background: s.done ? '#1e8e3e' : '#c4332a' }} /></div> : null}
          </button>)
      })}
      {months.size > 0 && (
        <details style={{ marginTop: 8 }}><summary className="small"><b>📅 ยอดรับรายเดือน (ทุกคนรวมกัน)</b></summary>
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: '100%' }}>
            <thead><tr><th style={{ border: '1px solid #c3cbdb', padding: 3 }}>ปี</th>{TH_MONTHS.map((m) => <th key={m} style={{ border: '1px solid #c3cbdb', padding: 3 }}>{m.slice(0, 3)}</th>)}<th style={{ border: '1px solid #c3cbdb', padding: 3 }}>รวม</th></tr></thead>
            <tbody>{[...months].map(([y, a]) => <tr key={y}><td style={{ border: '1px solid #c3cbdb', padding: 3, fontWeight: 700 }}>{y + 543}</td>{a.map((v, i) => <td key={i} style={{ border: '1px solid #c3cbdb', padding: 3, textAlign: 'right', color: v ? '#0b6b2e' : '#b5bccb' }}>{v ? b(v) : '–'}</td>)}<td style={{ border: '1px solid #c3cbdb', padding: 3, textAlign: 'right', fontWeight: 800 }}>{b(a.reduce((n, v) => n + v, 0))}</td></tr>)}</tbody>
          </table></div></details>)}

      {sel && !pform && !eform && (() => {
        const s = sums.get(sel.id)!, mine = installments(sel.price, byPerson.get(sel.id) ?? [])
        const first = mine[0]?.pay, lastP = mine[mine.length - 1]?.pay
        const Row = ({ k, v, color }: { k: string; v: React.ReactNode; color?: string }) => <div className="row row--between" style={{ padding: '2px 0' }}><span className="muted">{k}</span><b style={{ color }}>{v}</b></div>
        const behind = sel.each && s.left ? Math.ceil(s.left / sel.each) : 0
        return (
          <Sheet title={`${sel.no ? `${sel.no}. ` : ''}${sel.name}`} onClose={() => setOpen(null)}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">ยอดที่ตกลง</small><br /><b style={{ fontSize: 19 }}>{sel.price ? b(sel.price) : '—'}</b></div>
              <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">ชำระแล้ว</small><br /><b style={{ fontSize: 19, color: '#0b6b2e' }}>{b(s.paid)}</b></div>
              <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">ยังขาด</small><br /><b style={{ fontSize: 19, color: s.done ? '#0b6b2e' : '#a4262c' }}>{sel.price ? (s.done ? '✓ ครบ' : b(s.left)) : '—'}</b></div>
            </div>
            <div className="card" style={{ margin: 0 }}>
              <b className="small">📋 ข้อตกลงการชำระ</b>
              <Row k="ยอดที่ตกลง" v={sel.price ? `${b(sel.price)} บาท` : 'ยังไม่กำหนด'} />
              <Row k="จำนวนงวด" v={sel.terms ? `${sel.terms} งวด` : '—'} />
              <Row k="งวดละ" v={sel.each ? `${b(sel.each)} บาท` : '—'} />
              <Row k="เริ่ม" v={sel.start ? ymLabel(sel.start) : '—'} />
              <Row k="สิ้นสุด" v={sel.end ? ymLabel(sel.end) : '—'} />
              {sel.tel && <Row k="โทร" v={sel.tel} />}
              {sel.note && <small className="muted">📝 {sel.note}</small>}
            </div>
            <div className="card" style={{ margin: 0 }}>
              <b className="small">💰 สรุปการชำระ</b>
              <Row k="ชำระครั้งแรก" v={first ? payDate(first) : '—'} />
              <Row k="ชำระครั้งล่าสุด" v={lastP ? payDate(lastP) : '—'} />
              <Row k="จำนวนครั้งที่ชำระ" v={`${s.count}${sel.terms ? ` / ${sel.terms}` : ''} ครั้ง`} />
              <Row k="รวมชำระแล้ว" v={`${b(s.paid)} บาท`} color="#0b6b2e" />
              {sel.price ? <Row k={s.done ? 'สถานะ' : 'ยังขาด'} v={s.done ? `✓ ครบแล้ว${s.over ? ` (เกิน ${b(s.over)})` : ''}` : `${b(s.left)} บาท${behind ? ` (≈ ${behind} งวด)` : ''}`} color={s.done ? '#0b6b2e' : '#a4262c'} /> : null}
            </div>
            <GraveFiles files={sel.files ?? []} canEdit={canEdit} label="หลักฐาน (สัญญาผ่อน · สัญญาโอน · เอกสารอื่น)" onChange={(files) => people.put([{ ...sel, files, updated: 0 }])} />
            <b className="small">ประวัติการชำระรายเดือน ตั้งแต่เริ่มโครงการ — ใหม่สุดอยู่บน</b>
            <p className="muted small" style={{ margin: 0 }}>{canEdit ? 'แตะที่เดือนเพื่อแก้ไข/เพิ่มการชำระ ใส่วันที่จริง หมายเหตุ แนบใบเสร็จ หรือบันทึกเปลี่ยนสิทธิ์' : 'ดูอย่างเดียว'}</p>
            {(() => {
              const evs = eventsOf.get(sel.id) ?? []
              const rowsL = [...ledger(sel.price, byPerson.get(sel.id) ?? [], todayISO(), { from: projStart || undefined, always: true, span: evs.map((e) => e.ym) })].reverse()
              if (!rowsL.length) return <p className="muted small" style={{ margin: 0 }}>ยังไม่มีการชำระ</p>
              const seen = new Set<string>()
              return (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                    <thead><tr style={{ background: '#eef1f6' }}>{['เดือน', 'ชำระ', 'สะสม', sel.price ? 'คงเหลือ' : '', ''].map((h, i) => <th key={i} style={{ padding: '3px 4px', textAlign: i === 0 ? 'left' : 'right', fontWeight: 700 }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {rowsL.map((r, i, all) => {
                        const y = r.ym.slice(0, 4), newYear = i === 0 || all[i - 1].ym.slice(0, 4) !== y
                        const n = r.pay ? mine.find((m) => m.pay.id === r.pay!.id)?.n : undefined
                        const showEv = !seen.has(r.ym); seen.add(r.ym)
                        const go = () => { if (canEdit) setPform(r.pay ? { person: sel.id, pay: r.pay } : { person: sel.id, pay: null, ym: r.ym }) }
                        return [
                          newYear && <tr key={`y${y}${i}`}><td colSpan={5} style={{ background: '#dfe6f3', padding: '2px 6px', fontWeight: 800, fontSize: 13 }}>ปี {Number(y) + 543} · รวมปีนี้ {b(mine.filter((x) => x.pay.ym.startsWith(y)).reduce((t, x) => t + x.pay.amount, 0))} บาท</td></tr>,
                          <tr key={r.pay?.id ?? `g${r.ym}`} onClick={go} style={{ borderBottom: '1px solid #e5e8ef', background: r.pay ? undefined : '#fafafa', color: r.pay ? undefined : '#9aa5bd', cursor: canEdit ? 'pointer' : undefined }}>
                            <td style={{ padding: '4px' }}>{r.pay ? <small style={{ background: '#14264a', color: '#fff', borderRadius: 999, padding: '0 6px', marginRight: 4 }}>ครั้งที่ {n}</small> : null}{r.pay?.day ? `${r.pay.day} ` : ''}{TH_MONTHS[Number(r.ym.slice(5)) - 1]}{r.pay?.note ? <><br /><small style={{ color: '#555' }}>📝 {r.pay.note}</small></> : null}{r.pay ? payFiles(r.pay).filter((f) => f.note).map((f) => <div key={f.path}><small style={{ color: '#555' }}>🧾 {f.note}</small></div>) : null}{!r.pay ? <><br /><small>ไม่ได้ชำระ</small></> : null}
</td>
                            <td style={{ padding: '4px', textAlign: 'right', fontWeight: 800, color: r.pay ? '#0b6b2e' : undefined }}>{r.pay ? b(r.pay.amount) : '–'}</td>
                            <td style={{ padding: '4px', textAlign: 'right' }}>{b(r.cum)}</td>
                            {sel.price ? <td style={{ padding: '4px', textAlign: 'right', color: r.pay ? (r.left ? '#a4262c' : '#0b6b2e') : undefined }}>{r.left ? b(r.left) : '✓'}</td> : <td />}
                            <td style={{ padding: '2px', whiteSpace: 'nowrap', textAlign: 'right' }}>{r.pay && payFiles(r.pay).length > 0 && <button type="button" className="mini" aria-label="ดูไฟล์แนบ" onClick={(ev) => { ev.stopPropagation(); setViewFiles({ title: `${ymLabel(r.ym)} · ${b(r.pay!.amount)} บาท`, files: payFiles(r.pay!) }) }}>🧾{payFiles(r.pay).length}</button>}{canEdit && r.pay && <> <button type="button" className="mini" aria-label={`แก้ครั้งที่ ${n}`} onClick={(ev) => { ev.stopPropagation(); setPform({ person: sel.id, pay: r.pay! }) }}>✎</button> <button type="button" className="mini" aria-label={`ลบครั้งที่ ${n}`} onClick={(ev) => { ev.stopPropagation(); if (confirm(`ลบครั้งที่ ${n} (${ymLabel(r.ym)} ${b(r.pay!.amount)} บาท) ?`)) paysStore.remove(r.pay!.id) }}>🗑</button></>}</td>
                          </tr>,
                          ...(showEv ? evs.filter((e) => e.ym === r.ym).map((e) => (
                            <tr key={`e${e.id}`} onClick={() => { if (canEdit) setPform({ person: sel.id, pay: e, kind: 'event' }) }} style={{ background: '#fff4e0', borderBottom: '1px solid #f0d9ae', cursor: canEdit ? 'pointer' : undefined }}>
                              <td colSpan={5} style={{ padding: '6px 8px' }}>
                                <b style={{ color: '#8a3b00' }}>🔁 เหตุการณ์/เปลี่ยนสิทธิ์ · {e.day ? `${e.day} ` : ''}{TH_MONTHS[Number(e.ym.slice(5)) - 1]} {Number(e.ym.slice(0, 4)) + 543}</b>
                                <div style={{ whiteSpace: 'pre-wrap', marginTop: 2 }}>📝 {e.note || '—'}</div>
                                {payFiles(e).map((f) => <div key={f.path} className="small" style={{ color: '#555' }}>🧾 {f.name}{f.note ? ` — ${f.note}` : ''}</div>)}
                                <span style={{ whiteSpace: 'nowrap' }}>{payFiles(e).length > 0 && <button type="button" className="mini" onClick={(ev) => { ev.stopPropagation(); setViewFiles({ title: `เหตุการณ์ ${ymLabel(e.ym)}`, files: payFiles(e) }) }}>🧾 ดูไฟล์แนบ {payFiles(e).length}</button>}{canEdit && <> <button type="button" className="mini" onClick={(ev) => { ev.stopPropagation(); setPform({ person: sel.id, pay: e, kind: 'event' }) }}>✎ แก้/หมายเหตุ</button></>}</span>
                              </td>
                            </tr>)) : []),
                        ]
                      })}
                    </tbody>
                  </table>
                </div>)
            })()}
            {mine.length > 0 && <div className="row row--between" style={{ background: '#eef1f6', borderRadius: 8, padding: '6px 10px' }}><b>รวมทั้งหมด {mine.length} ครั้ง</b><b style={{ color: '#0b6b2e' }}>{b(s.paid)} บาท</b></div>}
            {canEdit && <>
              <button type="button" className="btn btn--gold btn--block" onClick={() => setPform({ person: sel.id, pay: null })}>＋ บันทึกการชำระครั้งที่ {mine.length + 1}</button>
              <button type="button" className="btn btn--block" onClick={() => setPform({ person: sel.id, pay: null, kind: 'event' })}>🔁 บันทึกเปลี่ยนสิทธิ์ / เหตุการณ์</button>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn grow" onClick={() => setEform(sel)}>✎ แก้ข้อตกลง/ข้อมูลผู้ซื้อ</button>
                <button type="button" className="btn grow" onClick={() => delPerson(sel)}>🗑 ลบผู้ซื้อ</button>
              </div></>}
          </Sheet>)
      })()}
      {pform && <PayForm pay={pform.pay} ymInit={pform.ym} event={pform.kind === 'event' || pform.pay?.kind === 'event'} onClose={() => setPform(null)}
        onDelete={pform.pay ? () => { if (confirm('ลบรายการนี้?')) { paysStore.remove(pform.pay!.id); setPform(null) } } : undefined}
        onSave={(v) => { paysStore.put([{ ...(pform.pay ?? {}), id: pform.pay?.id ?? newId('gy'), personId: pform.person, ym: v.ym, day: v.day, amount: v.amount, note: v.note || undefined, kind: v.event ? 'event' : undefined, files: v.files.length ? v.files : undefined, receipt: undefined, updated: 0 }]); setPform(null) }} />}
      {viewFiles && <Sheet title={`ไฟล์แนบ · ${viewFiles.title}`} onClose={() => setViewFiles(null)}><GraveFiles files={viewFiles.files} onChange={() => {}} canEdit={false} label="ไฟล์แนบ" /></Sheet>}
      {eform && <PersonForm person={eform === 'new' ? null : eform} onClose={() => setEform(null)} onSave={(v) => { const id = eform === 'new' ? newId('gp') : eform.id; people.put([{ ...(eform === 'new' ? {} : eform), id, ...v, updated: 0 }]); setEform(null); if (eform === 'new') setOpen(id) }} />}
    </section>
  )
}

/** ฟอร์มการชำระ/เหตุการณ์: วันที่ (ไม่บังคับ) · เดือน · ปี (พ.ศ.) · จำนวน · หมายเหตุ · แนบใบเสร็จ */
function PayForm({ pay, ymInit, event, onClose, onSave, onDelete }: { pay: GravePay | null; ymInit?: string; event: boolean; onClose: () => void; onSave: (v: { ym: string; day?: number; amount: number; note: string; event: boolean; files: GraveFile[] }) => void; onDelete?: () => void }) {
  const now = todayISO()
  const base = pay?.ym ?? ymInit ?? now.slice(0, 7)
  const [isEvent, setIsEvent] = useState(event)
  const [year, setYear] = useState(Number(base.slice(0, 4)) + 543)
  const [month, setMonth] = useState(Number(base.slice(5)))
  const [day, setDay] = useState(pay?.day ? String(pay.day) : '')
  const [amount, setAmount] = useState<number | null>(pay && pay.kind !== 'event' ? pay.amount : null)
  const [note, setNote] = useState(pay?.note ?? '')
  const [files, setFiles] = useState<GraveFile[]>(pay ? payFiles(pay) : [])
  const [err, setErr] = useState('')
  const years = Array.from({ length: curBe() - 2560 + 2 }, (_, i) => 2560 + i).reverse()
  return (
    <Sheet title={`${pay ? '✎ แก้' : '＋ บันทึก'}${isEvent ? 'เหตุการณ์/เปลี่ยนสิทธิ์' : 'การชำระ'}`} onClose={onClose}>
      {!pay && <div className="row" style={{ gap: 6 }}>
        <button type="button" className={isEvent ? 'btn grow' : 'btn btn--gold grow'} aria-pressed={!isEvent} onClick={() => setIsEvent(false)}>💰 ชำระเงิน</button>
        <button type="button" className={isEvent ? 'btn btn--gold grow' : 'btn grow'} aria-pressed={isEvent} onClick={() => setIsEvent(true)}>🔁 เปลี่ยนสิทธิ์/เหตุการณ์</button>
      </div>}
      <div className="row" style={{ gap: 8 }}>
        <div className="field" style={{ width: '5rem' }}><label htmlFor="gv-d">วันที่</label><input id="gv-d" className="input" inputMode="numeric" placeholder="ไม่ระบุ" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} /></div>
        <div className="field grow"><label htmlFor="gv-m">เดือน</label><select id="gv-m" className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{TH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
        <div className="field" style={{ width: '6rem' }}><label htmlFor="gv-y">ปี (พ.ศ.)</label><select id="gv-y" className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
      </div>
      {!isEvent && <div className="field"><label htmlFor="gv-a">จำนวนเงินที่ชำระจริง (บาท)</label><MoneyInput id="gv-a" value={amount} onChange={setAmount} autoFocus /></div>}
      <div className="field"><label htmlFor="gv-n">{isEvent ? 'รายละเอียด (เช่น เปลี่ยนสิทธิ์เป็นชื่อใคร)' : 'หมายเหตุของครั้งนี้'}</label><textarea id="gv-n" className="input" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={isEvent ? 'เช่น โอนสิทธิ์ให้ … · ยกเลิกสิทธิ์ · เปลี่ยนยอดตกลง' : 'เช่น โอนเข้าบัญชี · เลขที่ใบเสร็จ · ใครรับเงิน'} /></div>
      <GraveFiles files={files} onChange={setFiles} canEdit label={isEvent ? 'ไฟล์แนบ (เช่น สัญญาโอนสิทธิ์)' : 'ใบเสร็จ/สลิป/หลักฐานของครั้งนี้'} />
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => {
        const d = Number(day)
        if (day && (d < 1 || d > 31)) return setErr('วันที่ต้องอยู่ระหว่าง 1–31')
        if (isEvent && !note.trim()) return setErr('ใส่รายละเอียดเหตุการณ์')
        if (!isEvent && (!amount || amount <= 0)) return setErr('ใส่จำนวนเงินที่ชำระ')
        onSave({ ym: makeYm(year, month), ...(day ? { day: d } : {}), amount: isEvent ? 0 : amount!, note: note.trim(), event: isEvent, files })
      }}>✓ บันทึก</button>
      {onDelete && <button type="button" className="btn btn--block" onClick={onDelete}>🗑 ลบรายการนี้</button>}
    </Sheet>
  )
}

/** เลือกเดือน + ปี พ.ศ. (เว้นว่างได้) */
function MonthPick({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const [y, m] = value ? value.split('-').map(Number) : [0, 0]
  const years = Array.from({ length: curBe() - 2560 + 6 }, (_, i) => 2560 + i)
  const set = (nm: number, ny: number) => onChange(nm && ny ? makeYm(ny, nm) : '')
  return (
    <div className="field"><label htmlFor={`${id}-m`}>{label}</label>
      <div className="row" style={{ gap: 6 }}>
        <select id={`${id}-m`} className="input grow" value={m || 0} onChange={(e) => set(Number(e.target.value), y ? y + 543 : curBe())}><option value={0}>— ไม่ระบุ —</option>{TH_MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select>
        <select aria-label={`${label} ปี`} className="input" style={{ width: '6rem' }} value={y ? y + 543 : 0} disabled={!m} onChange={(e) => set(m, Number(e.target.value))}>{!y && <option value={0}>ปี</option>}{years.map((n) => <option key={n} value={n}>{n}</option>)}</select>
      </div></div>
  )
}

/** ฟอร์มผู้ซื้อ + ข้อตกลง: ชื่อ · ยอดที่ตกลง · จำนวนงวด · งวดละ · เริ่ม · สิ้นสุด · โทร · หมายเหตุ */
function PersonForm({ person, onClose, onSave }: { person: GravePerson | null; onClose: () => void; onSave: (v: Pick<GravePerson, 'name' | 'price' | 'note' | 'tel' | 'terms' | 'each' | 'start' | 'end' | 'files'>) => void }) {
  const [files, setFiles] = useState<GraveFile[]>(person?.files ?? [])
  const [name, setName] = useState(person?.name ?? '')
  const [price, setPrice] = useState<number | null>(person?.price ?? null)
  const [terms, setTerms] = useState(person?.terms ? String(person.terms) : '')
  const [each, setEach] = useState<number | null>(person?.each ?? null)
  const [start, setStart] = useState(person?.start ?? '')
  const [end, setEnd] = useState(person?.end ?? '')
  const [tel, setTel] = useState(person?.tel ?? '')
  const [note, setNote] = useState(person?.note ?? '')
  const [err, setErr] = useState('')
  const t = Number(terms) || 0
  return (
    <Sheet title={person ? '✎ แก้ข้อตกลง/ข้อมูลผู้ซื้อ' : '＋ เพิ่มผู้ซื้อ'} onClose={onClose}>
      <div className="field"><label htmlFor="gp-n">ชื่อ</label><input id="gp-n" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field"><label htmlFor="gp-p">ยอดที่ตกลง (บาท) — ว่าง = ไม่คิดยอดค้าง</label><MoneyInput id="gp-p" value={price} onChange={setPrice} placeholder="เช่น 35000" /></div>
      <div className="row" style={{ gap: 8 }}>
        <div className="field grow"><label htmlFor="gp-t">จำนวนงวด</label><input id="gp-t" className="input" inputMode="numeric" value={terms} onChange={(e) => setTerms(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="เช่น 12" /></div>
        <div className="field grow"><label htmlFor="gp-e">งวดละ (บาท)</label><MoneyInput id="gp-e" value={each} onChange={setEach} placeholder="เช่น 1000" /></div>
      </div>
      {!price && t > 0 && each ? <p className="muted small" style={{ margin: 0 }}>ไม่ใส่ยอดที่ตกลง ระบบจะใช้ {t} งวด × {b(each)} = {b(t * each)} บาท</p> : null}
      <MonthPick id="gp-s" label="เริ่มชำระเดือน" value={start} onChange={setStart} />
      <MonthPick id="gp-x" label="สิ้นสุดเดือน" value={end} onChange={setEnd} />
      <div className="field"><label htmlFor="gp-tel">เบอร์โทร (ไม่บังคับ)</label><input id="gp-tel" className="input" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} /></div>
      <div className="field"><label htmlFor="gp-o">หมายเหตุ (ไม่บังคับ)</label><textarea id="gp-o" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น แปลง/หลุมที่" /></div>
      {!person && <GraveFiles files={files} onChange={setFiles} canEdit label="หลักฐาน (สัญญาผ่อน · สัญญาโอน · เอกสารอื่น)" />}
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => { if (!name.trim()) return setErr('ใส่ชื่อ'); onSave({ name: name.trim(), price: price ?? (t > 0 && each ? t * each : undefined), note: note.trim() || undefined, tel: tel.trim() || undefined, terms: t || undefined, each: each ?? undefined, start: start || undefined, end: end || undefined, files: files.length ? files : person?.files }) }}>✓ บันทึก</button>
    </Sheet>
  )
}
