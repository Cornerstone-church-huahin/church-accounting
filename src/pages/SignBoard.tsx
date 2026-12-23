import { useEffect, useRef, useState } from 'react'
import { useSigners, useSignBoard, type Sig, type Signer } from '../lib/signBoard'
import PdfTools from '../components/PdfTools'
import { weekFileName } from '../lib/boardName'
import { BoardNotice } from './Record'
import { SigCtx, SigPickCtx } from '../components/NoticePaper'
import { canWork, getMe } from '../lib/access'
import { useMembers, useRole } from '../lib/members'
import { monthName, monthOf, sundaysOf, todayISO, weekRange } from '../lib/money'

/**
 * ✍️ เซ็นเอกสารออนไลน์ — “ต้นแบบ (ไกด์)”: เอกสาร = ใบบอร์ดของแต่ละสัปดาห์
 * ① เลือกชื่อผู้ลงนาม (แอดมินตั้งรายชื่อ/ดึงจากรายชื่อในแอป) · ② เลือกตำแหน่ง (แอดมินเพิ่ม/แก้/ลบตำแหน่งได้) · ③ ช่องเซ็นช่องเดียว → บันทึก → ลายเซ็นไปอยู่ในตำแหน่งที่เลือก
 * แต่ละคนใช้ได้เฉพาะชื่อของตนเอง · ลงแล้วแก้ไขซ้ำได้เฉพาะเจ้าของชื่อ · ต้นแบบนี้เก็บในเครื่องนี้เท่านั้น
 */
