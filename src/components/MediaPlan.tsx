import { Fragment, useMemo, useRef, useState } from 'react'
import PdfTools from './PdfTools'
import Sheet from './Sheet'
import StoredImage from './StoredImage'
import { getBinary, getSync, putBinary } from '../lib/sync'
import { compressImage } from '../lib/image'
import { cacheImage, cachedImage } from '../lib/imageCache'
import { useMediaJobs, useMediaLines } from '../lib/data'
import { useRole } from '../lib/members'
import { isLineUrl, MEDIA_STEPS, prepWednesday, progress, sundaysOf, tapStep } from '../lib/mediaPlan'
import { addDays, be, fmtDate, monthName, newId, todayISO } from '../lib/money'
import type { MediaJob, MediaLine } from '../lib/types'

const NAVY = '#1a2b4c', GOLD = '#c9a227'
/** ช่วงสัปดาห์ จันทร์–อาทิตย์ (จบที่วันอาทิตย์) */
const range = (sun: string) => `จ. ${fmtDate(addDays(sun, -6))} – อา. ${fmtDate(sun)}`
/** งานประจำทุกสัปดาห์ที่ตายตัว: ตารางรับใช้ (ต้องทำทุกอาทิตย์ · กำหนดวันพุธ) */
const FIX_SERVE = (week: string) => `mj-fixed-${week}` // ตารางรับใช้ (ส่งก่อนอาทิตย์แรกของเดือน)
const FIX_SUN = (week: string) => `mj-sun-${week}` // เก็บข้อมูลวันอาทิตย์ (เตรียมโพสต์)
const isFixed = (j: { id: string }) => j.id.startsWith('mj-mon-') /* แถวจันทร์เดิม (เลิกใช้ ซ่อน) */ || j.id.startsWith('mj-fixed-') || j.id.startsWith('mj-sun-') || /^mj-ct\d+-/.test(j.id) || /^mj-bg\d+-/.test(j.id)
const isCt = (j: { id: string }) => /^mj-ct\d+-/.test(j.id)
const isBg = (j: { id: string }) => /^mj-bg\d+-/.test(j.id) // แถวงานตัดต่อใหญ่ที่ขึ้นอัตโนมัติทุกเดือน
const bgK = (j: { id: string }) => Number(/^mj-bg(\d+)-/.exec(j.id)?.[1] ?? 0)
const ctK = (j: { id: string }) => Number(/^mj-ct(\d+)-/.exec(j.id)?.[1] ?? 0)
const CT = 'content' // week ของคอนเทนต์ประจำเดือน
const DAY_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์']
/** บรรทัดที่ 2 ของแถว = หมายเหตุ (แถวจันทร์มีค่าเริ่มต้น “ของอาทิตย์ก่อนหน้า” แก้ได้) */
/** ขั้นที่ติ๊กไว้ล่วงหน้าตายตัวของแถวประจำ (ไม่ต้องทำ / ยกเลิกไม่ได้): ทุกแถวประจำ (โพสต์จันทร์ · ตารางรับใช้ · เก็บข้อมูล) = ประชุม */
const lockOf = (_j: { id: string }) => 0 // ไม่ติ๊กล่วงหน้าแล้ว ทุกขั้นให้ผู้ทำติ๊กเอง
/** ขนาดตัวอักษรของคอลัมน์ชื่องาน: ให้ “โพสต์การนมัสการ” พอดี 1 บรรทัด แล้วใช้ขนาดเดียวกันทั้งคอลัมน์ */
const COL2_FS = 11
const DEF_MON_NOTE = 'ของอาทิตย์ก่อนหน้า'
const noteOf = (j: { id: string; note?: string }) => j.note ?? (j.id.startsWith('mj-mon-') ? DEF_MON_NOTE : '')
const th: React.CSSProperties = { border: '1px solid #9aa6bd', background: '#e8eef9', fontSize: 12, padding: '3px 2px', textAlign: 'center' }
const td: React.CSSProperties = { border: '1px solid #9aa6bd', padding: '4px 5px', verticalAlign: 'middle' }

/**
 * แผนงานมีเดีย (กระดาษ 1 แผ่น/เดือน): อาทิตย์ละ ~2 งาน + งานตัดต่อใหญ่ประจำเดือน 1 งาน
 * ทุกงานมี 5 ขั้นเรียงลำดับ ① ประชุม ② จัดทำ ③ ส่งงาน ④ โพสต์ — ติ๊กทำแล้วได้ทีละขั้นตามลำดับ
 */
