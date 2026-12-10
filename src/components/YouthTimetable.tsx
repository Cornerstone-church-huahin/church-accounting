import { useMemo, useRef, useState } from 'react'
import MultiPick from './MultiPick'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import Sheet from './Sheet'
import { getMe } from '../lib/access'
import { useChurchMembers, useSettings, useYouthDays } from '../lib/data'
import { isLive } from '../lib/pastoral'
import { LIGHT } from '../lib/lightBox'
import { usePeople } from '../lib/usePeople'
import { addDays, be, monthName, newId, todayISO } from '../lib/money'
import { DAY_NAMES } from '../lib/visits'
import { copyWeek, kindOf, slotItems, YOUTH_KINDS, YOUTH_SLOTS, youthMonday, youthSummary, youthWeekDays } from '../lib/youthTimetable'
import type { YouthDay, YouthItem, YouthKind, YouthSlot } from '../lib/types'

type Mode = 'plan' | 'record' | 'report'
const STEPS: { id: Mode; icon: string; label: string }[] = [{ id: 'plan', icon: '📅', label: 'วางแผน' }, { id: 'record', icon: '📝', label: 'บันทึก' }, { id: 'report', icon: '📊', label: 'รายงาน' }]
const NAVY = '#14264a', RED = '#a4262c', GOLD = '#c99a14'
const TONE: Record<YouthSlot, { bg: string; dark: string; tint: string }> = {
  เช้า: { bg: '#f6b73c', dark: '#6b4a00', tint: '#fff6dd' },
  บ่าย: { bg: '#4a90d9', dark: '#0e3a6b', tint: '#e8f2fc' },
  ค่ำ: { bg: '#7b5ea7', dark: '#3a2466', tint: '#f0eaf8' },
}
const TITLE: Record<Mode, { th: string; file: string }> = {
  plan: { th: 'แผนงานเยาวชนศิลาเอก', file: 'แผนงานอนุชน' },
  record: { th: 'บันทึกงานเยาวชนศิลาเอก', file: 'บันทึกงานอนุชน' },
  report: { th: 'รายงานงานเยาวชนศิลาเอก', file: 'รายงานงานอนุชน' },
}
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
const dow = (iso: string) => DAY_NAMES[new Date(iso + 'T00:00:00Z').getUTCDay()]
const dmy = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d}/${m}/${String(be(y)).slice(2)}` }
const rangeTitle = (a: string, b: string) => {
  const [ya, ma, da] = a.split('-').map(Number), [yb, mb, db] = b.split('-').map(Number)
  return ya === yb && ma === mb ? `${da}-${db} ${monthName(ma)} ${be(ya)}` : `${da} ${monthName(ma)} ${be(ya)} – ${db} ${monthName(mb)} ${be(yb)}`
}

/**
 * ตารางงานอนุชน: ตารางสัปดาห์ วัน × ภาค (เช้า/บ่าย/ค่ำ) หน้าตาคล้ายตารางเยี่ยมของงานอภิบาลแต่ข้อมูลแยกกันคนละส่วน
 * วางแผน = ใส่กิจกรรม (ประเภท ชื่อ เวลา สถานที่ ผู้รับผิดชอบ) · บันทึก = ติ๊กทำแล้ว + จำนวนเยาวชนที่มา · รายงาน = A4 พร้อมสรุป
 */
export default function YouthTimetable({ canEdit }: { canEdit: boolean }) {
  const [mode, setMode] = useState<Mode>('plan')
  const [monday, setMonday] = useState(() => youthMonday(todayISO()))
  const days = youthWeekDays(monday)
  const store = useYouthDays()
  const docs = days.map((d) => store.of(d))
  const sum = youthSummary(docs)
  const church = useSettings().settings.churchName.split(' ')[0]
  const members = useChurchMembers()
  const live = useMemo(() => members.items.filter((m) => !m.deleted && isLive(m)), [members.items])
  const people = usePeople(live)
  const me = getMe()?.name ?? ''
  const ref = useRef<HTMLDivElement>(null)
  const [edit, setEdit] = useState<{ d: string; slot: YouthSlot } | null>(null)
  const [form, setForm] = useState<{ d: string; slot: YouthSlot; item: YouthItem | null } | null>(null)
  const P = mode === 'plan', R = mode === 'report', C = mode === 'record'
  const range = rangeTitle(days[0], days[6])
  const save = (doc: YouthDay) => store.put([{ ...doc, updated: 0 }])
  const putItem = (d: string, it: YouthItem) => { const doc = store.of(d); save({ ...doc, items: doc.items.some((x) => x.id === it.id) ? doc.items.map((x) => (x.id === it.id ? it : x)) : [...doc.items, it] }) }
  const dropItem = (d: string, id: string) => { const doc = store.of(d); save({ ...doc, items: doc.items.filter((x) => x.id !== id) }) }
  const prevWeek = () => {
    const pm = addDays(monday, -7), prev = youthWeekDays(pm).map((d) => store.of(d))
    if (!prev.some((d) => d.items.length)) return alert('สัปดาห์ก่อนยังไม่มีกิจกรรมให้คัดลอก')
    if (docs.some((d) => d.items.length) && !confirm('สัปดาห์นี้มีกิจกรรมอยู่แล้ว — คัดลอกจะเพิ่มต่อท้าย ทำต่อไหม?')) return
    const next = copyWeek(prev, days)
    store.put(next.map((n, i) => ({ ...n, items: [...docs[i].items, ...n.items.map((x, j) => ({ ...x, id: newId('yt') + j }))] })))
  }
  const cell: React.CSSProperties = { border: `1.5px solid ${P ? '#c3cbdb' : R ? '#a8924a' : '#79b8ac'}`, padding: '6px 8px', verticalAlign: 'top', fontSize: 17, lineHeight: 1.3 }
  const thx = (bg: string, color: string): React.CSSProperties => ({ ...cell, ...keep, background: P ? '#eef1f6' : C ? '#d4efe8' : bg, color: P ? NAVY : C ? '#0f4f47' : color, textAlign: 'center', ...(R ? { borderBottom: `3px solid ${GOLD}` } : {}) })
  const open = (d: string, slot: YouthSlot) => { if (!R && canEdit) setEdit({ d, slot }) }

  return (
    <section aria-label="ตารางงานอนุชน">
      <nav className="tabicons tabicons--txt tabicons--arrow tabicons--four no-print" aria-label="วางแผน บันทึก รายงาน">
        {STEPS.map((x, i) => (
          <button key={x.id} type="button" className={`tabicons__i${x.id === mode ? ' on' : ''}`} aria-label={x.label} onClick={() => setMode(x.id)}>
            <i aria-hidden="true">{i + 1}</i><span aria-hidden="true">{x.icon}</span><em aria-hidden="true">{x.label}</em>
          </button>))}
      </nav>
      <div className="no-print weekbar" style={{ margin: '0.2rem 0 0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="สัปดาห์ก่อน" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
        <span className="small"><b>{range}</b>{sum.items ? ` · ${sum.items} กิจกรรม${sum.done ? ` · ทำแล้ว ${sum.done}` : ''}` : ''}</span>
        <button type="button" className="mini" aria-label="สัปดาห์ถัดไป" onClick={() => setMonday(addDays(monday, 7))}>›</button>
      </div>
      {!canEdit && <p className="muted small no-print" role="note">ดูอย่างเดียว — ผู้ดูแล/ผู้ช่วยของงานอนุชนเท่านั้นที่แก้ไขได้</p>}
      {P && canEdit && <div className="no-print" style={{ margin: '0 0 0.4rem' }}><button type="button" className="mini" onClick={prevWeek}>📋 คัดลอกกิจกรรมจากสัปดาห์ก่อน</button></div>}
      <ScaledPage ref={ref}>
        <div style={{ ...keep, display: 'flex', flexDirection: 'column', height: '100%', color: '#111' }}>
          <div style={{ ...keep, ...(P ? { background: '#fff', color: NAVY, border: '2px solid #c3cbdb', borderBottom: '5px solid #c3cbdb' } : R ? { background: `linear-gradient(100deg, ${NAVY}, #274a8a 55%, #1a3566)`, color: '#fff', border: `2px solid ${GOLD}`, borderBottom: `6px solid ${GOLD}` } : { background: 'linear-gradient(100deg, #0f5f56, #1f8a7a)', color: '#fff', borderBottom: '5px solid #7fd1c1' }), borderRadius: 14, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 40 }} aria-hidden="true">🎸</span>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontSize: 15, letterSpacing: 1, opacity: 0.9 }}>{church} · ✝ งานอนุชน</div>
              <div style={{ fontSize: 29, fontWeight: 800, lineHeight: 1.15 }}>{TITLE[mode].th}</div>
              <div style={{ fontSize: 21, fontWeight: 700, color: P ? '#8a6a00' : C ? '#d8fff5' : '#ffd978' }}>วันที่ {range}</div>
              <div style={{ fontSize: 16, fontWeight: 700, opacity: 0.95 }}>Cornerstone Youth · Weekly Schedule</div>
            </div>
            <span style={{ fontSize: 40 }} aria-hidden="true">💛</span>
          </div>
          <div style={{ ...keep, display: 'flex', flexDirection: 'column', flex: 1, marginTop: 8, ...(R ? { border: `4px double ${GOLD}`, borderRadius: 12, padding: 4, background: '#fffdf5' } : {}) }}>
            <table aria-label="ตารางงานอนุชน" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', flex: 1 }}>
              <colgroup><col style={{ width: '13%' }} /><col style={{ width: '29%' }} /><col style={{ width: '29%' }} /><col style={{ width: '29%' }} /></colgroup>
              <thead>
                <tr>
                  <th style={{ ...thx(NAVY, '#fff'), fontSize: 18 }}>📅 วัน<br /><span style={{ fontSize: 14 }}>Day / Date</span></th>
                  {YOUTH_SLOTS.map((sl) => <th key={sl.k} style={{ ...thx(TONE[sl.k].bg, sl.k === 'เช้า' ? TONE[sl.k].dark : '#fff'), fontSize: 18 }}>{sl.icon} {sl.label}<br /><span style={{ fontSize: 14 }}>{sl.time}</span><br /><span style={{ fontSize: 14 }}>{sl.en}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {days.map((d, i) => (
                  <tr key={d} style={{ height: 118 }}>
                    <td style={{ ...cell, ...keep, textAlign: 'center', verticalAlign: 'middle', background: P ? '#fff' : R ? 'linear-gradient(180deg, #fff5f5, #fbdcdc)' : i % 2 ? '#e1f4ee' : '#edf9f5', color: C ? '#0f5f56' : RED, fontWeight: 800 }}>
                      <div style={{ fontSize: 21 }}>{dow(d)}</div><div style={{ fontSize: 18 }}>{dmy(d)}</div>
                    </td>
                    {YOUTH_SLOTS.map((sl) => {
                      const its = slotItems(docs[i], sl.k)
                      return (
                        <td key={sl.k} style={{ ...cell, ...keep, background: P ? '#fff' : C ? (i % 2 ? '#f3fbf8' : '#e4f6f1') : `linear-gradient(180deg, ${i % 2 ? '#fff' : TONE[sl.k].tint}, ${i % 2 ? TONE[sl.k].tint : '#fff'})`, cursor: !R && canEdit ? 'pointer' : undefined }} onClick={() => open(d, sl.k)} aria-label={`${dow(d)} ${sl.label}`}>
                          {its.map((x) => (
                            <div key={x.id} style={{ marginBottom: 3 }}>
                              <span aria-hidden="true">{kindOf(x.kind).icon}</span> {x.time ? <b>{x.time} </b> : null}{x.title}{x.done ? ' ✓' : ''}
                              {x.place ? <div style={{ fontSize: 14, color: TONE[sl.k].dark }}>📍 {x.place}</div> : null}
                              {x.leaders.length ? <div style={{ fontSize: 14, color: '#333' }}>👤 {x.leaders.join(', ')}</div> : null}
                              {x.done && typeof x.attend === 'number' ? <div style={{ fontSize: 14, fontWeight: 700, color: '#0b6b2e' }}>👥 {x.attend} คน</div> : null}
                              {R && x.note ? <div style={{ fontSize: 13, color: '#555' }}>📝 {x.note}</div> : null}
                            </div>))}
                          {!R && canEdit && !its.length && <span className="no-print" style={{ color: '#9aa5bd', fontSize: 22 }}>＋</span>}
                        </td>
                      )
                    })}
                  </tr>))}
              </tbody>
            </table>
          </div>
          <div style={{ ...keep, marginTop: 8, border: `2px solid ${GOLD}`, ...LIGHT, background: '#fff8e6', borderRadius: 12, padding: '6px 14px', textAlign: 'center', fontSize: 19, fontWeight: 700, color: NAVY }}>
            {sum.items ? `สรุปสัปดาห์: ${sum.items} กิจกรรม · ทำแล้ว ${sum.done}` : '✝ “อย่าให้ใครดูหมิ่นความเยาว์วัยของท่านได้” — 1 ทิโมธี 4:12'}{sum.counted ? ` · เยาวชนมารวม ${sum.attend} คน (เฉลี่ย ${sum.avg} คน/กิจกรรม)` : ''}
          </div>
          <div style={{ fontSize: 13.5, marginTop: 3, color: '#555', textAlign: 'center' }}>✓ = ทำแล้ว / Done · 📍 = สถานที่ / Place · 👤 = ผู้รับผิดชอบ / Leader · 👥 = เยาวชนที่มา / Attendance</div>
        </div>
      </ScaledPage>
      <PdfTools compact mode="full" els={() => (ref.current ? [ref.current] : [])} file={`${TITLE[mode].file}-${monday}.pdf`} title={`${TITLE[mode].th} ${range}`} label={TITLE[mode].file} />

      {edit && (
        <CellSheet d={edit.d} slot={edit.slot} items={slotItems(store.of(edit.d), edit.slot)} mode={mode} me={me}
          onClose={() => setEdit(null)} onAdd={() => setForm({ d: edit.d, slot: edit.slot, item: null })} onEdit={(it) => setForm({ d: edit.d, slot: edit.slot, item: it })}
          onPut={(it) => putItem(edit.d, it)} onDrop={(id) => dropItem(edit.d, id)} />
      )}
      {form && (
        <ItemSheet d={form.d} slot={form.slot} item={form.item} people={people} onClose={() => setForm(null)} onSave={(it) => { putItem(form.d, it); setForm(null) }} />
      )}
    </section>
  )
}

/** ช่องหนึ่ง (วัน × ภาค): รายการในช่อง · วางแผน = เพิ่ม/แก้/ลบ · บันทึก = ติ๊กทำแล้ว + จำนวนเยาวชน + หมายเหตุ */
function CellSheet({ d, slot, items, mode, me, onClose, onAdd, onEdit, onPut, onDrop }: { d: string; slot: YouthSlot; items: YouthItem[]; mode: Mode; me: string; onClose: () => void; onAdd: () => void; onEdit: (it: YouthItem) => void; onPut: (it: YouthItem) => void; onDrop: (id: string) => void }) {
  const sl = YOUTH_SLOTS.find((x) => x.k === slot)!
  return (
    <Sheet title={`${dow(d)} ${dmy(d)} · ${sl.icon} ${sl.label}`} onClose={onClose}>
      {items.length === 0 && <p className="muted small" style={{ margin: 0 }}>ยังไม่มีกิจกรรมในช่องนี้{mode === 'record' ? ' (เพิ่มได้ที่ขั้น “วางแผน” หรือกด ＋ ด้านล่าง)' : ''}</p>}
      {items.map((it) => (
        <div key={it.id} style={{ border: '1.5px solid #d6dbe8', borderRadius: 10, padding: 8, marginBottom: 6 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span style={{ flex: 1, minWidth: 0 }}><span aria-hidden="true">{kindOf(it.kind).icon}</span> {it.time && <b>{it.time} </b>}<b>{it.title}</b>
              {it.place && <><br /><small className="muted">📍 {it.place}</small></>}{it.leaders.length > 0 && <><br /><small className="muted">👤 {it.leaders.join(', ')}</small></>}</span>
            {mode === 'plan' && <><button type="button" className="mini" aria-label={`แก้ ${it.title}`} onClick={() => onEdit(it)}>✎</button>
              <button type="button" className="mini" aria-label={`ลบ ${it.title}`} onClick={() => { if (confirm(`ลบ “${it.title}” ?`)) onDrop(it.id) }}>🗑</button></>}
          </div>
          {mode === 'record' && (
            <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
              <label className="row" style={{ gap: 10, alignItems: 'center' }}>
                <input type="checkbox" style={{ width: 26, height: 26 }} checked={!!it.done} onChange={(e) => onPut({ ...it, done: e.target.checked ? { at: Date.now(), by: me } : undefined, ...(e.target.checked ? {} : { attend: undefined }) })} />
                <b>ทำแล้ว</b>
              </label>
              {it.done && <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <label htmlFor={`at-${it.id}`}>👥 เยาวชนที่มา</label>
                <input id={`at-${it.id}`} className="input" style={{ width: '6rem' }} inputMode="numeric" defaultValue={it.attend ?? ''} onBlur={(e) => { const v = e.target.value.replace(/\D/g, ''); onPut({ ...it, attend: v === '' ? undefined : Number(v) }) }} placeholder="จำนวน" />
                <span className="muted small">คน</span>
              </div>}
              <input className="input" aria-label={`หมายเหตุ ${it.title}`} placeholder="หมายเหตุ/สรุปสั้น ๆ (ถ้ามี)" defaultValue={it.note ?? ''} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (it.note ?? '')) onPut({ ...it, note: v || undefined }) }} />
            </div>)}
        </div>))}
      <button type="button" className="btn btn--gold btn--block" onClick={onAdd}>＋ เพิ่มกิจกรรม</button>
    </Sheet>
  )
}

