import { useState } from 'react'
import { blobItems, clearEtagCache, commitBefore, getSync, jsonTree, pushFile, SYNC_EVENT, type SharedItem } from '../lib/sync'
import { myRole, viewAsMember } from '../lib/access'

interface Row { file: string; now: number; then: number; sha?: string; headSha?: string; on: boolean }
const DAYS = [1, 2, 3, 4, 5, 6, 7]
const fmtDay = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${n === 1 ? 'เมื่อวาน' : `${n} วันก่อน`} (${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })})` }
/** ย้อนไปสถานะตอนสิ้นสุดวันที่เลือก = ก่อนเที่ยงคืนของวันถัดไป (เวลาเครื่อง) */
const cutoffIso = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n + 1); return d.toISOString() }
const live = (xs: SharedItem[]) => xs.filter((x) => !x.deleted).length
const LABEL: Record<string, string> = { 'members.json': '👥 ผู้ใช้ร่วมและสิทธิ์', 'loans.json': 'เงินยืม', 'funds.json': 'กองทุน', 'opening.json': 'ยอดยกมา', 'settings.json': 'ตั้งค่า' }
const label = (f: string) => LABEL[f] ?? f.replace(/\.json$/, '')

/**
 * ย้อนข้อมูลทั้งระบบกลับไปสถานะตอนสิ้นสุดวันก่อนหน้า (1–7 วัน) · แอดมินเท่านั้น
 * อ่านจากประวัติของที่เก็บข้อมูล แล้วบันทึกเป็นรุ่นใหม่ (ประวัติเดิมไม่ถูกลบ) · ทุกเครื่องจะรับข้อมูลที่ย้อนแล้วเมื่อซิงก์
 */
export default function TimeMachine() {
  const [day, setDay] = useState(1)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [snap, setSnap] = useState('')
  const [busy, setBusy] = useState(false)
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (myRole() !== 'admin' || viewAsMember()) return null
  const cfg = getSync()
  if (!cfg) return <p className="muted small">ต้องเชื่อมต่อที่เก็บข้อมูลก่อนจึงจะย้อนข้อมูลได้</p>

  const preview = async () => {
    setBusy(true); setMsg(null); setRows(null); setWord('')
    try {
      const old = await commitBefore(cfg, cutoffIso(day))
      if (!old) { setMsg({ ok: false, text: 'ไม่มีประวัติข้อมูลก่อนวันที่เลือก' }); return }
      const [oldT, headT] = await Promise.all([jsonTree(cfg, old), jsonTree(cfg, 'HEAD')])
      const files = [...new Set([...oldT.keys(), ...headT.keys()])].filter((f) => oldT.get(f) !== headT.get(f)).sort()
      const out: Row[] = []
      for (const f of files) {
        const [a, b] = await Promise.all([oldT.get(f) ? blobItems(cfg, oldT.get(f)!) : Promise.resolve([] as SharedItem[]), headT.get(f) ? blobItems(cfg, headT.get(f)!) : Promise.resolve([] as SharedItem[])])
        out.push({ file: f, then: live(a), now: live(b), sha: oldT.get(f), headSha: headT.get(f), on: f !== 'members.json' })
      }
      setSnap(old.slice(0, 7)); setRows(out)
      if (out.length === 0) setMsg({ ok: true, text: 'ไม่มีอะไรเปลี่ยนตั้งแต่วันนั้น' })
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'ดูตัวอย่างไม่สำเร็จ' }) } finally { setBusy(false) }
  }

  const apply = async () => {
    if (!rows) return
    const chosen = rows.filter((r) => r.on)
    if (chosen.length === 0) return setMsg({ ok: false, text: 'ยังไม่ได้เลือกไฟล์' })
    if (!confirm(`ย้อนข้อมูล ${chosen.length} ไฟล์ กลับไปสิ้นสุดวัน “${fmtDay(day)}” ?\nข้อมูลที่บันทึกหลังจากนั้นในไฟล์เหล่านี้จะหายไปจากแอป (ประวัติเดิมยังอยู่ในที่เก็บข้อมูล)`)) return
    setBusy(true); setMsg(null)
    let done = 0
    try {
      const epoch = Date.now()
      for (const r of chosen) {
        const items = r.sha ? await blobItems<SharedItem>(cfg, r.sha) : []
        await pushFile(cfg, r.file, `ย้อนข้อมูล ${label(r.file)}`, items, r.headSha, true, epoch, true)
        done++
      }
      clearEtagCache(); window.dispatchEvent(new Event(SYNC_EVENT))
      setMsg({ ok: true, text: `ย้อนข้อมูลแล้ว ${done} ไฟล์ ✓ — ให้ทุกคนเปิดแอปใหม่ 2–3 ครั้ง` })
      setRows(null); setWord('')
    } catch (e) { setMsg({ ok: false, text: `ย้อนได้ ${done}/${chosen.length} ไฟล์ แล้วหยุด: ${e instanceof Error ? e.message : ''}` }) } finally { setBusy(false) }
  }

  return (
    <div className="stack">
      <p className="muted small">ย้อนข้อมูล <b>ทั้งระบบ</b> กลับไปสถานะตอนสิ้นสุดวันที่เลือก (ย้อนได้ 7 วัน) · ดูตัวอย่างก่อน แล้วค่อยยืนยัน · ประวัติเดิมไม่ถูกลบ ผมกู้กลับให้ได้ถ้ากดผิด</p>
      <div className="field"><label htmlFor="tm-day">ย้อนไปสิ้นสุดวัน</label>
        <select id="tm-day" className="input" value={day} onChange={(e) => { setDay(Number(e.target.value)); setRows(null); setMsg(null) }}>{DAYS.map((n) => <option key={n} value={n}>{fmtDay(n)}</option>)}</select></div>
      <button type="button" className="btn btn--block" disabled={busy} onClick={preview}>{busy ? 'กำลังอ่านประวัติ…' : '🔍 ดูตัวอย่างว่าอะไรจะเปลี่ยน'}</button>
      {rows && rows.length > 0 && (
        <>
          <p className="small" style={{ margin: 0 }}>รุ่นอ้างอิง {snap} · ติ๊กไฟล์ที่จะย้อน (จำนวนรายการ: ตอนนี้ → ตอนนั้น)</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 4 }}>
            {rows.map((r) => (
              <li key={r.file}><label className="row" style={{ gap: 8 }}>
                <input type="checkbox" checked={r.on} onChange={(e) => setRows((x) => x!.map((y) => (y.file === r.file ? { ...y, on: e.target.checked } : y)))} />
                <span className="grow">{label(r.file)}{r.file === 'members.json' ? ' ⚠ ย้อนแล้วสิทธิ์ผู้ใช้จะกลับไปด้วย' : ''}</span>
                <b style={{ color: r.then < r.now ? '#a4262c' : r.then > r.now ? '#0b6b2e' : undefined }}>{r.now} → {r.then}</b>
              </label></li>))}
          </ul>
          <div className="field"><label htmlFor="tm-w">พิมพ์ “ย้อน” เพื่อยืนยัน</label><input id="tm-w" className="input" value={word} onChange={(e) => setWord(e.target.value)} /></div>
          <button type="button" className="btn btn--gold btn--block" disabled={busy || word.trim() !== 'ย้อน'} onClick={apply}>⏪ ย้อนข้อมูลที่เลือก</button>
        </>)}
      {msg && <p className={msg.ok ? 'small' : 'error small'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
    </div>
  )
}
