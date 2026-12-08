import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MemberAvatar from './MemberAvatar'

export interface PickOption { value: string; label: string; /** แสดงรูปหน้าชื่อ */ avatar?: { path?: string; member?: { formAt?: number; status?: string } | null }; /** ข้อความเล็กใต้ชื่อ เช่น ญาติ/เกี่ยวข้อง */ sub?: string }

/**
 * ตัวเลือกหลายรายการแบบป๊อปอัพ: ปุ่มเดียวบรรทัดเดียว (ไม่กินพื้นที่) → แตะแล้วมีรายการให้ติ๊กได้หลายอัน → “เสร็จ”
 * onAdd = เพิ่มรายการใหม่ในป๊อปอัพ (เก็บถาวรโดยเจ้าของข้อมูล) · onRemove = โหมด “ลบ” แสดงปุ่ม ✕ ที่แต่ละรายการ
 */
export default function MultiPick({ title, options, value, onChange, empty, id, onAdd, onRemove, onRename, addHint, allLabel, search, pending, onAddPending, reorder }: {
  /** จัดลำดับรายการ (▲▼) แล้วกด “บันทึกลำดับ” เพื่อเก็บถาวร */ reorder?: { onSave: (order: string[]) => void }
  /** ที่เลือกไว้แต่ยังไม่อยู่ในรายชื่อถาวร (เช่น เลือกจากทะเบียน) — ปุ่ม “＋ เพิ่ม” กดเพิ่มเก็บเข้ารายชื่อได้เมื่อไม่ได้พิมพ์ชื่อใหม่ */ pending?: string[]; onAddPending?: (names: string[]) => void
  /** ช่องค้นหาในป๊อปอัพ: พิมพ์แล้วแสดงรายชื่อจาก pool (เช่น ทะเบียนสมาชิก) ให้ติ๊กได้เลย · ไม่พิมพ์ = แสดงเฉพาะ options และที่เลือกไว้ */ search?: { find: (q: string) => PickOption[]; placeholder?: string }
  /** แก้ไขชื่อรายการ (เก่า → ใหม่) */ onRename?: (oldName: string, newName: string) => void
  /** แถวแรกในป๊อปอัพ “ทุก…” (ติ๊กอยู่เมื่อยังไม่ได้เลือกรายการใด · แตะ = ล้างที่เลือกทั้งหมด) */ allLabel?: string; title: string; options: PickOption[]; value: string[]; onChange: (v: string[]) => void; empty: string; id?: string
  onAdd?: (name: string) => void; onRemove?: (value: string) => void; addHint?: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [del, setDel] = useState(false)
  const [ed, setEd] = useState(false)
  const [ro, setRo] = useState(false)
  const [draft, setDraft] = useState<string[]>([])
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v
  const shown = value.length === 0 ? empty : value.length <= 2 ? value.map(labelOf).join(', ') : `${value.length} รายการ · ${labelOf(value[0])} …`
  useEffect(() => {
    if (!open) return
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [open])
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const add = () => { const n = name.trim(); if (!n) { if (pending?.length && onAddPending) onAddPending(pending); return } if (!onAdd) return; onAdd(n); setName('') }
  // รายการที่เลือกไว้แต่ไม่อยู่ในตัวเลือกแล้ว (เช่น บันทึกเก่า) ยังติ๊กให้เห็น
  const [q, setQ] = useState('')
  const term = (q.trim() || (search ? name.trim() : '')).toLowerCase() // พิมพ์ในช่องเพิ่มชื่อก็ค้นจากทะเบียนให้เหมือนกัน
  const base: PickOption[] = [...options, ...value.filter((v) => !options.some((o) => o.value === v)).map((v): PickOption => ({ value: v, label: v }))]
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => { if (term && listRef.current) listRef.current.scrollTop = 0 }, [term])
  const hits = search && term ? search.find(q) : []
  const rowsQ = search && term ? [...hits, ...base.filter((o) => o.label.toLowerCase().includes(term) && !hits.some((h) => h.value === o.value))] : base
  const rows = ro ? draft.map((v) => base.find((o) => o.value === v)).filter((o): o is PickOption => !!o) : rowsQ
  const move = (i: number, d: -1 | 1) => setDraft((xs) => { const j = i + d; if (j < 0 || j >= xs.length) return xs; const n = [...xs]; [n[i], n[j]] = [n[j], n[i]]; return n })
  return (
    <>
      <button type="button" id={id} className="input mpick__btn" aria-haspopup="dialog" aria-label={`${title}: ${shown}`} onClick={() => setOpen(true)}>
        <span className="mpick__txt">{shown}</span><span aria-hidden="true">▾</span>
      </button>
      {open && createPortal(
        <div className="mpick no-print" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="mpick__card">
            <div className="row row--between"><b>{title}{value.length ? ` · เลือกแล้ว ${value.length}` : ''}</b>{value.length > 0 && <button type="button" className="mini" onClick={() => onChange([])}>ล้าง</button>}</div>
            {search && !ro && <input aria-label="ค้นหา" className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={search.placeholder ?? 'พิมพ์ชื่อเพื่อค้นหา'} />}
            <ul className="mpick__list" ref={listRef}>
              {allLabel && (
                <li><label className="mpick__row mpick__row--all"><input type="checkbox" checked={value.length === 0} onChange={() => { if (value.length > 0) onChange([]) }} /><span><b>{allLabel}</b></span></label></li>
              )}
              {rows.map((o) => (
                <li key={o.value}>
                  <label className="mpick__row"><input type="checkbox" checked={value.includes(o.value)} onChange={() => { toggle(o.value); if (search && name.trim()) setName('') }} />{o.avatar && <MemberAvatar path={o.avatar.path} name={o.value} size={40} member={o.avatar.member} />}<span>{o.label}{o.sub && <><br /><small className="muted">{o.sub}</small></>}</span></label>
                  {ro && <span className="row" style={{ gap: 4, flex: 'none' }}><button type="button" className="mini" aria-label={`เลื่อน ${o.label} ขึ้น`} onClick={() => move(draft.indexOf(o.value), -1)}>▲</button><button type="button" className="mini" aria-label={`เลื่อน ${o.label} ลง`} onClick={() => move(draft.indexOf(o.value), 1)}>▼</button></span>}
                  {ed && onRename && <button type="button" className="chip__x" aria-label={`แก้ชื่อ ${o.label}`} onClick={() => { const n = window.prompt(`แก้ชื่อ “${o.label}” เป็น`, o.label); if (n && n.trim() && n.trim() !== o.value) { onRename(o.value, n.trim()); onChange(value.map((x) => (x === o.value ? n.trim() : x))) } }}>✎</button>}
                  {del && onRemove && <button type="button" className="chip__x" aria-label={`ลบ ${o.label} ออกจากรายชื่อ`} onClick={() => { onRemove(o.value); onChange(value.filter((x) => x !== o.value)) }}>✕</button>}
                </li>
              ))}
              {rows.length === 0 && <li className="muted small" style={{ padding: '0.6rem' }}>{search && term ? 'ไม่พบชื่อนี้ — พิมพ์ชื่อใหม่ในช่องด้านล่างแล้วกด เพิ่ม ได้' : search ? 'พิมพ์ชื่อในช่องค้นหาด้านบนเพื่อเลือกจากทะเบียนสมาชิก' : 'ยังไม่มีรายชื่อ — เพิ่มด้านล่าง'}</li>}
            </ul>
            {onAdd && (
              <div className="pvadd2">
                <input aria-label="เพิ่มชื่อใหม่" className="input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder={addHint ?? 'พิมพ์ชื่อใหม่'} />
                <button type="button" className="btn btn--gold" disabled={!name.trim() && !(pending?.length && onAddPending)} onClick={add}>{!name.trim() && pending?.length && onAddPending ? `＋ เพิ่มที่เลือก (${pending.length})` : '＋ เพิ่ม'}</button>
              </div>
            )}
            <div className="row row--between">
              <span className="row" style={{ gap: 6 }}>
                {reorder && !ro && <button type="button" className="mini" onClick={() => { setDraft(base.map((o) => o.value)); setRo(true); setEd(false); setDel(false) }}>↕ จัดลำดับ</button>}
                {ro && <button type="button" className="mini" onClick={() => setRo(false)}>ยกเลิกการจัด</button>}
                {onRename && <button type="button" className={`mini${ed ? ' on' : ''}`} aria-pressed={ed} onClick={() => { setEd((v) => !v); setDel(false) }}>{ed ? 'เลิกแก้' : '✎ แก้ชื่อ'}</button>}
                {onRemove && <button type="button" className={`mini${del ? ' on' : ''}`} aria-pressed={del} onClick={() => { setDel((v) => !v); setEd(false) }}>{del ? 'เลิกลบ' : '🗑 ลบชื่อ'}</button>}
              </span>
              {ro ? <button type="button" className="btn btn--gold" onClick={() => { reorder?.onSave(draft); setRo(false) }}>✓ บันทึกลำดับ</button> : <button type="button" className="btn btn--gold" onClick={() => setOpen(false)}>เสร็จ</button>}
            </div>
          </div>
        </div>, document.body)}
    </>
  )
}
