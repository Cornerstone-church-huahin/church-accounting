import { useState } from 'react'
import ImageViewer from './ImageViewer'
import StoredImage from './StoredImage'
import { compressImage } from '../lib/image'
import { cacheImage, cachedImage } from '../lib/imageCache'
import { fileExt, fmtSize, MAX_DOC_BYTES } from '../lib/docLibrary'
import { getBinary, getSync, putBinary } from '../lib/sync'
import type { GraveFile } from '../lib/types'

const isImg = (f: GraveFile) => /^image\//.test(f.type) || /^(jpe?g|png|webp|gif|heic)$/.test(fileExt(f.name))
const icon = (f: GraveFile) => (isImg(f) ? '🖼️' : fileExt(f.name) === 'pdf' ? '📕' : /doc/.test(fileExt(f.name)) ? '📘' : /xls/.test(fileExt(f.name)) ? '📗' : '📎')

async function upload(file: File): Promise<GraveFile> {
  const cfg = getSync()
  if (!cfg) throw new Error('ต้องเชื่อมต่อออนไลน์ก่อนจึงแนบไฟล์ได้ (ไฟล์เก็บในที่เก็บข้อมูล)')
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
  if (/^image\//.test(file.type)) {
    const { data, ext } = await compressImage(file, 1600, 0.8)
    const path = `attachments/grave/grave-${id}.${ext}`
    await putBinary(cfg, path, data, 'หลักฐานค่าสุสาน'); await cacheImage(path, data)
    return { path, name: file.name, type: `image/${ext === 'jpg' ? 'jpeg' : ext}`, size: data.byteLength }
  }
  if (file.size > MAX_DOC_BYTES) throw new Error(`ไฟล์ใหญ่เกินไป (${fmtSize(file.size)}) — ไม่เกิน ${fmtSize(MAX_DOC_BYTES)}`)
  const data = await file.arrayBuffer()
  const path = `attachments/grave/grave-${id}.${fileExt(file.name)}`
  await putBinary(cfg, path, data, 'หลักฐานค่าสุสาน'); await cacheImage(path, data, file.type || 'application/octet-stream')
  return { path, name: file.name, type: file.type, size: file.size }
}

async function openOther(f: GraveFile): Promise<string> {
  const cfg = getSync()
  const b = cfg ? await getBinary(cfg, f.path) : await cachedImage(f.path)
  if (!b) return 'เปิดไฟล์ไม่ได้ — ต้องออนไลน์ก่อน'
  const file = new File([b], f.name, { type: f.type || b.type || 'application/octet-stream' })
  const u = URL.createObjectURL(file)
  if (!window.open(u, '_blank')) { const a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove() }
  setTimeout(() => URL.revokeObjectURL(u), 60_000)
  return ''
}

/**
 * ไฟล์แนบหลักฐาน (สัญญาผ่อน สัญญาโอน ใบเสร็จ ฯลฯ): แนบได้ไม่จำกัดจำนวน · รูปย่อให้เล็กลงอัตโนมัติ · PDF/เอกสารเก็บตามเดิม (ไม่เกิน 15 MB ต่อไฟล์)
 * “เอาออก” = เลิกผูกกับรายการนี้ (ไฟล์เดิมยังอยู่ในที่เก็บข้อมูล)
 */
export default function GraveFiles({ files, onChange, canEdit, label = 'ไฟล์แนบหลักฐาน' }: { files: GraveFile[]; onChange: (f: GraveFile[]) => void; canEdit: boolean; label?: string }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [view, setView] = useState<GraveFile | null>(null)
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true); setMsg('')
    const done: GraveFile[] = []
    try { for (const f of Array.from(list)) done.push(await upload(f)) } catch (e) { setMsg(e instanceof Error ? e.message : 'แนบไฟล์ไม่สำเร็จ') }
    if (done.length) onChange([...files, ...done])
    setBusy(false)
  }
  return (
    <div className="field">
      <label>📎 {label} ({files.length} ไฟล์)</label>
      {files.length === 0 && <p className="muted small" style={{ margin: 0 }}>ยังไม่มีไฟล์แนบ</p>}
      {files.map((f) => (
        <div key={f.path} style={{ border: '1px solid #d6dbe8', borderRadius: 8, padding: 6, marginBottom: 4 }}>
          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
            <span aria-hidden="true">{icon(f)}</span>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{f.name}{f.size ? <small className="muted"> · {fmtSize(f.size)}</small> : null}</span>
            {isImg(f) ? <button type="button" className="mini" onClick={() => setView(f)}>🔍 เปิดเต็มจอ</button> : <button type="button" className="mini" onClick={() => { void openOther(f).then(setMsg) }}>เปิด/ดาวน์โหลด</button>}
            {canEdit && <button type="button" className="mini" aria-label={`เอา ${f.name} ออก`} onClick={() => { if (confirm(`เอา “${f.name}” ออกจากรายการนี้?`)) onChange(files.filter((x) => x.path !== f.path)) }}>✕</button>}
          </div>
          {isImg(f) && <StoredImage path={f.path} alt={f.name} />}
          {canEdit
            ? <input className="input" style={{ marginTop: 4 }} aria-label={`หมายเหตุของไฟล์ ${f.name}`} placeholder="📝 หมายเหตุของไฟล์นี้ (เช่น สัญญาผ่อนฉบับลงนาม · ใบเสร็จเล่ม 1 เลขที่ 13)" defaultValue={f.note ?? ''} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (f.note ?? '')) onChange(files.map((x) => (x.path === f.path ? { ...x, note: v || undefined } : x))) }} />
            : f.note ? <div className="small" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>📝 {f.note}</div> : null}
        </div>))}
      {canEdit && <input className="input" type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" disabled={busy} onChange={(e) => { void add(e.target.files); e.target.value = '' }} aria-label="แนบไฟล์" />}
      {busy && <span className="small muted">กำลังอัปโหลด…</span>}
      {msg && <p className="error small" role="alert" style={{ margin: 0 }}>{msg}</p>}
      {view && <ImageViewer path={view.path} name={view.name} title={view.name} onClose={() => setView(null)} />}
    </div>
  )
}
