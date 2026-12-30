import type React from 'react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BoardNotice } from './Record'
import { SigCtx } from '../components/NoticePaper'
import { canWork, getMe } from '../lib/access'
import { useRole } from '../lib/members'
import { useSigners, useSignBoard } from '../lib/signBoard'
import { weekRange } from '../lib/money'
import { lockedSig, Pad } from './SignBoard'

/** หน้าเซ็นจากลิงก์ที่แอดมิน/เหรัญญิกส่งให้: เซ็นได้เฉพาะ “ตำแหน่ง” ที่กำหนดในลิงก์ ของสัปดาห์นั้น ด้วยชื่อของตนเอง */
export default function SignLink() {
  const [q] = useSearchParams()
  const w = q.get('w') ?? '', slotId = q.get('s') ?? '', uid = q.get('u') ?? ''
  const board = useSignBoard(4_000)
  const st = board.st
  const signers = useSigners(st.signers)
  const isAdmin = useRole() === 'admin' || canWork(3, 'edit') // แอดมิน/เหรัญญิก: แก้/ลบ/เซ็นแทนได้เสมอ
  const me = getMe()
  const [img, setImg] = useState<string | null>(null)
  const [padKey, setPadKey] = useState(0)
  const [msg, setMsg] = useState('')
  const signer = signers.find((x) => x.id === uid)
  const slot = st.slots.find((x) => x.id === slotId)
  if (!w || !signer || !slot) return <p className="empty">ลิงก์ไม่ถูกต้องหรือหมดอายุ — ขอลิงก์ใหม่จากแอดมิน/เหรัญญิก</p>
  const mine = !!me && ((!!signer.mid && signer.mid === me.id) || (!!me.name && signer.name.trim() === me.name.trim()))
  const granted = !!st.grants?.[w]?.[uid]?.includes(slotId)
  const cur = st.signs[w]?.[slotId]
  const locked = !isAdmin && cur?.by === uid && lockedSig(cur)
  const can = (granted && mine) || isAdmin
  const docSigs: Record<string, { img: string; name: string; draft?: boolean }> = {}
  for (const x of st.slots) { const g = st.signs[w]?.[x.id]; if (g) docSigs[x.label] = { img: g.img, name: g.name } }
  if (can && img && !locked) docSigs[slot.label] = { img, name: signer.name, draft: true } // เห็นทันทีเป็นสีเทาจาง จนกว่าจะกดบันทึก
  const save = () => {
    if (!can) return setMsg('ลิงก์นี้ใช้ได้เฉพาะ ' + signer.name + ' (เข้าแอปด้วยชื่อของตนเอง)')
    if (locked) return setMsg('เกิน 24 ชั่วโมงแล้ว — แก้ไขไม่ได้ (ติดต่อแอดมิน)')
    if (!img) return setMsg('เซ็นชื่อในช่องก่อน แล้วกดบันทึก')
    if (cur && cur.by !== uid && !isAdmin) return setMsg(`ตำแหน่งนี้มีผู้เซ็นแล้ว (${cur.name})`)
    const first = cur?.by === uid ? (cur.first ?? cur.at) : Date.now()
    board.commit({ ...st, signs: { ...st.signs, [w]: { ...st.signs[w], [slotId]: { by: uid, name: signer.name, img, at: Date.now(), first } } } })
    setImg(null); setPadKey((k) => k + 1); setMsg('✓ เซ็นแล้ว — บันทึกลายเซ็นเรียบร้อย')
  }
  const del = () => {
    if (!cur || locked || !can || !window.confirm('ลบลายเซ็นของคุณในตำแหน่งนี้?')) return
    const rest = { ...st.signs[w] }; delete rest[slotId]
    board.commit({ ...st, signs: { ...st.signs, [w]: rest } }); setMsg('')
  }
  return (
    <div>
      <h2 className="dash__h" style={{ margin: '0 0 6px' }}>✍️ ลงนามบอร์ดสัปดาห์ {weekRange(w)}</h2>
      {!can && <p role="alert" style={{ color: '#c0392b' }}>ลิงก์นี้สำหรับ {signer.name} เท่านั้น{granted ? ' — เข้าแอปด้วยชื่อของตนเองแล้วเปิดลิงก์อีกครั้ง' : ' — ยังไม่ได้รับสิทธิ์ (ขอลิงก์ใหม่)'}</p>}
      <div style={{ margin: '6px 0', overflowX: 'auto' }}><SigCtx.Provider value={docSigs}><BoardNotice key={w} year={Number(w.slice(0, 4))} sunday={w} byCategory noTools /></SigCtx.Provider></div>
      <div className="row" style={{ gap: 6, flexWrap: 'nowrap', margin: '8px 0' }} aria-label="ชื่อและตำแหน่ง (แก้ไม่ได้)">
        <input className="input" style={{ flex: 1, minWidth: 0, fontSize: 16, WebkitAppearance: 'none' } as React.CSSProperties} readOnly value={signer.name} aria-label="ชื่อ" />
        <input className="input" style={{ flex: 1, minWidth: 0, fontSize: 16, WebkitAppearance: 'none' } as React.CSSProperties} readOnly value={slot.label} aria-label="ตำแหน่ง" />
      </div>
      {can && <>
        {locked && <p className="small" style={{ color: '#a4262c' }}>🔒 เกิน 24 ชั่วโมง แก้ไขไม่ได้</p>}
        <Pad key={padKey} onChange={setImg} />
        {img && <p className="small" style={{ color: '#7a5b00', margin: '4px 0' }}>ลายเซ็นสีเทาจางในใบ = ยังไม่ได้บันทึก — กด “บันทึก” เพื่อยืนยัน</p>}
        <div className="row" style={{ gap: 8, margin: '6px 0' }}>
          <button type="button" className="btn btn--gold" disabled={locked} onClick={save}>💾 บันทึก{cur ? ' (แก้ไข)' : ''}</button>
          {cur && !locked && <button type="button" className="mini" onClick={del}>🗑️ ลบลายเซ็น</button>}
        </div>
        {msg && <p role="status" style={{ color: msg.startsWith('✓') ? '#1e7a3c' : '#c0392b' }}>{msg}</p>}
      </>}
    </div>
  )
}
