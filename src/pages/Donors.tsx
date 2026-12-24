import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import NoAccess from '../components/NoAccess'
import Sheet from '../components/Sheet'
import { useDonorDirectory } from '../components/DonorPicker'
import { can, canWork } from '../lib/access'
import { incomeTypeName } from '../lib/typeName'
import { useFoodSlots, useIncome, useIncomeTypes } from '../lib/data'
import type { IncomeEntry } from '../lib/types'
import { useRole } from '../lib/members'
import { fmtBaht, fmtDate, todayISO } from '../lib/money'

/** แดชบอร์ดผู้ถวาย: รายชื่อผู้ถวายที่เลือกไว้ตอนบันทึกรายรับ พร้อมยอดรวมและประวัติเรียงตามวันที่ (ข้อมูลภายใน ไม่แสดงในรายงาน) */
export default function Donors() {
  const role = useRole()
  const y = Number(todayISO().slice(0, 4))
  const a = useIncome(y - 2), b = useIncome(y - 1), c = useIncome(y), d = useIncome(y + 1)
  const types = useIncomeTypes()
  const food = useFoodSlots()
  const dir = useDonorDirectory()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const all = useMemo(() => {
    const inc = [...a.items, ...b.items, ...c.items, ...d.items].filter((x) => !x.deleted && x.donorId)
    // ถวายอาหารที่จ่ายแล้วแบบเงินสด/รายการเดิม (ไม่ได้เป็นรายรับ) นับรวมในประวัติผู้ถวายด้วย · แบบโอนมีรายรับอยู่แล้ว ไม่นับซ้ำ
    const fs: IncomeEntry[] = food.items.filter((x) => !x.deleted && x.donorId && x.status === 'paid' && x.way !== 'transfer' && (x.amount ?? 0) > 0)
      .map((x) => ({ id: `fs-${x.id}`, updated: x.updated, date: x.date, typeId: 'tt5', amount: x.amount as number, method: 'cash', hand: true, note: `ถวายอาหาร${x.occasion ? ` ${x.occasion}` : ''} (รายงานอย่างเดียว ไม่เข้ารายรับ)`, donorId: x.donorId }))
    return [...inc, ...fs]
  }, [a.items, b.items, c.items, d.items, food.items])
  const rows = useMemo(() => {
    const m = new Map<string, { id: string; name: string; total: number; n: number; last: string }>()
    for (const x of all) {
      const id = x.donorId as string
      const r = m.get(id) ?? { id, name: dir.nameOf(id) || '(ชื่อไม่พบ)', total: 0, n: 0, last: '' }
      r.total += x.amount; r.n += 1; if (x.date > r.last) r.last = x.date
      m.set(id, r)
    }
    for (const p of dir.list) if (!m.has(p.id) && p.from === 'donor') m.set(p.id, { id: p.id, name: p.name, total: 0, n: 0, last: '' })
    const k = q.trim().toLowerCase()
    return [...m.values()].filter((r) => !k || r.name.toLowerCase().includes(k)).sort((x, z) => z.total - x.total || x.name.localeCompare(z.name, 'th'))
  }, [all, dir, q])
  if (!(can(role, 'settings') || canWork(3, 'view'))) return <NoAccess />
  const sel = open ? rows.find((r) => r.id === open) : undefined
  const hist = open ? all.filter((x) => x.donorId === open).sort((p, z) => z.date.localeCompare(p.date)) : []
  return (
    <>
      <div className="page-head"><Link to="/more" className="mini">‹ กลับ</Link><h1>👤 ผู้ถวาย</h1></div>
      <div role="note" style={{ border: '2px solid #b45309', background: '#fff7ed', borderRadius: 10, padding: '8px 10px', margin: '6px 0', fontWeight: 700, fontSize: 14 }}>⚠️ หน้านี้เก็บประวัติเท่านั้น ไม่มีการคำนวณบวก-ลบกับยอดเงินส่วนอื่นของระบบ (เงินหมุนเวียน กองทุน รายงาน) — ยอดรวมต่อคนมีไว้ดูประวัติเท่านั้น</div>
      <p className="muted small">รวมการถวายทุกช่องทาง (ตู้ถวาย เงินสด โอน) และถวายอาหาร (รวมที่จ่ายเงินสด) · เรียงตามยอด · ข้อมูลภายใน ไม่แสดงในรายงานหรือใบติดบอร์ด · ช่วงปี {y + 541}–{y + 544}</p>
      <div className="field"><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อผู้ถวาย" aria-label="ค้นหาผู้ถวาย" /></div>
      {rows.length === 0 && <p className="muted">ยังไม่มีรายการ — ตอนบันทึกรายรับ เลือก “ชื่อผู้ถวาย” ในฟอร์ม แล้วจะมาแสดงที่นี่</p>}
      <ul className="list card">
        {rows.map((r) => <li key={r.id}><button type="button" className="item" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(r.id)}><span className="grow"><b>{r.name}</b><br /><span className="muted small">{r.n} ครั้ง{r.last ? ` · ล่าสุด ${fmtDate(r.last)}` : ''}</span></span><b>{fmtBaht(r.total)}</b></button></li>)}
      </ul>
      {sel && (
        <Sheet title={`ประวัติการถวาย · ${sel.name}`} onClose={() => setOpen(null)}>
          <p className="small" style={{ color: '#b45309', fontWeight: 700 }}>เก็บประวัติเท่านั้น ไม่มีการคำนวณกับส่วนอื่น</p>
          <p><b>รวม {fmtBaht(sel.total)} บาท</b> · {sel.n} ครั้ง</p>
          {hist.length === 0 && <p className="muted">ยังไม่มีรายการถวาย</p>}
          <ul className="list">
            {hist.map((x) => <li key={x.id} className="item"><span className="grow"><b>{fmtDate(x.date)}</b> · {incomeTypeName(types.list, x.typeId)}<br /><span className="muted small">{x.method === 'transfer' ? 'โอน' : x.hand ? 'เงินสด' : 'ตู้ถวาย'}{x.note ? ` · ${x.note}` : ''}</span></span><b>{fmtBaht(x.amount)}</b></li>)}
          </ul>
        </Sheet>
      )}
    </>
  )
}
