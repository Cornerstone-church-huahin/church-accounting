import { useMemo, useState } from 'react'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import { useGravePays, useGravePeople } from '../lib/data'
import { fmtBaht, newId, todayISO } from '../lib/money'
import { ledger, makeYm, monthTotals, parseGraveSheets, sortPays, summarize, TH_MONTHS, ymLabel } from '../lib/grave'
import type { GravePay, GravePerson } from '../lib/types'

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
  const pays = useMemo(() => paysStore.items.filter((x) => !x.deleted), [paysStore.items])
  const byPerson = useMemo(() => { const m = new Map<string, GravePay[]>(); for (const p of pays) m.set(p.personId, [...(m.get(p.personId) ?? []), p]); return m }, [pays])
  const sums = useMemo(() => new Map(live.map((p) => [p.id, summarize(p, byPerson.get(p.id) ?? [])])), [live, byPerson])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('no')
  const [open, setOpen] = useState<string | null>(null)
  const [pform, setPform] = useState<{ person: string; pay: GravePay | null } | null>(null)
  const [eform, setEform] = useState<GravePerson | 'new' | null>(null)
  const [msg, setMsg] = useState('')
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
  const delPerson = (p: GravePerson) => { if (!confirm(`ลบ “${p.name}” และรายการชำระทั้งหมดของคนนี้?`)) return; for (const y of byPerson.get(p.id) ?? []) paysStore.remove(y.id); people.remove(p.id); setOpen(null) }

  const sel = open ? live.find((x) => x.id === open) : undefined
  return (
    <section aria-label="บัญชีค่าสุสาน">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, margin: '0.3rem 0' }}>
        <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">ผู้ซื้อ</small><br /><b style={{ fontSize: 22 }}>{live.length}</b> <small>คน</small><br /><small className="muted">ครบแล้ว {tot.done}/{tot.priced}</small></div>
        <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">รับแล้วรวม</small><br /><b style={{ fontSize: 20, color: '#0b6b2e' }}>{b(tot.paid)}</b><br /><small className="muted">บาท · {pays.length} ครั้ง</small></div>
        <div className="card" style={{ margin: 0, textAlign: 'center' }}><small className="muted">ยังขาดรวม</small><br /><b style={{ fontSize: 20, color: tot.left ? '#a4262c' : '#0b6b2e' }}>{b(tot.left)}</b><br /><small className="muted">บาท</small></div>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '0.3rem 0' }}>
        <input className="input grow" aria-label="ค้นชื่อ" placeholder="🔎 ค้นชื่อ" value={q} onChange={(e) => setQ(e.target.value)} />
        {([['no', 'ตามลำดับ'], ['left', 'ขาดมากสุด'], ['name', 'ชื่อ ก-ฮ']] as [Sort, string][]).map(([k, l]) => <button key={k} type="button" className={sort === k ? 'btn btn--gold' : 'btn'} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}
      </div>
      {canEdit && <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '0 0 0.4rem' }}>
        <button type="button" className="btn btn--gold" onClick={() => setEform('new')}>＋ เพิ่มผู้ซื้อ</button>
        <label className="btn" style={{ cursor: 'pointer' }}>📥 นำเข้าจากไฟล์ Excel เดิม<input type="file" accept=".xlsx" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} /></label>
      </div>}
      {msg && <p className="small" role="status" style={{ margin: '0.2rem 0' }}>{msg}</p>}
      {live.length === 0 && <p className="empty">ยังไม่มีข้อมูล{canEdit ? ' — กด “＋ เพิ่มผู้ซื้อ” หรือ “📥 นำเข้าจากไฟล์ Excel เดิม”' : ''}</p>}
      {rows.map((p) => {
        const s = sums.get(p.id)!
        return (
          <button key={p.id} type="button" className="card" style={{ display: 'block', width: '100%', textAlign: 'left', margin: '0 0 6px' }} onClick={() => setOpen(p.id)}>
            <div className="row row--between"><b>{p.no ? `${p.no}. ` : ''}{p.name}</b>
              {p.price ? (s.done ? <b style={{ color: '#0b6b2e' }}>✓ ครบแล้ว</b> : <b style={{ color: '#a4262c' }}>ขาด {b(s.left)}</b>) : <small className="muted">ไม่ได้กำหนดราคา</small>}</div>
            <small className="muted">ชำระแล้ว <b style={{ color: '#0b6b2e' }}>{b(s.paid)}</b>{p.price ? ` / ${b(p.price)}` : ''} บาท · {s.count} ครั้ง{s.last ? ` · ล่าสุด ${ymLabel(s.last)}` : ''}</small>
            {p.price ? <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: '#e5e8ef', marginTop: 4 }}><div style={{ height: 6, borderRadius: 3, width: `${Math.min(100, Math.round((s.paid / p.price) * 100))}%`, background: s.done ? '#1e8e3e' : '#d4a017' }} /></div> : null}
          </button>)
      })}
      {months.size > 0 && (
        <details style={{ marginTop: 8 }}><summary className="small"><b>📅 ยอดรับรายเดือน (ทุกคนรวมกัน)</b></summary>
          <div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: '100%' }}>
            <thead><tr><th style={{ border: '1px solid #c3cbdb', padding: 3 }}>ปี</th>{TH_MONTHS.map((m) => <th key={m} style={{ border: '1px solid #c3cbdb', padding: 3 }}>{m.slice(0, 3)}</th>)}<th style={{ border: '1px solid #c3cbdb', padding: 3 }}>รวม</th></tr></thead>
            <tbody>{[...months].map(([y, a]) => <tr key={y}><td style={{ border: '1px solid #c3cbdb', padding: 3, fontWeight: 700 }}>{y + 543}</td>{a.map((v, i) => <td key={i} style={{ border: '1px solid #c3cbdb', padding: 3, textAlign: 'right', color: v ? '#0b6b2e' : '#b5bccb' }}>{v ? b(v) : '–'}</td>)}<td style={{ border: '1px solid #c3cbdb', padding: 3, textAlign: 'right', fontWeight: 800 }}>{b(a.reduce((n, v) => n + v, 0))}</td></tr>)}</tbody>
          </table></div></details>)}

      {sel && !pform && !eform && (() => {
        const s = sums.get(sel.id)!, mine = sortPays(byPerson.get(sel.id) ?? [])
                return (
          <Sheet title={`${sel.no ? `${sel.no}. ` : ''}${sel.name}`} onClose={() => setOpen(null)}>
            <div className="card" style={{ margin: 0 }}>
              <div className="row row--between"><span>ราคา/ยอดที่ต้องชำระ</span><b>{sel.price ? `${b(sel.price)} บาท` : 'ไม่ได้กำหนด'}</b></div>
              <div className="row row--between"><span>ชำระแล้ว ({s.count} ครั้ง)</span><b style={{ color: '#0b6b2e' }}>{b(s.paid)} บาท</b></div>
              {sel.price ? <div className="row row--between"><span>{s.done ? 'สถานะ' : 'ยังขาด'}</span>{s.done ? <b style={{ color: '#0b6b2e' }}>✓ ครบแล้ว{s.over ? ` (เกิน ${b(s.over)})` : ''}</b> : <b style={{ color: '#a4262c' }}>{b(s.left)} บาท</b>}</div> : null}
              {sel.note && <small className="muted">📝 {sel.note}</small>}
            </div>
            <b className="small">ประวัติการชำระ — เรียงจากเก่าสุดไปใหม่สุด</b>
            {mine.length === 0 && <p className="muted small" style={{ margin: 0 }}>ยังไม่มีการชำระ</p>}
            {mine.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead><tr style={{ background: '#eef1f6' }}>{['เดือน', 'ชำระ', 'สะสม', sel.price ? 'คงเหลือ' : '', ''].map((h, i) => <th key={i} style={{ padding: '3px 4px', textAlign: i === 0 ? 'left' : 'right', fontWeight: 700 }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {ledger(sel.price, mine, todayISO()).map((r, i, all) => {
                      const newYear = i === 0 || all[i - 1].ym.slice(0, 4) !== r.ym.slice(0, 4)
                      const y = r.ym.slice(0, 4)
                      return [
                        newYear && <tr key={`y${y}${i}`}><td colSpan={5} style={{ background: '#dfe6f3', padding: '2px 6px', fontWeight: 800, fontSize: 13 }}>ปี {Number(y) + 543} · รวมปีนี้ {b(mine.filter((x) => x.ym.startsWith(y)).reduce((n, x) => n + x.amount, 0))} บาท</td></tr>,
                        <tr key={r.pay?.id ?? `g${r.ym}`} style={{ borderBottom: '1px solid #e5e8ef', background: r.pay ? undefined : '#fafafa', color: r.pay ? undefined : '#9aa5bd' }}>
                          <td style={{ padding: '4px' }}>{TH_MONTHS[Number(r.ym.slice(5)) - 1]}{r.pay?.note ? <><br /><small style={{ color: '#555' }}>📝 {r.pay.note}</small></> : null}{!r.pay ? <><br /><small>ไม่ได้ชำระ</small></> : null}</td>
                          <td style={{ padding: '4px', textAlign: 'right', fontWeight: 800, color: r.pay ? '#0b6b2e' : undefined }}>{r.pay ? b(r.pay.amount) : '–'}</td>
                          <td style={{ padding: '4px', textAlign: 'right' }}>{b(r.cum)}</td>
                          {sel.price ? <td style={{ padding: '4px', textAlign: 'right', color: r.pay ? (r.left ? '#a4262c' : '#0b6b2e') : undefined }}>{r.left ? b(r.left) : '✓'}</td> : <td />}
                          <td style={{ padding: '2px', whiteSpace: 'nowrap', textAlign: 'right' }}>{canEdit && r.pay && <><button type="button" className="mini" aria-label="แก้การชำระ" onClick={() => setPform({ person: sel.id, pay: r.pay! })}>✎</button> <button type="button" className="mini" aria-label="ลบการชำระ" onClick={() => { if (confirm(`ลบการชำระ ${ymLabel(r.ym)} ${b(r.pay!.amount)} บาท ?`)) paysStore.remove(r.pay!.id) }}>🗑</button></>}</td>
                        </tr>,
                      ]
                    })}
                  </tbody>
                </table>
              </div>)}
            {canEdit && <>
              <button type="button" className="btn btn--gold btn--block" onClick={() => setPform({ person: sel.id, pay: null })}>＋ บันทึกการชำระ</button>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn grow" onClick={() => setEform(sel)}>✎ แก้ข้อมูลผู้ซื้อ</button>
                <button type="button" className="btn grow" onClick={() => delPerson(sel)}>🗑 ลบผู้ซื้อ</button>
              </div></>}
          </Sheet>)
      })()}
      {pform && <PayForm pay={pform.pay} onClose={() => setPform(null)} onSave={(v) => { paysStore.put([{ ...(pform.pay ?? {}), id: pform.pay?.id ?? newId('gy'), personId: pform.person, ym: v.ym, amount: v.amount, ...(v.note ? { note: v.note } : { note: undefined }), updated: 0 }]); setPform(null) }} />}
      {eform && <PersonForm person={eform === 'new' ? null : eform} onClose={() => setEform(null)} onSave={(v) => { const id = eform === 'new' ? newId('gp') : eform.id; people.put([{ ...(eform === 'new' ? {} : eform), id, name: v.name, price: v.price ?? undefined, note: v.note || undefined, updated: 0 }]); setEform(null); if (eform === 'new') setOpen(id) }} />}
    </section>
  )
}

