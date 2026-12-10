import { useMemo, useState } from 'react'
import GraveFiles from './GraveFiles'
import MoneyInput from './MoneyInput'
import Sheet from './Sheet'
import { useGraveDonors, useGraveGifts, useGravePays, useGravePeople } from '../lib/data'
import { makeYm, payDate, TH_MONTHS, ymLabel } from '../lib/grave'
import { fmtBaht, newId, todayISO } from '../lib/money'
import type { GraveDonor, GraveFile, GraveGift } from '../lib/types'

const b = (s: number) => fmtBaht(s, { dec: s % 100 !== 0 })
const curBe = () => Number(todayISO().slice(0, 4)) + 543
const card: React.CSSProperties = { border: '1.5px solid #c3cbdb', borderRadius: 10, padding: '8px 10px', background: '#fff', width: '100%', textAlign: 'left', cursor: 'pointer' }

/**
 * ผู้ถวาย (งานสุสาน): เงินถวายแยกจากค่าสุสาน — ใช้เป็นรายงานเท่านั้น ไม่นับรวมยอดผู้ซื้อ/เงินคงเหลือ
 * แต่ละผู้ถวายมี: เงื่อนไขการถวาย · ไฟล์แนบไม่จำกัด · รายการถวายแต่ละเดือน (จำนวน หมายเหตุ ไฟล์แนบของครั้งนั้น)
 */