/** แก้ไข/ลบลายเซ็นได้ไม่เกิน 24 ชม. นับจากครั้งแรกที่เซ็น · เกินแล้วถือเป็นหลักฐาน (แอดมินปลดล็อกให้เซ็นใหม่ได้) */
const LOCK_MS = 24 * 3600 * 1000
export const lockedSig = (g?: Sig) => !!g && Date.now() - (g.first ?? g.at) > LOCK_MS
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
export function Pad({ onChange }: { onChange: (img: string | null) => void }) {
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
      <canvas ref={ref} width={700} height={360} aria-label="ช่องเซ็นชื่อ" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ width: '100%', height: 220, border: '2px dashed #14264a', borderRadius: 12, background: '#fff', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as React.CSSProperties} />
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
  const board = useSignBoard()
  const st = board.st
  const signers = useSigners(st.signers)
  const [panel, setPanel] = useState<'' | 'name' | 'slot'>('') // แผงเพิ่มชื่อ/ตำแหน่ง (แอดมิน)
  const [msg, setMsg] = useState('')
  const [wk, setWk] = useState('')
  const [who, setWho] = useState('')
  const [slotId, setSlotId] = useState('')
  const [img, setImg] = useState<string | null>(null)
  const [padKey, setPadKey] = useState(0)
  const [add, setAdd] = useState('')
  const [sendWho, setSendWho] = useState('')
  const [sendSlot, setSendSlot] = useState('')
  const [sendMsg, setSendMsg] = useState('')
  const [sendOpen, setSendOpen] = useState(false)
  const canManage = isAdmin || canWork(3, 'edit') // แอดมินกับเหรัญญิก: ส่งลิงก์ · เซ็นแทน · ล้าง/แก้/เซ็นใหม่ทุกตำแหน่ง
  const canSend = canManage
  const weeks = sundaysOf(year).filter((d) => monthOf(d) === m)
  const week = weeks.includes(wk) ? wk : (weeks.includes(today) ? today : weeks[0] ?? '')
  const signs = st.signs[week] ?? {}
  const put = board.commit
  const isMine = (s: Signer) => !!me && ((!!s.mid && s.mid === me.id) || (!!me.name && s.name.trim() === me.name.trim()))
  const canUse = (s: Signer) => isMine(s) || canManage // แอดมินเซ็นแทนได้ทุกชื่อ · ผู้ใช้อื่นเซ็นได้เฉพาะชื่อตนเอง (ผู้ใช้อื่นเซ็นผ่านลิงก์ — ยังไม่เปิดใช้)
  const signer = signers.find((x) => x.id === who)
  const chosen = slotId
  const existing = signer && chosen && signs[chosen]?.by === signer.id ? signs[chosen] : undefined // คนเดียวเซ็นได้หลายตำแหน่ง (เซ็นแทนผู้ที่มาไม่ได้)
  const myLocked = !canManage && lockedSig(existing) // แอดมินแก้/ลบ/ปลดล็อกได้เสมอ
  // ป๊อปอัพจัดการลายเซ็นที่ตำแหน่งที่แตะในใบ (แอดมิน/เหรัญญิก)
  const pagesRefs = useRef<Record<string, { current: HTMLDivElement[] }>>({})
  const pagesFor = (d: string) => (pagesRefs.current[d] ??= { current: [] })
  const [pop, setPop] = useState<string | null>(null)
  const [popWho, setPopWho] = useState('')
  const [popImg, setPopImg] = useState<string | null>(null)
  const [popKey, setPopKey] = useState(0)
  const pickSlot = (label: string) => { const sl = st.slots.find((x) => x.label === label); if (!sl) return; setPop(sl.id); setPopWho(signs[sl.id]?.by ?? who ?? ''); setPopImg(null); setPopKey((k) => k + 1) }
  const popSave = () => {
    const sg = signers.find((x) => x.id === popWho)
    if (!pop || !sg) return window.alert('เลือกชื่อผู้ลงนามก่อน')
    if (!popImg) return window.alert('เซ็นชื่อในช่องก่อน แล้วกดบันทึก')
    put({ ...st, signs: { ...st.signs, [week]: { ...signs, [pop]: { by: sg.id, name: sg.name, img: popImg, at: Date.now(), first: signs[pop]?.by === sg.id ? (signs[pop].first ?? signs[pop].at) : Date.now() } } } })
    setPop(null)
  }
  const popDelete = () => {
    if (!pop || !signs[pop] || !window.confirm(`ลบลายเซ็นของ “${signs[pop].name}” ในตำแหน่ง ${slotLabel(pop)}?`)) return
    const rest = { ...signs }; delete rest[pop]
    put({ ...st, signs: { ...st.signs, [week]: rest } }); setPop(null)
  }
  const sendLink = async () => {
    const sg = signers.find((x) => x.id === sendWho)
    if (!sg || !sendSlot || !week) return
    setGrant(sg.id, sendSlot, true)
    const url = `${location.origin}${location.pathname}#/sign?w=${week}&s=${sendSlot}&u=${sg.id}`
    const text = `ขอเชิญ ${sg.name} ลงนามในฐานะ “${slotLabel(sendSlot)}” บอร์ดสัปดาห์ ${weekRange(week)}\n${url}`
    try { if (navigator.share) { await navigator.share({ title: 'ลงนามเอกสารบอร์ด', text }); setSendMsg('✓ ส่งสิทธิ์แล้ว'); return } } catch { /* ยกเลิกการแชร์ → คัดลอกแทน */ }
    try { await navigator.clipboard.writeText(text); setSendMsg('✓ คัดลอกข้อความ+ลิงก์แล้ว — วางส่งใน LINE ได้เลย') } catch { setSendMsg(text) }
  }
  /** ผู้ใช้ทั่วไปเซ็นได้เฉพาะตำแหน่งที่แอดมินส่งสิทธิ์ให้ (สัปดาห์นี้ · ชื่อนี้) */
  const granted = (sid: string, slot: string) => canManage || !!st.grants?.[week]?.[sid]?.includes(slot)
  const setGrant = (sid: string, slot: string, on: boolean) => { const cur = st.grants?.[week]?.[sid] ?? []; const next = on ? [...new Set([...cur, slot])] : cur.filter((x) => x !== slot); put({ ...st, grants: { ...st.grants, [week]: { ...st.grants?.[week], [sid]: next } } }) }
  const slotLabel = (id: string) => st.slots.find((x) => x.id === id)?.label ?? id
  const reset = () => { setImg(null); setPadKey((k) => k + 1) }
  const save = () => {
    if (!signer || !canUse(signer)) return setMsg('เซ็นได้เฉพาะชื่อของตนเองเท่านั้น')
    if (myLocked) return setMsg('เกิน 24 ชั่วโมงแล้ว — ลายเซ็นนี้ถือเป็นหลักฐาน แก้ไขไม่ได้ (ติดต่อแอดมินเพื่อปลดล็อก)')
    if (!chosen) return setMsg('เลือกตำแหน่งที่จะเซ็นก่อน')
    if (!img) return setMsg('เซ็นชื่อในช่องก่อน แล้วจึงกดบันทึก')
    if (!canManage && signs[chosen] && signs[chosen].by !== signer.id) return setMsg(`ตำแหน่ง “${slotLabel(chosen)}” มีผู้เซ็นแล้ว (${signs[chosen].name})`)
    if (!granted(signer.id, chosen)) return setMsg('ตำแหน่งนี้ยังไม่ได้รับสิทธิ์ — ต้องให้แอดมินส่งสิทธิ์/ลิงก์ให้ก่อนจึงเซ็นได้')
    setMsg('')
    const keepFirst = signs[chosen]?.by === signer.id ? (signs[chosen].first ?? signs[chosen].at) : Date.now()
    const base = { ...signs }
    put({ ...st, signs: { ...st.signs, [week]: { ...base, [chosen]: { by: signer.id, name: signer.name, img, at: Date.now(), first: keepFirst } } } })
    setSlotId(''); reset(); setMsg('')
  }
  const removeSig = () => {
    if (!signer || !canUse(signer) || !existing) return
    if (myLocked) return setMsg('เกิน 24 ชั่วโมงแล้ว — ลบเองไม่ได้ (ติดต่อแอดมิน)')
    if (!window.confirm('ลบลายเซ็นของคุณในเอกสารนี้?')) return
    const { [chosen]: _x, ...rest } = signs
    void _x
    put({ ...st, signs: { ...st.signs, [week]: rest } }); reset(); setMsg('')
  }
  /** แอดมิน: ลบลายเซ็นในตำแหน่งที่เลือก (ของใครก็ได้) — ใช้ตอนทดสอบ/แก้ความผิดพลาด */
  const removeAtSlot = () => {
    if (!canManage || !chosen || !signs[chosen]) return
    if (!window.confirm(`ลบลายเซ็นของ “${signs[chosen].name}” ในตำแหน่ง ${slotLabel(chosen)}?`)) return
    const { [chosen]: _x, ...rest } = signs
    void _x
    put({ ...st, signs: { ...st.signs, [week]: rest } }); setSlotId(''); reset(); setMsg('')
  }
  // แอดมินจัดการรายชื่อ/ตำแหน่ง
  const renameSigner = (id: string, name: string) => put({ ...st, signers: st.signers.map((x) => (x.id === id ? { ...x, name } : x)) })
  const delSigner = (id: string) => { if (window.confirm('ลบชื่อนี้ออกจากรายชื่อผู้ลงนาม?')) { put({ ...st, signers: st.signers.filter((x) => x.id !== id) }); if (who === id) setWho('') } }
  const addSigner = (name: string, mid?: string) => { if (name.trim()) put({ ...st, signers: [...st.signers, { id: uid(), name: name.trim(), mid }] }) }
  const renameSlot = (id: string, label: string) => put({ ...st, slots: st.slots.map((x) => (x.id === id ? { ...x, label } : x)) })
  const delSlot = (id: string) => { if (window.confirm('ลบตำแหน่งนี้? (ลายเซ็นที่เซ็นไว้ในตำแหน่งนี้จะไม่แสดง)')) put({ ...st, slots: st.slots.filter((x) => x.id !== id) }) }
  const addSlot = () => { const l = window.prompt('ชื่อตำแหน่งใหม่'); if (l?.trim()) put({ ...st, slots: [...st.slots, { id: uid(), label: l.trim() }] }) }
  const docSigs: Record<string, { img: string; name: string }> = {}
  for (const x of st.slots) { const g = signs[x.id]; if (g) docSigs[x.label] = { img: g.img, name: g.name } }
  const ico: React.CSSProperties = { border: '1px solid #c9cfdd', borderRadius: 8, background: '#fff', padding: '1px 6px', cursor: 'pointer', fontSize: 14 }
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack}>‹ กลับ</button>}
      <h2 className="dash__h">✍️ เซ็น/ติดบอร์ด <small className="muted">(ต้นแบบ)</small></h2>
      <div className="row" style={{ gap: 8, margin: '6px 0' }}>
        <select className="input" style={{ flex: 1 }} aria-label="เลือกเดือน" value={m} onChange={(e) => { setM(Number(e.target.value)); setWk(''); reset(); setSlotId('') }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k} · {monthName(k)}</option>)}
        </select>
        <select className="input" style={{ flex: 1 }} aria-label="เลือกสัปดาห์" value={week} onChange={(e) => { setWk(e.target.value); reset(); setSlotId('') }}>
          {weeks.map((d, i) => <option key={d} value={d}>สัปดาห์ที่ {i + 1} · {weekRange(d)}</option>)}
        </select>
      </div>
      {!week ? <p className="empty">ไม่มีวันอาทิตย์ในเดือนนี้</p> : <>
            {week && <PdfTools compact els={() => pagesFor(week).current.filter(Boolean)} file={weekFileName(week)} title={`บอร์ด ${weekRange(week)} (พร้อมลายเซ็น)`} label="บอร์ดสัปดาห์นี้ พร้อมลายเซ็น" />}
      {canManage && <p className="muted small" style={{ margin: '2px 0' }}>👆 แตะที่ช่องลงนาม (กรอบเส้นประสีทอง) ในใบ เพื่อล้าง/เซ็นใหม่/ลบลายเซ็นของตำแหน่งนั้น</p>}
      <div style={{ margin: '6px 0', overflowX: 'auto' }}><SigCtx.Provider value={docSigs}><SigPickCtx.Provider value={canManage ? pickSlot : null}><BoardNotice key={week} year={year} sunday={week} byCategory noTools pagesRef={pagesFor(week)} /></SigPickCtx.Provider></SigCtx.Provider></div>
      {canSend && <details open={sendOpen} onToggle={(e) => setSendOpen((e.target as HTMLDetailsElement).open)} style={{ margin: '8px 0' }}><summary><b>📤 ส่งลิงก์ให้ผู้ลงนาม (แอดมิน/เหรัญญิก)</b></summary>
        <p className="muted small" style={{ margin: '4px 0' }}>เลือกชื่อและ “ส่งในฐานะ” ตำแหน่งใด — ผู้รับเปิดลิงก์แล้วเซ็นได้เฉพาะตำแหน่งนั้นของสัปดาห์นี้ (ต้องเปิดแอปและเข้าใช้ด้วยชื่อตนเอง)</p>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ส่งให้" value={sendWho} onChange={(e) => setSendWho(e.target.value)}><option value="">ส่งให้…</option>{signers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ส่งในฐานะ" value={sendSlot} onChange={(e) => setSendSlot(e.target.value)}><option value="">ในฐานะ…</option>{st.slots.map((x, i) => <option key={x.id} value={x.id}>{i + 1}. {x.label}</option>)}</select>
        </div>
        <button type="button" className="btn btn--gold" style={{ marginTop: 6 }} disabled={!sendWho || !sendSlot} onClick={sendLink}>📤 ส่งลิงก์ (แชร์ไป LINE)</button>
        {sendMsg && <p role="status" className="small" style={{ margin: '4px 0' }}>{sendMsg}</p>}
      </details>}

      <h3 style={{ margin: '12px 0 4px' }}>เลือกชื่อ · ตำแหน่ง</h3>
      <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'nowrap' }}>
        <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ชื่อผู้ลงนาม" value={who} onChange={(e) => { setWho(e.target.value); setSlotId(''); reset(); setMsg('') }}>
          <option value="">— เลือกชื่อ —</option>
          {signers.map((s) => <option key={s.id} value={s.id} disabled={!canUse(s)}>{s.name}{isMine(s) ? ' (คุณ)' : canUse(s) ? '' : ' 🔒'}</option>)}
        </select>
        <select className="input" style={{ flex: 1, minWidth: 0 }} aria-label="ตำแหน่ง" disabled={!signer && !canManage} value={chosen} onChange={(e) => { setSlotId(e.target.value); setMsg('') }}>
          <option value="">— เลือกตำแหน่ง —</option>
          {st.slots.map((x, i) => <option key={x.id} value={x.id} disabled={!canManage && ((!!signs[x.id] && signs[x.id].by !== who) || !granted(who, x.id))}>{i + 1}. {x.label}{signs[x.id] && signs[x.id].by !== who ? ` (เซ็นแล้ว: ${signs[x.id].name})` : !granted(who, x.id) ? ' 🔒 รอแอดมินส่งสิทธิ์' : ''}</option>)}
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
          {mem.members.filter((x) => !x.deleted && !signers.some((y) => y.mid === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button type="button" style={ico} disabled={!add} onClick={() => { const x = mem.members.find((y) => y.id === add); if (x) addSigner(x.name, x.id); setAdd(''); setPanel('') }}>เพิ่ม</button>
        <button type="button" style={ico} onClick={() => { const n = window.prompt('พิมพ์ชื่อผู้ลงนาม'); if (n) { addSigner(n); setPanel('') } }}>พิมพ์ชื่อเอง</button>
      </div>}
      {!isAdmin && <p className="muted small" style={{ margin: '2px 0' }}>เลือกได้เฉพาะชื่อของตนเอง{me ? ` · คุณคือ “${me.name}”` : ''} (ชื่อที่ 🔒 เป็นของผู้อื่น)</p>}

      <h3 style={{ margin: '8px 0 4px' }}>เซ็นชื่อ</h3>
      {myLocked && <p className="small" style={{ color: '#a4262c', margin: '0 0 6px' }}>🔒 เกิน 24 ชั่วโมง แก้ไขไม่ได้ (ติดต่อแอดมินเพื่อปลดล็อก)</p>}
      <Pad key={padKey} onChange={setImg} />
      <div className="row" style={{ gap: 8, margin: '6px 0', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn--gold" disabled={!signer || !canUse(signer) || myLocked} onClick={save}>💾 บันทึก{existing ? ' (แก้ไข)' : ''}</button>
        {canManage && chosen && signs[chosen] ? <button type="button" className="mini" onClick={removeAtSlot}>🗑️ ลบลายเซ็นในตำแหน่งนี้ ({signs[chosen].name})</button>
          : existing && signer && canUse(signer) && !myLocked && <button type="button" className="mini" onClick={removeSig}>🗑️ ลบลายเซ็นของฉัน</button>}
      </div>
      {msg && <p role="status" style={{ color: msg.startsWith('✓') ? '#1e7a3c' : '#c0392b', margin: '4px 0' }}>{msg}</p>}


      </>}
      {pop && canManage && <div role="dialog" aria-modal="true" aria-label="จัดการลายเซ็น" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => { if (e.target === e.currentTarget) setPop(null) }}>
        <div style={{ background: '#fff', borderRadius: '16px 16px 0 0', padding: 14, width: '100%', maxWidth: 560, maxHeight: '90dvh', overflowY: 'auto', WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><b style={{ fontSize: 17 }}>✍️ {slotLabel(pop)}</b><button type="button" className="mini" onClick={() => setPop(null)}>✕ ปิด</button></div>
          {signs[pop] ? <p style={{ margin: '6px 0' }}>ลงนามแล้วโดย <b>{signs[pop].name}</b><br /><img src={signs[pop].img} alt="ลายเซ็นปัจจุบัน" style={{ maxHeight: 60, border: '1px solid #ddd', borderRadius: 8 }} /></p> : <p className="muted" style={{ margin: '6px 0' }}>ยังไม่มีลายเซ็นในตำแหน่งนี้</p>}
          <select className="input" aria-label="ชื่อผู้ลงนาม" value={popWho} onChange={(e) => setPopWho(e.target.value)}><option value="">— เลือกชื่อผู้เซ็น —</option>{signers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <p className="muted small" style={{ margin: '6px 0 2px' }}>เซ็นใหม่ในช่องด้านล่าง (ทับลายเซ็นเดิม)</p>
          <Pad key={popKey} onChange={setPopImg} />
          <div className="row" style={{ gap: 8, margin: '8px 0', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--gold" onClick={popSave}>💾 บันทึกลายเซ็นใหม่</button>
            {signs[pop] && <button type="button" className="mini" onClick={popDelete}>🗑️ ลบลายเซ็น</button>}
            <button type="button" className="mini" onClick={() => { setSendWho(popWho || signs[pop]?.by || ''); setSendSlot(pop); setSendOpen(true); setPop(null) }}>📤 ส่งลิงก์ให้เซ็น</button>
          </div>
        </div>
      </div>}
    </div>
  )
}
