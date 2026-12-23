import { loadWeekAnchor, saveWeekAnchor } from '../lib/weekAnchor'
import { useVisitNs } from '../lib/labNs'
import { useMemo, useRef, useState } from 'react'
import { LIGHT } from '../lib/lightBox'
import AbsentList from './AbsentList'
import { VisitForm } from './PastoralVisits'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import { useRole } from '../lib/members'
import { removeMemberPhotoFile } from '../lib/memberPhoto'
import { distanceM, homeFromCheckin } from '../lib/geo'
import { activityId, activityLines, isOutLine, joinActs, splitActs } from '../lib/activityLines'
import { shareVisit, visitShareText } from '../lib/visitShare'
import Sheet from './Sheet'
import { AdminVisitEdit, useSaveVisitEdit } from './VisitEditSheet'
import QuickPin from './QuickPin'
import { ActTick } from './ActivityChecklist'
import FitBox from './FitBox'
import ActivityPlanEditor from './ActivityPlanEditor'
import { useActivityLog, useAttendance, useChurchMembers, useSettings, useTripLogs, useVisitPlans, useVisits, useWorkTeams } from '../lib/data'
import { rebuildTrip, tripPoints } from '../lib/pinOps'
import { slotOfTime } from '../lib/pinSync'
import { addDays, be, monthName, todayISO } from '../lib/money'
import { visitStats } from '../lib/pastoral'
import { toAttendance } from '../lib/registry'
import { dayKind, DAY_NAMES, splitVisitors, sundayOf, weekDays } from '../lib/visits'
import type { Visit } from '../lib/types'
import { addItem, addPlace, removeItem, removePlace, setSlot, setSlotNote, noteOf, SLOTS, type PlanDoc, type Slot, type SlotKey } from '../lib/visitPlan'

/** หมุดสีเขียว = เช็คอินแล้ว (รายงาน) */
const GreenPin = () => <svg viewBox="0 0 24 24" width="1em" height="1em" role="img" aria-label="เช็คอินแล้ว" style={{ marginLeft: 6, verticalAlign: '-0.12em' }}><path fill="#1e9e4a" stroke="#0b6b2c" strokeWidth="1" d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z" /><circle cx="12" cy="9" r="2.6" fill="#fff" /></svg>
const NAVY = '#14264a', RED = '#a4262c', GOLD = '#c99a14'
const TONE: Record<Slot, { bg: string; dark: string; tint: string }> = {
  เช้า: { bg: '#f6b73c', dark: '#6b4a00', tint: '#fff6dd' },
  บ่าย: { bg: '#4a90d9', dark: '#0e3a6b', tint: '#e8f2fc' },
  ค่ำ: { bg: '#7b5ea7', dark: '#3a2466', tint: '#f0eaf8' },
}
const EN: Record<Slot, string> = { เช้า: 'Morning Visits', บ่าย: 'Afternoon Visits', ค่ำ: 'Evening · Cell Group' }
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DEFAULT_VERSE = '“จงรักกันและกัน เหมือนที่เรารักท่านทั้งหลาย” — ยอห์น 15:12 · “Love one another as I have loved you.” — John 15:12'
const cell: React.CSSProperties = { border: '1.5px solid #5a6a8c', padding: '6px 8px', verticalAlign: 'top', fontSize: 18, lineHeight: 1.3 }
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties

