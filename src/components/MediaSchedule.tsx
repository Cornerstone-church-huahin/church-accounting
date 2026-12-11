import { useMemo, useState } from 'react'
import Sheet from './Sheet'
import { useMediaTasks } from '../lib/data'
import { be, fmtDate, monthName, newId, todayISO } from '../lib/money'
import { dueOf, MEDIA_TABLES, NEXT_STATUS, overdue, progress, QUARTERS, STATUS_ICON, sundaysOf, TEMPLATE, type MediaTable } from '../lib/mediaPlan'
import type { MediaTask } from '../lib/types'

const card: React.CSSProperties = { border: '1.5px solid #c3cbdb', borderRadius: 12, background: '#fff', padding: '8px 10px' }
const Bar = ({ pct }: { pct: number }) => <span style={{ display: 'block', height: 8, borderRadius: 999, background: '#e9e4d6', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${pct}%`, background: pct >= 80 ? '#1b7f4b' : pct >= 40 ? '#d9a21b' : '#c0261b', borderRadius: 999 }} /></span>

/**
 * ตารางงานทีมมีเดีย: เลือกปี → 4 ไตรมาส → 3 เดือน → แต่ละอาทิตย์มี 3 ตาราง
 * 📋 เตรียมงาน · 🎬 วันนมัสการ · 📤 หลังนมัสการ — แต่ละรายการมีผู้รับผิดชอบ กำหนดเสร็จ สถานะ (⬜→🟡→✅) และหมายเหตุ
 */
export default function MediaSchedule({ canEdit }: { canEdit: boolean }) {
  const store = useMediaTasks()
  const today = todayISO()
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [q, setQ] = useState(Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1)
  const [form, setForm] = useState<MediaTask | null>(null)
  const tasks = useMemo(() => store.items.filter((x) => !x.deleted), [store.items])
  const byWeek = useMemo(() => { const m = new Map<string, MediaTask[]>(); for (const t of tasks) m.set(t.week, [...(m.get(t.week) ?? []), t]); return m }, [tasks])
  const inQuarter = (qq: number) => QUARTERS[qq - 1].months.flatMap((m) => sundaysOf(year, m)).flatMap((w) => byWeek.get(w) ?? [])
  const cur = QUARTERS[q - 1]
  const seed = (week: string) => store.put(TEMPLATE.map((t) => ({ id: newId('mt'), week, table: t.table, title: t.title, due: dueOf(week, t.off), status: 'todo' as const, updated: 0 } as MediaTask)))
  const blank = (week: string, table: MediaTable): MediaTask => ({ id: newId('mt'), week, table, title: '', status: 'todo', updated: 0 } as MediaTask)
  const cycle = (t: MediaTask) => { if (canEdit) store.put([{ ...t, status: NEXT_STATUS[t.status], updated: 0 }]) }
  return (
    <section aria-label="ตารางงานมีเดีย" style={{ display: 'grid', gap: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <button type="button" className="mini" aria-label="ปีก่อนหน้า" onClick={() => setYear(year - 1)}>‹</button>
        <b style={{ fontSize: '1.15rem' }}>ปี {be(year)}</b>
        <button type="button" className="mini" aria-label="ปีถัดไป" onClick={() => setYear(year + 1)}>›</button>
      </div>
      <div role="tablist" aria-label="ไตรมาส" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
        {QUARTERS.map((x) => {
          const p = progress(inQuarter(x.q)), on = q === x.q
          return (
            <button key={x.q} type="button" role="tab" aria-selected={on} onClick={() => setQ(x.q)} style={{ border: on ? '3px solid #c9a227' : '2px solid #c3cbdb', background: on ? '#fff3c4' : '#fff', borderRadius: 12, padding: '8px 2px', font: 'inherit', fontWeight: 800, color: '#1a2b4c', lineHeight: 1.2 }}>
              Q{x.q}<span className="small" style={{ display: 'block', fontWeight: 600 }}>{monthName(x.months[0])}–{monthName(x.months[2])}</span>
              <span className="small" style={{ display: 'block', fontWeight: 600 }}>{p.total ? `${p.pct}%` : '—'}</span>
            </button>)
        })}
      </div>
      <p className="muted small" style={{ margin: 0 }}>{cur.label} · 3 เดือน · แตะ ⬜ เพื่อเปลี่ยนสถานะ (⬜ ยังไม่ทำ → 🟡 กำลังทำ → ✅ เสร็จ) · แตะชื่อรายการเพื่อแก้ไข{canEdit ? '' : ' (ดูอย่างเดียว)'}</p>
      {cur.months.map((m) => {
        const sundays = sundaysOf(year, m)
        const mp = progress(sundays.flatMap((w) => byWeek.get(w) ?? []))
        return (
          <details key={m} open={year === Number(today.slice(0, 4)) && m === Number(today.slice(5, 7))} style={{ ...card, background: '#f7f9fc' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 800, fontSize: '1.1rem' }}>📅 {monthName(m)} {be(year)} <span className="small muted">· {sundays.length} อาทิตย์ · {mp.total ? `เสร็จ ${mp.done}/${mp.total}` : 'ยังไม่มีรายการ'}</span></summary>
            <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
              {sundays.map((w, i) => {
                const list = byWeek.get(w) ?? [], wp = progress(list)
                return (
                  <div key={w} style={card}>
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <b>อาทิตย์ที่ {i + 1} · {fmtDate(w)}</b>
                      <span className="small muted">{wp.total ? `${wp.done}/${wp.total} · ${wp.pct}%` : 'ยังว่าง'}</span>
                    </div>
                    {wp.total > 0 && <Bar pct={wp.pct} />}
                    {list.length === 0 && canEdit && <button type="button" className="btn btn--block" style={{ marginTop: 6 }} onClick={() => seed(w)}>＋ ใส่รายการมาตรฐาน (12 รายการ ใน 3 ตาราง)</button>}
                    <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
                      {MEDIA_TABLES.map((tb) => {
                        const rows = list.filter((x) => x.table === tb.k)
                        return (
                          <div key={tb.k} style={{ border: '1px solid #d6dbe8', borderRadius: 10, padding: '6px 8px' }}>
                            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                              <b>{tb.icon} {tb.name} <span className="small muted">· {tb.hint}</span></b>
                              {canEdit && <button type="button" className="mini" aria-label={`เพิ่มรายการ ${tb.name}`} onClick={() => setForm(blank(w, tb.k))}>＋</button>}
                            </div>
                            {rows.length === 0 && <div className="small muted">ยังไม่มีรายการ</div>}
                            {rows.map((t) => (
                              <div key={t.id} className="row" style={{ gap: 6, alignItems: 'flex-start', padding: '4px 0', borderTop: '1px dashed #e1e5ee' }}>
                                <button type="button" className="mini" aria-label={`สถานะ ${t.title}`} disabled={!canEdit} onClick={() => cycle(t)} style={{ fontSize: 18 }}>{STATUS_ICON[t.status]}</button>
                                <button type="button" onClick={() => setForm(t)} style={{ flex: 1, textAlign: 'left', background: 'none', border: 0, font: 'inherit', padding: 0, cursor: 'pointer', textDecoration: t.status === 'done' ? 'line-through' : 'none', opacity: t.status === 'done' ? 0.6 : 1 }}>
                                  {t.title || '(ไม่มีชื่อ)'}
                                  <span className="small muted" style={{ display: 'block' }}>
                                    {t.who ? `👤 ${t.who}` : '👤 ยังไม่ระบุผู้รับผิดชอบ'}{t.due ? ' · ' : ''}{t.due && <span style={{ color: overdue(t, today) ? '#c0261b' : undefined, fontWeight: overdue(t, today) ? 800 : 400 }}>⏰ {fmtDate(t.due)}{overdue(t, today) ? ' เลยกำหนด' : ''}</span>}
                                  </span>
                                </button>
                              </div>))}
                          </div>)
                      })}
                    </div>
                  </div>)
              })}
            </div>
          </details>)
      })}
      {form && <TaskForm task={form} isNew={!tasks.some((x) => x.id === form.id)} canEdit={canEdit} onClose={() => setForm(null)} onSave={(t) => { if (store.put([t])) setForm(null) }} onDelete={(id) => { if (window.confirm('ลบรายการนี้?') && store.remove(id)) setForm(null) }} />}
    </section>
  )
}

function TaskForm({ task, isNew, canEdit, onClose, onSave, onDelete }: { task: MediaTask; isNew: boolean; canEdit: boolean; onClose: () => void; onSave: (t: MediaTask) => void; onDelete: (id: string) => void }) {
  const [t, setT] = useState(task)
  const tb = MEDIA_TABLES.find((x) => x.k === t.table)
  const ok = t.title.trim().length > 0
  return (
    <Sheet title={`${tb?.icon ?? ''} ${isNew ? 'เพิ่มรายการ' : 'แก้รายการ'} · ${fmtDate(t.week)}`} onClose={onClose}>
      <div className="field"><label htmlFor="mt-t">ชื่องาน</label><input id="mt-t" className="input" value={t.title} disabled={!canEdit} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="เช่น ตรวจอุปกรณ์กล้อง" /></div>
      <div className="field"><label htmlFor="mt-k">ตาราง</label>
        <select id="mt-k" className="input" value={t.table} disabled={!canEdit} onChange={(e) => setT({ ...t, table: e.target.value as MediaTable })}>{MEDIA_TABLES.map((x) => <option key={x.k} value={x.k}>{x.icon} {x.name}</option>)}</select></div>
      <div className="field"><label htmlFor="mt-w">ผู้รับผิดชอบ</label><input id="mt-w" className="input" value={t.who ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, who: e.target.value })} placeholder="พิมพ์ชื่อ" /></div>
      <div className="field"><label htmlFor="mt-d">กำหนดเสร็จ</label><input id="mt-d" type="date" className="input" value={t.due ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, due: e.target.value || undefined })} /></div>
      <div className="field"><label>สถานะ</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {([['todo', 'ยังไม่ทำ'], ['doing', 'กำลังทำ'], ['done', 'เสร็จแล้ว']] as const).map(([k, n]) => <button key={k} type="button" disabled={!canEdit} className={t.status === k ? 'btn btn--gold' : 'btn'} aria-pressed={t.status === k} onClick={() => setT({ ...t, status: k })}>{STATUS_ICON[k]} {n}</button>)}
        </div></div>
      <div className="field"><label htmlFor="mt-n">หมายเหตุ</label><textarea id="mt-n" className="input" rows={3} value={t.note ?? ''} disabled={!canEdit} onChange={(e) => setT({ ...t, note: e.target.value })} /></div>
      {canEdit && <button type="button" className="btn btn--gold btn--block" disabled={!ok} onClick={() => onSave({ ...t, title: t.title.trim(), updated: 0 })}>✓ บันทึก</button>}
      {canEdit && !isNew && <button type="button" className="btn btn--danger btn--block" onClick={() => onDelete(t.id)}>🗑 ลบรายการนี้</button>}
    </Sheet>
  )
}