/** ฟอร์มการชำระ: เดือน · ปี (พ.ศ.) · จำนวน · หมายเหตุ */
function PayForm({ pay, onClose, onSave }: { pay: GravePay | null; onClose: () => void; onSave: (v: { ym: string; amount: number; note: string }) => void }) {
  const now = todayISO()
  const [year, setYear] = useState(pay ? Number(pay.ym.slice(0, 4)) + 543 : Number(now.slice(0, 4)) + 543)
  const [month, setMonth] = useState(pay ? Number(pay.ym.slice(5)) : Number(now.slice(5, 7)))
  const [amount, setAmount] = useState<number | null>(pay?.amount ?? null)
  const [note, setNote] = useState(pay?.note ?? '')
  const [err, setErr] = useState('')
  const years = Array.from({ length: curBe() - 2560 + 2 }, (_, i) => 2560 + i).reverse()
  return (
    <Sheet title={pay ? '✎ แก้การชำระ' : '＋ บันทึกการชำระ'} onClose={onClose}>
      <div className="row" style={{ gap: 8 }}>
        <div className="field grow"><label htmlFor="gv-m">เดือน</label><select id="gv-m" className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{TH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
        <div className="field grow"><label htmlFor="gv-y">ปี (พ.ศ.)</label><select id="gv-y" className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="gv-a">จำนวนเงิน (บาท)</label><MoneyInput id="gv-a" value={amount} onChange={setAmount} autoFocus /></div>
      <div className="field"><label htmlFor="gv-n">หมายเหตุ (ไม่บังคับ)</label><input id="gv-n" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น โอนเข้าบัญชี · เลขที่ใบเสร็จ" /></div>
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => { if (!amount || amount <= 0) return setErr('ใส่จำนวนเงินที่ชำระ'); onSave({ ym: makeYm(year, month), amount, note: note.trim() }) }}>✓ บันทึก</button>
    </Sheet>
  )
}

