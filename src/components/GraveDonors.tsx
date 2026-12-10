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
  const [gform, setGform] = useState<{ donor: string; gift: GraveGift | null } | null>(null)
  const sel = donors.find((d) => d.id === open)
  const sorted = useMemo(() => [...donors].sort((a, c) => total(c.id) - total(a.id)), [donors, by]) // eslint-disable-line react-hooks/exhaustive-deps
  const all = gifts.reduce((n, g) => n + g.amount, 0)
  const delDonor = (d: GraveDonor) => { if (!confirm(`ลบผู้ถวาย “${d.name}” และรายการถวายทั้งหมด?`)) return; for (const g of by.get(d.id) ?? []) gStore.remove(g.id); dStore.remove(d.id); setOpen(null) }
  return (
    <section aria-label="ผู้ถวาย">
      <div className="row" style={{ gap: 6, alignItems: 'center', margin: '0.25rem 0' }}>
        <span style={{ border: '1.5px solid #1e8e3e', borderRadius: 999, padding: '3px 10px', background: '#f1faf4', color: '#0b6b2e', fontSize: 13 }}>🙏 <b>{donors.length}</b> ท่าน · ถวายรวม <b>{b(all)}</b></span>
        <span className="grow" />
        {canEdit && <button type="button" className="mini" style={{ fontSize: 16 }} aria-label="ย้ายจากรายชื่อผู้ซื้อ" title="ย้ายจากรายชื่อผู้ซื้อ" onClick={() => setMig(true)}>⇄</button>}
        {canEdit && <button type="button" className="mini" style={{ fontSize: 18 }} aria-label="เพิ่มผู้ถวาย" title="เพิ่มผู้ถวาย" onClick={() => setDform('new')}>＋</button>}
      </div>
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
          {canEdit && <button type="button" className="btn btn--gold btn--block" onClick={() => setGform({ donor: sel.id, gift: null })}>＋ บันทึกการถวาย (วันที่ · เดือน · จำนวนเงิน · หมายเหตุ · ไฟล์)</button>}
          <b>รายการถวาย (ล่าสุดอยู่บน)</b>
          {(by.get(sel.id) ?? []).length === 0 && <p className="muted small" style={{ margin: 0 }}>ยังไม่มีรายการถวาย — กดปุ่ม ＋ ด้านบนเพื่อบันทึกวันที่และจำนวนเงิน</p>}
          {(by.get(sel.id) ?? []).map((g) => (
            <button key={g.id} type="button" style={card} disabled={!canEdit} onClick={() => setGform({ donor: sel.id, gift: g })}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span>{g.day ? `${g.day} ` : ''}{ymLabel(g.ym)}</span><b style={{ color: '#0b6b2e' }}>{b(g.amount)}</b></div>
              {g.note && <div className="small" style={{ whiteSpace: 'pre-wrap' }}>📝 {g.note}</div>}
              {(g.files?.length ?? 0) > 0 && <div className="muted small">📎 {g.files!.length} ไฟล์</div>}
            </button>))}
          {sel.conditions && <div style={{ border: '1.5px solid #c9a227', borderRadius: 10, padding: '8px 10px', background: '#fffbea', whiteSpace: 'pre-wrap' }}><b>เงื่อนไขการถวาย</b><br />{sel.conditions}</div>}
          {sel.note && <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>📝 {sel.note}</p>}
          <GraveFiles files={sel.files ?? []} onChange={(f) => dStore.put([{ ...sel, files: f, updated: 0 }])} canEdit={canEdit} label="ไฟล์แนบ (หนังสือยกมอบที่ดิน สัญญา เอกสารเงื่อนไข ฯลฯ)" />
          {canEdit && <>
            <button type="button" className="btn btn--block" onClick={() => setDform(sel)}>✎ แก้เงื่อนไข/ข้อมูลผู้ถวาย</button>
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
      {dform && <DonorForm donor={dform === 'new' ? null : dform} onClose={() => setDform(null)} onSave={(v) => { const id = dform === 'new' ? newId('gd') : dform.id; dStore.put([{ ...(dform === 'new' ? {} : dform), ...v, id, updated: 0 } as GraveDonor]); setDform(null); setOpen(id) }} />}
      {gform && <GiftForm gift={gform.gift} onClose={() => setGform(null)}
        onSave={(v) => { gStore.put([{ ...(gform.gift ?? {}), ...v, id: gform.gift?.id ?? newId('gg'), donorId: gform.donor, updated: 0 } as GraveGift]); setGform(null) }}
        onDelete={gform.gift ? () => { if (confirm('ลบรายการถวายนี้?')) { gStore.remove(gform.gift!.id); setGform(null) } } : undefined} />}
    </section>
  )
}

