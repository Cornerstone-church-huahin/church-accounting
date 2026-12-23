import { useState } from 'react'
import { BoardNotice } from './Record'
import { getMe } from '../lib/access'
import { useRole } from '../lib/members'
import { be, monthName, monthOf, sundaysOf, todayISO } from '../lib/money'

/**
 * ✍️ เซ็นเอกสารออนไลน์ — “ต้นแบบ (ไกด์)”: เอกสาร = ใบบอร์ดรายเดือน · มีช่องลงนาม 6 ช่อง · ผู้มีอำนาจลงนาม 8 รายชื่อ (ชื่อจำลองไว้ก่อน)
 * กติกา: แต่ละคนกดได้เฉพาะชื่อของตนเอง (ชื่อในแถวต้องตรงกับบัญชีที่เข้าใช้งาน) · ระบบกำหนดช่องที่ชื่อนั้นเซ็น · กดแล้วชื่อขึ้นในช่องทันที
 * ต้นแบบนี้เก็บในเครื่องนี้เท่านั้น (ยังไม่ซิงก์/ไม่มีผลทางบัญชี) — ใช้ดูขั้นตอนก่อนผูกกับระบบจริง
 */
const SLOTS: { id: string; label: string }[] = [
  { id: 'count', label: 'ผู้นับเงิน' },
  { id: 'deposit', label: 'ผู้นำฝาก' },
  { id: 'wd1', label: 'ผู้ถอนเงิน คนที่ 1' },
  { id: 'wd2', label: 'ผู้ถอนและนำจ่าย' },
  { id: 'treas', label: 'เหรัญญิก (ผู้บันทึก)' },
  { id: 'appr', label: 'ผู้อนุมัติตรวจสอบ' },
]
type Signer = { id: string; name: string }
/** รายชื่อจำลอง 8 ชื่อ (แอดมินแก้ชื่อเป็นชื่อจริงได้ — ต้องตรงกับชื่อบัญชีผู้ใช้) · slot = ช่องที่ชื่อนั้นเซ็น */
const DEFAULT_SIGNERS: Signer[] = [
  { id: 's1', name: 'ผู้มีอำนาจ 1' },
  { id: 's2', name: 'ผู้มีอำนาจ 2' },
  { id: 's3', name: 'ผู้มีอำนาจ 3' },
  { id: 's4', name: 'ผู้มีอำนาจ 4' },
  { id: 's5', name: 'ผู้มีอำนาจ 5' },
  { id: 's6', name: 'ผู้มีอำนาจ 6' },
  { id: 's7', name: 'ผู้มีอำนาจ 7' },
  { id: 's8', name: 'ผู้มีอำนาจ 8' },
]
type Sig = { by: string; name: string; at: number }
type Store = { signers: Signer[]; signs: Record<string, Record<string, Sig>> } // signs[วันอาทิตย์ของสัปดาห์ YYYY-MM-DD][slotId]
const KEY = 'acct.signproto.v2'
const load = (): Store => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (r?.signers) return r } catch { /* ignore */ } return { signers: DEFAULT_SIGNERS, signs: {} } }
const keep = (s: Store) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* ignore */ } }
const when = (at: number) => new Date(at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' น.'
const slotName = (id: string) => SLOTS.find((s) => s.id === id)?.label ?? id

export default function SignBoard({ year, onBack }: { year: number; onBack?: () => void }) {
  const isAdmin = useRole() === 'admin'
  const me = getMe()?.name ?? ''
  const today = todayISO()
  const [m, setM] = useState(() => (Number(today.slice(0, 4)) === year ? monthOf(today) : 1))
  const [st, setSt] = useState<Store>(load)
  const [test, setTest] = useState(false) // แอดมินทดลองกดแทนทุกชื่อ (เฉพาะต้นแบบ)
  const [msg, setMsg] = useState('')
  const weeks = sundaysOf(year).filter((d) => monthOf(d) === m)
  const [wk, setWk] = useState('')
  const week = weeks.includes(wk) ? wk : (weeks.includes(today) ? today : weeks[0] ?? '')
  const [pick, setPick] = useState<Record<string, string>>({}) // ผู้ลงนาม → ช่องที่เลือก
  const signs = st.signs[week] ?? {}
  const done = SLOTS.filter((x) => signs[x.id]).length
  const put = (next: Store) => { setSt(next); keep(next) }
  const mine = (s: Signer) => !!me && s.name.trim() === me.trim()
  const canClick = (s: Signer) => mine(s) || (isAdmin && test)
  const signedSlot = (s: Signer) => SLOTS.find((x) => signs[x.id]?.by === s.id)?.id
  const sign = (s: Signer) => {
    if (!canClick(s)) return setMsg('กดได้เฉพาะชื่อของตนเองเท่านั้น')
    const slot = pick[s.id]
    if (!slot) return setMsg('เลือกตำแหน่ง (ช่อง 1–6) ที่จะเซ็นก่อน')
    if (signs[slot]) return setMsg(`ช่อง “${slotName(slot)}” มีผู้เซ็นแล้ว (${signs[slot].name})`)
    if (signedSlot(s)) return setMsg('ชื่อนี้เซ็นในเอกสารนี้แล้ว (ยกเลิกก่อนถ้าจะเปลี่ยนช่อง)')
    if (!window.confirm(`ยืนยันเซ็นในนาม “${s.name}”\nช่อง: ${slotName(slot)}\nเอกสาร: บอร์ดสัปดาห์ ${week}`)) return
    setMsg('')
    put({ ...st, signs: { ...st.signs, [week]: { ...signs, [slot]: { by: s.id, name: s.name, at: Date.now() } } } })
  }
  const unsign = (s: Signer) => {
    const slot = signedSlot(s)
    if (!slot || !canClick(s)) return
    if (!window.confirm('ยกเลิกการเซ็นของคุณในช่องนี้?')) return
    const { [slot]: _x, ...rest } = signs
    void _x
    put({ ...st, signs: { ...st.signs, [week]: rest } })
  }
  const rename = (id: string, name: string) => put({ ...st, signers: st.signers.map((x) => (x.id === id ? { ...x, name } : x)) })
  return (
    <div>
      {onBack && <button type="button" className="mini no-print" onClick={onBack}>‹ กลับ</button>}
      <h2 className="dash__h">✍️ เซ็นเอกสารออนไลน์ · บอร์ด{monthName(m)} {be(year)}</h2>
      <p className="small" style={{ margin: '4px 0', padding: 6, borderRadius: 8, background: '#fff3cd', border: '1px solid #e0b100' }}>🧪 <b>ต้นแบบ (ไกด์)</b> — รายชื่อเป็นชื่อจำลอง และการเซ็นเก็บในเครื่องนี้เท่านั้น ยังไม่มีผลกับบัญชีจริง</p>
      <b>① เลือกเดือน</b>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '4px 0' }} role="group" aria-label="เลือกเดือน">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((k) => <button key={k} type="button" aria-pressed={k === m} className="mini" style={k === m ? { background: '#14264a', color: '#fff' } : undefined} onClick={() => setM(k)}>{monthName(k).slice(0, 4)}</button>)}
      </div>
      <b>เลือกสัปดาห์ (เอกสารของเดือน{monthName(m)})</b>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '4px 0' }} role="group" aria-label="เลือกสัปดาห์">
        {weeks.map((d, i) => <button key={d} type="button" aria-pressed={d === week} className="mini" style={d === week ? { background: '#14264a', color: '#fff' } : undefined} onClick={() => setWk(d)}>สัปดาห์ที่ {i + 1} · {Number(d.slice(8))} {monthName(m).slice(0, 4)}</button>)}
      </div>
      {!week ? <p className="empty">ไม่มีวันอาทิตย์ในเดือนนี้</p> : <>
      <b>② เอกสารติดบอร์ดของสัปดาห์ที่เลือก</b>
      <div style={{ margin: '6px 0', overflowX: 'auto' }}><BoardNotice key={week} year={year} sunday={week} byCategory noTools /></div>
      <h3 style={{ margin: '14px 0 4px' }}>③ รายชื่อผู้มีอำนาจลงนาม ({st.signers.length} ชื่อ)</h3>
      <p className="muted small" style={{ margin: '0 0 6px' }}>กดเซ็นได้เฉพาะ <b>ชื่อของตนเอง</b> · เลือกตำแหน่ง (ช่อง 1–{SLOTS.length}) ที่จะเซ็นก่อน แล้วกด “เซ็น”{me ? ` · คุณคือ “${me}”` : ''}</p>
      {st.signers.map((s) => {
        const mySlot = signedSlot(s), can = canClick(s)
        return (
          <div key={s.id} className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', borderBottom: '1px solid #eee', padding: '6px 0' }}>
            <span aria-hidden="true" style={{ fontSize: 26 }}>👤</span>
            <span style={{ flex: 1, minWidth: 130 }}>
              {isAdmin ? <input className="input" aria-label={`ชื่อผู้ลงนาม ${s.id}`} value={s.name} onChange={(e) => rename(s.id, e.target.value)} /> : <b>{s.name}</b>}
              {mine(s) && <><br /><small className="muted">ชื่อของคุณ</small></>}
            </span>
            {mySlot ? <button type="button" className="btn" disabled={!can} onClick={() => unsign(s)}>✓ เซ็นช่อง {SLOTS.findIndex((x) => x.id === mySlot) + 1} · ยกเลิก</button>
              : <>
                <select className="input" style={{ width: 'auto' }} disabled={!can} aria-label={`ตำแหน่งที่ ${s.name} จะเซ็น`} value={pick[s.id] ?? ''} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })}>
                  <option value="">ตำแหน่ง…</option>
                  {SLOTS.map((x, i) => <option key={x.id} value={x.id} disabled={!!signs[x.id]}>{i + 1}. {x.label}{signs[x.id] ? ' (เซ็นแล้ว)' : ''}</option>)}
                </select>
                <button type="button" className="btn btn--gold" disabled={!can} onClick={() => sign(s)} title={can ? '' : 'กดได้เฉพาะชื่อของตนเอง'}>✍️ เซ็น</button>
              </>}
          </div>
        )
      })}
      <h3 style={{ margin: '14px 0 4px' }}>④ ช่องลงนามของเอกสารนี้ · เซ็นแล้ว <span style={{ color: done === SLOTS.length ? '#1e7a3c' : '#a4262c' }}>{done}/{SLOTS.length}</span></h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }} aria-label="ช่องลงนาม">
        {SLOTS.map((s, i) => { const g = signs[s.id]; return (
          <div key={s.id} style={{ border: `2px ${g ? 'solid #1e7a3c' : 'dashed #999'}`, borderRadius: 12, padding: '8px 6px', textAlign: 'center', background: g ? '#eefaf1' : '#fff', color: '#14264a' }}>
            <small className="muted">ช่อง {i + 1}</small>
            <div style={{ minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18 }}>{g ? <span>✍️ {g.name}</span> : <span className="muted" style={{ fontWeight: 400 }}>รอลงนาม</span>}</div>
            <div style={{ borderTop: '1px solid #14264a', paddingTop: 2, fontSize: 13 }}><b>{s.label}</b>{g && <><br /><small>{when(g.at)}</small></>}</div>
          </div>) })}
      </div>
      </>}
      {msg && <p role="status" style={{ color: '#c0392b', margin: '6px 0' }}>{msg}</p>}
      {isAdmin && <label className="row" style={{ gap: 8, alignItems: 'center', margin: '8px 0', padding: 8, borderRadius: 10, background: test ? '#fff3cd' : '#f5f5f5' }}><input type="checkbox" style={{ width: 22, height: 22 }} checked={test} onChange={(e) => setTest(e.target.checked)} /><span><b>🧪 ทดลองกดแทนทุกชื่อ (แอดมิน · เฉพาะต้นแบบ)</b><br /><small>ปิด = กดได้เฉพาะชื่อที่ตรงกับบัญชีของคุณ</small></span></label>}
    </div>
  )
}