/** ฟอร์มผู้ซื้อ: ชื่อ · ราคา/ยอดที่ต้องชำระ (ว่าง = ไม่คิดยอดค้าง) · หมายเหตุ */
function PersonForm({ person, onClose, onSave }: { person: GravePerson | null; onClose: () => void; onSave: (v: { name: string; price: number | null; note: string }) => void }) {
  const [name, setName] = useState(person?.name ?? '')
  const [price, setPrice] = useState<number | null>(person?.price ?? null)
  const [note, setNote] = useState(person?.note ?? '')
  const [err, setErr] = useState('')
  return (
    <Sheet title={person ? '✎ แก้ข้อมูลผู้ซื้อ' : '＋ เพิ่มผู้ซื้อ'} onClose={onClose}>
      <div className="field"><label htmlFor="gp-n">ชื่อ</label><input id="gp-n" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field"><label htmlFor="gp-p">ราคา/ยอดที่ต้องชำระ (บาท) — ว่าง = ไม่คิดยอดค้าง</label><MoneyInput id="gp-p" value={price} onChange={setPrice} placeholder="เช่น 35000" /></div>
      <div className="field"><label htmlFor="gp-t">หมายเหตุ (ไม่บังคับ)</label><input id="gp-t" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น แปลง/หลุมที่ · เบอร์ติดต่อ" /></div>
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => { if (!name.trim()) return setErr('ใส่ชื่อ'); onSave({ name: name.trim(), price, note: note.trim() }) }}>✓ บันทึก</button>
    </Sheet>
  )
}