export default function MediaPlan({ canEdit }: { canEdit: boolean }) {
  const store = useMediaJobs()
  const lines = useMediaLines()
  const isAdmin = useRole() === 'admin'
  const [roomsOpen, setRoomsOpen] = useState(false)
  const [flip, setFlip] = useState<Record<string, boolean>>({}) // การ์ดที่ผู้ใช้กดสลับ (เสร็จครบ = พับเป็นค่าตั้งต้น · ยังไม่เสร็จ = กางเป็นค่าตั้งต้น)
  const [pick, setPick] = useState(false) // มีหลายห้องไลน์: ให้เลือกห้องหลังติ๊กส่งงาน
  const rooms = lines.items.filter((x) => !x.deleted && isLineUrl(x.url))
  const today = todayISO()
  const [cur, setCur] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }))
  const [form, setForm] = useState<MediaJob | null>(null)
  const [proof, setProof] = useState<MediaJob | null>(null) // ติ๊ก “โพสต์” → ป๊อปอัพเก็บหลักฐาน (ลิงก์/รูป)
  const [msg, setMsg] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const month = `${cur.y}-${String(cur.m).padStart(2, '0')}`
  const go = (d: number) => setCur((c) => { const t = c.y * 12 + (c.m - 1) + d; return { y: Math.floor(t / 12), m: (t % 12) + 1 } })
  const jobs = useMemo(() => store.items.filter((x) => !x.deleted && x.month === month), [store.items, month])
  const weeks = sundaysOf(cur.y, cur.m)
  const fixedGone = (id: string) => store.items.some((x) => x.id === id && x.deleted && x.month === month) // แถวประจำสัปดาห์ที่ผู้ใช้ลบแล้ว (เก็บเป็นรายการลบ ไม่สร้างกลับมาเอง)
  const fixedOf = (week: string): MediaJob[] => [[FIX_SERVE(week), 'โพสต์ตารางรับใช้', prepWednesday(cur.y, cur.m)], [FIX_SUN(week), 'โพสต์การนมัสการ', week]].filter(([id]) => !fixedGone(id)).map(([id, title, due]) => { const st = jobs.find((j) => j.id === id); return { ...(st ?? { id, month, week, steps: 0, updated: 0 }), title, due, steps: Math.max(st?.steps ?? 0, lockOf({ id })) } as MediaJob }) // กำหนดเสร็จคำนวณใหม่เสมอ
  const tpls = store.items.filter((x) => !x.deleted && x.id.startsWith('mj-cname-')) // ชื่อคอนเทนต์ (ใช้ซ้ำทุกเดือน)
  const slots = Math.max(1, ...tpls.map((x) => Number(x.id.slice(9)) || 1))
  const ctName = (k: number) => tpls.find((x) => x.id === `mj-cname-${k}`)?.title || `คอนเทนต์ที่ ${k}`
  const ctRow = (k: number): MediaJob => { const id = `mj-ct${k}-${month}`, st = jobs.find((j) => j.id === id); return { ...(st ?? { id, month, week: CT, steps: 0, updated: 0 }), title: ctName(k) } as MediaJob }
  const ctRows = Array.from({ length: slots }, (_, i) => ctRow(i + 1))
  const btpls = store.items.filter((x) => !x.deleted && x.id.startsWith('mj-bgname-')) // ชื่องานตัดต่อใหญ่ (ใช้ซ้ำทุกเดือน)
  const bslots = Math.max(1, ...btpls.map((x) => Number(x.id.slice(10)) || 1))
  const bgName = (k: number) => btpls.find((x) => x.id === `mj-bgname-${k}`)?.title || `งานตัดต่อที่ ${k}`
  const bgRows = Array.from({ length: bslots }, (_, i) => { const k = i + 1, id = `mj-bg${k}-${month}`, st = jobs.find((j) => j.id === id); return { ...(st ?? { id, month, week: '', steps: 0, updated: 0 }), title: bgName(k) } as MediaJob })
  const saveJob = (j: MediaJob) => { const items: MediaJob[] = [j]; if (isCt(j)) items.push({ id: `mj-cname-${ctK(j)}`, month: 'tpl', week: CT, title: j.title, steps: 0, updated: 0 } as MediaJob); if (isBg(j)) items.push({ id: `mj-bgname-${bgK(j)}`, month: 'tpl', week: '', title: j.title, steps: 0, updated: 0 } as MediaJob); return store.put(items) }
  const sum = progress([...jobs.filter((j) => !isFixed(j)), ...ctRows, ...bgRows, ...weeks.flatMap(fixedOf)]) // นับตารางรับใช้ทุกสัปดาห์ แม้ยังไม่ได้ติ๊ก
  const blank = (week: string): MediaJob => ({ id: newId('mj'), month, week, title: '', steps: 0, updated: 0 } as MediaJob)
  const tap = (j: MediaJob, i: number) => {
    if (!canEdit) return
    const n = tapStep(j.steps, i)
    if (n !== null && n < lockOf(j)) { setMsg('ขั้นนี้ติ๊กไว้ให้แล้วตามระบบ ยกเลิกไม่ได้'); return }
    if (n === null) { setMsg(`ทำตามลำดับ: ต้องติ๊กขั้น ${j.steps + 1} “${MEDIA_STEPS[j.steps]}” ก่อน`); return }
    setMsg(''); store.put([{ ...j, steps: n, updated: 0 }])
    if (i === 4 && n === 5) setProof({ ...j, steps: n }) // ติ๊ก “โพสต์” → ช่องเขียว + ป๊อปอัพเก็บหลักฐานการโพสต์ (ข้ามได้)
    if (i === 3 && n === 3 && rooms.length > 0) setPick(true) // ติ๊ก “ส่งงาน” → ช่องเป็นสีเขียว + ป๊อปอัพเล็ก ถามว่าจะไปห้องส่งงานไหม (ไม่วิ่งออกไปเอง)
  }
  const renderTable = ({ rows, week }: { rows: MediaJob[]; week: string }) => (
    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }} aria-label={week === CT ? 'คอนเทนต์ประจำเดือน' : week ? `งานสัปดาห์ ${fmtDate(week)}` : 'งานตัดต่อใหญ่'}>
      <colgroup><col style={{ width: 48 }} /><col />{MEDIA_STEPS.map((s) => <col key={s} style={{ width: 29 }} />)}</colgroup>
      <thead><tr><th style={th}>วัน</th><th style={{ ...th, textAlign: 'left', fontSize: 11, whiteSpace: 'nowrap', padding: '3px 2px' }}>งาน · ผู้รับผิดชอบ</th>{MEDIA_STEPS.map((s, i) => <th key={s} style={{ ...th, fontSize: 9, padding: '3px 0', wordBreak: 'break-all' }}>{i + 1}<br />{s.length > 5 && s.startsWith('โพสต์') ? <>โพสต์<br />{s.slice(5)}</> : s}</th>)}</tr></thead>
      <tbody>
        {rows.map((j, r) => (
          <tr key={j.id} style={{ background: j.steps >= MEDIA_STEPS.length ? '#eaf7ee' : undefined }}>
            <td style={{ ...td, textAlign: 'center', padding: '2px 1px', lineHeight: 1.25 }}>{j.due ? (() => { const late = true /* สีแดงเหมือนกันทุกแถว */; return <><b style={{ display: 'block', fontSize: 14, color: late ? '#c0261b' : NAVY }}>{DAY_TH[new Date(`${j.due}T00:00:00Z`).getUTCDay()]}</b><span style={{ fontSize: 11, color: late ? '#c0261b' : '#555', fontWeight: late ? 800 : 400 }}>{fmtDate(j.due).replace(/ \d+$/, '')}</span></> })() : <span style={{ color: '#999' }}>{r + 1}</span>}</td>
            <td style={td}>
              <button type="button" onClick={() => setForm(j)} style={{ display: 'block', width: '100%', background: 'none', border: 0, font: 'inherit', padding: 0, textAlign: 'left', cursor: 'pointer', color: '#111', textDecoration: j.steps >= MEDIA_STEPS.length ? 'line-through' : 'none' }}>
                <b style={{ display: 'block', fontSize: COL2_FS, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{j.title || '(ยังไม่ตั้งชื่อ)'}</b>
                {(noteOf(j) || j.who) && <span style={{ display: 'block', fontSize: COL2_FS, color: '#555', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{noteOf(j)}{noteOf(j) && j.who ? ' · ' : ''}{j.who ? `👤 ${j.who}` : ''}</span>}
              </button>
              {j.steps >= 5 && !!(j.postLink || j.postFiles?.length) && <button type="button" className="mini no-print" aria-label={`หลักฐานโพสต์ ${j.title}`} style={{ marginTop: 4 }} onClick={() => setProof(j)}>📎 ({(j.postFiles?.length ?? 0) + (j.postLink ? 1 : 0)})</button>}
            </td>
            {MEDIA_STEPS.map((s, i) => {
              const done = j.steps > i, next = j.steps === i, locked = i < lockOf(j)
              return (
                <td key={s} style={{ ...td, padding: 2, textAlign: 'center', background: next ? '#fff6d6' : undefined }}>
                  <button type="button" role="checkbox" aria-checked={done} aria-label={`${j.title} ขั้น ${i + 1} ${s}${locked ? " (ติ๊กไว้ให้แล้ว)" : ""}`} disabled={!canEdit || i < lockOf(j)} onClick={() => tap(j, i + 1)}
                    style={{ width: 27, height: 27, borderRadius: 7, border: done ? '2px solid #1b7f4b' : next ? `2px solid ${GOLD}` : '2px solid #c3cbdb', background: done ? '#1b7f4b' : '#fff', color: '#fff', fontSize: 16, fontWeight: 800, lineHeight: 1, cursor: locked ? 'default' : 'pointer', opacity: !done && !next ? 0.45 : 1 }}>{done ? '✓' : ''}</button>
                </td>)
            })}
          </tr>))}
        {rows.length === 0 && <tr><td style={td} colSpan={2 + MEDIA_STEPS.length}><span className="small" style={{ color: '#777' }}>ยังไม่มีงาน</span></td></tr>}
      </tbody>
    </table>
  )
  const renderBlock = ({ title, week, icon, color = NAVY, band }: { title: string; week: string; icon: string; color?: string; /** แบบการ์ดสีเต็มแถบ (เหมือนการ์ดคอนเทนต์) พร้อมปุ่มเพิ่มด้านล่าง */ band?: { tint: string; hint: string; add: string; onAdd?: () => void } }) => {
    const mine = jobs.filter((j) => j.week === week && !isFixed(j))
    const fixed: MediaJob[] = week ? fixedOf(week) : bgRows
    const rows = [...fixed, ...mine], p = progress(rows)
    const allDone = rows.length > 0 && p.finished === p.jobs
    const key = `${cur.y}-${cur.m}|${week}`
    const folded = allDone !== !!flip[key] // เสร็จครบทุกขั้น → พับ (กดเพื่อกางดู)
    return (
      <div style={{ border: `${allDone ? 2.5 : color === NAVY ? 1.5 : 2.5}px solid ${allDone ? '#1e7a3c' : color}`, borderRadius: band ? 12 : 10, padding: 6, background: allDone ? '#eaf6ee' : band ? band.tint : '#fff' }}>
        {band ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4, background: allDone ? '#1e7a3c' : color, color: '#fff', borderRadius: 8, padding: '5px 8px' }}>
            <b>{icon} {title}{allDone ? ' ✓' : ''}</b>
            <span style={{ fontSize: 12 }}>{rows.length ? `เสร็จ ${p.finished}/${p.jobs}` : band.hint}</span>
          </div>
        ) : (
        <div style={{ marginBottom: 4 }}>
          <b style={{ display: 'block', color: allDone ? '#1e7a3c' : color, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{icon} {title}{allDone ? ' ✓' : ''}</b>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
            <span className="small" style={{ color: '#555', fontSize: 12 }}>{rows.length ? `เสร็จ ${p.finished}/${p.jobs}` : ''}</span>
            {canEdit && <button type="button" className="mini no-print" style={{ fontSize: 12, padding: '1px 8px' }} aria-label={`เพิ่มงาน ${title}`} onClick={() => setForm(blank(week))}>＋ เพิ่ม</button>}
            {allDone && <button type="button" className="mini no-print" style={{ fontSize: 12, padding: '1px 8px' }} aria-expanded={!folded} onClick={() => setFlip({ ...flip, [key]: !flip[key] })}>{folded ? '▼ กางดู' : '▲ พับเก็บ'}</button>}
          </div>
        </div>
        )}
        {band && allDone && <button type="button" className="mini no-print" style={{ fontSize: 12, padding: '1px 8px', marginBottom: 4 }} aria-expanded={!folded} onClick={() => setFlip({ ...flip, [key]: !flip[key] })}>{folded ? '▼ กางดู' : '▲ พับเก็บ'}</button>}
        {!folded && renderTable({ rows, week })}
        {band && canEdit && <button type="button" className="mini no-print" style={{ marginTop: 6 }} aria-label={`เพิ่มงาน ${title}`} onClick={band.onAdd ?? (() => setForm(blank(week)))}>{band.add}</button>}
      </div>)
  }
  return (
    <section aria-label="แผนงานมีเดีย" style={{ display: 'grid', gap: 10 }}>
      <div className="row no-print" style={{ gap: 8, alignItems: 'center' }}>
        <button type="button" className="mini" aria-label="เดือนก่อนหน้า" onClick={() => go(-1)}>‹</button>
        <b style={{ flex: 1, textAlign: 'center', fontSize: '1.1rem' }}>{monthName(cur.m)} {be(cur.y)}</b>
        <button type="button" className="mini" aria-label="เดือนถัดไป" onClick={() => go(1)}>›</button>
        <button type="button" className="mini" onClick={() => setCur({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) })}>เดือนนี้</button>
      </div>
      {msg && <p className="error small no-print" role="alert" style={{ margin: 0 }}>{msg}</p>}
      <PdfTools compact mode="full" els={() => (ref.current ? [ref.current] : [])} file={`แผนงานมีเดีย-${month}.pdf`} title={`แผนงานมีเดีย ${monthName(cur.m)} ${be(cur.y)}`} label="แผนงานมีเดีย" />
      <div ref={ref} style={{ background: '#fff', color: '#111', border: '1px solid #c3cbdb', borderRadius: 8, padding: 10, display: 'grid', gap: 10 }}>
        <div style={{ textAlign: 'center', background: NAVY, color: '#fff', borderRadius: 10, padding: '8px 6px', borderBottom: '5px solid #d4af37' }}>
          <div style={{ fontSize: 13 }}>คริสตจักรศิลาเอก · ✝ งานมีเดีย</div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>🎬 แผนงานมีเดีย</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#ffd978' }}>{monthName(cur.m)} {be(cur.y)}</div>
          <div style={{ fontSize: 13 }}>เสร็จครบทุกขั้น {sum.finished}/{sum.jobs} งาน · ความคืบหน้า {sum.pct}%</div>
        </div>
        {renderBlock({ icon: '🎞️', title: 'งานตัดต่อใหญ่ประจำเดือน', week: '', color: '#c2570c', band: { tint: '#fff3e8', hint: 'ทำตามคิวตัดต่อ', add: `＋ เพิ่มงานตัดต่อที่ ${bslots + 1} (ถ้าจำเป็น · จะขึ้นทุกเดือน)`, onAdd: () => { store.put([{ id: `mj-bgname-${bslots + 1}`, month: 'tpl', week: '', title: `งานตัดต่อที่ ${bslots + 1}`, steps: 0, updated: 0 } as MediaJob]) } } })}
        <div style={{ border: '2.5px solid #6a3fa0', borderRadius: 12, padding: 6, background: '#f6f0fc' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4, background: '#6a3fa0', color: '#fff', borderRadius: 8, padding: '5px 8px' }}>
            <b>📣 คอนเทนต์ประจำเดือน</b>
            <span style={{ fontSize: 12 }}>ทำต้นเดือน</span>
          </div>
          {renderTable({ rows: [...ctRows, ...jobs.filter((j) => j.week === CT && !isFixed(j))], week: CT })}
          {canEdit && <button type="button" className="mini no-print" style={{ marginTop: 6 }} aria-label="เพิ่มคอนเทนต์" onClick={() => store.put([{ id: `mj-cname-${slots + 1}`, month: 'tpl', week: CT, title: `คอนเทนต์ที่ ${slots + 1}`, steps: 0, updated: 0 } as MediaJob])}>＋ เพิ่มคอนเทนต์ที่ {slots + 1} (ถ้าจำเป็น · จะขึ้นทุกเดือน)</button>}
        </div>
        {weeks.map((w, i) => <Fragment key={w}>{renderBlock({ icon: '📅', title: `อาทิตย์ที่ ${i + 1} · ${range(w)}`, week: w })}</Fragment>)}
      </div>
      {rooms.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }} className="no-print">
          {rooms.map((r) => (
            <a key={r.id} href={r.url.trim()} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#06C755', color: '#fff', borderRadius: 14, padding: '14px 10px', fontWeight: 800, fontSize: '1.1rem', textDecoration: 'none' }}>
              <LineLogo />เข้ากลุ่มไลน์ · {r.name}
            </a>))}
          <span className="small muted" style={{ textAlign: 'center' }}>แตะเพื่อเข้ากลุ่มไลน์สำหรับส่งงานและประสานงาน</span>
        </div>)}
      {isAdmin && <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="mini" aria-label="ตั้งค่าห้องไลน์ (แอดมิน)" onClick={() => setRoomsOpen(true)} style={{ borderRadius: 999, width: 40, height: 40, fontSize: 20 }}>⚙️</button></div>}
      {pick && (
        <Sheet title="✅ ติ๊กส่งงานแล้ว — ไปส่งที่กลุ่มไลน์เลยไหม?" onClose={() => setPick(false)}>
          {rooms.map((r) => <a key={r.id} href={r.url.trim()} target="_blank" rel="noopener noreferrer" onClick={() => setPick(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#06C755', color: '#fff', borderRadius: 14, padding: '14px 10px', fontWeight: 800, fontSize: '1.1rem', textDecoration: 'none' }}><LineLogo />{r.name}</a>)}
          <button type="button" className="btn btn--ghost" onClick={() => setPick(false)}>ยังไม่ไป (ปิด)</button>
        </Sheet>)}
      {roomsOpen && <RoomsSheet items={lines.items.filter((x) => !x.deleted)} onClose={() => setRoomsOpen(false)} onSave={(list, removed) => { const ok = lines.put(list) && removed.every((id) => lines.remove(id)); if (ok) setRoomsOpen(false) }} />}
      {proof && <PostProof job={proof} canEdit={canEdit} onClose={() => setProof(null)} onSave={(j) => { if (store.put([{ ...j, updated: 0 }])) setProof(null) }} />}
      {form && <JobForm job={form} isNew={!store.items.some((x) => x.id === form.id && !x.deleted) && !isFixed(form)} weeks={weeks} canEdit={canEdit} onClose={() => setForm(null)} onSave={(j) => { if (saveJob(j)) setForm(null) }} onDelete={(id) => { if (!window.confirm('ลบงานนี้?')) return; const ok = isFixed({ id }) ? store.put([{ ...form, id, month, deleted: true, updated: 0 } as MediaJob]) : store.remove(id); if (ok) setForm(null) }} onDeleteSlot={isCt(form) && ctK(form) >= 2 && ctK(form) === slots ? () => { if (window.confirm(`ลบ “${form.title}” ออกจากทุกเดือน?`) && store.remove(`mj-cname-${slots}`)) setForm(null) } : isBg(form) && bgK(form) >= 2 && bgK(form) === bslots ? () => { if (window.confirm(`ลบ “${form.title}” ออกจากทุกเดือน?`) && store.remove(`mj-bgname-${bslots}`)) setForm(null) } : undefined} />}
    </section>
  )
}

function JobForm({ job, isNew, weeks, canEdit, onClose, onSave, onDelete, onDeleteSlot }: { onDeleteSlot?: () => void; job: MediaJob; isNew: boolean; weeks: string[]; canEdit: boolean; onClose: () => void; onSave: (j: MediaJob) => void; onDelete: (id: string) => void }) {
  const [t, setT] = useState<MediaJob>(() => ({ ...job, note: noteOf(job) || undefined }))
  return (
    <Sheet title={isNew ? 'เพิ่มงานมีเดีย' : 'แก้งานมีเดีย'} onClose={onClose}>
      <div className="field"><label htmlFor="mj-t">ชื่องาน</label><input id="mj-t" className="input" value={t.title} disabled={!canEdit || (isFixed(t) && !isCt(t) && !isBg(t))} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="เช่น คลิปเทศนาวันอาทิตย์" />{(isCt(t) || isBg(t)) && <span className="small muted">แก้ชื่อนี้แล้วจะเปลี่ยนในทุกเดือน</span>}</div>
      <div className="field"><label htmlFor="mj-w">ช่วงเวลา</label>
        <select id="mj-w" className="input" value={t.week} disabled={!canEdit || isFixed(t)} onChange={(e) => setT({ ...t, week: e.target.value })}>
          {weeks.map((w, i) => <option key={w} value={w}>อาทิตย์ที่ {i + 1} · {range(w)}</option>)}
          <option value="content">📣 คอนเทนต์ประจำเดือน</option>
          <option value="">🎞️ งานตัดต่อใหญ่ประจำเดือน</option>
        </select></div>
      <div className="field"><label htmlFor="mj-who">ผู้รับผิดชอบ</label><input id="mj-who" className="input" value={t.who ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, who: e.target.value })} placeholder="พิมพ์ชื่อ" /></div>
      <div className="field"><label htmlFor="mj-d">วันที่ทำ/กำหนดเสร็จ <span className="muted small">(จะแสดงชื่อวันในคอลัมน์แรก)</span></label><input id="mj-d" type="date" className="input" value={t.due ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, due: e.target.value || undefined })} /></div>
      <div className="field"><label htmlFor="mj-n">หมายเหตุ <span className="muted small">(แสดงเป็นบรรทัดที่ 2 ใต้ชื่องาน)</span></label><textarea id="mj-n" className="input" rows={3} value={t.note ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, note: e.target.value })} /></div>
      <p className="small muted" style={{ margin: 0 }}>ติ๊กขั้นตอน (ข้อมูล จัดทำ ส่งงาน อนุมัติ Line Page) ที่ตารางโดยตรง</p>
      {canEdit && <button type="button" className="btn btn--gold btn--block" disabled={!t.title.trim()} onClick={() => onSave({ ...t, title: t.title.trim(), updated: 0 })}>✓ บันทึก</button>}
      {canEdit && !isNew && (!isFixed(t) || /^mj-(fixed|sun)-/.test(t.id)) && <button type="button" className="btn btn--danger btn--block" onClick={() => onDelete(t.id)}>🗑 ลบงานนี้</button>}
      {canEdit && onDeleteSlot && <button type="button" className="btn btn--danger btn--block" onClick={onDeleteSlot}>🗑 ลบรายการนี้ (ออกจากทุกเดือน)</button>}
    </Sheet>
  )
}

