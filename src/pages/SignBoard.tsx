import { useEffect, useRef, useState } from 'react'
import { BoardNotice } from './Record'
import { getMe } from '../lib/access'
import { useMembers, useRole } from '../lib/members'
import { monthName, monthOf, sundaysOf, todayISO, weekRange } from '../lib/money'

/**
 * ✍️ เซ็นเอกสารออนไลน์ — “ต้นแบบ (ไกด์)”: เอกสาร = ใบบอร์ดของแต่ละสัปดาห์
 * ① เลือกชื่อผู้ลงนาม (แอดมินตั้งรายชื่อ/ดึงจากรายชื่อในแอป) · ② เลือกตำแหน่ง (แอดมินเพิ่ม/แก้/ลบตำแหน่งได้) · ③ ช่องเซ็นช่องเดียว → บันทึก → ลายเซ็นไปอยู่ในตำแหน่งที่เลือก
 * แต่ละคนใช้ได้เฉพาะชื่อของตนเอง · ลงแล้วแก้ไขซ้ำได้เฉพาะเจ้าของชื่อ · ต้นแบบนี้เก็บในเครื่องนี้เท่านั้น
 */
type Slot = { id: string; label: string }
type Signer = { id: string; name: string; mid?: string } // mid = รหัสผู้ใช้ในแอป (ถ้าดึงมาจากรายชื่อ)
type Sig = { by: string; name: string; img: string; at: number; first?: number }
/** แก้ไข/ลบลายเซ็นได้ไม่เกิน 24 ชม. นับจากครั้งแรกที่เซ็น · เกินแล้วถือเป็นหลักฐาน (แอดมินปลดล็อกให้เซ็นใหม่ได้) */
const LOCK_MS = 24 * 3600 * 1000
const lockedSig = (g?: Sig) => !!g && Date.now() - (g.first ?? g.at) > LOCK_MS
type Store = { signers: Signer[]; slots: Slot[]; signs: Record<string, Record<string, Sig>> } // signs[วันอาทิตย์][slotId]
const DEFAULT_SLOTS: Slot[] = [
  { id: 'count', label: 'ผู้นับเงิน' }, { id: 'deposit', label: 'ผู้นำฝาก' }, { id: 'wd1', label: 'ผู้ถอนเงิน คนที่ 1' },
  { id: 'wd2', label: 'ผู้ถอนและนำจ่าย' }, { id: 'treas', label: 'เหรัญญิก (ผู้บันทึก)' }, { id: 'appr', label: 'ผู้อนุมัติตรวจสอบ' },
]
const DEFAULT_SIGNERS: Signer[] = Array.from({ length: 8 }, (_, i) => ({ id: `s${i + 1}`, name: `ผู้มีอำนาจ ${i + 1}` }))
const KEY = 'acct.signproto.v3'
const load = (): Store => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (r?.signers && r?.slots) return r } catch { /* ignore */ } return { signers: DEFAULT_SIGNERS, slots: DEFAULT_SLOTS, signs: {} } }
const keep = (s: Store) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* ignore */ } }
const when = (at: number) => new Date(at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' น.'
const uid = () => Math.random().toString(36).slice(2, 8)

/** ตัดขอบว่างรอบลายเซ็นให้พอดีเส้นหมึก (เหลือขอบเล็กน้อย) → ภาพกระชับ วางในช่องลงนามได้พอดีทุกขนาด */
function trimmed(c: HTMLCanvasElement): string {
  const g = c.getContext('2d')!, { width: w, height: h } = c, d = g.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) return c.toDataURL('image/png')
  const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad)
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1
  o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height)
  return o.toDataURL('image/png')
}