/** ฟอร์มกิจกรรม: เลือกประเภทด้วยปุ่ม · ชื่อ · เวลา · สถานที่ · ผู้รับผิดชอบ (ค้นจากทะเบียน) */
function ItemSheet({ d, slot, item, people, onClose, onSave }: { d: string; slot: YouthSlot; item: YouthItem | null; people: ReturnType<typeof usePeople>; onClose: () => void; onSave: (it: YouthItem) => void }) {
  const [kind, setKind] = useState<YouthKind>(item?.kind ?? 'worship')
  const [title, setTitle] = useState(item?.title ?? '')
  const [time, setTime] = useState(item?.time ?? '')
  const [place, setPlace] = useState(item?.place ?? '')
  const [leaders, setLeaders] = useState<string[]>(item?.leaders ?? [])
  const [err, setErr] = useState('')
  const go = () => {
    const t = title.trim() || kindOf(kind).label
    onSave({ ...(item ?? {}), id: item?.id ?? newId('yt'), slot, kind, title: t, leaders, ...(time.trim() ? { time: time.trim() } : { time: undefined }), ...(place.trim() ? { place: place.trim() } : { place: undefined }) })
  }
  return (
    <Sheet title={`${item ? '✎ แก้' : '＋ เพิ่ม'}กิจกรรม · ${dow(d)} ${dmy(d)} ${slot}`} onClose={onClose}>
      <div className="field"><label>ประเภท</label>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {YOUTH_KINDS.map((k) => <button key={k.id} type="button" className={k.id === kind ? 'btn btn--gold' : 'btn'} aria-pressed={k.id === kind} onClick={() => setKind(k.id)}>{k.icon} {k.label}</button>)}
        </div></div>
      <div className="field"><label htmlFor="yt-title">ชื่อกิจกรรม (ว่าง = ใช้ชื่อประเภท)</label><input id="yt-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น กลุ่มเยาวชนประจำสัปดาห์ · ซ้อมวงนมัสการ" /></div>
      <div className="row" style={{ gap: 8 }}>
        <div className="field grow"><label htmlFor="yt-time">เวลา (ไม่บังคับ)</label><input id="yt-time" className="input" value={time} onChange={(e) => setTime(e.target.value)} placeholder="18.30" /></div>
        <div className="field grow"><label htmlFor="yt-place">📍 สถานที่ (ไม่บังคับ)</label><input id="yt-place" className="input" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="เช่น ห้องประชุม" /></div>
      </div>
      <div className="field"><label htmlFor="yt-by">👤 ผู้รับผิดชอบ/พี่เลี้ยง (เลือกได้หลายคน)</label>
        <MultiPick id="yt-by" title="ผู้รับผิดชอบ" options={[...new Set(leaders)].map(people.optOf)} value={leaders} onChange={setLeaders} empty="— เลือก (พิมพ์ค้นหาจากทะเบียน) —" search={{ find: people.find, placeholder: '🔎 ชื่อจริง / นามสกุล / ชื่อเล่น / ญาติ' }} /></div>
      {err && <p className="error small" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="btn btn--gold btn--block" onClick={() => { setErr(''); go() }}>✓ บันทึก</button>
    </Sheet>
  )
}