const LineLogo = () => (
  <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="11" fill="#fff" /><ellipse cx="24" cy="22" rx="17" ry="13.5" fill="#06C755" /><polygon points="17,33 22,35 15,41" fill="#06C755" /><text x="24" y="26.500" textAnchor="middle" fontSize="9.500" fontWeight="900" fill="#fff" fontFamily="Arial, sans-serif">LINE</text></svg>
)

/** แอดมิน: เพิ่ม/แก้/ลบห้องไลน์ (วางลิงก์เชิญของกลุ่ม) */
function RoomsSheet({ items, onClose, onSave }: { items: MediaLine[]; onClose: () => void; onSave: (list: MediaLine[], removed: string[]) => void }) {
  const [rows, setRows] = useState<MediaLine[]>(() => (items.length ? items : [{ id: newId('ml'), name: '', url: '', updated: 0 } as MediaLine]))
  const removedRef = useRef<string[]>([])
  const bad = rows.some((r) => (r.url.trim() || r.name.trim()) && !isLineUrl(r.url))
  const set = (id: string, patch: Partial<MediaLine>) => setRows((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  return (
    <Sheet title="⚙️ ห้องไลน์งานมีเดีย (แอดมิน)" onClose={onClose}>
      <p className="small muted" style={{ margin: 0 }}>วางลิงก์เชิญเข้ากลุ่มไลน์ (ขึ้นต้น https://line.me/… หรือ https://lin.ee/…) สมาชิกกดปุ่มเขียวหน้าแผนงานแล้วจะเข้ากลุ่มทันที · เพิ่มห้อง เปลี่ยนลิงก์ หรือลบห้องได้ตลอด</p>
      {rows.map((r, i) => (
        <div key={r.id} style={{ border: '1.5px solid #c3cbdb', borderRadius: 10, padding: 8, display: 'grid', gap: 6 }}>
          <div className="field"><label htmlFor={`ml-n${i}`}>ชื่อห้อง</label><input id={`ml-n${i}`} className="input" value={r.name} onChange={(e) => set(r.id, { name: e.target.value })} placeholder="เช่น ทีมมีเดีย" /></div>
          <div className="field"><label htmlFor={`ml-u${i}`}>ลิงก์กลุ่มไลน์</label><input id={`ml-u${i}`} className="input" inputMode="url" value={r.url} onChange={(e) => set(r.id, { url: e.target.value })} placeholder="วางลิงก์ที่นี่" />
            {r.url.trim() && !isLineUrl(r.url) && <span className="error small" role="alert">ลิงก์ต้องขึ้นต้น https://line.me/ หรือ https://lin.ee/</span>}</div>
          <button type="button" className="btn btn--danger" onClick={() => { if (items.some((x) => x.id === r.id)) removedRef.current.push(r.id); setRows((xs) => xs.filter((x) => x.id !== r.id)) }}>🗑 ลบห้องนี้</button>
        </div>))}
      <button type="button" className="btn btn--block" onClick={() => setRows((xs) => [...xs, { id: newId('ml'), name: '', url: '', updated: 0 } as MediaLine])}>＋ เพิ่มห้องไลน์</button>
      <button type="button" className="btn btn--gold btn--block" disabled={bad} onClick={() => onSave(rows.filter((r) => r.url.trim()).map((r) => ({ ...r, name: r.name.trim() || 'กลุ่มไลน์', url: r.url.trim(), updated: 0 })), removedRef.current)}>✓ บันทึก</button>
    </Sheet>
  )
}

/** ป๊อปอัพหลังติ๊ก “โพสต์”: เก็บลิงก์โพสต์ + รูปหลักฐาน (วิดีโอให้ใส่เป็นลิงก์) — ข้ามได้ ภายหลังแนบเพิ่มได้ด้วยปุ่ม 📎 */
function PostProof({ job, canEdit, onClose, onSave }: { job: MediaJob; canEdit: boolean; onClose: () => void; onSave: (j: MediaJob) => void }) {
  const [link, setLink] = useState(job.postLink ?? '')
  const [files, setFiles] = useState(job.postFiles ?? [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true); setErr('')
    try {
      const out = [...files]
      for (const f of [...list]) {
        const { data, ext } = await compressImage(f)
        const path = `attachments/media/${job.id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`
        const cfg = getSync()
        if (cfg) await putBinary(cfg, path, data, 'หลักฐานโพสต์งานมีเดีย')
        void cacheImage(path, data)
        out.push({ path, name: f.name })
      }
      setFiles(out)
    } catch (e) { setErr(e instanceof Error ? e.message : 'แนบรูปไม่สำเร็จ') }
    setBusy(false)
  }
  /** ดาวน์โหลดรูปหลักฐานเก็บเข้าเครื่อง (ไว้ใช้/เทียบกับงานอื่นภายหลัง) */
  const download = async (k: { path: string; name: string }) => {
    try {
      const cfg = getSync()
      const b = cfg ? await getBinary(cfg, k.path) : await cachedImage(k.path)
      if (!b) throw new Error('ต้องเชื่อมต่อออนไลน์จึงจะดาวน์โหลดได้')
      const u = URL.createObjectURL(b)
      const a = document.createElement('a'); a.href = u; a.download = `${(job.title || 'โพสต์').replace(/[\\/:*?"<>|]/g, '')}-${k.name || 'หลักฐาน.jpg'}`; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(u), 5000)
    } catch (e) { setErr(e instanceof Error ? e.message : 'ดาวน์โหลดไม่สำเร็จ') }
  }
  return (
    <Sheet title="✅ โพสต์แล้ว — เก็บหลักฐานไว้ไหม?" onClose={onClose}>
      <p className="small muted" style={{ margin: 0 }}>{job.title || 'งานนี้'} · ข้ามได้ ภายหลังกดปุ่ม 📎 ใต้ชื่องานเพื่อแนบเพิ่ม</p>
      {canEdit && <div className="field"><label htmlFor="pp-link">ลิงก์โพสต์ (Facebook / YouTube / อื่น ๆ — วิดีโอใส่ลิงก์ที่นี่)</label><input id="pp-link" className="input" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} /></div>}
      {link && <p style={{ margin: '6px 0' }}><a href={link} target="_blank" rel="noopener noreferrer">🔗 เปิดลิงก์โพสต์</a></p>}
      <div className="field">
        <label htmlFor="pp-files">รูปหลักฐาน (ภาพหน้าจอโพสต์ ฯลฯ){files.length ? ` — ${files.length} รูป` : ''}</label>
        {canEdit && <input id="pp-files" className="input" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { const fl = e.target.files; void add(fl); e.target.value = '' }} />}
        <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
          {files.map((k) => <div key={k.path} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6 }}><StoredImage path={k.path} alt={`หลักฐาน ${k.name}`} /><button type="button" className="mini" onClick={() => void download(k)}>⬇️ ดาวน์โหลด</button> {canEdit && <button type="button" className="mini" onClick={() => setFiles((x) => x.filter((y) => y.path !== k.path))}>🗑 เอาออก</button>}</div>)}
        </div>
      </div>
      {busy && <p className="small muted">กำลังอัปโหลด…</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn btn--ghost grow" onClick={onClose}>ข้ามไปก่อน</button>
        {canEdit && <button type="button" className="btn btn--gold grow" disabled={busy} onClick={() => onSave({ ...job, postLink: link.trim() || undefined, postFiles: files.length ? files : undefined })}>บันทึกหลักฐาน</button>}
      </div>
    </Sheet>
  )
}