/** ภาคของการเยี่ยมจริง: ตามภาคที่วางแผนไว้ ไม่มีแผน = ดูจากเวลาเช็คอิน (ก่อน 12 เช้า · ก่อน 18 บ่าย · หลังจากนั้นค่ำ) */
export const slotOfVisit = (v: Visit, doc: PlanDoc): SlotKey => {
  const planned = doc.items.find((x) => x.id === v.memberId)?.slot
  if (planned) return planned
  if (v.memberId.startsWith('place:')) for (const k of [...SLOTS.map((x) => x.k), 'day' as const]) if (doc.places?.[k]?.includes(v.memberId.slice(6))) return k
  const h = v.checkin ? new Date(v.checkin.at).getHours() : 13
  return h < 12 ? 'เช้า' : h < 18 ? 'บ่าย' : 'ค่ำ'
}
const dmy = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d}/${m}/${String(be(y)).slice(2)}` }
const dayName = (d: string) => DAY_NAMES[new Date(d + 'T00:00:00Z').getUTCDay()]
/** “10-14 พฤศจิกายน 2569” หรือข้ามเดือน “30 พฤศจิกายน 2569 – 4 ธันวาคม 2569” */
const rangeTitle = (a: string, b: string) => {
  const [ya, ma, da] = a.split('-').map(Number), [yb, mb, db] = b.split('-').map(Number)
  return ya === yb && ma === mb ? `${da}-${db} ${monthName(ma)} ${be(ya)}` : `${da} ${monthName(ma)} ${be(ya)} – ${db} ${monthName(mb)} ${be(yb)}`
}

/** หน้าต่างแก้ช่องหนึ่ง: เลือกคน (จากรายชื่อขาดนมัสการ กด ＋) · สถานที่/โครงการ (ไม่ผูกรายชื่อ) · หมายเหตุ */
function CellEditor({ date, slot, doc, onChange, onClose, recordOnly, planOnly }: { date: string; slot: SlotKey; doc: PlanDoc; onChange: (d: PlanDoc) => void; onClose: () => void; /** หน้า “บันทึก”: เห็นรายชื่อที่วางแผนไว้และบันทึกเยี่ยมได้ แก้แผนไม่ได้ */ recordOnly?: boolean; /** หน้า “วางแผน”: เป็นแค่ข้อความ ไม่มีปุ่มบันทึกเยี่ยม/แผนที่ */ planOnly?: boolean }) {
  const adminHere = useRole() === 'admin'
  const ns = useVisitNs()
  const people = useChurchMembers()
  const y = new Date().getFullYear()
  const a0 = useAttendance(y), a1 = useAttendance(y - 1, false), a2 = useAttendance(y - 2, false), a3 = useAttendance(y - 3, false)
  const today = todayISO()
  const att = useMemo(() => toAttendance([a3, a2, a1, a0].flatMap((st) => st.items)), [a0.items, a1.items, a2.items, a3.items]) // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => visitStats(att, today), [att, today])
    const [place, setPlace] = useState('')
  const [kind, setKind] = useState<'act' | 'out' | 'visit' | null>(null) // เลือกก่อนว่าจะทำกิจกรรมหรือการเยี่ยม
  const [ticked, setTicked] = useState<string[]>([]) // ติ๊กไว้เพื่อบันทึก “เยี่ยมแล้ว” ทีเดียวพร้อมกัน
  const tick = (id: string, on: boolean) => setTicked((xs) => on ? (xs.includes(id) ? xs : [...xs, id]) : xs.filter((x) => x !== id))
  const visits = useVisits(true, ns)
  const team = useWorkTeams().of(4)
  const [form, setForm] = useState<{ entry: Visit | null; member?: { id: string; name: string }; group?: { id: string; name: string }[]; place?: string } | null>(null)
  const done = (id: string) => visits.list.find((v) => v.date === date && v.memberId === id)
  const mine = doc.items.filter((x) => (x.slot ?? 'บ่าย') === slot)
  const places = doc.places?.[slot] ?? []
  const toggle = (m: { id: string; name: string }) => { if (mine.some((x) => x.id === m.id) && done(m.id)) { if (!adminHere) { window.alert(`${m.name} เยี่ยมและบันทึกแล้ว — เอาออกจากแผนไม่ได้ (ให้แอดมินดำเนินการหากต้องแก้)`); return } if (!window.confirm(`${m.name} เยี่ยมและบันทึกแล้ว\nถ้าเอาออกจากแผน ชื่อจะหายจากตารางวางแผน/บันทึก (รายงานการเยี่ยมยังอยู่)\nต้องการเอาออกหรือไม่?`)) return } if (!planOnly) tick(m.id, !mine.some((x) => x.id === m.id)); onChange(mine.some((x) => x.id === m.id) ? removeItem(doc, m.id) : doc.items.some((x) => x.id === m.id) ? setSlot(doc, m.id, slot) : setSlot(addItem(doc, m), m.id, slot)) }
  const pend = [...mine.map((x) => ({ id: x.id, name: x.name })), ...places.map((p) => ({ id: `place:${p}`, name: p }))].filter((x) => ticked.includes(x.id) && !done(x.id))
  const [shareMsg, setShareMsg] = useState('')
  const shareDone = async (v: Visit) => { // แชร์รายงาน: เยี่ยมที่ไหน/ใคร + รูป (รวมคนที่เช็คอินพร้อมกัน)
    const same = v.checkin ? visits.list.filter((x) => x.date === date && x.checkin?.at === v.checkin!.at) : [v]
    const names = same.filter((x) => !x.absent).map((x) => x.memberName), gone = same.filter((x) => x.absent).map((x) => x.memberName)
    const text = visitShareText({ dateText: `${dayName(date)} ${dmy(date)}`, names, absentNames: gone, visitor: v.visitor, checkin: v.checkin ?? null, note: v.reason, place: v.place })
    const r = await shareVisit(text, [...new Set(same.flatMap((x) => x.photos ?? []))])
    setShareMsg(r === 'shared' ? 'ส่งออกแล้ว' : r === 'copied' ? 'คัดลอกข้อความแล้ว — เปิดไลน์แล้วกดวาง' : r === 'cancelled' ? '' : 'แชร์ไม่ได้บนเครื่องนี้')
  }
  // เช็คอินที่บ้าน → พิกัดบ้าน · เช็คอินที่ทำงาน → พิกัดที่ทำงาน ในทะเบียนสมาชิกอัตโนมัติ (ยังไม่มี = ตั้งให้เลย · มีแล้วและห่างเกิน 100 ม. ถามก่อนทับ) · สถานที่/โหมดทดสอบไม่นับ
  const pinHomes = (vs: Visit[]) => {
    for (const v of vs) {
      if (!v.checkin || v.checkin.sim || v.memberId.startsWith('place:')) continue
      const m = people.items.find((x) => x.id === v.memberId)
      if (!m) continue
      const at = { lat: v.checkin.lat, lng: v.checkin.lng }
      if (v.checkin.kind === 'place') { // จุดนัดพบ: เก็บล่าสุดเสมอ (คลาดเคลื่อน ≤100 ม. คงพิกัดเดิม แต่ใส่ชื่อสถานที่ถ้ายังไม่มี)
        const near = typeof m.placeLat === 'number' && typeof m.placeLng === 'number' && distanceM(at, { lat: m.placeLat, lng: m.placeLng }) <= 100
        people.put([{ ...m, ...(near ? { placeName: m.placeName || v.place || undefined } : { placeLat: at.lat, placeLng: at.lng, placeName: v.place || m.placeName }) }])
        continue
      }
      const work = v.checkin.kind === 'work' // เช็คอินที่ทำงาน → พิกัดที่ทำงานของสมาชิก (ทุกคนที่ติ๊กพร้อมกันได้พิกัดเดียวกัน)
      const cur = work ? { lat: m.workLat, lng: m.workLng } : { lat: m.lat, lng: m.lng }
      const r = homeFromCheckin(cur, at)
      if (r.action === 'keep') continue
      if (r.action === 'ask' && !window.confirm(`พิกัด${work ? 'ที่ทำงาน' : 'บ้าน'}ของ ${m.name} ในทะเบียนต่างจากจุดเช็คอินนี้ ${r.meters} เมตร\nอัปเดตตามจุดเช็คอินนี้ไหม?`)) continue
      // กติกา: ยังไม่มีพิกัด → ใช้จุดเช็คอินใหม่ · มีแล้วและคลาดเคลื่อนไม่เกิน 100 ม. → ใช้พิกัดเดิม (ข้างบน) · ถ้าบ้าน/ที่ทำงานอีกอันอยู่ใกล้จุดนี้ (≤100 ม.) → ใช้พิกัดของอันนั้นเป็นหลัก
      const other = work ? { lat: m.lat, lng: m.lng } : { lat: m.workLat, lng: m.workLng }
      const useOther = typeof other.lat === 'number' && typeof other.lng === 'number' && distanceM(at, { lat: other.lat, lng: other.lng }) <= 100
      const final = useOther ? { lat: other.lat as number, lng: other.lng as number } : at
      people.put([{ ...m, ...(work ? { workLat: final.lat, workLng: final.lng } : final) }])
    }
  }
  const noteRef = useRef<string | null>(null) // ข้อความหมายเหตุที่พิมพ์ค้างอยู่ — บันทึกตอนกด “บันทึก” หรือปิด
  // บันทึกจุดนี้แล้ว: ชื่อสถานที่ย้ายไปอยู่กับรายการที่บันทึก และล้างช่องหมายเหตุ/สถานที่ของช่อง ให้คนที่เหลือที่ย้ายไปที่ใหม่พิมพ์ใหม่ (เช่น โคโค่ หัวหิน)
  const actStore = useActivityLog(ns)
  /** เอารายการกิจกรรมออกจากแผน: ถ้ามีการบันทึกทำแล้วไว้ ถามว่าจะลบการบันทึก (รูป เส้นทาง ค่าน้ำมัน) ด้วยไหม — ไม่ลบ = ไม่นับในรายงานอยู่ดี */
  const commitNote = (t: string) => {
    const keep = activityLines(t), gone = activityLines(noteOf(doc, slot)).filter((l) => !keep.includes(l))
    const recs = actStore.list.filter((a) => a.date === date && a.slot === slot && gone.includes(a.text))
    if (recs.length && window.confirm(`กิจกรรมที่เอาออกจากแผน มีการบันทึกทำแล้ว ${recs.length} รายการ\n“${recs.map((r) => r.text).join('” “')}”\nลบการบันทึก (รูป เส้นทาง ค่าน้ำมัน) ด้วยหรือไม่?\n\nตกลง = ลบการบันทึกด้วย · ยกเลิก = เก็บไว้ (ไม่นับในรายงานจนกว่าจะใส่รายการกลับ)`)) recs.forEach((r) => { (r.photos ?? []).forEach((p) => void removeMemberPhotoFile(p)); actStore.remove(r.id) })
    onChange(setSlotNote(doc, slot, t))
  }
  const finish = () => { if (noteRef.current !== null && noteRef.current !== (noteOf(doc, slot) ?? '')) commitNote(noteRef.current); onClose() }
  return (
    <Sheet title={`${dayName(date)} ${dmy(date)} · ${slot === 'day' ? 'กิจกรรมช่วงเช้า' : `ภาค${slot}`}`} onClose={finish}>
      {kind === null && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }} role="group" aria-label={`เลือกประเภทที่จะ${planOnly ? 'วางแผน' : 'บันทึก'}`}>
          {([['act', '⛪', 'งานภายใน', planOnly ? 'ไม่ใช้รถ' : 'ไม่ใช้รถ · ติ๊กทำแล้ว', '#fff7e6', '#e0b100'], ['out', '🚗', 'งานภายนอก', planOnly ? 'ใช้รถ ออกนอกสถานที่' : 'ใช้รถ · ติ๊กทำแล้ว', '#eef4ff', '#2f6fd0'], ['visit', '🏠', 'งานเยี่ยมเยียน', planOnly ? 'เลือกคนที่จะไปเยี่ยม' : `บันทึกและเช็คอิน${mine.length ? ` · ${mine.length} คนในแผน` : ''}`, '#eef9f2', '#1e8e3e']] as const).map(([k, ico, name, sub, bg, bd]) => (
            <button key={k} type="button" onClick={() => setKind(k)} style={{ ...LIGHT, background: bg, border: `3px solid ${bd}`, borderRadius: 16, padding: '14px 4px', font: 'inherit', fontWeight: 800, fontSize: '1rem', color: '#1a2b4c', lineHeight: 1.25 }}>
              <div style={{ fontSize: 38 }} aria-hidden="true">{ico}</div>{name}<div className="small" style={{ fontWeight: 600 }}>{sub}</div>
            </button>))}
        </div>
      )}
      {kind !== null && <button type="button" className="mini" style={{ alignSelf: 'flex-start' }} onClick={() => setKind(null)}>‹ เปลี่ยนประเภท ({kind === 'act' ? '⛪ งานภายใน' : kind === 'out' ? '🚗 งานภายนอก' : '🏠 งานเยี่ยมเยียน'})</button>}
      {kind === 'out' && <QuickPin ns={ns} embedded />}
      {kind === 'act' && (() => {
        const { inn, out } = splitActs(noteOf(doc, slot))
        return <ActivityPlanEditor key={`${date}-${slot}-act`} value={inn.join('\n')} label="⛪ งานภายใน (ในสถานที่ ไม่ใช้รถ) ของช่วงนี้" placeholder="เช่น อธิษฐานเช้า · ตกแต่งสถานที่" hint={!!planOnly}
          {...(planOnly ? {} : { extra: (l: string) => <ActTick date={date} slot={slot} line={l} ns={ns} vehicles />, locked: (l: string) => actStore.list.some((x) => x.id === activityId(date, slot, l)) })}
          onDraft={(t) => { noteRef.current = joinActs(activityLines(t), out) }} onCommit={(t) => { noteRef.current = null; commitNote(joinActs(activityLines(t), out)) }} />
      })()}
      {kind === 'visit' && (
        <>
      {!planOnly && pend.length > 0 && <div style={{ position: 'sticky', top: 0, zIndex: 3, display: 'flex', justifyContent: 'flex-end', paddingBottom: 6, pointerEvents: 'none' }}>
        <div role="dialog" aria-label="ยืนยันบันทึกการเยี่ยม" style={{ pointerEvents: 'auto', width: '88%', ...LIGHT, background: '#fff', border: '3px solid #d4af37', borderRadius: 16, boxShadow: '0 8px 24px rgba(0,0,0,.4)', padding: '10px 12px' }}>
          <b style={{ display: 'block', fontSize: '1.05rem' }}>📍 บันทึกและเช็คอินการเยี่ยม · {pend.length} คน ในพิกัดเดียวกัน</b>
          <ol style={{ margin: '4px 0 6px', paddingLeft: '1.4rem', fontSize: '1.05rem', maxHeight: '8.5rem', overflowY: 'auto' }}>{pend.map((x) => <li key={x.id}>{x.name.replace(/^place:/, '')}</li>)}</ol>
          <div className="muted small" style={{ marginBottom: 6 }}>กดปุ่มด้านล่างเพื่อบันทึกการเยี่ยม — เลือกเช็คอินที่บ้านหรือที่ทำงาน (ใช้พิกัดเดียวกันทั้ง {pend.length} คน · ใครอยู่คนละที่ ให้เอาติ๊กออกแล้วบันทึกแยกทีหลัง)</div>
          <button type="button" className="btn btn--gold btn--block" onClick={() => setForm({ entry: null, group: pend, place: '' })}>📍 คลิกเพื่อบันทึกและเช็คอินตามรายชื่อ ›</button>
        </div></div>}
      {!planOnly && (() => {
        // สรุปสาย: จัดกลุ่มรายการที่บันทึกแล้วในช่องนี้ตามชุดผู้ออกเยี่ยม (ชุดเดียวกัน = สายเดียวกัน) เรียงตามเวลา
        const ids = new Set([...mine.map((x) => x.id), ...places.map((p) => `place:${p}`)])
        const vs = visits.list.filter((v) => v.date === date && ids.has(v.memberId))
        const g = new Map<string, Visit[]>()
        for (const v of vs) { const key = splitVisitors(v.visitor ?? '')[0] || '(ไม่ระบุผู้ออกเยี่ยม)'; g.set(key, [...(g.get(key) ?? []), v]) }
        const lines = [...g.entries()].sort((a, b) => Math.min(...a[1].map((v) => v.checkin?.at ?? v.updated)) - Math.min(...b[1].map((v) => v.checkin?.at ?? v.updated)))
        const left = [...mine.map((x) => x.name), ...places].filter((_, i) => !done(i < mine.length ? mine[i].id : `place:${places[i - mine.length]}`))
        if (!lines.length && !left.length) return null
        return (
          <div role="status" style={{ ...LIGHT, background: '#f1f8f4', border: '1.5px solid #8fcfa4', borderRadius: 12, padding: '8px 10px' }}>
            <b>🚗 ความคืบหน้าของแต่ละสาย</b>
            {lines.map(([who, list], i) => (
              <div key={who} style={{ marginTop: 4 }}>
                <b>สายที่ {i + 1}</b> · หัวหน้า {who} — <span style={{ color: '#1e7a3c', fontWeight: 700 }}>ออกเยี่ยมแล้ว {list.length} คน ✓</span>
                <div className="small" style={{ color: '#555' }}>{list.map((v) => v.memberName.replace(/^place:/, '')).join(' · ')}{list[0].place ? ` · 📌 ${list[0].place}` : ''}</div>
              </div>))}
            {left.length > 0
              ? <div style={{ marginTop: 6, color: '#8a5a00' }}><b>⏳ ยังเหลือ {left.length} คน</b> <span className="small">— สายถัดไปติ๊กชื่อคนที่จะไป แล้วกดบันทึกและเช็คอิน: {left.join(' · ')}</span></div>
              : <div style={{ marginTop: 6, color: '#1e7a3c' }}><b>✅ ครบทุกคนในช่องนี้แล้ว</b></div>}
          </div>)
      })()}
      {mine.length > 0 && <b className="small">{planOnly ? '👥 คนที่จะไปเยี่ยม' : '📍 คนที่จะบันทึกและเช็คอินเยี่ยม'} ({mine.length})</b>}
      {mine.length > 0 && <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{mine.map((x) => { const v = done(x.id); return <li key={x.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '3px 0' }}>{!planOnly && <input type="checkbox" aria-label={`ติ๊กเยี่ยม ${x.name}`} style={{ width: 22, height: 22 }} checked={!!v || ticked.includes(x.id)} disabled={!!v} onChange={(e) => tick(x.id, e.target.checked)} />}<span>{x.name}{v ? (v.absent ? ' ✗ ไม่พบ' : ' ✓') : ''}</span> {!planOnly && v && <button type="button" className="mini" aria-label={`แก้การเยี่ยม ${x.name}`} onClick={() => setForm({ entry: v, member: { id: x.id, name: x.name } })}>✎ แก้</button>}{!planOnly && v && <button type="button" className="mini" aria-label={`แชร์รายงาน ${x.name}`} title="แชร์เข้ากลุ่ม" onClick={() => void shareDone(v)}>📤</button>} {!recordOnly && (!v || adminHere) && <button type="button" className="mini" aria-label={`เอา ${x.name} ออก`} onClick={() => { if (v && !window.confirm(`${x.name} เยี่ยมและบันทึกแล้ว\nถ้าเอาออกจากแผน ชื่อจะหายจากตารางวางแผน/บันทึก (รายงานการเยี่ยมยังอยู่)\nต้องการเอาออกหรือไม่?`)) return; tick(x.id, false); onChange(removeItem(doc, x.id)) }}>✕</button>}</li> })}</ul>}
      {!recordOnly && <AbsentList hideLabel {...(planOnly ? { att } : { att, hideStatus: true })} members={people.items} stats={stats} today={today} label="ค้นหาสมาชิก" selectedIds={doc.items.map((x) => x.id)} onPick={toggle} />}
      <b className="small">📍 สถานที่ / โครงการ{recordOnly ? '' : ' (ไม่ใส่ชื่อคน)'}</b>
      <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{places.map((p, i) => { const v = done(`place:${p}`); return <li key={`${p}-${i}`} className="row" style={{ gap: 8, alignItems: 'center', padding: '3px 0' }}>{!planOnly && <input type="checkbox" aria-label={`ติ๊กไปแล้ว ${p}`} style={{ width: 22, height: 22 }} checked={!!v || ticked.includes(`place:${p}`)} disabled={!!v} onChange={(e) => tick(`place:${p}`, e.target.checked)} />}<span>📍 {p}{v ? ' ✓' : ''}</span> {!planOnly && v && <button type="button" className="mini" aria-label={`แก้การเยี่ยม ${p}`} onClick={() => setForm({ entry: v, member: { id: `place:${p}`, name: p } })}>✎ แก้</button>}{!planOnly && v && <button type="button" className="mini" aria-label={`แชร์รายงาน ${p}`} title="แชร์เข้ากลุ่ม" onClick={() => void shareDone(v)}>📤</button>} {!recordOnly && (!v || adminHere) && <button type="button" className="mini" aria-label={`ลบ ${p}`} onClick={() => { if (v && !window.confirm(`“${p}” บันทึกเยี่ยมแล้ว\nถ้าเอาออกจากแผน จะหายจากตารางวางแผน/บันทึก (รายงานการเยี่ยมยังอยู่)\nต้องการเอาออกหรือไม่?`)) return; tick(`place:${p}`, false); onChange(removePlace(doc, slot, i)) }}>✕</button>}</li> })}</ul>
      {!recordOnly && (
      <div className="row" style={{ gap: 6 }}>
        <input className="input grow" aria-label="สถานที่หรือโครงการ" placeholder="เช่น โครงการโคโค่ · ร้านพี่ตาล" value={place} onChange={(e) => setPlace(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && place.trim()) { onChange(addPlace(doc, slot, place)); setPlace('') } }} />
        <button type="button" className="btn btn--gold" onClick={() => { if (place.trim()) { onChange(addPlace(doc, slot, place)); setPlace('') } }}>＋ เพิ่ม</button>
      </div>
      )}
        </>
      )}
      {shareMsg && <span className="muted small" role="status">{shareMsg}</span>}
      {kind !== 'out' && <div style={{ position: 'sticky', bottom: 0, background: 'var(--card, #fff)', paddingTop: 6, paddingBottom: 6, zIndex: 2 }}><button type="button" className="btn btn--block" onClick={finish}>{planOnly || kind === 'act' ? '✓ บันทึก' : '📍 บันทึกและเช็คอิน'}</button></div>}
      {form && (
        <VisitForm vehicles date={date} entry={form.entry} stop={0} {...(form.group ? { group: form.group, onSaveMany: (vs: Visit[]) => { visits.put(vs); pinHomes(vs); setForm(null) } } : {})} team={team.map((t) => t.name).filter(Boolean)} writeNames members={people.items} stats={stats} today={today}
          preset={{ ...(form.member ? { member: form.member } : {}), ...(form.entry ? {} : { place: form.place ?? '' }) }}
          photoShared={(p) => visits.list.some((v) => v.id !== form.entry?.id && v.photos?.includes(p))}
          onClose={() => setForm(null)} onSave={(v) => { visits.put([v]); pinHomes([v]); setForm(null) }}
          onDelete={form.entry && adminHere ? () => { if (confirm(`ลบการเยี่ยม ${form.entry!.memberName}?\n⚠️ มีผลกับรายงาน: จะหายจากรายงาน สถิติ และค่าน้ำมัน แน่ใจหรือไม่?`)) { visits.remove(form.entry!.id); setForm(null) } } : undefined} />
      )}
    </Sheet>
  )
}

/**
 * ตารางเยี่ยมเยียนรายสัปดาห์: แถว = วัน (อังคาร–เสาร์ · วันที่ตามปฏิทินอัตโนมัติ) · คอลัมน์ 2 = ข้อความช่วงเช้า/กิจกรรมประจำของวัน (พิมพ์เอง)
 * คอลัมน์ 3–5 = ภาคเช้า/บ่าย/ค่ำ: เลือกคน (กด ＋) · เพิ่มสถานที่/โครงการ · หมายเหตุ · พิมพ์/PDF A4 แนวนอน
 */
/** หัวกระดาษ 3 แผ่น: เตรียมการเยี่ยม → บันทึกการเยี่ยม → รายงานการเยี่ยม (แผ่นที่ 3 ใช้ประมวลผล/ติดประกาศ) */
const TITLE = {
  plan: { th: 'เตรียมงานและการเยี่ยมครอบครัวศิลาเอก', en: 'Cornerstone Family Visitation Preparation · Pastoral Visits', short: 'เตรียมการเยี่ยม', file: 'เตรียมการเยี่ยม' },
  record: { th: 'บันทึกงานและการเยี่ยมครอบครัวศิลาเอก', en: 'Cornerstone Family Visitation Record · Pastoral Visits', short: 'บันทึกการเยี่ยม', file: 'บันทึกการเยี่ยม' },
  report: { th: 'รายงานงานและการเยี่ยมครอบครัวศิลาเอก', en: 'Cornerstone Family Visitation Report · Pastoral Visits', short: 'รายงานการเยี่ยม', file: 'รายงานการเยี่ยม' },
} as const

export default function VisitTimetableLab({ mode = 'plan' }: { mode?: 'plan' | 'record' | 'report' }) {
  const ns = useVisitNs()
  const { settings } = useSettings()
  const church = settings.churchName.split(' ')[0]
  const plans = useVisitPlans(ns)
  const visits = useVisits(true, ns)
  const today = todayISO()
  // สัปดาห์ที่เปิดดู: ใช้ร่วมกันทั้ง วางแผน/บันทึก/รายงาน (เลื่อนไปสัปดาห์ก่อน/ถัดไปได้อิสระ)
  const [anchor, setAnchorRaw] = useState(() => loadWeekAnchor(today))
  const setAnchor = (d: string) => { setAnchorRaw(d); saveWeekAnchor(d, today) }
  const sunday = sundayOf(addDays(anchor, -1)) // ถ้าเปิดตรงวันอาทิตย์ ให้อยู่ในสัปดาห์ที่จบด้วยวันอาทิตย์นั้น
  const days = [addDays(sunday, 1), ...weekDays(sunday).filter((d) => dayKind(d) === 'visit'), addDays(sunday, 7)] // จันทร์–อาทิตย์ (วันจันทร์และวันอาทิตย์ก็มีการเยี่ยม/ใช้รถได้)
  const ref = useRef<HTMLDivElement>(null)
  const canEdit = plans.canEdit()
  const monday = addDays(sunday, 1)
  const verse = plans.verseOf(monday) || DEFAULT_VERSE
  const [edit, setEdit] = useState<{ d: string; slot: SlotKey } | null>(null)
  const report = mode === 'report' // รายงานผลจริง · plan = วางแผน (แก้ได้) · record = มุมมองเดียวกัน แตะช่องเพื่อบันทึกเยี่ยม
  const visitedBy = useMemo(() => {
    const m = new Map<string, Set<string>>()
    for (const v of visits.list) if (!v.absent) m.set(v.date, new Set([...(m.get(v.date) ?? []), v.memberId]))
    return m
  }, [visits.list])
  const shift = (n: number) => setAnchor(addDays(sunday, n * 7 + 3))
  const total = days.reduce((n, d) => n + plans.of(d).items.length, 0)
  const range = rangeTitle(days[0], days[days.length - 1])
  const isAdmin = useRole() === 'admin'
  const acts = useActivityLog(ns)
  const doneAct = (d: string, slot: string, line: string) => acts.list.some((x) => x.id === activityId(d, slot, line))
  /** จำนวนรถที่ไปกิจกรรมนี้ (รถคันที่สองที่ร่วมเส้นทางเดิมนับด้วย) — แสดงเมื่อมี 2 คันขึ้นไป */
  const carsTag = (d: string, slot: string, line: string) => { const n = (acts.list.find((x) => x.id === activityId(d, slot, line))?.extraCars?.length ?? 0) + 1; return n > 1 ? <b style={{ fontStyle: 'normal', color: '#1e5fa8' }}> 🚗×{n}</b> : null }
  const saveVisitEdit = useSaveVisitEdit()
  const [fix, setFix] = useState<Visit | null>(null) // แอดมินแก้การบันทึกให้
  const [del, setDel] = useState<{ d: string; slot: SlotKey } | null>(null) // รายงาน: แอดมินยกเลิกการบันทึกที่บันทึกผิด
  // รายงาน: แอดมินแตะที่ตัวกิจกรรม (ไอคอน ⛪/🚗 + ชื่อ) ในตารางได้เลย → แก้ชื่อ / ลบ ทันที
  const [lineFix, setLineFix] = useState<{ d: string; slot: SlotKey; line: string } | null>(null)
  const tl = useTripLogs(ns)
  const stg = useSettings().settings
  const churchPt = typeof stg.churchLat === 'number' && typeof stg.churchLng === 'number' ? { lat: stg.churchLat, lng: stg.churchLng } : null
  /** กิจกรรมที่มาจากปักหมุด/เช็คอิน = สร้างจากจุดในรอบการเดินทาง (ระบบสร้างคืนเองถ้าจุดยังอยู่) → ต้องลบ/แก้ที่จุดต้นทางด้วย */
  const editTripPoints = async (f: { d: string; slot: SlotKey; line: string }, nl: string | null) => {
    for (const t of tl.list.filter((x) => x.qp && x.date === f.d)) {
      const pts = tripPoints(t)
      const hit = (q: { name: string; at: number }) => slotOfTime(q.at) === f.slot && activityLines(q.name)[0] === f.line
      if (!pts.some(hit)) continue
      const rest = nl === null ? pts.filter((q) => !hit(q)) : pts.map((q) => (hit(q) ? { ...q, name: nl } : q))
      if (rest.length === 0) tl.remove(t.id); else tl.put([await rebuildTrip(t, rest, churchPt)])
    }
  }
  const lineRename = async (f: { d: string; slot: SlotKey; line: string }) => {
    const t = window.prompt('แก้ชื่อกิจกรรม', f.line.replace(/^🚗 /, ''))?.trim()
    if (!t) return
    const nl = isOutLine(f.line) ? `🚗 ${t}` : t
    const a = acts.list.find((x) => x.id === activityId(f.d, f.slot, f.line))
    if (!a) return
    const pd = plans.of(f.d)
    await editTripPoints(f, nl)
    acts.put([{ ...a, id: activityId(f.d, f.slot, nl), text: nl, updated: 0 }])
    acts.remove(a.id)
    plans.save(f.d, setSlotNote(pd, f.slot, activityLines(noteOf(pd, f.slot) ?? '').map((x) => (x === f.line ? nl : x)).join('\n')))
    setLineFix(null)
  }
  const lineDrop = async (f: { d: string; slot: SlotKey; line: string }) => {
    if (!confirm(`ลบกิจกรรม “${f.line.replace(/^🚗 /, '')}” ?\n⚠️ มีผลกับรายงาน: จะหายจากรายงาน/สถิติ ลบบรรทัดนี้ออกจากแผนของช่องนี้ และลบจุดเช็คอิน/ปักหมุดของกิจกรรมนี้ด้วย`)) return
    const pd = plans.of(f.d)
    await editTripPoints(f, null)
    acts.remove(activityId(f.d, f.slot, f.line))
    plans.save(f.d, setSlotNote(pd, f.slot, activityLines(noteOf(pd, f.slot) ?? '').filter((x) => x !== f.line).join('\n')))
    setLineFix(null)
  }
  const open = (d: string, slot: SlotKey) => { if (report) { if (isAdmin) setDel({ d, slot }); return } if (canEdit) setEdit({ d, slot }) }
  const doc = edit ? plans.of(edit.d) : null
  const save = (d: string, next: PlanDoc) => plans.save(d, next)
  // ธีมสีต่างกันตามหน้า: วางแผน = ขาวเรียบ · บันทึก/เช็คอิน = สีอ่อนนุ่ม · รายงาน = เต็มรูปแบบ (กรอบทอง ไล่เฉด) เพราะเป็นหน้าที่ใช้นำเสนอ/ติดประกาศ
  const P = mode === 'plan', R = mode === 'report', C = mode === 'record' // C = บันทึก/เช็คอิน: โทนเขียวมิ้นต์ (สีของการเช็คอิน)
  const cl: React.CSSProperties = { ...cell, border: `1.5px solid ${P ? '#c3cbdb' : R ? '#a8924a' : '#79b8ac'}` }
  const thx = (bg: string, color: string): React.CSSProperties => ({ ...cl, ...keep, background: P ? '#eef1f6' : C ? '#d4efe8' : bg, color: P ? NAVY : C ? '#0f4f47' : color, textAlign: 'center', ...(R ? { borderBottom: `3px solid ${GOLD}` } : {}) })
  const slotBg = (i: number, tint: string) => (P ? '#fff' : C ? (i % 2 ? '#f3fbf8' : '#e4f6f1') : R ? `linear-gradient(180deg, ${i % 2 ? '#fff' : tint}, ${i % 2 ? tint : '#fff'})` : tint)
  return (
    <section aria-label={ns ? 'ตารางเยี่ยมเยียน (ทดลอง)' : 'ตารางเยี่ยมเยียน (ใหม่)'}>
      <div className="no-print weekbar" style={{ margin: '0.2rem 0 0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="สัปดาห์ก่อน" onClick={() => shift(-1)}>‹</button>
        <span className="small"><b>{range}</b>{total ? ` · ${total} คนในแผน` : ''}</span>
        <button type="button" className="mini" aria-label="สัปดาห์ถัดไป" onClick={() => shift(1)}>›</button>
      </div>
      <ScaledPage ref={ref}>
        <FitBox key={`${mode}|${days.map((d) => { const pd = plans.of(d); return pd.items.length + (pd.dayText?.length ?? 0) + JSON.stringify(pd.slotNotes ?? {}).length + JSON.stringify(pd.places ?? {}).length }).join('.')}|${visits.list.length}|${acts.list.length}`}>
        <div style={{ ...keep, display: 'flex', flexDirection: 'column', height: '100%', color: '#111' }}>
          <div style={{ ...keep, ...(P ? { background: '#fff', color: NAVY, border: '2px solid #c3cbdb', borderBottom: `5px solid #c3cbdb` } : R ? { background: `linear-gradient(100deg, ${NAVY}, #274a8a 55%, #1a3566)`, color: '#fff', border: `2px solid ${GOLD}`, borderBottom: `6px solid ${GOLD}`, boxShadow: '0 3px 10px rgba(20,38,74,.35)' } : { background: 'linear-gradient(100deg, #0f5f56, #1f8a7a)', color: '#fff', borderBottom: '5px solid #7fd1c1' }), borderRadius: 14, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 40 }} aria-hidden="true">🏠</span>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontSize: 15, letterSpacing: 1, opacity: 0.9 }}>{church} · ✝ งานอภิบาล</div>
              <div style={{ fontSize: 29, fontWeight: 800, lineHeight: 1.15 }}>{TITLE[mode].th}</div>
              <div style={{ fontSize: 21, fontWeight: 700, color: P ? '#8a6a00' : C ? '#d8fff5' : '#ffd978' }}>วันที่ {range}</div>
              <div style={{ fontSize: 16, fontWeight: 700, opacity: 0.95 }}>{TITLE[mode].en}</div>
            </div>
            <span style={{ fontSize: 40 }} aria-hidden="true">💛</span>
          </div>
          <div style={{ ...keep, display: 'flex', flexDirection: 'column', flex: 1, marginTop: 8, ...(R ? { border: `4px double ${GOLD}`, borderRadius: 12, padding: 4, background: '#fffdf5' } : {}) }}>
          <table aria-label="ตารางเยี่ยมเยียน" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', flex: 1 }}>
            <colgroup><col style={{ width: '13%' }} /><col style={{ width: '15%' }} /><col style={{ width: '24%' }} /><col style={{ width: '24%' }} /><col style={{ width: '24%' }} /></colgroup>
            <thead>
              <tr>
                <th style={{ ...thx(NAVY, '#fff'), fontSize: 18 }}>📅 วัน<br /><span style={{ fontSize: 14 }}>Day / Date</span></th>
                <th style={{ ...thx('#2e7d6b', '#fff'), fontSize: 17 }}>🙏 กิจกรรมช่วงเช้า<br /><span style={{ fontSize: 14 }}>Morning Activity</span></th>
                {SLOTS.map((sl) => <th key={sl.k} style={{ ...thx(TONE[sl.k].bg, sl.k === 'เช้า' ? TONE[sl.k].dark : '#fff'), fontSize: 18 }}>{sl.icon} {sl.label}<br /><span style={{ fontSize: 15 }}>{sl.time.replace(' (กลุ่มเซล)', '')}{sl.k === 'ค่ำ' ? ' (กลุ่มเซล)' : ''}</span><br /><span style={{ fontSize: 14 }}>{EN[sl.k]}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => {
                const pd = plans.of(d), seen = visitedBy.get(d) ?? new Set<string>()
                return (
                  <tr key={d} style={{ height: days.length > 6 ? 118 : days.length > 5 ? 136 : 160 }}>
                    <td style={{ ...cl, ...keep, textAlign: 'center', verticalAlign: 'middle', background: P ? '#fff' : R ? 'linear-gradient(180deg, #fff5f5, #fbdcdc)' : i % 2 ? '#e1f4ee' : '#edf9f5', color: C ? '#0f5f56' : RED, fontWeight: 800 }}>
                      <div style={{ fontSize: 21 }}>{dayName(d)}</div><div style={{ fontSize: 14, fontWeight: 600 }}>{DAY_EN[new Date(d + 'T00:00:00Z').getUTCDay()]}</div><div style={{ fontSize: 18 }}>{dmy(d)}</div>
                    </td>
                    {[{ k: 'day' as SlotKey }, ...SLOTS].map((sl) => {
                      const ppl = pd.items.filter((x) => (x.slot ?? 'บ่าย') === sl.k), pls = pd.places?.[sl.k] ?? [], note = noteOf(pd, sl.k)
                      let n = 0
                      const vsl = visits.list.filter((v) => v.date === d && slotOfVisit(v, pd) === sl.k)
                      return (
                        <td key={sl.k} style={{ ...cl, ...keep, background: sl.k === 'day' ? (P ? '#fff' : R ? 'linear-gradient(180deg, #f1faf7, #d6efe6)' : '#f6fcfa') : slotBg(i, TONE[sl.k].tint), cursor: canEdit || (report && isAdmin) ? 'pointer' : undefined }} onClick={() => open(d, sl.k)} aria-label={`${dayName(d)} ${sl.k === 'day' ? 'กิจกรรมช่วงเช้า' : `ภาค${sl.k}`}`}>
                          {activityLines(note).filter((l) => !report || doneAct(d, sl.k, l)).map((l) => <div key={l} style={{ fontStyle: 'italic', marginBottom: 2, cursor: report && isAdmin ? 'pointer' : undefined }} onClick={report && isAdmin ? (e) => { e.stopPropagation(); setLineFix({ d, slot: sl.k, line: l }) } : undefined}>{isOutLine(l) ? '' : '⛪ '}{l}{carsTag(d, sl.k, l)}{doneAct(d, sl.k, l) ? (report ? <GreenPin /> : ' ✓') : ''}</div>)}
                          {report ? vsl.map((v) => <div key={v.id} style={{ color: v.absent ? '#a4262c' : undefined }}>{++n}. {v.memberName.replace(/^place:/, '')}{v.absent ? ' ✗ ไม่พบ' : ''}{v.checkin ? <GreenPin /> : null}</div>) : null}
                          {report ? null : ppl.map((x) => <div key={x.id}>{++n}. {x.name}{seen.has(x.id) ? ' ✓' : ''}</div>)}
                          {report ? null : pls.map((p, j) => <div key={j} style={{ fontWeight: 700, color: sl.k === 'day' ? '#2e7d6b' : TONE[sl.k].dark }}>📍 {p}{seen.has(`place:${p}`) ? ' ✓' : ''}</div>)}
                                                    {!report && canEdit && !ppl.length && !pls.length && !note && <span className="no-print" style={{ color: '#9aa5bd', fontSize: 22 }}>＋</span>}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
          <div style={{ ...keep, marginTop: 8, border: `2px solid ${GOLD}`, ...LIGHT, background: '#fff8e6', borderRadius: 12, padding: '6px 14px', textAlign: 'center', fontSize: 19, fontWeight: 700, color: NAVY, cursor: canEdit ? 'pointer' : undefined }} onClick={() => { if (!canEdit) return; const v = window.prompt('ข้อพระคัมภีร์ท้ายตาราง (ว่าง = ใช้ข้อความตั้งต้น)', verse); if (v !== null) plans.saveVerse(monday, v) }} aria-label="ข้อพระคัมภีร์">✝ {verse}</div>
          <div style={{ fontSize: 13.5, marginTop: 3, color: '#555', textAlign: 'center' }}>{report ? '📍 หมุดเขียว = เช็คอินแล้ว / Checked in' : '✓ = ไปเยี่ยมและบันทึกแล้ว / Visited'} · 📍 = สถานที่/โครงการ / Place or project · 📝 = หมายเหตุ / Note</div>
        </div>
        </FitBox>
      </ScaledPage>
      <PdfTools compact mode="full" els={() => (ref.current ? [ref.current] : [])} file={`${TITLE[mode].file}-${monday}.pdf`} title={`${TITLE[mode].short} ${range}`} label={TITLE[mode].short} />
      {del && (() => {
        const pd = plans.of(del.d)
        const vs = visits.list.filter((v) => v.date === del.d && slotOfVisit(v, pd) === del.slot)
        const cancel = (v: Visit) => {
          if (!confirm(`ยกเลิกการบันทึกเยี่ยม ${v.memberName}?\n⚠️ มีผลกับรายงาน: การเยี่ยมนี้จะหายจากรายงาน สถิติ และค่าน้ำมัน พร้อมลบรูปของรายการนี้\nแน่ใจหรือไม่?`)) return
          visits.remove(v.id)
          ;(v.photos ?? []).filter((ph) => !visits.list.some((x) => x.id !== v.id && x.photos?.includes(ph))).forEach((ph) => void removeMemberPhotoFile(ph))
        }
        return (
          <Sheet title={`${dayName(del.d)} ${dmy(del.d)} · ${del.slot === 'day' ? 'กิจกรรมช่วงเช้า' : `ภาค${del.slot}`} · การบันทึกเยี่ยม`} onClose={() => setDel(null)}>
            {(() => {
              // กิจกรรมที่เช็คอินแล้วของช่องนี้ (แสดงในตารางรายงานเป็นบรรทัดพร้อมหมุดเขียว) — แอดมินแก้ชื่อ/ลบได้
              const doneLines = activityLines(noteOf(pd, del.slot) ?? '').filter((l) => doneAct(del.d, del.slot, l))
              const rename = (l: string) => void lineRename({ d: del.d, slot: del.slot, line: l })
              const dropAct = (l: string) => void lineDrop({ d: del.d, slot: del.slot, line: l })
              return (
                <>
                  {doneLines.length > 0 && <b style={{ display: 'block', marginTop: 4 }}>กิจกรรม</b>}
                  <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{doneLines.map((l) => (
                    <li key={l} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}>
                      <span style={{ flex: 1 }}>{isOutLine(l) ? '🚗 ' : '⛪ '}{l.replace(/^🚗 /, '')} ✓</span>
                      <button type="button" className="btn" aria-label={`แก้กิจกรรม ${l}`} onClick={() => rename(l)}>✎ แก้ไข</button>
                      <button type="button" className="btn btn--danger" aria-label={`ลบกิจกรรม ${l}`} onClick={() => dropAct(l)}>🗑 ลบ</button>
                    </li>))}</ul>
                </>
              )
            })()}
            {vs.length === 0 && !activityLines(noteOf(pd, del.slot) ?? '').some((l) => doneAct(del.d, del.slot, l)) && <p className="muted">ไม่มีรายการบันทึกในช่องนี้</p>}
            <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{vs.map((v) => (
              <li key={v.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eee' }}>
                <span style={{ flex: 1 }}>{v.memberName.replace(/^place:/, '')}{v.absent ? ' ✗ ไม่พบ' : ' ✓'}{v.visitor ? <small className="muted"> · {v.visitor}</small> : null}</span>
                {!v.checkin && <small style={{ color: '#a4262c' }}>ยังไม่มีเช็คอิน</small>}
                <button type="button" className="btn" aria-label={`แก้การบันทึก ${v.memberName}`} onClick={() => setFix(v)}>✎ แก้ไข</button>
                <button type="button" className="btn btn--danger" aria-label={`ยกเลิกการบันทึก ${v.memberName}`} onClick={() => cancel(v)}>🗑 ยกเลิก</button>
              </li>))}</ul>
            <p className="muted small">เฉพาะแอดมินเท่านั้นที่แก้ไข/ยกเลิกได้ · ✎ แก้ไข = เติมพิกัด เวลา สถานที่ ให้รายการที่ลืมเช็คอิน</p>
            <button type="button" className="btn" onClick={() => setDel(null)}>ปิด</button>
          </Sheet>
        )
      })()}
      {lineFix && (
        <Sheet title="✏️ กิจกรรมนี้" onClose={() => setLineFix(null)}>
          <p style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px' }}>{isOutLine(lineFix.line) ? '🚗 ' : '⛪ '}{lineFix.line.replace(/^🚗 /, '')}</p>
          <p className="muted small" style={{ margin: '0 0 10px' }}>{dayName(lineFix.d)} {dmy(lineFix.d)} · {lineFix.slot === 'day' ? 'กิจกรรมช่วงเช้า' : `ภาค${lineFix.slot}`}</p>
          <button type="button" className="btn btn--block" style={{ fontSize: '1.1rem', padding: '12px 8px' }} onClick={() => lineRename(lineFix)}>✎ แก้ไขชื่อ</button>
          <button type="button" className="btn btn--danger btn--block" style={{ marginTop: 8, fontSize: '1.1rem', padding: '12px 8px' }} onClick={() => lineDrop(lineFix)}>🗑 ลบ</button>
          <button type="button" className="btn btn--block" style={{ marginTop: 8 }} onClick={() => setLineFix(null)}>ปิด</button>
        </Sheet>)}
      {fix && <AdminVisitEdit v={fix} onClose={() => setFix(null)} onSave={(nv, all) => { saveVisitEdit(fix, nv, all); setFix(null) }} />}
      {edit && doc && <CellEditor date={edit.d} slot={edit.slot} doc={doc} onChange={(next) => save(edit.d, next)} onClose={() => setEdit(null)} planOnly={mode === 'plan'} />}
    </section>
  )
}
