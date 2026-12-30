import { useState } from 'react'
import { useIncome } from '../lib/data'
import { useDonorDirectory } from './DonorPicker'

const YEARS = [2024, 2025, 2026, 2027]
/** แอดมิน: เก็บสำเนาชื่อผู้ถวายให้รายรับเก่าที่ยังไม่มี (ณ ชื่อปัจจุบัน) — ทำครั้งเดียวก่อนเปลี่ยนชื่อ/คำนำหน้า · ไม่เปลี่ยนยอดใด ๆ */
export default function NameSnapshotCard() {
  const dir = useDonorDirectory()
  const i = [useIncome(YEARS[0]), useIncome(YEARS[1]), useIncome(YEARS[2]), useIncome(YEARS[3])]
  const [msg, setMsg] = useState('')
  const todo = i.map((h) => h.items.filter((x) => !x.deleted && x.donorId && !x.donorName && dir.nameOf(x.donorId)))
  const n = todo.reduce((a, l) => a + l.length, 0)
  const run = () => {
    if (!n || !confirm(`เก็บสำเนาชื่อให้รายรับเก่า ${n} รายการ (ใช้ชื่อปัจจุบัน)\nหลังจากนี้ถ้าเปลี่ยนชื่อ/คำนำหน้าในทะเบียน รายการเหล่านี้จะแสดงชื่อเดิม\nไม่เปลี่ยนยอดเงินใด ๆ`)) return
    let ok = true
    todo.forEach((l, k) => { if (l.length && !i[k]!.put(l.map((x) => ({ ...x, donorName: dir.nameOf(x.donorId), updated: 0 })))) ok = false })
    setMsg(ok ? `เก็บสำเนาชื่อแล้ว ${n} รายการ` : 'บันทึกไม่ได้ (ไม่มีสิทธิ์)')
  }
  return (
    <section className="card" aria-label="เก็บสำเนาชื่อผู้ถวาย">
      <h2 style={{ margin: '4px 0' }}>🔖 เก็บสำเนาชื่อผู้ถวายรายการเก่า</h2>
      <p className="small muted">ก่อนเปลี่ยนชื่อ/คำนำหน้าใครในทะเบียน ให้กดปุ่มนี้หนึ่งครั้ง เพื่อให้รายการรับเงินที่บันทึกไปแล้วคงชื่อเดิมไว้ (รายการใหม่เก็บชื่อให้อัตโนมัติ) · ไม่เปลี่ยนยอดเงินใด ๆ</p>
      <p>รายการที่ยังไม่มีสำเนาชื่อ: <b>{n}</b></p>
      <button type="button" className="btn btn--gold" disabled={!n} onClick={run}>เก็บสำเนาชื่อตอนนี้</button>
      {msg && <p className="ok" role="status">{msg}</p>}
    </section>
  )
}