/** ช่องเซ็นช่องเดียว (ใหญ่) · onChange ส่งภาพ PNG เมื่อเซ็น / null เมื่อล้าง */
function Pad({ onChange }: { onChange: (img: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  useEffect(() => { const g = ref.current!.getContext('2d')!; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0b1f4d' }, [])
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const c = ref.current!, r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height } }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const g = ref.current!.getContext('2d')!, p = pos(e); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 0.1, p.y + 0.1); g.stroke() }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const g = ref.current!.getContext('2d')!, p = pos(e); g.lineTo(p.x, p.y); g.stroke() }
  const up = () => { if (!drawing.current) return; drawing.current = false; onChange(trimmed(ref.current!)) }
  const clear = () => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); onChange(null) }
  return (
    <div>
      <canvas ref={ref} width={700} height={360} aria-label="ช่องเซ็นชื่อ" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ width: '100%', height: 220, border: '2px dashed #14264a', borderRadius: 12, background: '#fff', touchAction: 'none' }} />
      <button type="button" className="mini" onClick={clear}>🧹 ล้างลายเซ็น</button>
    </div>
  )
}

export default function SignBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const isAdmin = useRole() === 'admin'
  const mem = useMembers()
  const me = getMe()
  const today = todayISO()
  const [m, setM] = useState(() => (Number(today.slice(0, 4)) === year ? monthOf(today) : 1))
  const [st, setSt] = useState<Store>(load)
  const [panel, setPanel] = useState<'' | 'name' | 'slot'>('') // แผงเพิ่มชื่อ/ตำแหน่ง (แอดมิน)
  const [msg, setMsg] = useState('')
  const [wk, setWk] = useState('')
  const [who, setWho] = useState('')
  const [slotId, setSlotId] = useState('')
  const [img, setImg] = useState<string | null>(null)
  const [padKey, setPadKey] = useState(0)
  const [add, setAdd] = useState('')
  const weeks = sundaysOf(year).filter((d) => monthOf(d) === m)
  const week = weeks.includes(wk) ? wk : (weeks.includes(today) ? today : weeks[0] ?? '')
  const signs = st.signs[week] ?? {}
  const put = (next: Store) => { setSt(next); keep(next) }
  const isMine = (s: Signer) => !!me && ((!!s.mid && s.mid === me.id) || (!!me.name && s.name.trim() === me.name.trim()))
  const canUse = (s: Signer) => isMine(s) || isAdmin // แอดมินเซ็นแทนได้ทุกชื่อ · ผู้ใช้อื่นเซ็นได้เฉพาะชื่อตนเอง (ผู้ใช้อื่นเซ็นผ่านลิงก์ — ยังไม่เปิดใช้)
  const signer = st.signers.find((x) => x.id === who)
  const slotOf = (s: Signer) => st.slots.find((x) => signs[x.id]?.by === s.id)?.id
  const mySlot = signer ? slotOf(signer) : undefined
  const myLocked = !!mySlot && lockedSig(signs[mySlot])
  const chosen = slotId || mySlot || ''
  const slotLabel = (id: string) => st.slots.find((x) => x.id === id)?.label ?? id
  const reset = () => { setImg(null); setPadKey((k) => k + 1) }
  const save = () => {
    if (!signer || !canUse(signer)) return setMsg('เซ็นได้เฉพาะชื่อของตนเองเท่านั้น')
    if (myLocked) return setMsg('เกิน 24 ชั่วโมงแล้ว — ลายเซ็นนี้ถือเป็นหลักฐาน แก้ไขไม่ได้ (ติดต่อแอดมินเพื่อปลดล็อก)')
    if (!chosen) return setMsg('เลือกตำแหน่งที่จะเซ็นก่อน')
    if (!img) return setMsg('เซ็นชื่อในช่องก่อน แล้วจึงกดบันทึก')
    if (signs[chosen] && signs[chosen].by !== signer.id) return setMsg(`ตำแหน่ง “${slotLabel(chosen)}” มีผู้เซ็นแล้ว (${signs[chosen].name})`)
    if (mySlot && mySlot !== chosen) return setMsg(`ชื่อนี้เซ็นไว้ที่ “${slotLabel(mySlot)}” แล้ว — ลบลายเซ็นเดิมก่อนถ้าจะย้ายตำแหน่ง`)
    setMsg('')
    put({ ...st, signs: { ...st.signs, [week]: { ...signs, [chosen]: { by: signer.id, name: signer.name, img, at: Date.now(), first: signs[chosen]?.first ?? signs[chosen]?.at ?? Date.now() } } } })
    setSlotId(''); reset(); setMsg('✓ บันทึกลายเซ็นแล้ว (กลับมาแก้ไขซ้ำได้โดยเลือกชื่อเดิม)')
  }
  const removeSig = () => {
    if (!signer || !canUse(signer) || !mySlot) return
    if (myLocked) return setMsg('เกิน 24 ชั่วโมงแล้ว — ลบเองไม่ได้ (ติดต่อแอดมิน)')
    if (!window.confirm('ลบลายเซ็นของคุณในเอกสารนี้?')) return
    const { [mySlot]: _x, ...rest } = signs
    void _x
    put({ ...st, signs: { ...st.signs, [week]: rest } }); reset(); setMsg('')
  }
  // แอดมินจัดการรายชื่อ/ตำแหน่ง
  const renameSigner = (id: string, name: string) => put({ ...st, signers: st.signers.map((x) => (x.id === id ? { ...x, name } : x)) })
  const delSigner = (id: string) => { if (window.confirm('ลบชื่อนี้ออกจากรายชื่อผู้ลงนาม?')) { put({ ...st, signers: st.signers.filter((x) => x.id !== id) }); if (who === id) setWho('') } }
  const addSigner = (name: string, mid?: string) => { if (name.trim()) put({ ...st, signers: [...st.signers, { id: uid(), name: name.trim(), mid }] }) }
  const renameSlot = (id: string, label: string) => put({ ...st, slots: st.slots.map((x) => (x.id === id ? { ...x, label } : x)) })
  const delSlot = (id: string) => { if (window.confirm('ลบตำแหน่งนี้? (ลายเซ็นที่เซ็นไว้ในตำแหน่งนี้จะไม่แสดง)')) put({ ...st, slots: st.slots.filter((x) => x.id !== id) }) }
  const addSlot = () => { const l = window.prompt('ชื่อตำแหน่งใหม่'); if (l?.trim()) put({ ...st, slots: [...st.slots, { id: uid(), label: l.trim() }] }) }
  const unlock = (slot: string) => { if (!isAdmin || !window.confirm(`แอดมินปลดล็อก: ลบลายเซ็นช่อง “${slotLabel(slot)}” เพื่อให้เจ้าของชื่อเซ็นใหม่?`)) return; const { [slot]: _x, ...rest } = signs; void _x; put({ ...st, signs: { ...st.signs, [week]: rest } }) }
  const done = st.slots.filter((x) => signs[x.id]).length
  const ico: React.CSSProperties = { border: '1px solid #c9cfdd', borderRadius: 8, background: '#fff', padding: '1px 6px', cursor: 'pointer', fontSize: 14 }
  const existing = mySlot ? signs[mySlot] : undefined
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack}>‹ กลับ</button>}
      <h2 className="dash__h">✍️ เซ็น/ติดบอร์ด <small className="muted">(ต้นแบบ · เก็บในเครื่องนี้)</small></h2>
      <div className="row" style={{ gap: 8, margin: '6px 0' }}>
        <select className="input" style={{ flex: 1 }} aria-label="เลือกเดือน" value={m} onChange={(e) => { setM(Number(e.target.value)); setWk(''); reset(); setSlotId('') }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k} · {monthName(k)}</option>)}
        </select>
        <select className="input" style={{ flex: 1 }} aria-label="เลือกสัปดาห์" value={week} onChange={(e) => { setWk(e.target.value); reset(); setSlotId('') }}>
          {weeks.map((d, i) => <option key={d} value={d}>สัปดาห์ที่ {i + 1} · {weekRange(d)}</option>)}
        </select>
      </div>
      {!week ? <p className="empty">ไม่มีวันอาทิตย์ในเดือนนี้</p> : <>
            <div style={{ margin: '6px 0', overflowX: 'auto' }}><BoardNotice key={week} year={year} sunday={week} byCategory noTools /></div>

      <h3 style={{ margin: '12px 0 4px' }}>เลือกชื่อ · ตำแหน่ง</h3>
      <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'nowrap' }}>
        <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ชื่อผู้ลงนาม" value={who} onChange={(e) => { setWho(e.target.value); setSlotId(''); reset(); setMsg('') }}>
          <option value="">— เลือกชื่อ —</option>
          {st.signers.map((s) => <option key={s.id} value={s.id} disabled={!canUse(s)}>{s.name}{isMine(s) ? ' (คุณ)' : canUse(s) ? '' : ' 🔒'}</option>)}
        </select>
        <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ตำแหน่ง" disabled={!signer} value={chosen} onChange={(e) => { setSlotId(e.target.value); setMsg('') }}>
          <option value="">— เลือกตำแหน่ง —</option>
          {st.slots.map((x, i) => <option key={x.id} value={x.id} disabled={!!signs[x.id] && signs[x.id].by !== who}>{i + 1}. {x.label}{signs[x.id] && signs[x.id].by !== who ? ` (เซ็นแล้ว: ${signs[x.id].name})` : ''}</option>)}
        </select>
      </div>
      {isAdmin && <div className="row" style={{ gap: 4, alignItems: 'center', margin: '4px 0', flexWrap: 'wrap' }}>
        <small className="muted">ชื่อ:</small>
        <button type="button" style={ico} disabled={!signer} aria-label="แก้ชื่อที่เลือก" title="แก้ชื่อ" onClick={() => { if (!signer) return; const n = window.prompt('แก้ชื่อผู้ลงนาม', signer.name); if (n?.trim()) renameSigner(signer.id, n.trim()) }}>✏️</button>
          <button type="button" style={ico} aria-label="เพิ่มชื่อ" title="เพิ่มชื่อ" onClick={() => setPanel(panel === 'name' ? '' : 'name')}>＋</button>
          <button type="button" style={ico} disabled={!signer} aria-label="ลบชื่อที่เลือก" title="ลบชื่อ" onClick={() => signer && delSigner(signer.id)}>🗑️</button>
        <small className="muted" style={{ marginLeft: 8 }}>ตำแหน่ง:</small>
        <button type="button" style={ico} disabled={!chosen} aria-label="แก้ชื่อตำแหน่งที่เลือก" title="แก้ตำแหน่ง" onClick={() => { if (!chosen) return; const n = window.prompt('แก้ชื่อตำแหน่ง', slotLabel(chosen)); if (n?.trim()) renameSlot(chosen, n.trim()) }}>✏️</button>
          <button type="button" style={ico} aria-label="เพิ่มตำแหน่ง" title="เพิ่มตำแหน่ง" onClick={addSlot}>＋</button>
          <button type="button" style={ico} disabled={!chosen} aria-label="ลบตำแหน่งที่เลือก" title="ลบตำแหน่ง" onClick={() => { if (chosen) { delSlot(chosen); setSlotId('') } }}>🗑️</button>
      </div>}
      {isAdmin && panel === 'name' && <div className="row" style={{ gap: 6, margin: '6px 0', flexWrap: 'wrap', padding: 6, background: '#f5f7fb', borderRadius: 10 }}>
        <select className="input" style={{ flex: 1 }} aria-label="ดึงชื่อจากรายชื่อในแอป" value={add} onChange={(e) => setAdd(e.target.value)}>
          <option value="">ดึงชื่อจากรายชื่อในแอป…</option>
          {mem.members.filter((x) => !x.deleted && !st.signers.some((y) => y.mid === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button type="button" style={ico} disabled={!add} onClick={() => { const x = mem.members.find((y) => y.id === add); if (x) addSigner(x.name, x.id); setAdd(''); setPanel('') }}>เพิ่ม</button>
        <button type="button" style={ico} onClick={() => { const n = window.prompt('พิมพ์ชื่อผู้ลงนาม'); if (n) { addSigner(n); setPanel('') } }}>พิมพ์ชื่อเอง</button>
      </div>}
      {!isAdmin && <p className="muted small" style={{ margin: '2px 0' }}>เลือกได้เฉพาะชื่อของตนเอง{me ? ` · คุณคือ “${me.name}”` : ''} (ชื่อที่ 🔒 เป็นของผู้อื่น)</p>}

      <h3 style={{ margin: '8px 0 4px' }}>เซ็นชื่อ</h3>
      {existing && <div style={{ margin: '0 0 6px' }}><small className="muted">ลายเซ็นที่บันทึกไว้ ({when(existing.at)}) {myLocked ? ' · 🔒 เกิน 24 ชั่วโมง แก้ไขไม่ได้' : ` — เซ็นใหม่แล้วกดบันทึกเพื่อแก้ไข (ภายใน 24 ชม. นับจากเซ็นครั้งแรก)`}</small><br /><img src={existing.img} alt="ลายเซ็นเดิม" style={{ maxHeight: 70, border: '1px solid #ddd', borderRadius: 8, background: '#fff' }} /></div>}
      <Pad key={padKey} onChange={setImg} />
      <div className="row" style={{ gap: 8, margin: '6px 0', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn--gold" disabled={!signer || !canUse(signer) || myLocked} onClick={save}>💾 บันทึก{existing ? ' (แก้ไข)' : ''}</button>
        {existing && signer && canUse(signer) && !myLocked && <button type="button" className="mini" onClick={removeSig}>🗑️ ลบลายเซ็นของฉัน</button>}
      </div>
      {msg && <p role="status" style={{ color: msg.startsWith('✓') ? '#1e7a3c' : '#c0392b', margin: '4px 0' }}>{msg}</p>}

      <h3 style={{ margin: '14px 0 4px' }}>ช่องลงนามของเอกสารนี้ · เซ็นแล้ว <span style={{ color: done === st.slots.length ? '#1e7a3c' : '#a4262c' }}>{done}/{st.slots.length}</span></h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }} aria-label="ช่องลงนาม">
        {st.slots.map((s, i) => { const g = signs[s.id]; const draft = !g && !!signer && chosen === s.id; return (
          <div key={s.id} style={{ border: `2px ${g ? 'solid #1e7a3c' : draft ? 'solid #b8860b' : 'dashed #999'}`, borderRadius: 12, padding: '8px 6px', textAlign: 'center', background: g ? '#eefaf1' : draft ? '#fff8e1' : '#fff', color: '#14264a' }}>
            <small className="muted">ช่อง {i + 1}</small>
            <div style={{ height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{g ? <img src={g.img} alt={`ลายเซ็น ${g.name}`} style={{ maxWidth: '92%', maxHeight: '100%', objectFit: 'contain' }} /> : draft && img ? <img src={img} alt="ตัวอย่างลายเซ็น" style={{ maxWidth: '92%', maxHeight: '100%', objectFit: 'contain', opacity: 0.8 }} /> : <span className="muted">รอลงนาม</span>}</div>
            <div style={{ borderTop: '1px solid #14264a', paddingTop: 2, fontSize: 13 }}>{g ? <b>( {g.name} )</b> : draft ? <b style={{ color: '#b8860b' }}>( {signer!.name} ) · ตัวอย่าง</b> : '( ........ )'}<br />{s.label}{g && <><br /><small>{when(g.at)}{lockedSig(g) ? ' 🔒' : ''}</small></>}{g && isAdmin && <><br /><button type="button" className="mini no-print" onClick={() => unlock(s.id)}>🔓 ปลดล็อก/ลบ</button></>}</div>
          </div>) })}
      </div>

      </>}
    </div>
  )
}
