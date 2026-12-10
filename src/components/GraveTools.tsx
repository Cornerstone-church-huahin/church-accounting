import { useMemo, useState } from 'react'
import GraveReceipt from './GraveReceipt'
import Sheet from './Sheet'
import { useGravePays, useGravePeople } from '../lib/data'
import { parseGraveSheets } from '../lib/grave'
import { useRole } from '../lib/members'

/** อ่านไฟล์ Excel บัญชีสุสานเดิม (ทุกชีตที่ชื่อเป็นปี พ.ศ.) */
async function readGraveFile(file: File) {
  const { default: readXlsxFile, readSheetNames } = await import('read-excel-file')
  const names = (await readSheetNames(file)).filter((n) => /^\d{4}$/.test(n))
  const sheets = []
  for (const name of names) sheets.push({ name, rows: (await readXlsxFile(file, { sheet: name })) as unknown[][] })
  return parseGraveSheets(sheets)
}

/** ไอคอนมุมบนของหน้าบัญชีค่าสุสาน (เห็นเฉพาะแอดมิน): 🧾 ออกใบเสร็จ · ⚙️ ตั้งค่า/นำเข้า Excel */
export default function GraveTools() {
  const admin = useRole() === 'admin'
  const people = useGravePeople(), paysStore = useGravePays()
  const live = useMemo(() => people.items.filter((x) => !x.deleted).sort((a, b) => (a.no ?? 9999) - (b.no ?? 9999)), [people.items])
  const pays = useMemo(() => paysStore.items.filter((x) => !x.deleted), [paysStore.items])
  const [open, setOpen] = useState<'receipt' | 'cfg' | null>(null)
  const [msg, setMsg] = useState('')
  if (!admin) return null
  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = await readGraveFile(f)
      const newP = r.people.filter((p) => !people.items.some((x) => x.id === p.id)), newY = r.pays.filter((p) => !paysStore.items.some((x) => x.id === p.id))
      if (!newP.length && !newY.length) return setMsg('ไฟล์นี้นำเข้าไว้ครบแล้ว ไม่มีรายการใหม่')
      if (!confirm(`นำเข้า ผู้ซื้อ ${newP.length} คน · การชำระ ${newY.length} รายการ?\n(รายการที่มีอยู่แล้วจะไม่ถูกทับ · ยอดที่ตกลงเป็นค่าที่ระบบเดาจากยอดชำระ ตรวจและแก้ไขได้)`)) return
      people.put(newP); paysStore.put(newY)
      setMsg(`✓ นำเข้าแล้ว ผู้ซื้อ ${newP.length} คน · การชำระ ${newY.length} รายการ — ตรวจ “ยอดที่ตกลง” ของแต่ละคนอีกครั้ง`)
    } catch { setMsg('อ่านไฟล์ไม่ได้ — ใช้ไฟล์ .xlsx ที่มีชีตชื่อปี พ.ศ. (เช่น 2567)') }
  }
  return (
    <>
      <button type="button" className="tabicons__i" aria-label="ออกใบเสร็จรับเงิน" title="ใบเสร็จรับเงิน (ดาวน์โหลด/แชร์/พิมพ์)" onClick={() => setOpen('receipt')}><span aria-hidden="true">🧾</span></button>
      <button type="button" className="tabicons__i" aria-label="ตั้งค่า" title="ตั้งค่า · นำเข้าไฟล์ Excel" onClick={() => { setMsg(''); setOpen('cfg') }}><span aria-hidden="true">⚙️</span></button>
      {open === 'receipt' && <GraveReceipt people={live} pays={pays} onClose={() => setOpen(null)} />}
      {open === 'cfg' && (
        <Sheet title="⚙️ ตั้งค่าบัญชีค่าสุสาน" onClose={() => setOpen(null)}>
          <p className="muted small" style={{ margin: 0 }}>นำเข้าข้อมูลเดิมจากไฟล์ Excel (ชีตชื่อปี พ.ศ. เช่น 2564–2567) · รายการที่มีอยู่แล้วจะไม่ถูกทับ</p>
          <label className="btn btn--gold btn--block" style={{ cursor: 'pointer', textAlign: 'center' }}>📥 นำเข้าจากไฟล์ Excel เดิม<input type="file" accept=".xlsx" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} /></label>
          {msg && <p className="small" role="status" style={{ margin: 0 }}>{msg}</p>}
        </Sheet>)}
    </>
  )
}
