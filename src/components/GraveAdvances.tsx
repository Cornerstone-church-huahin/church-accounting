import { useMemo, useState } from 'react'
import GraveFiles from './GraveFiles'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import { useGraveAdvances } from '../lib/data'
import { groupAdvances, owed } from '../lib/graveAdvance'
import { fmtBaht, fmtDate, newId, todayISO } from '../lib/money'
import type { GraveAdvance, GraveFile } from '../lib/types'

const b = (s: number) => fmtBaht(s, { dec: s % 100 !== 0 })
const card: React.CSSProperties = { border: '1.5px solid #c3cbdb', borderRadius: 10, padding: '8px 10px', background: '#fff', width: '100%', textAlign: 'left', cursor: 'pointer' }

/**
 * ผู้สำรอง (งานสุสาน): บุคคลที่ออกเงินสำรองค่าใช้จ่ายสุสานไปก่อน — บันทึกวันที่ จำนวน และการคืนเงินแต่ละครั้ง
 * ใช้เป็นรายงานเท่านั้น ไม่เกี่ยวกับยอดบัญชีการเงินของคริสตจักร
 */
export default function GraveAdvances({ canEdit }: { canEdit: boolean }) {
  const store = useGraveAdvances()
  const list = useMemo(() => store.items.filter((x) => !x.deleted), [store.items])
  const groups = useMemo(() => groupAdvances(list), [list])
  const [open, setOpen] = useState<string | null>(null)
  const [form, setForm] = useState<GraveAdvance | { who: string } | null>(null)
  const sel = groups.find((g) => g.who === open)
  const adv = groups.reduce((n, g) => n + g.advanced, 0), back = groups.reduce((n, g) => n + g.back, 0)
  return (
    <section aria-label="ผู้สำรอง">
      <div className="row" style={{ gap: 6, alignItems: 'center', margin: '0.25rem 0', flexWrap: 'wrap' }}>
        <span style={{ border: '1.5px solid #c9a227', borderRadius: 999, padding: '3px 10px', background: '#fffbea', fontSize: 13 }}>🤝 <b>{groups.length}</b> ท่าน · สำรอง <b>{b(adv)}</b></span>
        <span style={{ border: '1.5px solid #1e8e3e', borderRadius: 999, padding: '3px 10px', background: '#f1faf4', color: '#0b6b2e', fontSize: 13 }}>คืนแล้ว <b>{b(back)}</b></span>
        <span style={{ border: '1.5px solid #c4332a', borderRadius: 999, padding: '3px 10px', background: '#fff5f4', color: '#c4332a', fontSize: 13 }}>ค้างคืน <b>{b(adv - back)}</b></span>
      </div>
      {canEdit && <button type="button" className="btn btn--gold btn--block" style={{ fontSize: 18, padding: '0.7rem 1rem', margin: '0.2rem 0 0.4rem' }} onClick={() => setForm({ who: '' })}>＋ เพิ่มรายการสำรองจ่าย</button>}
      <p className="muted small" style={{ margin: '0 0 0.3rem' }}>เงินที่สมาชิกสำรองจ่ายค่าใช้จ่ายสุสานไปก่อน (รายงานเท่านั้น ไม่รวมในบัญชีการเงิน)</p>
      {groups.length === 0 && <p className="empty">ยังไม่มีรายการสำรองจ่าย{canEdit ? ' — กดปุ่มด้านบนเพื่อเพิ่ม' : ''}</p>}
      <div style={{ display: 'grid', gap: 6 }}>
        {groups.map((g) => (
          <button key={g.who} type="button" style={card} onClick={() => setOpen(g.who)}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><b>{g.who}</b><b style={{ color: g.owed > 0 ? '#c4332a' : '#0b6b2e' }}>{g.owed > 0 ? `ค้างคืน ${b(g.owed)}` : '✓ คืนครบ'}</b></div>
            <div className="muted small">สำรอง {b(g.advanced)} · คืนแล้ว {b(g.back)} · {g.items.length} รายการ</div>
          </button>))}
      </div>

      {sel && (
        <Sheet title={`🤝 ${sel.who}`} onClose={() => setOpen(null)}>
          <div style={{ border: '1.5px solid #c9a227', borderRadius: 10, padding: '8px 10px', background: '#fffbea' }}>สำรอง <b>{b(sel.advanced)}</b> · คืนแล้ว <b>{b(sel.back)}</b> · {sel.owed > 0 ? <b style={{ color: '#c4332a' }}>ค้างคืน {b(sel.owed)}</b> : <b style={{ color: '#0b6b2e' }}>คืนครบแล้ว</b>}</div>
          {sel.items.map((a) => (
            <button key={a.id} type="button" style={card} disabled={!canEdit} onClick={() => setForm(a)}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span>{fmtDate(a.date)}</span><b>{b(a.amount)}</b></div>
              {a.desc && <div className="small">{a.desc}</div>}
              {(a.repays ?? []).map((r) => <div key={r.id} className="small" style={{ color: '#0b6b2e' }}>↩ คืน {fmtDate(r.date)} · {b(r.amount)}{r.note ? ` · ${r.note}` : ''}</div>)}
              <div className="small" style={{ color: owed(a) > 0 ? '#c4332a' : '#0b6b2e' }}>{owed(a) > 0 ? `ค้างคืน ${b(owed(a))}` : '✓ คืนครบ'}{(a.files?.length ?? 0) ? ` · 📎${a.files!.length}` : ''}</div>
              {a.note && <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>📝 {a.note}</div>}
            </button>))}
          {canEdit && <button type="button" className="btn btn--block" onClick={() => setForm({ who: sel.who })}>＋ เพิ่มรายการสำรองของ {sel.who}</button>}
        </Sheet>)}

      {form && <AdvForm item={'id' in form ? form : null} who={form.who} names={groups.map((g) => g.who)} onClose={() => setForm(null)}
        onDelete={'id' in form ? () => { if (confirm('ลบรายการสำรองจ่ายนี้ (รวมการคืนเงินทั้งหมด)?')) { store.remove(form.id); setForm(null) } } : undefined}
        onSave={(v) => { const id = 'id' in form ? form.id : newId('ga'); store.put([{ ...('id' in form ? form : {}), ...v, id, updated: 0 } as GraveAdvance]); setForm(null); setOpen(v.who) }} />}
    </section>
  )
}

