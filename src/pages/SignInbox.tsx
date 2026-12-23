import { Link } from 'react-router-dom'
import { getMe } from '../lib/access'
import { useSigners, useSignBoard } from '../lib/signBoard'
import { weekRange } from '../lib/money'

/** รายการเอกสารที่รอให้ฉันเซ็น (ผู้เซ็นที่แอดมินเปิดสิทธิ์ไว้ เห็นจากปุ่ม “เซ็น/ติดบอร์ด” หน้าแรก — ไม่ต้องใช้ลิงก์) */
export default function SignInbox() {
  const board = useSignBoard(5_000)
  const st = board.st
  const signers = useSigners(st.signers)
  const me = getMe()
  const mine = signers.filter((s) => !!me && ((!!s.mid && s.mid === me.id) || (!!me.name && s.name.trim() === me.name.trim())))
  const rows = mine.flatMap((s) => Object.entries(st.grants ?? {}).flatMap(([w, g]) => (g[s.id] ?? []).map((slot) => ({ w, slot, s }))))
    .filter((r) => st.slots.some((x) => x.id === r.slot))
    .sort((a, b) => b.w.localeCompare(a.w))
  return (
    <div>
      <div className="page-head"><h1>✍️ เซ็น/ติดบอร์ด</h1></div>
      {rows.length === 0 ? <p className="empty">ยังไม่มีเอกสารรอเซ็น — เมื่อแอดมินหรือเหรัญญิกส่งสิทธิ์ให้ จะขึ้นที่นี่ทันที</p> : <>
        <p className="muted small" style={{ margin: '0 0 6px' }}>แตะเอกสารเพื่อเปิดและเซ็น</p>
        {rows.map((r) => {
          const done = !!st.signs[r.w]?.[r.slot]
          const label = st.slots.find((x) => x.id === r.slot)?.label ?? r.slot
          return <Link key={`${r.w}|${r.slot}|${r.s.id}`} to={`/sign?w=${r.w}&s=${r.slot}&u=${encodeURIComponent(r.s.id)}`} className="btile" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, margin: '6px 0', padding: '12px 14px', textDecoration: 'none' }}>
            <span><b>บอร์ด {weekRange(r.w)}</b><br /><small>ในฐานะ {label}</small></span>
            <b style={{ color: done ? '#1e7a3c' : '#b8860b' }}>{done ? '✓ เซ็นแล้ว' : '⏳ รอเซ็น'}</b>
          </Link>
        })}
      </>}
    </div>
  )
}