export default function GraveDonors({ canEdit }: { canEdit: boolean }) {
  const dStore = useGraveDonors(), gStore = useGraveGifts()
  const donors = useMemo(() => dStore.items.filter((x) => !x.deleted), [dStore.items])
  const gifts = useMemo(() => gStore.items.filter((x) => !x.deleted), [gStore.items])
  const by = useMemo(() => { const m = new Map<string, GraveGift[]>(); for (const g of gifts) m.set(g.donorId, [...(m.get(g.donorId) ?? []), g]); for (const l of m.values()) l.sort((a, c) => payDate(c).localeCompare(payDate(a))); return m }, [gifts])
  const total = (id: string) => (by.get(id) ?? []).reduce((n, g) => n + g.amount, 0)
  const people = useGravePeople(), paysStore = useGravePays()
  const [mig, setMig] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [dform, setDform] = useState<GraveDonor | 'new' | null>(null)
  const sel = donors.find((d) => d.id === open)
  const sorted = useMemo(() => [...donors].sort((a, c) => total(c.id) - total(a.id)), [donors, by]) // eslint-disable-line react-hooks/exhaustive-deps
  const all = gifts.reduce((n, g) => n + g.amount, 0)
  const dupGroups = useMemo(() => { const m = new Map<string, GraveDonor[]>(); for (const d of donors) m.set(d.name.trim(), [...(m.get(d.name.trim()) ?? []), d]); return [...m.values()].filter((l) => l.length > 1) }, [donors])
  const mergeDups = () => {
    if (!confirm(`รวมผู้ถวายที่ชื่อซ้ำกัน ${dupGroups.length} ชื่อ เป็นการ์ดเดียว (รายการถวาย ไฟล์ และเงื่อนไขจะรวมกัน)?`)) return
    for (const list of dupGroups) {
      const [keep, ...rest] = [...list].sort((a, c) => (c.files?.length ?? 0) - (a.files?.length ?? 0))
      const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))]
      const files = [...(keep.files ?? [])]
      for (const r of rest) for (const f of r.files ?? []) if (!files.some((x) => x.path === f.path)) files.push(f)
      dStore.put([{ ...keep, files, conditions: uniq(list.map((d) => d.conditions)).join('\n') || undefined, note: uniq(list.map((d) => d.note)).join('\n') || undefined, tel: keep.tel ?? rest.find((r) => r.tel)?.tel, updated: 0 }])
      for (const r of rest) { const mv = (by.get(r.id) ?? []).map((g) => ({ ...g, donorId: keep.id, updated: 0 })); if (mv.length) gStore.put(mv); dStore.remove(r.id) }
    }
  }
  const delDonor = (d: GraveDonor) => { if (!confirm(`ลบผู้ถวาย “${d.name}” และรายการถวายทั้งหมด?`)) return; for (const g of by.get(d.id) ?? []) gStore.remove(g.id); dStore.remove(d.id); setOpen(null) }
  return (
    <section aria-label="ผู้ถวาย">
      <div className="row" style={{ gap: 6, alignItems: 'center', margin: '0.25rem 0' }}>
        <span style={{ border: '1.5px solid #1e8e3e', borderRadius: 999, padding: '3px 10px', background: '#f1faf4', color: '#0b6b2e', fontSize: 13 }}>🙏 <b>{donors.length}</b> ท่าน · ถวายรวม <b>{b(all)}</b></span>
      </div>
      {canEdit && <div style={{ display: 'grid', gap: 6, margin: '0.2rem 0 0.4rem' }}>
        <button type="button" className="btn btn--gold btn--block" style={{ fontSize: 18, padding: '0.7rem 1rem' }} onClick={() => setDform('new')}>＋ เพิ่มผู้ถวาย</button>
        <button type="button" className="btn btn--ghost btn--block" onClick={() => setMig(true)}>⇄ ย้ายจากรายชื่อผู้ซื้อมาเป็นผู้ถวาย</button>
      </div>}
      {canEdit && dupGroups.length > 0 && <button type="button" className="btn btn--block" style={{ margin: '0 0 0.3rem' }} onClick={mergeDups}>🔗 มีชื่อซ้ำ {dupGroups.length} ชื่อ — กดเพื่อรวมเป็นการ์ดเดียว</button>}
      <p className="muted small" style={{ margin: '0 0 0.3rem' }}>เงินถวายแยกจากค่าสุสาน (รายงานเท่านั้น ไม่รวมในยอดผู้ซื้อ)</p>
      {donors.length === 0 && <p className="empty">ยังไม่มีผู้ถวาย{canEdit ? ' — กด ＋ เพื่อเพิ่ม' : ''}</p>}
      <div style={{ display: 'grid', gap: 6 }}>
        {sorted.map((d) => (
          <button key={d.id} type="button" style={card} onClick={() => setOpen(d.id)}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><b>{d.name}</b><b style={{ color: '#0b6b2e' }}>{b(total(d.id))}</b></div>
            <div className="muted small">{(by.get(d.id) ?? []).length} ครั้ง · {d.conditions ? d.conditions.split('\n')[0].slice(0, 40) : 'ไม่ระบุเงื่อนไข'}{(d.files?.length ?? 0) ? ` · 📎${d.files!.length}` : ''}</div>
          </button>))}
      </div>

      {sel && (
        <Sheet title={`🙏 ${sel.name}`} onClose={() => setOpen(null)}>
          <div style={{ border: '1.5px solid #1e8e3e', borderRadius: 10, padding: '8px 10px', background: '#f1faf4' }}>ถวายรวม <b>{b(total(sel.id))}</b> บาท · {(by.get(sel.id) ?? []).length} ครั้ง{sel.tel ? ` · โทร ${sel.tel}` : ''}</div>
          <b>รายการถวาย (ล่าสุดอยู่บน)</b>
          {(by.get(sel.id) ?? []).length === 0 && <p className="muted small" style={{ margin: 0 }}>ยังไม่มีรายการถวาย — กด ✎ แก้เงื่อนไข/ข้อมูลผู้ถวาย เพื่อเพิ่มรายการ</p>}
          {(by.get(sel.id) ?? []).map((g) => (
            <button key={g.id} type="button" style={card} disabled={!canEdit} onClick={() => setDform(sel)}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span>{g.day ? `${g.day} ` : ''}{ymLabel(g.ym)}</span><b style={{ color: '#0b6b2e' }}>{b(g.amount)}</b></div>
              {g.note && <div className="small" style={{ whiteSpace: 'pre-wrap' }}>📝 {g.note}</div>}
              {(g.files?.length ?? 0) > 0 && <div className="muted small">📎 {g.files!.length} ไฟล์</div>}
            </button>))}
          {sel.conditions && <div style={{ border: '1.5px solid #c9a227', borderRadius: 10, padding: '8px 10px', background: '#fffbea', whiteSpace: 'pre-wrap' }}><b>เงื่อนไขการถวาย</b><br />{sel.conditions}</div>}
          {sel.note && <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>📝 {sel.note}</p>}
          <GraveFiles files={sel.files ?? []} onChange={(f) => dStore.put([{ ...sel, files: f, updated: 0 }])} canEdit={canEdit} label="ไฟล์แนบ (หนังสือยกมอบที่ดิน สัญญา เอกสารเงื่อนไข ฯลฯ)" />
          {canEdit && <>
            <button type="button" className="btn btn--block" onClick={() => setDform(sel)}>✎ แก้ข้อมูล/เงื่อนไข/รายการถวาย</button>
            <button type="button" className="btn btn--block" onClick={() => delDonor(sel)}>🗑 ลบผู้ถวาย</button></>}
        </Sheet>)}

      {mig && <Sheet title="⇄ ย้ายจากรายชื่อผู้ซื้อ" onClose={() => setMig(false)}>
        <p className="muted small" style={{ margin: 0 }}>เลือกรายการในรายชื่อผู้ซื้อที่จริง ๆ เป็นเงินถวาย ระบบจะย้ายการชำระทั้งหมด (พร้อมหมายเหตุและไฟล์แนบ) มาเป็นผู้ถวาย แล้วลบออกจากรายชื่อผู้ซื้อ</p>
        {people.items.filter((x) => !x.deleted).map((p) => {
          const mine = paysStore.items.filter((y) => !y.deleted && y.personId === p.id && y.kind !== 'event')
          const sum = mine.reduce((n, y) => n + y.amount, 0)
          const move = (split: boolean) => {
            const ev = paysStore.items.filter((y) => !y.deleted && y.personId === p.id)
            const donorsNew: GraveDonor[] = [], giftsNew: GraveGift[] = []
            const mk = (name: string) => { const d = { id: newId('gd'), name, tel: p.tel, note: p.note, files: p.files, updated: 0 } as GraveDonor; donorsNew.push(d); return d }
            let one: GraveDonor | null = null
            for (const y of mine) {
              const d = split ? mk(`${p.name} ${ymLabel(y.ym)}`) : (one ??= mk(p.name))
              giftsNew.push({ id: newId('gg'), donorId: d.id, ym: y.ym, day: y.day, amount: y.amount, note: y.note, files: y.files ?? (y.receipt ? [{ path: y.receipt, name: 'ใบเสร็จ', type: 'image/jpeg', size: 0 }] : undefined), updated: 0 } as GraveGift)
            }
            if (!donorsNew.length) mk(p.name)
            if (!confirm(`ย้าย “${p.name}” (${mine.length} ครั้ง รวม ${b(sum)} บาท) ไปเป็นผู้ถวาย${split ? ' แยกคนละท่านต่อครั้ง' : ''}?`)) return
            dStore.put(donorsNew); gStore.put(giftsNew)
            for (const y of ev) paysStore.remove(y.id)
            people.remove(p.id)
          }
          return (
            <div key={p.id} style={{ border: '1.5px solid #c3cbdb', borderRadius: 10, padding: '6px 10px' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><b>{p.no ? `${p.no}. ` : ''}{p.name}</b><span>{b(sum)}</span></div>
              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                <button type="button" className="mini" onClick={() => move(false)}>ย้ายเป็น 1 ท่าน</button>
                {mine.length > 1 && <button type="button" className="mini" onClick={() => move(true)}>แยกแต่ละครั้งเป็นคนละท่าน</button>}
              </div>
            </div>)
        })}
      </Sheet>}
      {dform && <DonorForm donor={dform === 'new' ? null : dform} gifts={dform === 'new' ? [] : by.get(dform.id) ?? []} onClose={() => setDform(null)} onSave={(v, rows, removed) => {
        const id = dform === 'new' ? newId('gd') : dform.id
        dStore.put([{ ...(dform === 'new' ? {} : dform), ...v, id, updated: 0 } as GraveDonor])
        const old = new Map((dform === 'new' ? [] : by.get(id) ?? []).map((g) => [g.id, g]))
        gStore.put(rows.map((r) => ({ ...(old.get(r.id) ?? {}), ...r, id: r.id, donorId: id, updated: 0 }) as GraveGift))
        for (const gid of removed) gStore.remove(gid)
        setDform(null); setOpen(id)
      }} />}
    </section>
  )
}

interface Row { id: string; day: string; month: number; year: number; amount: number | null; note: string; files: GraveFile[] }

/** ฟอร์มผู้ถวาย: ข้อมูล + เงื่อนไข + ไฟล์ + รายการถวายทุกครั้ง (วันที่ เดือน ปี จำนวนเงิน หมายเหตุ ไฟล์) — เพิ่ม/แก้/ลบได้ในฟอร์มเดียว */
function DonorForm({ donor, gifts, onClose, onSave }: { donor: GraveDonor | null; gifts: GraveGift[]; onClose: () => void; onSave: (v: Pick<GraveDonor, 'name' | 'tel' | 'conditions' | 'note' | 'files'>, rows: { id: string; ym: string; day?: number; amount: number; note?: string; files?: GraveFile[] }[], removed: string[]) => void }) {
  const [name, setName] = useState(donor?.name ?? '')
  const [tel, setTel] = useState(donor?.tel ?? '')
  const [cond, setCond] = useState(donor?.conditions ?? '')
  const [note, setNote] = useState(donor?.note ?? '')
  const [files, setFiles] = useState<GraveFile[]>(donor?.files ?? [])
  const blank = (): Row => { const n = todayISO(); return { id: newId('gg'), day: String(Number(n.slice(8))), month: Number(n.slice(5, 7)), year: Number(n.slice(0, 4)) + 543, amount: null, note: '', files: [] } }
  const [rows, setRows] = useState<Row[]>(() => gifts.length ? gifts.map((g) => ({ id: g.id, day: g.day ? String(g.day) : '', month: Number(g.ym.slice(5)), year: Number(g.ym.slice(0, 4)) + 543, amount: g.amount, note: g.note ?? '', files: g.files ?? [] })) : donor ? [] : [blank()])
  const [err, setErr] = useState('')
  const years = Array.from({ length: curBe() - 2560 + 2 }, (_, i) => 2560 + i).reverse()
  const upd = (id: string, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  return (
    <Sheet title={donor ? '✎ แก้ข้อมูลผู้ถวาย' : '＋ เพิ่มผู้ถวาย'} onClose={onClose}>
      <div className="field"><label htmlFor="gd-n">ชื่อผู้ถวาย</label><input id="gd-n" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!donor} /></div>
      <div className="field"><label htmlFor="gd-t">เบอร์โทร (ไม่บังคับ)</label><input id="gd-t" className="input" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} /></div>

      <b>💰 รายการถวาย ({rows.length} ครั้ง)</b>
      {rows.map((r, i) => (
        <div key={r.id} style={{ border: '1.5px solid #c3cbdb', borderRadius: 10, padding: '8px 10px', display: 'grid', gap: 6 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><b>ครั้งที่ {i + 1}</b><button type="button" className="mini" aria-label={`ลบครั้งที่ ${i + 1}`} onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>🗑 ลบ</button></div>
          <div className="row" style={{ gap: 8 }}>
            <div className="field" style={{ width: '4.5rem' }}><label htmlFor={`g-d${r.id}`}>วันที่</label><input id={`g-d${r.id}`} className="input" inputMode="numeric" placeholder="ไม่ระบุ" value={r.day} onChange={(e) => upd(r.id, { day: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></div>
            <div className="field grow"><label htmlFor={`g-m${r.id}`}>เดือน</label><select id={`g-m${r.id}`} className="input" value={r.month} onChange={(e) => upd(r.id, { month: Number(e.target.value) })}>{TH_MONTHS.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}</select></div>
            <div className="field" style={{ width: '6rem' }}><label htmlFor={`g-y${r.id}`}>ปี (พ.ศ.)</label><select id={`g-y${r.id}`} className="input" value={r.year} onChange={(e) => upd(r.id, { year: Number(e.target.value) })}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
          </div>
          <div className="field"><label htmlFor={`g-a${r.id}`}>จำนวนเงินที่ถวาย (บาท)</label><MoneyInput id={`g-a${r.id}`} value={r.amount} onChange={(v) => upd(r.id, { amount: v })} /></div>
          <div className="field"><label htmlFor={`g-n${r.id}`}>หมายเหตุของครั้งนี้</label><textarea id={`g-n${r.id}`} className="input" rows={2} maxLength={500} value={r.note} onChange={(e) => upd(r.id, { note: e.target.value })} placeholder="เช่น โอนเข้าบัญชี · ถวายเพื่อ …" /></div>
          <GraveFiles files={r.files} onChange={(f) => upd(r.id, { files: f })} canEdit label="สลิป/เอกสารของครั้งนี้" />
        </div>))}
      <button type="button" className="btn btn--block" onClick={() => setRows((r) => [...r, blank()])}>＋ เพิ่มรายการถวายอีกครั้ง</button>

      <div className="field"><label htmlFor="gd-c">เงื่อนไขการถวาย (ถ้ามี)</label><textarea id="gd-c" className="input" rows={4} value={cond} onChange={(e) => setCond(e.target.value)} placeholder="เช่น คริสตจักรให้สิทธิ์ใช้พื้นที่ … · สร้างสุสานพิเศษให้" /><button type="button" className="mini" style={{ marginTop: 4 }} onClick={() => setCond('ถวายให้เปล่า (ไม่มีเงื่อนไข)')}>ถวายให้เปล่า</button></div>
      <div className="field"><label htmlFor="gd-o">หมายเหตุ (ไม่บังคับ)</label><textarea id="gd-o" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <GraveFiles files={files} onChange={setFiles} canEdit label="ไฟล์แนบของผู้ถวาย (หนังสือยกมอบ สัญญา ฯลฯ ไม่จำกัดจำนวน)" />
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => {
        if (!name.trim()) return setErr('ใส่ชื่อ')
        for (const [i, r] of rows.entries()) {
          const d = Number(r.day)
          if (r.day && (d < 1 || d > 31)) return setErr(`ครั้งที่ ${i + 1}: วันที่ต้องอยู่ระหว่าง 1–31`)
          if (!r.amount || r.amount <= 0) return setErr(`ครั้งที่ ${i + 1}: ใส่จำนวนเงินที่ถวาย (หรือกด 🗑 ลบ)`)
        }
        const keep = new Set(rows.map((r) => r.id))
        onSave({ name: name.trim(), tel: tel.trim() || undefined, conditions: cond.trim() || undefined, note: note.trim() || undefined, files },
          rows.map((r) => ({ id: r.id, ym: makeYm(r.year, r.month), ...(r.day ? { day: Number(r.day) } : {}), amount: r.amount!, note: r.note.trim() || undefined, files: r.files })),
          gifts.filter((g) => !keep.has(g.id)).map((g) => g.id))
      }}>✓ บันทึก</button>
    </Sheet>
  )
}
