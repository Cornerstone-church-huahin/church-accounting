import { useRef, useState } from 'react'
import Sheet from './Sheet'
import MemberAvatar from './MemberAvatar'
import { useChurchMembers, usePeople } from '../lib/data'
import { newId } from '../lib/money'
import CatalogManager from './CatalogManager'

/** เลือกชื่อผู้วางบิล/ผู้สำรองจ่ายจากรายชื่อที่เคยกรอก — เพิ่ม/แก้ชื่อ/ลบได้ทันทีใต้ช่อง (ใช้ซ้ำได้ทุกใบ) */
export default function PersonField({ id, value, onChange, label = 'ผู้วางบิล / ผู้สำรองจ่าย' }: { id: string; value: string; onChange: (v: string) => void; label?: string }) {
  const people = usePeople()
  const members = useChurchMembers()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  /** รูปจากทะเบียนสมาชิก: จับคู่ชื่อตรงกับชื่อหรือชื่อเล่นของสมาชิก (ไม่มี = ตัวอักษรย่อ) */
  const photoOf = (n: string) => { const k = n.replace(/^(นางสาว|นาง|นาย|คุณ|มน\.|ผป\.)\s*/, '').trim(); return members.items.find((m) => !m.deleted && m.photoPath && (m.name.replace(/^(นางสาว|นาง|นาย|คุณ)\s*/, '').trim() === k || m.name.trim() === n || (m.nick ?? '').trim() === k))?.photoPath }
  const pick = (n: string) => { onChange(n); setOpen(false); setQ('') }
  const added = useRef('')
  const list = [...people.items].sort((a, b) => a.name.localeCompare(b.name, 'th'))
  const options = value && !list.some((p) => p.name === value) ? [...list.map((p) => p.name), value] : list.map((p) => p.name)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" id={id} className="input grow" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(true)} aria-label={`เลือก${label}`}>
          {value ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><MemberAvatar path={photoOf(value)} name={value} size={28} /><b>{value}</b></span> : <span className="muted">— ไม่ระบุ — แตะเพื่อเลือก</span>}
        </button>
        {value && <button type="button" className="mini" aria-label="ล้างชื่อ" onClick={() => onChange('')}>✕</button>}
      </div>
      {open && (
        <Sheet title={`เลือก${label}`} onClose={() => { setOpen(false); setQ('') }}>
          <div className="field"><label htmlFor={`${id}-q`}>พิมพ์ค้นหาชื่อ</label><input id={`${id}-q`} className="input" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
          <button type="button" className="btn btn--block" style={{ textAlign: 'left', marginBottom: 6 }} onClick={() => pick('')}><span className="muted">— ไม่ระบุ —</span></button>
          {options.filter((n) => !q.trim() || n.toLowerCase().includes(q.trim().toLowerCase())).map((n) => (
            <button key={n} type="button" className="btn btn--block" style={{ textAlign: 'left', marginBottom: 6, borderColor: n === value ? '#1a56db' : undefined }} onClick={() => pick(n)}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}><MemberAvatar path={photoOf(n)} name={n} size={34} /><b>{n}</b></span>
            </button>))}
          <p className="small muted">เพิ่ม/แก้ชื่อ/ลบ ทำได้ที่ตัวจัดการชื่อใต้ช่อง · ชื่อที่บันทึกในรายการแล้วจะไม่เปลี่ยนตามเมื่อแก้ชื่อทีหลัง</p>
        </Sheet>
      )}
      <CatalogManager noun="ชื่อ" items={list.map((p) => ({ id: p.id, name: p.name }))} onAdded={() => onChange(added.current)} ops={{
        add: (name) => {
          const n = name.trim()
          if (!n) return { error: 'พิมพ์ชื่อก่อน' }
          if (list.some((p) => p.name === n)) return { error: `มี “${n}” อยู่แล้ว` }
          added.current = n
          const rec = { id: newId('pp'), name: n, updated: 0 }
          return people.put([rec]) ? { id: rec.id } : { error: 'สิทธิ์ของท่านเพิ่มไม่ได้' }
        },
        rename: (pid, cur) => { const n = prompt('แก้ชื่อ', cur)?.trim(); const x = people.items.find((p) => p.id === pid); if (n && x && n !== cur) { people.put([{ ...x, name: n }]); if (value === cur) onChange(n) } },
        remove: (pid, nm) => { if (confirm(`ลบชื่อ “${nm}” ออกจากรายชื่อ?\n(รายการที่บันทึกไว้แล้วยังคงชื่อเดิม)`)) people.remove(pid) },
      }} />
    </div>
  )
}
