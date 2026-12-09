import { useState } from 'react'
import Sheet from './Sheet'
import { canRole, canWork } from '../lib/access'
import { useFoodIngredients, useFoodNeeds } from '../lib/data'
import { DEFAULT_INGREDIENTS, FOOD_UNITS, addNeed } from '../lib/foodIngredients'
import { newId } from '../lib/money'
import { useRole } from '../lib/members'

/**
 * งานโรงครัว › เครื่องปรุง/วัตถุดิบ: แตะชื่อจากรายการที่ตั้งไว้ (กะปิ น้ำปลา …) เพื่อเลือก → ปรับจำนวนและหน่วย (ขวด รัง ถุง …)
 * เพิ่ม/ลบรายการที่ให้เลือกได้ในปุ่ม ⚙️ จัดการรายการ · คัดลอกรายการที่เลือกไปส่งต่อได้
 */
export default function FoodIngredients() {
  const role = useRole()
  const canEdit = canRole(role, 'detail') || canWork(14, 'edit')
  const items = useFoodIngredients()
  const needs = useFoodNeeds()
  const [manage, setManage] = useState(false)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<string>('ขวด')
  const [msg, setMsg] = useState('')

  const seed = () => { items.put(DEFAULT_INGREDIENTS.map((d, i) => ({ id: newId('ing'), updated: 0, name: d.name, unit: d.unit, order: i }))); setMsg('ใส่รายการตัวอย่างแล้ว — เพิ่ม/ลบเองได้') }

  const pick = (n: string, u: string) => {
    const hit = addNeed(needs.list, n, u)
    if (hit) needs.put([{ ...needs.list.find((x) => x.id === hit.id)!, qty: hit.qty, updated: 0 }])
    else needs.put([{ id: newId('need'), updated: 0, name: n, qty: 1, unit: u, at: Date.now() }])
    setMsg('')
  }
  const setQty = (id: string, q: number) => { const x = needs.list.find((n) => n.id === id); if (!x) return; if (q <= 0) needs.remove(id); else needs.put([{ ...x, qty: q, updated: 0 }]) }
  const setUnitOf = (id: string, u: string) => { const x = needs.list.find((n) => n.id === id); if (x) needs.put([{ ...x, unit: u, updated: 0 }]) }
  const addItem = () => { const n = name.trim(); if (!n) return; if (items.list.some((x) => x.name === n)) return setMsg('มีรายการนี้แล้ว'); items.put([{ id: newId('ing'), updated: 0, name: n, unit, order: items.list.length }]); setName(''); setMsg(`เพิ่ม “${n}” แล้ว`) }
  const copy = async () => {
    const txt = needs.list.map((x, i) => `${i + 1}. ${x.name} ${x.qty} ${x.unit}`).join('\n')
    try { await navigator.clipboard.writeText(`รายการเครื่องปรุง/วัตถุดิบ\n${txt}`); setMsg('คัดลอกรายการแล้ว — วางส่งไลน์ได้เลย') } catch { setMsg('คัดลอกไม่ได้ — ถ่ายภาพหน้าจอแทนได้') }
  }

  return (
    <section aria-label="เครื่องปรุงและวัตถุดิบ">
      <div className="field"><label>🧂 แตะเพื่อเลือกวัตถุดิบ</label>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {items.list.map((x) => <button key={x.id} type="button" className="btn" disabled={!canEdit} onClick={() => pick(x.name, x.unit)}>＋ {x.name}</button>)}
          {items.list.length === 0 && <span className="muted small">ยังไม่มีรายการ — {canEdit ? <button type="button" className="mini" onClick={seed}>ใส่รายการตัวอย่าง (กะปิ น้ำปลา …)</button> : 'รอผู้ดูแลตั้งค่า'}</span>}
        </div>
        {!canEdit && <span className="small muted">ผู้มีสิทธิ์เท่านั้นที่เลือกได้</span>}
      </div>
      <h3 style={{ margin: '10px 0 4px' }}>รายการที่เลือก ({needs.list.length})</h3>
      {needs.list.length === 0 ? <p className="muted small">ยังไม่ได้เลือก — แตะชื่อวัตถุดิบด้านบน</p> : (
        <table className="tbl" style={{ width: '100%' }}>
          <thead><tr><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th /></tr></thead>
          <tbody>{needs.list.map((x) => (
            <tr key={x.id}>
              <td><b>{x.name}</b></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button type="button" className="mini" aria-label={`ลด ${x.name}`} disabled={!canEdit} onClick={() => setQty(x.id, x.qty - 1)}>−</button>
                <b style={{ margin: '0 8px' }}>{x.qty}</b>
                <button type="button" className="mini" aria-label={`เพิ่ม ${x.name}`} disabled={!canEdit} onClick={() => setQty(x.id, x.qty + 1)}>＋</button>
              </td>
              <td><select className="input" aria-label={`หน่วยของ ${x.name}`} value={x.unit} disabled={!canEdit} onChange={(e) => setUnitOf(x.id, e.target.value)}>{[...new Set([x.unit, ...FOOD_UNITS])].map((u) => <option key={u} value={u}>{u}</option>)}</select></td>
              <td>{canEdit && <button type="button" className="mini" aria-label={`ลบ ${x.name}`} onClick={() => needs.remove(x.id)}>✕</button>}</td>
            </tr>))}</tbody>
        </table>
      )}
      <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        {needs.list.length > 0 && <button type="button" className="btn" onClick={() => void copy()}>📋 คัดลอกรายการ</button>}
        {canEdit && needs.list.length > 0 && <button type="button" className="btn btn--ghost" onClick={() => { if (window.confirm('ล้างรายการที่เลือกทั้งหมด?')) needs.list.forEach((x) => needs.remove(x.id)) }}>ล้างรายการ</button>}
      </div>
      {msg && <p className="note" role="status" style={{ textAlign: 'center' }}>{msg}</p>}
      {canEdit && <div style={{ textAlign: 'right', margin: '8px 0 0' }}><button type="button" className="mini" onClick={() => setManage(true)}>⚙️ จัดการรายการ</button></div>}
      {manage && (
        <Sheet title="⚙️ จัดการรายการวัตถุดิบ" onClose={() => setManage(false)}>
          <div className="field"><label htmlFor="ing-n">เพิ่มรายการใหม่</label>
            <div className="row" style={{ gap: 6 }}>
              <input id="ing-n" className="input grow" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addItem() }} placeholder="เช่น ซอสพริก" />
              <select className="input" aria-label="หน่วยตั้งต้น" value={unit} onChange={(e) => setUnit(e.target.value)}>{FOOD_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select>
              <button type="button" className="btn btn--gold" onClick={addItem}>＋ เพิ่ม</button>
            </div></div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{items.list.map((x) => (
            <li key={x.id} className="row" style={{ gap: 8, alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #eee' }}>
              <span style={{ flex: 1 }}>{x.name} <small className="muted">· หน่วยตั้งต้น</small></span>
              <select className="input" aria-label={`หน่วยตั้งต้นของ ${x.name}`} value={x.unit} onChange={(e) => items.put([{ ...x, unit: e.target.value, updated: 0 }])}>{[...new Set([x.unit, ...FOOD_UNITS])].map((u) => <option key={u} value={u}>{u}</option>)}</select>
              <button type="button" className="mini" aria-label={`ลบ ${x.name} ออกจากรายการให้เลือก`} onClick={() => { if (window.confirm(`ลบ “${x.name}” ออกจากรายการให้เลือก?`)) items.remove(x.id) }}>✕</button>
            </li>))}</ul>
          {msg && <p className="note" role="status">{msg}</p>}
          <button type="button" className="btn" onClick={() => setManage(false)}>ปิด</button>
        </Sheet>)}
    </section>
  )
}
