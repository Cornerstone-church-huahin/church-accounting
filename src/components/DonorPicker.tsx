import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import MemberAvatar from './MemberAvatar'
import { useChurchMembers, useDonorExts, useDonors } from '../lib/data'
import { newId } from '../lib/money'

const clean = (s: string) => s.replace(/^place:/, '').trim()
export interface DonorRef { id: string; name: string; nick?: string; from: 'donor' | 'member' | 'ext'; code?: string; /** รูปสมาชิก (ถ้ามี) */ photoPath?: string }

/** รายชื่อผู้ถวายทั้งหมด = ผู้ถวายที่เพิ่มเอง + ทะเบียนสมาชิก (ถ้าเครื่องนี้เห็นทะเบียน) · ใช้ id เดียวกับที่เก็บใน IncomeEntry.donorId */
export function useDonorDirectory() {
  const ds = useDonors(), ms = useChurchMembers(), xs = useDonorExts()
  const list = useMemo<DonorRef[]>(() => [
    ...ds.items.filter((d) => !d.deleted).map((d) => ({ id: d.id, name: clean(d.name), nick: d.nick, from: 'donor' as const })),
    ...ms.items.filter((m) => !m.deleted && clean(m.name)).map((m) => ({ id: m.id, name: clean(m.name), nick: m.nick, from: 'member' as const, code: (m.code ?? '').trim() || undefined, photoPath: m.photoPath })),
    ...xs.items.filter((x) => !x.deleted && clean(x.name)).map((x) => ({ id: x.id, name: clean(x.name), from: 'ext' as const, code: x.code })),
  ], [ds.items, ms.items, xs.items])
  /** รหัสสมาชิก/รหัสผู้ถวายภายนอกของประวัติเดิม → ชื่อในระบบปัจจุบัน (ชื่อใหม่ชนะชื่อเก่าเสมอ) */
  const byCode = (code: string) => list.find((x) => x.code === code)
  const nameOf = (id?: string) => (id ? list.find((x) => x.id === id)?.name ?? '' : '')
  return { list, nameOf, byCode, add: (name: string, extra?: { nick?: string; tel?: string }) => { const id = newId('dn'); const ok = ds.put([{ id, updated: 0, name: name.trim(), ...(extra?.nick ? { nick: extra.nick } : {}), ...(extra?.tel ? { tel: extra.tel } : {}) }]); return ok ? id : null } }
}

/** ช่องเลือกผู้ถวายในฟอร์มรายรับ: แตะ → ป๊อปอัพค้นหา เลือก หรือเพิ่มชื่อใหม่ (เก็บไว้ใช้ครั้งต่อไป/แดชบอร์ดผู้ถวาย) */
export default function DonorPicker({ value, onChange }: { value: string; onChange: (id: string, name?: string) => void }) {
  const dir = useDonorDirectory()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState('')
  const found = useMemo(() => { const k = q.trim().toLowerCase(); return (k ? dir.list.filter((x) => x.name.toLowerCase().includes(k) || (x.nick ?? '').toLowerCase().includes(k)) : dir.list).slice(0, 40) }, [dir.list, q])
  const pick = (id: string, name?: string) => { onChange(id, name ?? dir.nameOf(id)); setOpen(false); setQ(''); setMsg('') }
  const addNew = () => { const n = q.trim(); if (!n) return; const id = dir.add(n); if (!id) return setMsg('เพิ่มชื่อไม่ได้ (ไม่มีสิทธิ์บันทึก)'); pick(id, n) }
  const exact = dir.list.some((x) => x.name === q.trim())
  return (
    <div className="field">
      <label>ชื่อผู้ถวาย</label>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="input grow" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(true)} aria-label="เลือกชื่อผู้ถวาย">{value ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{dir.list.find((x) => x.id === value)?.from === 'member' && <MemberAvatar path={dir.list.find((x) => x.id === value)?.photoPath} name={dir.nameOf(value)} size={30} />}{dir.nameOf(value) || '(ชื่อไม่พบ)'}</span> : <span className="muted">แตะเพื่อเลือก / ค้นหา / เพิ่มชื่อ</span>}</button>
        {value && <button type="button" className="mini" aria-label="ล้างชื่อผู้ถวาย" onClick={() => onChange('')}>✕</button>}
      </div>
      {open && (
        <Sheet title="เลือกผู้ถวาย" onClose={() => setOpen(false)}>
          <div className="field"><label htmlFor="dp-q">พิมพ์ค้นหาชื่อ หรือพิมพ์ชื่อใหม่เพื่อเพิ่ม</label><input id="dp-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="ชื่อ / ชื่อเล่น" /></div>
          {msg && <p className="err">{msg}</p>}
          {q.trim() && !exact && <button type="button" className="btn btn--gold btn--block" style={{ marginBottom: 8 }} onClick={addNew}>➕ เพิ่มชื่อ “{q.trim()}” เป็นผู้ถวายใหม่</button>}
          {found.length === 0 && <p className="muted">ยังไม่มีรายชื่อ — พิมพ์ชื่อแล้วกดเพิ่ม</p>}
          {found.map((x) => <button key={x.id} type="button" className="btn btn--block" style={{ textAlign: 'left', marginBottom: 6, borderColor: x.id === value ? '#1a56db' : undefined }} onClick={() => pick(x.id)}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>{x.from === 'member' && <MemberAvatar path={x.photoPath} name={x.name} size={44} />}<span><b>{x.name}</b>{x.nick ? ` (${x.nick})` : ''}{x.from === 'member' && <small className="muted"> · ทะเบียนสมาชิก</small>}{x.from === 'ext' && <small className="muted"> · ผู้ถวายภายนอก</small>}</span></span></button>)}
        </Sheet>
      )}
    </div>
  )
}