function DonorForm({ donor, onClose, onSave }: { donor: GraveDonor | null; onClose: () => void; onSave: (v: Pick<GraveDonor, 'name' | 'tel' | 'conditions' | 'note' | 'files'>) => void }) {
  const [name, setName] = useState(donor?.name ?? '')
  const [tel, setTel] = useState(donor?.tel ?? '')
  const [cond, setCond] = useState(donor?.conditions ?? '')
  const [note, setNote] = useState(donor?.note ?? '')
  const [files, setFiles] = useState<GraveFile[]>(donor?.files ?? [])
  const [err, setErr] = useState('')
  return (
    <Sheet title={donor ? '✎ แก้ข้อมูลผู้ถวาย' : '＋ เพิ่มผู้ถวาย'} onClose={onClose}>
      <div className="field"><label htmlFor="gd-n">ชื่อผู้ถวาย</label><input id="gd-n" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field"><label htmlFor="gd-t">เบอร์โทร (ไม่บังคับ)</label><input id="gd-t" className="input" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} /></div>
      <div className="field"><label htmlFor="gd-c">เงื่อนไขการถวาย (ถ้ามี)</label><textarea id="gd-c" className="input" rows={4} value={cond} onChange={(e) => setCond(e.target.value)} placeholder="เช่น คริสตจักรให้สิทธิ์ใช้พื้นที่ … · สร้างสุสานพิเศษให้" /><button type="button" className="mini" style={{ marginTop: 4 }} onClick={() => setCond('ถวายให้เปล่า (ไม่มีเงื่อนไข)')}>ถวายให้เปล่า</button></div>
      <div className="field"><label htmlFor="gd-o">หมายเหตุ (ไม่บังคับ)</label><textarea id="gd-o" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <GraveFiles files={files} onChange={setFiles} canEdit label="ไฟล์แนบ (ไม่จำกัดจำนวน)" />
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => { if (!name.trim()) return setErr('ใส่ชื่อ'); onSave({ name: name.trim(), tel: tel.trim() || undefined, conditions: cond.trim() || undefined, note: note.trim() || undefined, files }) }}>✓ บันทึก</button>
    </Sheet>
  )
}

function GiftForm({ gift, onClose, onSave, onDelete }: { gift: GraveGift | null; onClose: () => void; onSave: (v: { ym: string; day?: number; amount: number; note?: string; files: GraveFile[] }) => void; onDelete?: () => void }) {
  const base = gift?.ym ?? todayISO().slice(0, 7)
  const [year, setYear] = useState(Number(base.slice(0, 4)) + 543)
  const [month, setMonth] = useState(Number(base.slice(5)))
  const [day, setDay] = useState(gift?.day ? String(gift.day) : '')
  const [amount, setAmount] = useState<number | null>(gift?.amount ?? null)
  const [note, setNote] = useState(gift?.note ?? '')
  const [files, setFiles] = useState<GraveFile[]>(gift?.files ?? [])
  const [err, setErr] = useState('')
  const years = Array.from({ length: curBe() - 2560 + 2 }, (_, i) => 2560 + i).reverse()
  return (
    <Sheet title={gift ? '✎ แก้การถวาย' : '＋ บันทึกการถวาย'} onClose={onClose}>
      <div className="row" style={{ gap: 8 }}>
        <div className="field" style={{ width: '5rem' }}><label htmlFor="gg-d">วันที่</label><input id="gg-d" className="input" inputMode="numeric" placeholder="ไม่ระบุ" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, '').slice(0, 2))} /></div>
        <div className="field grow"><label htmlFor="gg-m">เดือน</label><select id="gg-m" className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{TH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
        <div className="field" style={{ width: '6rem' }}><label htmlFor="gg-y">ปี (พ.ศ.)</label><select id="gg-y" className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="gg-a">จำนวนเงินที่ถวาย (บาท)</label><MoneyInput id="gg-a" value={amount} onChange={setAmount} autoFocus /></div>
      <div className="field"><label htmlFor="gg-n">หมายเหตุของครั้งนี้</label><textarea id="gg-n" className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น โอนเข้าบัญชี · ถวายเพื่อ … · ผู้รับ" /></div>
      <GraveFiles files={files} onChange={setFiles} canEdit label="สลิป/ใบเสร็จ/เอกสารของครั้งนี้" />
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => {
        const d = Number(day)
        if (day && (d < 1 || d > 31)) return setErr('วันที่ต้องอยู่ระหว่าง 1–31')
        if (!amount || amount <= 0) return setErr('ใส่จำนวนเงินที่ถวาย')
        onSave({ ym: makeYm(year, month), ...(day ? { day: d } : {}), amount, note: note.trim() || undefined, files })
      }}>✓ บันทึก</button>
      {onDelete && <button type="button" className="btn btn--block" onClick={onDelete}>🗑 ลบรายการนี้</button>}
    </Sheet>
  )
}
