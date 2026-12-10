import { useState } from 'react'
import { BellIcon } from './WorkBell'
import RoomChat from './RoomChat'
import { useAnnouncements, useRoomChat } from '../lib/data'
import { getSeen, roomSummaries } from '../lib/roomChat'
import { ALL_WORKS } from '../lib/announce'
import { newId } from '../lib/money'
import { MEETING_TABS } from '../lib/workTabs'

const when = (t: number) => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** กระดิ่งของแอดมินที่หน้าห้องทำงาน: เขียนข่าว เลือกงานที่จะส่ง (หรือทุกงาน) → ขึ้นที่กระดิ่งของงานนั้น ๆ */
export default function AnnounceAdmin() {
  const ann = useAnnouncements()
  const chat = useRoomChat()
  const [, setTick] = useState(0)
  const [room, setRoom] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [to, setTo] = useState<number[]>([])
  const [err, setErr] = useState('')
  const [popup, setPopup] = useState(false)
  const all = to.includes(ALL_WORKS)
  const toggle = (n: number) => setTo((t) => (t.includes(n) ? t.filter((x) => x !== n) : [...t.filter((x) => x !== ALL_WORKS), n]))
  const send = () => {
    if (!text.trim()) { setErr('พิมพ์ข้อความก่อนส่ง'); return }
    if (to.length === 0) { setErr('เลือกงานที่จะส่งถึง (หรือ “ทุกงาน”)'); return }
    if (!ann.put([{ id: newId('ann'), text: text.trim(), works: to, at: Date.now(), ...(popup && to.includes(ALL_WORKS) ? { popup: true } : {}), updated: 0 }])) { setErr('ส่งไม่ได้ — สิทธิ์ของท่านไม่พอ'); return }
    setText(''); setTo([]); setErr(''); setPopup(false)
  }
  const rooms = roomSummaries(chat.list, (n) => getSeen('admin', n))
  const unreadAll = rooms.reduce((a, r) => a + r.unread, 0)
  const name = (n: number) => MEETING_TABS.find((t) => t.n === n)?.name ?? `งาน ${n}`
  return (
    <span className="bellwrap no-print">
      <button type="button" className={`bellbtn${unreadAll > 0 ? ' bellbtn--new' : ''}`} aria-expanded={open} aria-label={unreadAll > 0 ? `ส่งข่าวถึงแต่ละงาน · มีข้อความจากห้องงาน ${unreadAll}` : 'ส่งข่าวถึงแต่ละงาน'} onClick={() => setOpen(!open)}><BellIcon />{unreadAll > 0 && <i className="bellbtn__n" aria-hidden="true">{unreadAll}</i>}</button>
      {open && (
        <div className="bellpanel bellpanel--admin card" role="region" aria-label="ส่งข่าวถึงแต่ละงาน">
          {rooms.length > 0 && (
            <section aria-label="ข้อความจากห้องงาน">
              <b>💬 ข้อความจากห้องงาน</b>
              <ul className="roomlist">
                {rooms.map((r) => (
                  <li key={r.n}>
                    <button type="button" className={`roomlist__row${r.unread ? ' roomlist__row--new' : ''}`} aria-expanded={room === r.n} aria-label={`ห้อง ${name(r.n)}${r.unread ? ` มีข้อความใหม่ ${r.unread}` : ''}`} onClick={() => setRoom(room === r.n ? null : r.n)}>
                      <b>{name(r.n)}</b>
                      <span className="small muted roomlist__last">{r.last.fromAdmin ? 'แอดมิน: ' : `${r.last.by}: `}{r.last.text}</span>
                      {r.unread > 0 && <i className="bellbtn__n roomlist__n" aria-hidden="true">{r.unread}</i>}
                    </button>
                    {room === r.n && <RoomChat n={r.n} side="admin" canWrite onSeen={() => setTick((x) => x + 1)} />}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <b>ส่งข่าวถึงแต่ละงาน</b>
          <div className="field"><label htmlFor="ann-text">ข้อความ</label><textarea id="ann-text" className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="เช่น ประชุมกรรมการวันอาทิตย์หน้า" /></div>
          <fieldset className="bellpanel__to"><legend className="small">ส่งถึง</legend>
            <label className="row"><input type="checkbox" checked={all} onChange={() => setTo(all ? [] : [ALL_WORKS])} /> <b>ทุกงาน</b></label>
            {MEETING_TABS.map((t) => <label key={t.n} className="row"><input type="checkbox" disabled={all} checked={all || to.includes(t.n)} onChange={() => toggle(t.n)} /> {t.name}</label>)}
          </fieldset>
          {all && <label className="row"><input type="checkbox" checked={popup} onChange={(e) => setPopup(e.target.checked)} /> <b>เด้งเป็นหน้าต่างทุกครั้งที่เปิดแอป</b></label>}
          {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
          <button type="button" className="btn btn--gold" onClick={send}>ส่งข่าว</button>
          <b className="small">ที่ส่งแล้ว</b>
          {ann.list.length === 0 ? <p className="muted small" style={{ margin: 0 }}>ยังไม่เคยส่งข่าว</p> : (
            <ul className="bellpanel__list">
              {ann.list.map((x) => (
                <li key={x.id}>
                  <span className="small muted">{when(x.at)} → {x.popup ? '🔔 เด้งตอนเปิดแอป · ' : ''}{x.works.includes(ALL_WORKS) ? 'ทุกงาน' : x.works.map(name).join(', ')}</span>
                  <span style={{ whiteSpace: 'pre-wrap' }}>{x.text}</span>
                  <button type="button" className="mini" aria-label={`ลบข่าว ${x.text.slice(0, 20)}`} onClick={() => { if (confirm('ลบข่าวนี้ออกจากทุกงาน?')) ann.remove(x.id) }}>ลบ</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </span>
  )
}