interface RRow { id: string; date: string; amount: number | null; note: string }

function AdvForm({ item, who: w0, names, onClose, onSave, onDelete }: { item: GraveAdvance | null; who: string; names: string[]; onClose: () => void; onDelete?: () => void; onSave: (v: Pick<GraveAdvance, 'who' | 'date' | 'amount' | 'desc' | 'note' | 'repays' | 'files'>) => void }) {
  const [who, setWho] = useState(w0)
  const [date, setDate] = useState(item?.date ?? todayISO())
  const [amount, setAmount] = useState<number | null>(item?.amount ?? null)
  const [desc, setDesc] = useState(item?.desc ?? '')
  const [note, setNote] = useState(item?.note ?? '')
  const [files, setFiles] = useState<GraveFile[]>(item?.files ?? [])
  const [rows, setRows] = useState<RRow[]>((item?.repays ?? []).map((r) => ({ id: r.id, date: r.date, amount: r.amount, note: r.note ?? '' })))
  const [err, setErr] = useState('')
  const upd = (id: string, p: Partial<RRow>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const sum = rows.reduce((n, r) => n + (r.amount ?? 0), 0)
  return (
    <Sheet title={item ? '✎ แก้รายการสำรองจ่าย' : '＋ เพิ่มรายการสำรองจ่าย'} onClose={onClose}>
      <div className="field"><label htmlFor="ga-w">ชื่อผู้สำรอง</label><input id="ga-w" className="input" list="ga-names" value={who} onChange={(e) => setWho(e.target.value)} autoFocus={!w0} placeholder="เช่น มน.จอย" /><datalist id="ga-names">{names.map((n) => <option key={n} value={n} />)}</datalist></div>
      <div className="field"><label htmlFor="ga-d">วันที่สำรองจ่าย</label><input id="ga-d" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="field"><label htmlFor="ga-a">จำนวนเงินที่สำรอง (บาท)</label><MoneyInput id="ga-a" value={amount} onChange={setAmount} /></div>
      <div className="field"><label htmlFor="ga-s">สำรองเพื่ออะไร</label><input id="ga-s" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="เช่น ค่าก่อสร้างสุสาน · ค่าวัสดุ" /></div>

      <b>↩ การคืนเงิน ({rows.length} ครั้ง · คืนแล้ว {b(sum * 1)})</b>
      {rows.map((r, i) => (
        <div key={r.id} style={{ border: '1.5px solid #c3cbdb', borderRadius: 10, padding: '8px 10px', display: 'grid', gap: 6 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><b>คืนครั้งที่ {i + 1}</b><button type="button" className="mini" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>🗑 ลบ</button></div>
          <div className="field"><label htmlFor={`ga-rd${r.id}`}>วันที่คืน</label><input id={`ga-rd${r.id}`} className="input" type="date" value={r.date} onChange={(e) => upd(r.id, { date: e.target.value })} /></div>
          <div className="field"><label htmlFor={`ga-ra${r.id}`}>จำนวนที่คืน (บาท)</label><MoneyInput id={`ga-ra${r.id}`} value={r.amount} onChange={(v) => upd(r.id, { amount: v })} /></div>
          <div className="field"><label htmlFor={`ga-rn${r.id}`}>หมายเหตุ (ไม่บังคับ)</label><input id={`ga-rn${r.id}`} className="input" value={r.note} onChange={(e) => upd(r.id, { note: e.target.value })} /></div>
        </div>))}
      <button type="button" className="btn btn--block" onClick={() => setRows((r) => [...r, { id: newId('gr'), date: todayISO(), amount: null, note: '' }])}>＋ เพิ่มการคืนเงิน</button>

      <div className="field"><label htmlFor="ga-n">หมายเหตุ (ไม่บังคับ)</label><textarea id="ga-n" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <GraveFiles files={files} onChange={setFiles} canEdit label="ไฟล์แนบ (ใบเสร็จ สลิป ฯลฯ)" />
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => {
        if (!who.trim()) return setErr('ใส่ชื่อผู้สำรอง')
        if (!date) return setErr('เลือกวันที่สำรองจ่าย')
        if (!amount || amount <= 0) return setErr('ใส่จำนวนเงินที่สำรอง')
        for (const [i, r] of rows.entries()) { if (!r.date) return setErr(`คืนครั้งที่ ${i + 1}: เลือกวันที่`); if (!r.amount || r.amount <= 0) return setErr(`คืนครั้งที่ ${i + 1}: ใส่จำนวนที่คืน (หรือกด 🗑 ลบ)`) }
        if (sum > amount) return setErr('ยอดที่คืนรวมมากกว่ายอดที่สำรอง — ตรวจจำนวนอีกครั้ง')
        onSave({ who: who.trim(), date, amount, desc: desc.trim() || undefined, note: note.trim() || undefined, repays: rows.map((r) => ({ id: r.id, date: r.date, amount: r.amount!, ...(r.note.trim() ? { note: r.note.trim() } : {}) })), files })
      }}>✓ บันทึก</button>
      {onDelete && <button type="button" className="btn btn--block" onClick={onDelete}>🗑 ลบรายการนี้</button>}
    </Sheet>
  )
}
