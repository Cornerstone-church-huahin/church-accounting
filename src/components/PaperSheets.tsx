import { UNKNOWN_INCOME_LABEL } from '../lib/types'
import { expFiles } from '../lib/expFiles'
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { addDays, be, fmtBaht, fmtDate, monthName, monthShort } from '../lib/money'
import type { LoanLine } from '../lib/loans'
import { downloadSheetPdf, sharePdf } from '../lib/pdf'
import { isCompensation } from '../lib/maskPay'
import type { ExpenseEntry, IncomeEntry, IncomeType } from '../lib/types'
import type { LRow } from '../lib/weekLedger'
import type { FundLine, FundSheets } from '../lib/fundSheet'
import ScaledPage from './ScaledPage'
import PdfTools from './PdfTools'
import { IconBlank, IconDownload, IconPrint, IconScan, IconShare } from './ToolIcons'
import { incomeTypeName } from '../lib/typeName'
import { mergeFuelRows } from '../lib/fuelCharges'
import { isPassIncome, isPassExpense } from '../lib/passThrough'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const chunk = <T,>(xs: T[], n: number): T[][] => { const out: T[][] = []; for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n)); return out.length ? out : [[]] }

/** "ประจำวันอาทิตย์ที่ 3 ของเดือนตุลาคม · ระหว่างวันที่ 12–18 ตุลาคม พ.ศ. 2569" — นับว่าเป็นวันอาทิตย์ที่เท่าไรของเดือนและช่วงวันที่จริง (จันทร์–อาทิตย์) */
/** หัวใบรายเดือน (หน้ากองทุน) */
export const monthHeading = (month: string): string => `ประจำเดือน${monthName(Number(month.slice(5, 7)))} พ.ศ. ${be(Number(month.slice(0, 4)))}`

export function weekHeading(sunday: string): string {
  const [y, mo, d] = sunday.split('-').map(Number)
  const mon = addDays(sunday, -6)
  const [, mm, md] = mon.split('-').map(Number)
  const range = mm === mo ? `${md}–${d} ${monthName(mo)}` : `${md} ${monthShort(mm)} – ${d} ${monthName(mo)}`
  return `ประจำวันอาทิตย์ที่ ${Math.ceil(d / 7)} ของเดือน${monthName(mo)} · ระหว่างวันที่ ${range} พ.ศ. ${be(y)}`
}

/** หัวใบเปล่า: เว้นวันที่/เดือน/สัปดาห์ไว้ให้เขียนมือ */
export const BLANK_HEADING = 'ประจำวันอาทิตย์ที่ ........... ของเดือน .............................. · ระหว่างวันที่ ......... – ......... .............................. พ.ศ. ..............'

/** โลโก้คริสตจักร: กางเขนขาวบนสี่เหลี่ยมข้าวหลามตัดสีกรมท่า (ตามใบเบิก-จ่ายเงินสด) */
export function ChurchMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="9" y="9" width="22" height="22" rx="4" transform="rotate(45 20 20)" fill="#1a2b4c" />
      <path d="M20 11.5v17M13.2 17.5h13.6" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  )
}
export function PaperHead({ church, title, sub, compact }: { church: string; title: string; sub: string; compact?: boolean; }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: compact ? 2 : 6 }}>
      <ChurchMark size={compact ? 22 : 30} />
      <div style={{ fontSize: compact ? 20 : 28, fontWeight: 700, color: '#1a2b4c', lineHeight: 1.1 }}>{church}</div>
      <div style={{ fontSize: compact ? 15 : 20, fontWeight: 700, textDecoration: 'underline', color: '#111', margin: '1px 0' }}>{title}</div>
      <div style={{ fontSize: compact ? 11 : 13, textAlign: 'center' }}>{sub}</div>
    </div>
  )
}

/** ปุ่มดาวน์โหลดใต้ใบ: ไฟล์เปล่า (ไว้จดมือ) + ไฟล์ข้อมูล (พิมพ์ เซ็นกำกับ เก็บเข้าแฟ้ม) — A4 ขนาดจริงทั้งคู่ */
/** แชร์ PDF ของใบนี้ (เมนูแชร์ของเครื่อง · แชร์ไฟล์ไม่ได้ → ดาวน์โหลดให้แทน) + พิมพ์ */
function ShareBtns({ share }: { share: { els: () => HTMLDivElement[]; file: string; mode: 'full' | 'landscape'; title: string } }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      const r = await sharePdf(share.els(), share.file, share.mode, share.title)
      if (r === 'unsupported') { await downloadSheetPdf(share.els(), share.file, share.mode); alert('เครื่องนี้ยังแชร์ไฟล์โดยตรงไม่ได้ — ดาวน์โหลดไฟล์ PDF ให้แล้ว ส่งต่อจากไฟล์ที่ดาวน์โหลดได้เลย') }
    } finally { setBusy(false) }
  }
  return (
    <>
      <button type="button" className="rec-tool" disabled={busy} onClick={() => void run()} aria-label={`แชร์${share.title}`} title="แชร์ไฟล์ PDF"><IconShare /><span>{busy ? 'กำลังสร้าง…' : 'แชร์'}</span></button>
      <button type="button" className="rec-tool" onClick={() => window.print()} aria-label={`พิมพ์${share.title}`} title="พิมพ์"><IconPrint /><span>พิมพ์</span></button>
    </>
  )
}

/** ปุ่มสแกนใบที่เขียนมือไว้ (ใช้ท้ายแถบไอคอน) */
function ScanBtn({ kind, onScan }: { kind: 'offering' | 'voucher'; onScan: (files: File[]) => void }) {
  return (
    <label className="rec-tool rec-tool--scan" title="สแกนใบที่เขียนไว้ (กรอกลงใบให้อัตโนมัติ)">
      <IconScan /><span>สแกนใบ</span>
      <input type="file" accept="image/*" multiple aria-label={kind === 'offering' ? 'สแกนใบบันทึกการถวาย' : 'สแกนใบเบิก-จ่ายเงินสด'} style={{ display: 'none' }} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) onScan(fs) }} />
    </label>
  )
}

function DownloadRow({ onData, kind, church, sunday, onScan, share }: { /** หน้า “บันทึก”: เพิ่มปุ่มแชร์ + พิมพ์ของใบนี้ */ share?: { els: () => HTMLDivElement[]; file: string; mode: 'full' | 'landscape'; title: string }; onData: () => void; kind: 'offering' | 'voucher'; church: string; sunday?: string; /** ใส่มา = มีปุ่มสแกนใบที่เขียนมือไว้ (เลือก/ถ่ายหลายรูปได้) แล้วกรอกลงใบให้อัตโนมัติ */ onScan?: (files: File[]) => void }) {
  const blank = () => void import('../lib/blankSheet').then((m) => m.downloadBlankSheet(kind, church, sunday))
  if (share) {
    // หน้า “บันทึก”: แถบเครื่องมือเล็กแบบไอคอนเส้นบาง (ไฟล์เปล่า · ข้อมูล · แชร์ · พิมพ์)
    return (
      <div className="no-print rec-tools" role="toolbar" aria-label={`เครื่องมือ${share.title}`}>
        <button type="button" className="rec-tool" onClick={blank} aria-label="ดาวน์โหลด PDF ไฟล์เปล่า" title="ดาวน์โหลดไฟล์เปล่า (PDF)"><IconBlank /><span>ไฟล์เปล่า</span></button>
        <button type="button" className="rec-tool" onClick={onData} aria-label="ดาวน์โหลด PDF ข้อมูล" title="ดาวน์โหลดข้อมูลสัปดาห์นี้ (PDF)"><IconDownload /><span>ดาวน์โหลด</span></button>
        <ShareBtns share={share} />
        {onScan && (
          <label className="rec-tool rec-tool--scan" title="สแกนใบที่เขียนไว้ (กรอกลงใบให้อัตโนมัติ)">
            <IconScan /><span>สแกนใบ</span>
            <input type="file" accept="image/*" multiple aria-label={kind === 'offering' ? 'สแกนใบบันทึกการถวาย' : 'สแกนใบเบิก-จ่ายเงินสด'} style={{ display: 'none' }} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) onScan(fs) }} />
          </label>
        )}
      </div>
    )
  }
  return (
    <div className="row no-print dlrow" style={{ margin: '0.4rem 0', flexWrap: 'wrap' }}>
      <button type="button" className="btn btn--ghost grow" onClick={() => void import('../lib/blankSheet').then((m) => m.downloadBlankSheet(kind, church, sunday))}>⬇️ ดาวน์โหลด PDF ไฟล์เปล่า</button>
      <button type="button" className="btn btn--gold grow" onClick={onData}>⬇️ ดาวน์โหลด PDF ข้อมูล</button>
      {share && <ShareBtns share={share} />}
      {onScan && (
        <label className="btn btn--blue grow" style={{ flexBasis: '100%', textAlign: 'center', cursor: 'pointer' }}>
          📷 สแกนใบที่เขียนไว้ (กรอกลงใบให้อัตโนมัติ)
          <input type="file" accept="image/*" multiple aria-label={kind === 'offering' ? 'สแกนใบบันทึกการถวาย' : 'สแกนใบเบิก-จ่ายเงินสด'} style={{ display: 'none' }} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) onScan(fs) }} />
        </label>
      )}
    </div>
  )
}

/** ช่องไฟล์แนบในใบ: 📎 + จำนวน · แตะเพื่อเปิดดู (ถ้าเปิดดูได้) — ไม่มีไฟล์ = ว่าง */
function AttachCell({ n, onClick }: { n: number; onClick?: () => void }) {
  if (n <= 0) return <td data-c="x" />
  return (
    <td data-c="x" style={{ textAlign: 'center', whiteSpace: 'nowrap', fontSize: 11 }}>
      {onClick
        ? <span role="button" tabIndex={0} className="attach" aria-label={`ดูไฟล์แนบ ${n} ไฟล์`} onClick={(e) => { e.stopPropagation(); onClick() }} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onClick() } }}>📎 {n}</span>
        : <span>📎 {n}</span>}
    </td>
  )
}

/** ข้อความจางกลางแผ่น (เฉพาะบนจอ ไม่ติดไปกับ PDF/พิมพ์/แชร์): บอกวิธีใช้ใบทันที */
function SheetHint() {
  const ref = useRef<HTMLDivElement>(null)
  // วางกึ่งกลางตารางของใบนี้ (ทั้งแนวตั้งและแนวนอน) ไม่ว่าตารางจะสูงเท่าไร
  useLayoutEffect(() => {
    const el = ref.current, page = el?.closest<HTMLElement>('.a4page'), tbl = page?.querySelector<HTMLElement>('table.sheetpaper')
    if (!el || !tbl) return
    el.style.top = `${tbl.offsetTop + tbl.offsetHeight / 2 - el.offsetHeight / 2}px`
  })
  return <div ref={ref} className="sheet-hint no-print" aria-hidden="true"><b>แตะแถวว่างเพื่อบันทึกข้อมูล</b><span>แตะแถวที่มีรายการเพื่อแก้ไข</span></div>
}

/** ใบบันทึกการถวาย เต็มแผ่น A4 แนวนอน (297 × 210 มม. ขนาดจริง) 20 แถวล็อกไว้ — รายการที่บันทึกเติมทีละแถว เกิน 20 แถวขึ้นแผ่นถัดไป */
/** บรรทัดอ้างอิงเงินยืม ใต้ใบบันทึกการถวาย — ไม่บวกเข้า "รวมทั้งสิ้น" ของรายรับ */
function LoanRef({ lines, donated }: { lines: LoanLine[]; donated: number }) {
  if (!lines.length) return null
  const inn = lines.filter((l) => l.dir === 'in').reduce((s, l) => s + l.amount, 0)
  const outt = lines.filter((l) => l.dir === 'out').reduce((s, l) => s + l.amount, 0)
  return (
    <div style={{ fontSize: 11.5, border: '1px dashed #888', borderRadius: 4, padding: '3px 8px', margin: '4px 0' }}>
      <div style={{ fontWeight: 800 }}>เงินยืม (ไม่ใช่รายรับ · ไม่รวมในยอดถวายข้างบน)</div>
      {lines.map((l) => <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{fmtDate(l.date)} · {l.text}</span><span>{l.dir === 'out' ? '−' : '+'}{fmtBaht(l.amount)} บาท</span></div>)}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, borderTop: '1px solid #bbb', marginTop: 2 }}><span>ถวาย (หมุนเวียน) {fmtBaht(donated)}{inn ? ` + เงินยืม ${fmtBaht(inn)}` : ''}{outt ? ` − ใช้คืน ${fmtBaht(outt)}` : ''}</span><span>= รวมเงินที่ใช้บริหารสัปดาห์ {fmtBaht(donated + inn - outt)} บาท</span></div>
    </div>
  )
}
export function IncomeSheetPaper({ headingText, church, entries, types, sunday, onRowClick, onFileClick, scope, onScan, blank, noDownload, withShare, fourTools, loanLines }: { /** เงินยืม/ใช้คืนของเงินหมุนเวียนในสัปดาห์นี้ (บรรทัดอ้างอิง ไม่นับเป็นรายรับ) */ loanLines?: LoanLine[]; /** แถบไอคอนเล็ก 4 ปุ่ม (ดาวน์โหลด PDF · แชร์ PDF · แชร์เป็นรูป · พิมพ์) ใต้ใบ — สร้างจากข้อมูลจริงของใบที่แสดงอยู่ */ fourTools?: boolean; /** เพิ่มปุ่มแชร์/พิมพ์ในแถวดาวน์โหลด */ withShare?: boolean; /** แตะ 📎 ในช่องไฟล์แนบ = เปิดดูรูปที่แนบ */ onFileClick?: (x: IncomeEntry) => void; /** ดูอย่างเดียว: ไม่มีปุ่มดาวน์โหลด */ noDownload?: boolean; /** ใบเปล่าสำหรับดาวน์โหลด: หัวใบเว้นวันที่ไว้เขียนมือ */ blank?: boolean; church: string; onScan?: (files: File[]) => void; /** หน้ากองทุน: ชื่อกองทุน — ขึ้นหัวใบ */ scope?: string; entries: IncomeEntry[]; types: IncomeType[]; sunday?: string; /** หัวใบแทนหัวรายสัปดาห์ (ใบรายเดือน) */ headingText?: string; /** แตะแถวเพื่อแก้ไข (แถวว่าง = เพิ่มใหม่) */ onRowClick?: (x: IncomeEntry | null) => void }) {
  const ROWS = 20
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const all = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.updated - b.updated)
  const isFund = (x: IncomeEntry) => !!types.find((t) => t.id === x.typeId)?.fund
  const split = !scope && (!!blank || types.some((t) => t.fund))
  const pages = chunk(all, ROWS).map((rows, gi, arr) => ({ rows, gi, gn: arr.length }))
  const name = (id: string) => id === '' ? UNKNOWN_INCOME_LABEL : incomeTypeName(types, id)
  /** ชื่อแถวในใบ: ประเภทถวาย + รหัสสมาชิก (เฉพาะเลขรหัส — ไม่ใส่ชื่อบุคคลที่อาจพิมพ์ไว้ในช่องผู้ถวาย) */
  const label = (x: IncomeEntry) => name(x.typeId) + (x.memberNo && /^\d{2,6}$/.test(x.memberNo.trim()) ? ` ${x.memberNo.trim()}` : '')
  /** ที่มาของเงินตามที่ติ๊กตอนบันทึก: ตู้ถวาย / เงินสด (ส่งมอบตรง) / โอน — ต่อท้ายชื่อรายการให้ตรวจสอบได้ */
  const chan = (x: IncomeEntry, t: string) => { const c = x.method === 'transfer' ? 'โอน' : x.hand ? 'เงินสด' : 'ตู้ถวาย'; return t.includes(`(${c})`) || t.trim() === c ? t : `${t} (${c})` }
  const isPass = (x: IncomeEntry) => isPassIncome(types, x) // เงินผ่านบัญชี: แสดงไว้ให้แก้ไขได้ แต่ไม่นับในยอดรวม
  const sum = (xs: IncomeEntry[], k: 'cash' | 'transfer') => xs.filter((x) => x.method === k && !isPass(x)).reduce((s, x) => s + x.amount, 0)
  const cnt = (xs: IncomeEntry[], k: 'cash' | 'transfer') => xs.filter((x) => x.method === k && !isPass(x)).reduce((s, x) => s + (x.count ?? 1), 0)
  const heading = blank ? BLANK_HEADING : (scope ? `${scope} · ` : '') + (headingText ?? (sunday ? weekHeading(sunday) : 'รวมทุกสัปดาห์'))
  if (split) {
    const CR = 24, FR = 7
    const circ = all.filter((x) => !isFund(x)), fund = all.filter(isFund)
    const np = Math.max(1, Math.ceil((circ.length + (blank ? 0 : (loanLines?.length ?? 0))) / CR), Math.ceil(fund.length / FR))
    const tbl = (xs: IncomeEntry[], k: number, per: number, title: string, color: string, tint: string, ref?: LoanLine[]) => {
      /** เงินยืมแทรกตามลำดับวันที่ รวมกับรายการถวาย (วันเก่าอยู่บน) แต่ไม่นับเข้ายอดถวาย */
      const lns = ref && !blank ? ref : []
      const merged: { x?: IncomeEntry; ln?: LoanLine }[] = []
      { let a = 0, b = 0
        while (a < xs.length || b < lns.length) {
          if (b < lns.length && (a >= xs.length || lns[b].date <= xs[a].date)) merged.push({ ln: lns[b++] }); else merged.push({ x: xs[a++] })
        } }
      const slice = merged.slice(k * per, (k + 1) * per)
      const rows = slice.flatMap((r) => (r.x ? [r.x] : []))
      const donated = xs.filter((x) => !isPass(x)).reduce((a, x) => a + x.amount, 0)
      const net = lns.reduce((a, l) => a + (l.dir === 'in' ? l.amount : -l.amount), 0)
      return (
        <>
          <div style={{ fontWeight: 800, fontSize: 13.5, background: tint, borderLeft: `6px solid ${color}`, padding: '2px 8px', margin: '4px 0 2px' }}>{title}</div>
          <table className="sheetpaper sheetpaper--full sheetpaper--inc tkind-in" aria-label={`ใบบันทึกการถวาย ${title} (A4)`}>
            <colgroup><col style={{ width: '10%' }} /><col style={{ width: '4%' }} /><col style={{ width: '40%' }} /><col style={{ width: '5%' }} /><col style={{ width: '10%' }} /><col style={{ width: '5%' }} /><col style={{ width: '10%' }} /><col style={{ width: '10%' }} /><col style={{ width: '6%' }} /></colgroup>
            <thead><tr><th>วันที่</th><th>No.</th><th>รายการ</th><th>ซอง</th><th>เงินสด</th><th>โอน</th><th>เงินโอน</th><th>รวม</th><th style={{ fontSize: 10 }}>ไฟล์แนบ</th></tr></thead>
            <tbody>
              {Array.from({ length: per }, (_, i) => {
                const x = slice[i]?.x
                const ln = slice[i]?.ln
                if (ln) return (
                  <tr key={i} style={{ background: '#fff8e1', fontStyle: 'italic' }}>
                    <td style={{ fontSize: 11 }}>{fmtDate(ln.date)}</td><td>{k * per + i + 1}.</td><td>{ln.text} <span style={{ fontSize: 10 }}>(เงินยืม ไม่ใช่เงินถวาย)</span></td><td /><td /><td /><td /><td className="num"><b>{ln.dir === 'out' ? '−' : ''}{m(ln.amount)}</b></td><td />
                  </tr>
                )
                return (
                  <tr key={i} className={onRowClick ? 'sheetrow' : undefined} onClick={onRowClick ? (e) => { e.stopPropagation(); onRowClick(x ?? null) } : undefined}>
                    <td style={{ fontSize: 11 }}>{x ? fmtDate(x.date) : ''}</td>
                    <td>{k * per + i + 1}.</td>
                    <td style={x && isPass(x) ? { fontStyle: 'italic', color: '#666' } : undefined}>{x ? chan(x, scope ? name(x.typeId) : (x.source === 'slip' ? label(x) : x.note || label(x))) : ''}{x && isPass(x) ? ' (ไม่นับในยอด)' : ''}</td>
                    <td className="num">{x && x.method === 'cash' ? x.count ?? 1 : ''}</td>
                    <td className="num">{x && x.method === 'cash' ? m(x.amount) : ''}</td>
                    <td className="num">{x && x.method === 'transfer' ? x.count ?? 1 : ''}</td>
                    <td className="num">{x && x.method === 'transfer' ? m(x.amount) : ''}</td>
                    <td className="num"><b>{x ? m(x.amount) : ''}</b></td>
                    <AttachCell n={x ? (x.photos?.length ?? 0) + (x.slip ? 1 : 0) : 0} onClick={x && onFileClick ? () => onFileClick(x) : undefined} />
                  </tr>
                )
              })}
            </tbody>
            <tfoot><tr><td colSpan={3}>รวมทั้งสิ้น ({title.replace('รายรับเงิน', '')}){np > 1 ? ' แผ่นนี้' : ''}</td>{blank ? <><td /><td /><td /><td /><td /></> : <><td className="num">{cnt(rows, 'cash')}</td><td className="num">{m(sum(rows, 'cash'))}</td><td className="num">{cnt(rows, 'transfer')}</td><td className="num">{m(sum(rows, 'transfer'))}</td><td className="num">{m(sum(rows, 'cash') + sum(rows, 'transfer'))}</td></>}<td /></tr>{lns.length > 0 && k === np - 1 && <tr style={{ background: '#fff3c4' }}><td colSpan={3}>รวมถวาย + เงินยืม (เงินที่ใช้บริหารสัปดาห์นี้)</td><td colSpan={4} /><td className="num"><b>{m(donated + net)}</b></td><td /></tr>}</tfoot>
          </table>
        </>
      )
    }
    const tot = (xs: IncomeEntry[]) => sum(xs, 'cash') + sum(xs, 'transfer')
    return (
      <div>
        {Array.from({ length: np }, (_, k) => (
          <ScaledPage key={k} className="a4page a4page--inc" ref={(el) => { refs.current[k] = el }}>
            <>
              <PaperHead church={church} title="ใบบันทึกการถวาย" sub={`${heading}${np > 1 ? ` · แผ่นที่ ${k + 1}/${np}` : ''}`} compact />
              <div style={{ flex: 3, minHeight: 0 }}>{tbl(circ, k, CR, 'รายรับเงินหมุนเวียน', '#1a2b4c', '#eef1f7', loanLines)}</div>
              <div style={{ flex: 1, minHeight: 0 }}>{tbl(fund, k, FR, 'รายรับเงินกองทุน', '#b8860b', '#fbf3d9')}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginTop: 6 }}>
                <div>{blank ? <>รวมจากตู้ถวาย .......................... บาท · รวมจากการโอน .......................... บาท<br /><b>ยอดรวมทั้งตู้ถวาย (หมุนเวียน + กองทุน) .......................... บาท</b></> : <>รวมจากตู้ถวาย {m(sum(all, 'cash'))} บาท · รวมจากการโอน {m(sum(all, 'transfer'))} บาท<br /><b>ยอดรวมทั้งตู้ถวาย (หมุนเวียน + กองทุน) {m(tot(all))} บาท</b> <span className="small">(หมุนเวียน {m(tot(circ))} · กองทุน {m(tot(fund))})</span></>}</div>
                <div>ลงชื่อผู้ตรวจนับ 1 ..........................................<br />ลงชื่อผู้ตรวจนับ 2 ..........................................</div>
              </div>
            </>
            {onRowClick && !blank && k === 0 && circ.length <= CR / 2 && <SheetHint />}
          </ScaledPage>
        ))}
        {!noDownload && (fourTools ? <PdfTools extra={onScan ? <ScanBtn kind="offering" onScan={onScan} /> : undefined} els={() => refs.current.filter((e): e is HTMLDivElement => !!e)} file="offering-sheet.pdf" mode="full" title={`ใบบันทึกการถวาย${sunday ? ` ${sunday}` : ''}`} label="ใบบันทึกการถวาย" /> : <DownloadRow kind="offering" church={church} sunday={sunday} onScan={onScan} share={withShare ? { els: () => refs.current.filter((e): e is HTMLDivElement => !!e), file: 'offering-sheet.pdf', mode: 'full', title: 'ใบบันทึกการถวาย' } : undefined} onData={() => void downloadSheetPdf(refs.current.filter((e): e is HTMLDivElement => !!e), 'offering-sheet.pdf', 'full')} />)}
      </div>
    )
  }
  return (
    <div>
      {pages.map(({ rows, gi, gn }, pi) => (
        <ScaledPage key={pi} landscape className="a4page a4page--sheet a4page--inc" ref={(el) => { refs.current[pi] = el }}>
          <>
            <PaperHead church={church} title="ใบบันทึกการถวาย" sub={`${heading}${gn > 1 ? ` · แผ่นที่ ${gi + 1}/${gn}` : ''}`} compact />
            <table className="sheetpaper sheetpaper--land tkind-in" aria-label="ใบบันทึกการถวาย (A4 แนวนอน)">
              <colgroup><col style={{ width: '9%' }} /><col style={{ width: '4%' }} /><col style={{ width: '32%' }} /><col style={{ width: '7%' }} /><col style={{ width: '10%' }} /><col style={{ width: '7%' }} /><col style={{ width: '10%' }} /><col style={{ width: '13%' }} /><col style={{ width: '8%' }} /></colgroup>
              <thead><tr><th>วันที่</th><th>No.</th><th>รายการ</th><th>จำนวนซอง</th><th>จำนวนเงิน</th><th>จำนวนโอน</th><th>จำนวนเงิน</th><th>รวม</th><th>ไฟล์แนบ</th></tr></thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, i) => {
                  const x = rows[i]
                  return (
                    <tr key={i} className={onRowClick ? 'sheetrow' : undefined} onClick={onRowClick ? (e) => { e.stopPropagation(); onRowClick(x ?? null) } : undefined}>
                      <td>{x ? fmtDate(x.date) : ''}</td>
                      <td>{gi * ROWS + i + 1}.</td>
                      <td style={x && isPass(x) ? { fontStyle: 'italic', color: '#666' } : undefined}>{x ? chan(x, scope ? name(x.typeId) + (x.note ? ` · ${x.note}` : '') : (x.source === 'slip' ? label(x) : x.note || label(x))) : ''}{x && isPass(x) ? ' (ไม่นับในยอด)' : ''}</td>
                      <td className="num">{x && x.method === 'cash' ? x.count ?? 1 : ''}</td>
                      <td className="num">{x && x.method === 'cash' ? m(x.amount) : ''}</td>
                      <td className="num">{x && x.method === 'transfer' ? x.count ?? 1 : ''}</td>
                      <td className="num">{x && x.method === 'transfer' ? m(x.amount) : ''}</td>
                      <td className="num"><b>{x ? m(x.amount) : ''}</b></td>
                      <AttachCell n={x ? (x.photos?.length ?? 0) + (x.slip ? 1 : 0) : 0} onClick={x && onFileClick ? () => onFileClick(x) : undefined} />
                    </tr>
                  )
                })}
              </tbody>
              <tfoot><tr><td colSpan={3}>รวมทั้งสิ้น{gn > 1 ? ' (แผ่นนี้)' : ''}</td>{blank ? <><td /><td /><td /><td /><td /></> : <><td className="num">{cnt(rows, 'cash')}</td><td className="num">{m(sum(rows, 'cash'))}</td><td className="num">{cnt(rows, 'transfer')}</td><td className="num">{m(sum(rows, 'transfer'))}</td><td className="num">{m(sum(rows, 'cash') + sum(rows, 'transfer'))}</td></>}<td /></tr></tfoot>
            </table>
            {pi === 0 && !blank && <LoanRef lines={loanLines ?? []} donated={all.filter((x) => !isFund(x) && !isPass(x)).reduce((a, x) => a + x.amount, 0)} />}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 'auto' }}>
              <div>{blank ? <>รวมจากตู้ถวาย .................................. บาท<br />รวมจากการโอน .................................. บาท</> : <>รวมจากตู้ถวาย {m(sum(rows, 'cash'))} บาท<br />รวมจากการโอน {m(sum(rows, 'transfer'))} บาท{gn > 1 && gi === gn - 1 ? <><br />ยอดรวมทุกแผ่น {m(sum(all, 'cash') + sum(all, 'transfer'))} บาท</> : null}</>}</div>
              <div>ลงชื่อผู้ตรวจนับ 1 ................................................<br />ลงชื่อผู้ตรวจนับ 2 ................................................</div>
            </div>
          </>
          {onRowClick && !blank && pi === 0 && rows.length <= ROWS / 2 && <SheetHint />}
        </ScaledPage>
      ))}
      {!noDownload && (fourTools ? <PdfTools extra={onScan ? <ScanBtn kind="offering" onScan={onScan} /> : undefined} els={() => refs.current.filter((e): e is HTMLDivElement => !!e)} file="offering-sheet.pdf" mode="landscape" title={`ใบบันทึกการถวาย${sunday ? ` ${sunday}` : ''}`} label="ใบบันทึกการถวาย" /> : <DownloadRow kind="offering" church={church} sunday={sunday} onScan={onScan} share={withShare ? { els: () => refs.current.filter((e): e is HTMLDivElement => !!e), file: 'offering-sheet.pdf', mode: 'landscape', title: 'ใบบันทึกการถวาย' } : undefined} onData={() => void downloadSheetPdf(refs.current.filter((e): e is HTMLDivElement => !!e), 'offering-sheet.pdf', 'landscape')} />)}
    </div>
  )
}

/** ใบเบิก - จ่ายเงินสด เต็มแผ่น A4 ขนาดจริง 25 แถวล็อกไว้ — รายการที่บันทึกเติมทีละแถว เกิน 25 แถวขึ้นแผ่นถัดไป */
/** ขนาดช่อง "หมายเหตุ · ต้องเบิก": รายการมากขึ้นใช้ 5 คอลัมน์ · ยาวเกิน 8 แถวแยกไปอีกหน้า เพื่อให้เห็นครบและรวมต้องเบิกไม่ถูกตัด */
const withdrawLayout = (summary?: WeekSummary) => {
  const nF = summary?.funds.length ?? 0, nC = summary?.pending.length ?? 0
  const n = nF + nC
  const cols = n > 16 ? 5 : 4
  const rC = Math.max(nF ? 1 : 3, Math.ceil(nC / cols)), rF = nF ? Math.ceil(nF / cols) : 0
  const rows = rC + rF + 1 + (nF ? 1 : 0) // + แถบป้ายโซน
  return { n, cols, rows, rC, rF, own: rows <= 11 }
}
export function VoucherPaper({ headingText, hideFundSheet, church, entries, fundRows, sunday, onRowClick, onFileClick, summary, scope, onScan, blank, noDownload, noBalance, withShare, fourTools }: { /** ไม่แสดงแผ่นสีม่วง “เตรียมนำฝาก” (ผู้ดูอย่างเดียวของห้องงานทั่วไป) */ hideFundSheet?: boolean; /** แถบไอคอนเล็ก 4 ปุ่ม (ดาวน์โหลด PDF · แชร์ PDF · แชร์เป็นรูป · พิมพ์) ใต้ใบ — สร้างจากข้อมูลจริงของใบที่แสดงอยู่ */ fourTools?: boolean; /** เพิ่มปุ่มแชร์/พิมพ์ในแถวดาวน์โหลด */ withShare?: boolean; /** เงินกองทุนที่เบิกพร้อมเงินหมุนเวียน เตรียมนำฝาก — ตารางแยกอีกแผ่น ไม่รวมในรายจ่ายหมุนเวียน */ fundRows?: ExpenseEntry[]; /** ซ่อนกรอบยอดเงินหมุนเวียนคงเหลือ (ผู้ที่ไม่มีสิทธิ์ดูยอดเงิน) */ noBalance?: boolean; /** ดูอย่างเดียว: ไม่มีปุ่มดาวน์โหลด */ noDownload?: boolean; /** ใบเปล่าสำหรับดาวน์โหลด: หัวใบเว้นวันที่ไว้เขียนมือ */ blank?: boolean; church: string; onScan?: (files: File[]) => void; entries: ExpenseEntry[]; sunday?: string; /** หัวใบแทนหัวรายสัปดาห์ (ใบรายเดือน) */ headingText?: string; /** สรุปประจำสัปดาห์ 3 กรอบใต้ตาราง (เงินหมุนเวียนเท่านั้น ไม่รวมกองทุน) — ไม่ใส่ = ใบเปล่า ช่องว่างไว้เขียนมือ */ summary?: WeekSummary; /** แตะแถวเพื่อแก้ไข (แถวว่าง = เพิ่มใหม่) */ onRowClick?: (x: ExpenseEntry | null) => void; /** แตะ 📎 ในช่องหมายเหตุ = เปิดดูรูปบิล/สลิปเต็มจอ */ onFileClick?: (x: ExpenseEntry) => void; /** หน้ากองทุน: ชื่อกองทุน — ขึ้นหัวใบ */ scope?: string }) {
  // แถวในตารางลดลงตามความสูงของช่องต้องเบิก (ใบเดียวต้องพอดี A4 เห็นครบถึงยอดรวมต้องเบิก)
  const wl0 = withdrawLayout(summary)
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const fundRef = useRef<HTMLDivElement | null>(null)
  const fundEls = () => (fundRef.current ? [fundRef.current] : [])
  // วัดจริงหลังจัดหน้า: ถ้าล้นแผ่น ลดแถวว่างทีละแถว (ต่ำสุด 12) แล้วถ้ายังล้นย้ายช่องต้องเบิกไปอีกหน้า — เห็นครบถึงยอดรวมต้องเบิกเสมอ
  const [trim, setTrim] = useState(0)
  const [split, setSplit] = useState(false)
  const sig = `${entries.length}:${summary?.pending.length ?? -1}:${summary?.funds.length ?? -1}:${summary?.pending.map((x) => x.desc.length + x.person.length).join(',') ?? ''}`
  useEffect(() => { setTrim(0); setSplit(false) }, [sig])
  const wl = { ...wl0, own: wl0.own && !split }
  const ROWS = wl.own ? Math.max(12, 25 - Math.ceil(Math.max(0, wl0.rows - 4) * 1.8) - trim) : 25
  useLayoutEffect(() => {
    if (blank) return
    // เนื้อหาต้องจบก่อนแถบเครดิตท้ายหน้า (เผื่อ 22px จากขอบล่าง) — ไม่ทับกัน
    const over = refs.current.some((el) => {
      if (!el) return false
      if (el.scrollHeight > el.clientHeight + 1) return true
      const kids = [...el.children].filter((c) => !c.classList.contains('doccredit') && getComputedStyle(c).position !== 'absolute')
      const last = kids[kids.length - 1]
      if (!last || !el.offsetHeight) return false
      const r = el.getBoundingClientRect(), k = r.height / el.offsetHeight
      return (last.getBoundingClientRect().bottom - r.top) / k > el.offsetHeight - 22
    })
    if (!over) return
    if (wl.own && ROWS > 12) setTrim((t) => t + 1)
    else if (wl.own) setSplit(true)
  })
  const all = mergeFuelRows(entries).sort((a, b) => a.date.localeCompare(b.date) || a.updated - b.updated) // ค่าน้ำมันรายวันของคนเดียวกันรวมเป็นแถวเดียวบนใบ
  const pages = chunk(all, ROWS)
  const heading = blank ? BLANK_HEADING.replace('ประจำวันอาทิตย์', 'ประจำสัปดาห์ · วันอาทิตย์') : (scope ? `${scope} · ` : '') + (headingText ?? (sunday ? weekHeading(sunday).replace('ประจำวันอาทิตย์', 'ประจำสัปดาห์ · วันอาทิตย์') : 'รวมทุกสัปดาห์'))
  const sumOf = (xs: ExpenseEntry[]) => xs.filter((x) => !isPassExpense(undefined, x)).reduce((s, x) => s + x.amount, 0) // เงินผ่านบัญชีไม่นับในยอดรวม
  return (
    <div>
      {pages.map((rows, pi) => (
        <ScaledPage key={pi} className="a4page a4page--exp" ref={(el) => { refs.current[pi] = el }}>
          <>
            <PaperHead church={church} title="ใบเบิก - จ่ายเงินสด" sub={`${heading}${pages.length > 1 ? ` · แผ่นที่ ${pi + 1}/${pages.length}` : ''}`} />
            <table className="sheetpaper sheetpaper--full tkind-out" aria-label="ใบเบิก-จ่ายเงินสด (A4)">
              <colgroup><col style={{ width: '11%' }} /><col style={{ width: '5%' }} /><col style={{ width: '24%' }} /><col style={{ width: '10%' }} /><col style={{ width: '21%' }} /><col style={{ width: '9%' }} /><col style={{ width: '12%' }} /><col style={{ width: '8%' }} /></colgroup>
              <thead><tr><th>วันที่</th><th>ลำดับที่</th><th>รายการ</th><th>จำนวนเงิน</th><th>หมายเหตุ</th><th>ผู้วางบิล</th><th>ผู้รับเงิน</th><th>ไฟล์แนบ</th></tr></thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, i) => {
                  const x = rows[i]
                  return (
                    <tr key={i} data-comp={x && isCompensation(x) ? '1' : undefined} data-amt={x?.amount} className={onRowClick ? 'sheetrow' : undefined} onClick={onRowClick ? (e) => { e.stopPropagation(); onRowClick(x ?? null) } : undefined}>
                      <td data-c="date" style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{x ? fmtDate(x.date) : ''}</td>
                      <td data-c="no" style={{ textAlign: 'center' }}>{pi * ROWS + i + 1}</td>
                      <td data-c="desc" style={x && isPassExpense(undefined, x) ? { fontStyle: 'italic', color: '#666' } : undefined}>{x?.desc ?? ''}{x && isPassExpense(undefined, x) ? ' (ไม่นับในยอด)' : ''}</td>
                      <td data-c="amt" className="num" style={{ fontSize: 11.5 }}>{x ? m(x.amount) : ''}</td>
                      <td data-c="x" style={{ fontSize: 11 }}>{x?.requester ? <span className="pname">{x.requester}</span> : x?.note || ''}</td>
                      <td data-c="x"><span className="pname">{x?.biller ?? ''}</span></td>
                      <td data-c="x"><span className="pname">{x?.who ?? ''}</span></td>
                      <AttachCell n={expFiles(x).length} onClick={expFiles(x).length && onFileClick ? () => onFileClick(x!) : undefined} />
                    </tr>
                  )
                })}
              </tbody>
              <tfoot><tr><td colSpan={3} style={{ textAlign: 'center' }}>รวมจ่ายเป็นเงินทั้งสิ้น{pages.length > 1 ? ' (แผ่นนี้)' : ''}</td><td className="num">{blank ? '' : m(sumOf(rows))}</td><td colSpan={4}>บาท{pages.length > 1 && pi === pages.length - 1 ? ` · รวมทุกแผ่น ${m(sumOf(all))}` : ''}</td></tr></tfoot>
            </table>
            {pi === pages.length - 1 && <WeekSummaryBoxes summary={summary} noBalance={noBalance} />}
            <div style={{ display: 'flex', gap: 18, marginTop: 'auto', fontSize: 12.5 }}>
              <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้อนุมัติ / ตรวจสอบ</b><br />ลงชื่อ.................................................<br />(.................................................)<br />วันที่........../........../..........</div>
              <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้จ่าย / ฝ่ายบัญชี</b><br />ลงชื่อ.................................................<br />(.................................................)<br />วันที่........../........../..........</div>
            </div>
            {pi === pages.length - 1 && wl.own && <WithdrawNote summary={summary} />}
          </>
          {onRowClick && !blank && pi === 0 && rows.length <= ROWS / 2 && <SheetHint />}
        </ScaledPage>
      ))}
      {!wl.own && (
        <ScaledPage className="a4page a4page--exp" ref={(el) => { refs.current[pages.length] = el }}>
          <>
            <PaperHead church={church} title="ใบเบิก - จ่ายเงินสด (ต่อ)" sub={`${heading} · หมายเหตุ ต้องเบิก`} compact />
            <WithdrawNote summary={summary} />
          </>
        </ScaledPage>
      )}
      {!scope && !hideFundSheet && (blank || (fundRows?.length ?? 0) > 0) && (
        <>
        {withShare && !noDownload && (
          <div className="no-print rec-tools" role="toolbar" aria-label="เครื่องมือใบเงินกองทุน (เตรียมนำฝาก)">
            <button type="button" className="rec-tool" onClick={() => void import('../lib/blankSheet').then((m) => m.downloadBlankSheet('voucher', church, sunday))} aria-label="ดาวน์โหลด PDF ไฟล์เปล่า ใบเงินกองทุน" title="ดาวน์โหลดไฟล์เปล่า (PDF)"><IconBlank /><span>ไฟล์เปล่า</span></button>
            <button type="button" className="rec-tool" onClick={() => void downloadSheetPdf(fundEls(), 'fund-deposit-voucher.pdf', 'full')} aria-label="ดาวน์โหลด PDF ข้อมูล ใบเงินกองทุน" title="ดาวน์โหลดข้อมูลใบเงินกองทุน (PDF)"><IconDownload /><span>ดาวน์โหลด</span></button>
            <ShareBtns share={{ els: fundEls, file: 'fund-deposit-voucher.pdf', mode: 'full', title: 'ใบเงินกองทุน (เตรียมนำฝาก)' }} />
          </div>
        )}
        <ScaledPage className="a4page a4page--exp a4page--fund" ref={(el) => { refs.current[pages.length + (wl.own ? 0 : 1)] = el; fundRef.current = el }}>
          <>
            <PaperHead church={church} title="ใบเบิก - จ่ายเงินสด · เงินกองทุน (เตรียมนำฝาก)" sub={`${heading} · ถอนพร้อมเงินหมุนเวียน เก็บไว้เตรียมนำฝากเข้าบัญชีกองทุน`} />
            <table className="sheetpaper sheetpaper--full tkind-out" aria-label="ใบเบิก-จ่ายเงินสด เงินกองทุน (A4)">
              <colgroup><col style={{ width: '12%' }} /><col style={{ width: '6%' }} /><col style={{ width: '38%' }} /><col style={{ width: '17%' }} /><col style={{ width: '27%' }} /></colgroup>
              <thead><tr><th>วันที่</th><th>ลำดับที่</th><th>กองทุน</th><th>จำนวนเงิน</th><th>หมายเหตุ</th></tr></thead>
              <tbody>
                {Array.from({ length: 12 }, (_, i) => {
                  const x = blank ? undefined : fundRows?.[i]
                  return <tr key={i}><td style={{ fontSize: 11 }}>{x ? fmtDate(x.date) : ''}</td><td style={{ textAlign: 'center' }}>{i + 1}</td><td>{x?.desc ?? ''}</td><td className="num">{x ? m(x.amount) : ''}</td><td style={{ fontSize: 11 }}>{x ? 'เก็บไว้ เตรียมนำฝาก' : ''}</td></tr>
                })}
              </tbody>
              <tfoot><tr><td colSpan={3} style={{ textAlign: 'center' }}>รวมเตรียมนำฝากทั้งสิ้น</td><td className="num">{blank ? '' : m((fundRows ?? []).reduce((t, x) => t + x.amount, 0))}</td><td>บาท</td></tr></tfoot>
            </table>
            <div style={{ display: 'flex', gap: 18, marginTop: 'auto', fontSize: 12.5 }}>
              <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้อนุมัติ / ตรวจสอบ</b><br />ลงชื่อ.................................................<br />(.................................................)<br />วันที่........../........../..........</div>
              <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้จ่าย / ฝ่ายบัญชี</b><br />ลงชื่อ.................................................<br />(.................................................)<br />วันที่........../........../..........</div>
            </div>
          </>
        </ScaledPage>
        </>
      )}
      {!noDownload && (fourTools ? <PdfTools extra={onScan ? <ScanBtn kind="voucher" onScan={onScan} /> : undefined} els={() => refs.current.filter((e): e is HTMLDivElement => !!e)} file="cash-voucher.pdf" mode="full" title={`ใบเบิก-จ่ายเงินสด${sunday ? ` ${sunday}` : ''}`} label="ใบเบิก-จ่ายเงินสด" /> : <DownloadRow kind="voucher" church={church} sunday={sunday} onScan={onScan} share={withShare ? { els: () => refs.current.filter((e): e is HTMLDivElement => !!e), file: 'cash-voucher.pdf', mode: 'full', title: 'ใบเบิก-จ่ายเงินสด' } : undefined} onData={() => void downloadSheetPdf(refs.current.filter((e): e is HTMLDivElement => !!e), 'cash-voucher.pdf', 'full')} />)}
    </div>
  )
}

/** หน้าสรุปรายสัปดาห์ (สีขาวเหมือนใบในแท็บรับ/จ่าย): ใบที่ 1 = รายรับ เรียงตามประเภท · A4 แนวนอน · เติมแถวว่างให้ครบ 20 แถว */
export function IncomeSummaryPaper({ church, rows, heading, pagesRef, note, fundRows = [] }: { church: string; rows: LRow[]; /** เงินถวายกองทุนของช่วงนี้ — แสดงแยกใต้ตารางเงินหมุนเวียน (ไม่รวมในยอดหมุนเวียน) */ fundRows?: LRow[]; heading: string; pagesRef: MutableRefObject<HTMLDivElement[]>; /** หมายเหตุท้ายตาราง (เช่น เงินถวายกองทุนที่แยกไว้) */ note?: string }) {
  const ROWS = 20 - (fundRows.length > 0 ? Math.min(fundRows.length + 2, 7) : 0)
  const pages = chunk(rows, ROWS)
  pagesRef.current = []
  const sum = (xs: LRow[], f: (r: LRow) => number) => xs.reduce((a, r) => a + f(r), 0)
  const cash = (xs: LRow[]) => sum(xs, (r) => r.cash.amt), tr = (xs: LRow[]) => sum(xs, (r) => r.transfer.amt)
  return (
    <>
      {pages.map((rs, pi) => (
        <ScaledPage key={pi} landscape className="a4page a4page--sheet a4page--inc" ref={(el) => { if (el) pagesRef.current[pi] = el }}>
          <>
            <PaperHead church={church} title="ใบบันทึกการถวาย" sub={`${heading}${pages.length > 1 ? ` · แผ่นที่ ${pi + 1}/${pages.length}` : ''}`} compact />
            <table className="sheetpaper sheetpaper--land tkind-in" aria-label="สรุปรายรับ (ใบบันทึกการถวาย)">
              <colgroup><col style={{ width: '5%' }} /><col style={{ width: '42%' }} /><col style={{ width: '8%' }} /><col style={{ width: '12%' }} /><col style={{ width: '8%' }} /><col style={{ width: '13%' }} /><col style={{ width: '12%' }} /></colgroup>
              <thead><tr><th>No.</th><th>รายการ</th><th>จำนวนซอง</th><th>จำนวนเงิน</th><th>จำนวนโอน</th><th>จำนวนเงิน</th><th>รวม</th></tr></thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, i) => {
                  const r = rs[i]
                  return (
                    <tr key={i}>
                      <td>{pi * ROWS + i + 1}.</td><td>{r?.label ?? ''}</td>
                      <td className="num">{r?.cash.n || ''}</td><td className="num">{r?.cash.amt ? m(r.cash.amt) : ''}</td>
                      <td className="num">{r?.transfer.n || ''}</td><td className="num">{r?.transfer.amt ? m(r.transfer.amt) : ''}</td>
                      <td className="num"><b>{r && r.cash.amt + r.transfer.amt ? m(r.cash.amt + r.transfer.amt) : ''}</b></td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot><tr><td colSpan={2}>รวมทั้งสิ้น{pages.length > 1 ? ' (แผ่นนี้)' : ''}</td><td className="num">{sum(rs, (r) => r.cash.n)}</td><td className="num">{m(cash(rs))}</td><td className="num">{sum(rs, (r) => r.transfer.n)}</td><td className="num">{m(tr(rs))}</td><td className="num">{m(cash(rs) + tr(rs))}</td></tr></tfoot>
            </table>
            {pi === pages.length - 1 && fundRows.length > 0 && (
              <table className="sheetpaper sheetpaper--land tkind-in" style={{ marginTop: 6 }} aria-label="เงินถวายกองทุน (แยกจากเงินหมุนเวียน)">
                <thead><tr><th colSpan={7} style={{ textAlign: 'left' }}>เงินถวายกองทุน (แยกจากเงินหมุนเวียน — ไม่รวมในยอดข้างบน)</th></tr></thead>
                <tbody>{fundRows.map((r) => <tr key={r.key}><td style={{ width: '40%' }}>{r.label}</td><td className="num">{r.cash.n || ''}</td><td className="num">{r.cash.amt ? m(r.cash.amt) : ''}</td><td className="num">{r.transfer.n || ''}</td><td className="num">{r.transfer.amt ? m(r.transfer.amt) : ''}</td><td className="num"><b>{m(r.cash.amt + r.transfer.amt)}</b></td></tr>)}</tbody>
                <tfoot><tr><td>รวมกองทุน</td><td className="num">{sum(fundRows, (r) => r.cash.n)}</td><td className="num">{m(cash(fundRows))}</td><td className="num">{sum(fundRows, (r) => r.transfer.n)}</td><td className="num">{m(tr(fundRows))}</td><td className="num">{m(cash(fundRows) + tr(fundRows))}</td></tr></tfoot>
              </table>
            )}
            {note && pi === pages.length - 1 && <p style={{ margin: '4px 0 0', fontSize: 12.5 }}>{note}</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 'auto' }}>
              <div>รวมจากตู้ถวาย {m(cash(rs))} บาท<br />รวมจากการโอน {m(tr(rs))} บาท{pages.length > 1 && pi === pages.length - 1 ? <><br />ยอดรวมทุกแผ่น {m(cash(rows) + tr(rows))} บาท</> : null}</div>
              <div>ลงชื่อผู้ตรวจนับ 1 ................................................<br />ลงชื่อผู้ตรวจนับ 2 ................................................</div>
            </div>
          </>
        </ScaledPage>
      ))}
    </>
  )
}

/** ใบที่ 2 = รายจ่ายตามหมวด + สรุปปิดยอดสัปดาห์ (children = ส่วนสรุปท้ายใบ แสดงในแผ่นสุดท้าย) · A4 แนวตั้ง */
export function ExpenseSummaryPaper({ church, rows, heading, pagesRef, children, fundRows = [] }: { church: string; rows: LRow[]; /** เงินกองทุนที่เข้ามาในช่วงนี้ = รายจ่ายโอนออกเข้ากองทุนเท่ากัน (ชื่อเดียวกัน) แสดงแยกใต้ตาราง */ fundRows?: LRow[]; heading: string; pagesRef: MutableRefObject<HTMLDivElement[]>; children?: ReactNode }) {
  const ROWS = 14 - (fundRows.length > 0 ? Math.min(fundRows.length + 2, 5) : 0)
  const pages = chunk(rows, ROWS)
  pagesRef.current = []
  const tot = (r: LRow) => r.cash.amt + r.transfer.amt + (r.pending?.amt ?? 0)
  const sum = (xs: LRow[], f: (r: LRow) => number) => xs.reduce((a, r) => a + f(r), 0)
  return (
    <>
      {pages.map((rs, pi) => (
        <ScaledPage key={pi} className="a4page a4page--exp" ref={(el) => { if (el) pagesRef.current[pi] = el }}>
          <>
            <PaperHead church={church} title="ใบเบิก - จ่ายเงินสด (สรุปรายจ่าย)" sub={`${heading}${pages.length > 1 ? ` · แผ่นที่ ${pi + 1}/${pages.length}` : ''}`} />
            <table className="sheetpaper sheetpaper--full tkind-out" aria-label="สรุปรายจ่าย (ใบเบิก-จ่ายเงินสด)">
              <colgroup><col style={{ width: '7%' }} /><col style={{ width: '31%' }} /><col style={{ width: '9%' }} /><col style={{ width: '15%' }} /><col style={{ width: '14%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /></colgroup>
              <thead><tr><th>ลำดับที่</th><th>หมวดรายจ่าย</th><th>รายการ</th><th>จ่ายเงินสด</th><th>จ่ายโอน</th><th>ค้างจ่าย</th><th>รวม</th></tr></thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, i) => {
                  const r = rs[i]
                  return (
                    <tr key={i}>
                      <td style={{ textAlign: 'center' }}>{pi * ROWS + i + 1}</td><td>{r?.label ?? ''}</td>
                      <td className="num">{r ? r.cash.n + r.transfer.n + (r.pending?.n ?? 0) || '' : ''}</td>
                      <td className="num">{r?.cash.amt ? m(r.cash.amt) : ''}</td><td className="num">{r?.transfer.amt ? m(r.transfer.amt) : ''}</td><td className="num">{r?.pending?.amt ? m(r.pending.amt) : ''}</td>
                      <td className="num"><b>{r && tot(r) ? m(tot(r)) : ''}</b></td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot><tr><td colSpan={2} style={{ textAlign: 'center' }}>รวมจ่ายเป็นเงินทั้งสิ้น{pages.length > 1 ? ' (แผ่นนี้)' : ''}</td><td className="num">{sum(rs, (r) => r.cash.n + r.transfer.n + (r.pending?.n ?? 0))}</td><td className="num">{m(sum(rs, (r) => r.cash.amt))}</td><td className="num">{m(sum(rs, (r) => r.transfer.amt))}</td><td className="num">{m(sum(rs, (r) => r.pending?.amt ?? 0))}</td><td className="num">{m(sum(rs, tot))}</td></tr></tfoot>
            </table>
            {pi === pages.length - 1 && fundRows.length > 0 && (
              <table className="sheetpaper tkind-out" style={{ marginTop: 6, width: '100%' }} aria-label="รายจ่ายกองทุน (โอนออกเข้ากองทุน)">
                <thead><tr><th colSpan={3} style={{ textAlign: 'left' }}>รายจ่ายกองทุน (โอนออกเข้ากองทุน — แยกจากเงินหมุนเวียน)</th></tr></thead>
                <tbody>{fundRows.map((r) => <tr key={r.key}><td>{r.label}</td><td>เข้ากองทุน · รอเบิก</td><td className="num"><b>{m(r.cash.amt + r.transfer.amt)}</b></td></tr>)}</tbody>
                <tfoot><tr><td colSpan={2}>รวมโอนออกเข้ากองทุน</td><td className="num">{m(sum(fundRows, (r) => r.cash.amt + r.transfer.amt))}</td></tr></tfoot>
              </table>
            )}
            {pi === pages.length - 1 && children}
          </>
        </ScaledPage>
      ))}
    </>
  )
}

export interface WeekSummary {
  /** 'month' = ใบรายเดือน (หน้ากองทุน): ป้ายสรุปเป็น “ประจำเดือน” */
  period?: 'month'
  inn: { cash: number; transfer: number }
  /** เงินเข้ากองทุนในสัปดาห์ (แยกจากเงินหมุนเวียน) — แต่ละกองทุนมีรายจ่ายโอนออกเท่ากันในตารางทันที */
  funds: { name: string; amount: number }[]
  /** บิลที่วางไว้/สำรองจ่ายที่ยังรอจ่ายในสัปดาห์นี้ — รวมกับกองทุนเป็น "จำนวนที่ต้องเบิก" */
  pending: { desc: string; person: string; kind: 'bill' | 'advance' | 'manual' | 'loan'; amount: number }[]
  out: { cash: number; transfer: number; pending: number }
  /** เงินหมุนเวียนคงเหลือ ณ วันที่ asOf (ไม่รวมกองทุน) */
  balance: number; asOf: string
  /** ผลสุทธิ (รับ − จ่าย) เงินหมุนเวียนล้วน ไม่รวมกองทุน: สัปดาห์นี้ · เดือนนี้ · ปีนี้ */
  net: { week: number; month: number; year: number }
  /** เงินหมุนเวียนที่ให้กองทุนยืมไปและยังไม่คืน (หักจากเงินหมุนเวียนแล้ว ไม่นับเป็นรายจ่าย) */
  lent?: number
  /** หน้ากองทุน: ชื่อกองทุน — กรอบสรุปเป็นของกองทุนนี้ล้วน (ไม่มีแถวหมุนเวียน/กองทุน) */
  scopeName?: string
}

/** 3 กรอบใต้ตารางใบเบิก-จ่าย: 1 สรุปรับประจำสัปดาห์ · 2 สรุปจ่ายประจำสัปดาห์ · 3 สรุปยอดเงินในบัญชีทั้งสิ้น (เงินหมุนเวียน) */
function WeekSummaryBoxes({ summary, noBalance }: { summary?: WeekSummary; noBalance?: boolean }) {
  const dots = '..............'
  const v = (x: number | undefined) => (x === undefined ? dots : m(x))
  const row = (label: string, val: string, bold?: boolean, key?: string) => <div key={key ?? label} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontWeight: bold ? 700 : 400 }}><span>{label}</span><span className="num">{val}</span></div>
  const circIn = summary ? summary.inn.cash + summary.inn.transfer : undefined
  const circOut = summary ? summary.out.cash + summary.out.transfer + summary.out.pending : undefined
  const box: React.CSSProperties = { flex: 1, border: '1.5px solid #1a2b4c', borderRadius: 4, padding: '8px 10px', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }
  const head: React.CSSProperties = { fontWeight: 700, borderBottom: '1px solid #1a2b4c', paddingBottom: 3, marginBottom: 2 }
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', margin: '8px 0' }}>
      <div style={{ display: 'flex', gap: 10, width: '100%' }} aria-label="สรุปประจำสัปดาห์">
        <div style={box}><div style={head}>① สรุปรับประจำ{summary?.period === 'month' ? 'เดือน' : 'สัปดาห์'}</div>{summary?.scopeName ? row(`เงินรับ ${summary.scopeName}`, v(circIn), true) : <>{row('รวมรับเงินหมุนเวียน', v(circIn), true)}</>}</div>
        <div style={box}><div style={head}>② สรุปจ่ายประจำ{summary?.period === 'month' ? 'เดือน' : 'สัปดาห์'}</div>{summary?.scopeName ? row(`เงินจ่าย ${summary.scopeName}`, v(circOut), true) : <>{row('รวมจ่ายเงินหมุนเวียน', v(circOut), true)}</>}</div>
        {!noBalance && <div style={{ ...box, justifyContent: 'center' }} aria-label="ยอดเงินหมุนเวียน">{row(summary?.scopeName ? 'เงินกองทุนคงเหลือปัจจุบัน' : 'เงินหมุนเวียนทั้งหมดปัจจุบัน', v(summary?.balance), true)}{summary?.period === 'month' ? row('สรุปเดือนนี้', v(summary?.net.week)) : <>{row('สรุปสัปดาห์นี้', v(summary?.net.week))}{row('สรุปเดือนนี้', v(summary?.net.month))}</>}{row('สรุปปีนี้', v(summary?.net.year))}{summary?.lent ? row('หัก ให้กองทุนยืมค้าง', `−${m(summary.lent)}`) : null}</div>}
      </div>
    </div>
  )
}

/** หมายเหตุ · ต้องเบิก (ล่างสุดของใบ): ตาราง 4 คอลัมน์ ชื่อรายการ+จำนวนเงินอยู่ช่องเดียวกัน เรียงลงทีละคอลัมน์จนเต็มแล้วขึ้นคอลัมน์ถัดไป (กองทุนก่อน ตามด้วยรายการรอจ่าย — ไม่แยกประเภท) · ขั้นต่ำ 3 แถว เกินขยายแถวเอง */
function WithdrawNote({ summary }: { summary?: WeekSummary }) {
  const circ = summary ? summary.pending.map((b) => ({ desc: b.desc, person: b.person, amt: b.amount, loan: b.kind === 'loan' })) : []
  const fund = summary ? summary.funds.map((f) => ({ desc: f.name, person: '', amt: f.amount, loan: false })) : []
  const sumC = circ.reduce((a, x) => a + x.amt, 0), sumF = fund.reduce((a, x) => a + x.amt, 0)
  const total = summary ? sumC + sumF : undefined
  const { cols: COLS, rC, rF } = withdrawLayout(summary)
  const many = circ.length + fund.length > 16
  const cell = (x: { desc: string; person: string; amt: number; loan: boolean } | undefined, key: number, tint: string) => (
    <td key={key} style={{ whiteSpace: 'normal', wordBreak: 'break-word', height: 'auto', verticalAlign: 'top', background: tint }}>{x && <div data-pcomp={!x.loan && isCompensation(x) ? '1' : undefined} data-amt={x.amt} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}><span data-c="desc">{x.person && <><span className="pname">{x.person}</span>{x.desc ? ' — ' : ''}</>}{x.desc}</span><span data-c="amt" className="num" style={{ flex: 'none' }}>{m(x.amt)}</span></div>}</td>
  )
  const zone = (label: string, sub: number | undefined, items: typeof circ, rows: number, color: string, tint: string, key: string) => (
    <>
      <tr key={`${key}h`} data-zone={key}><td colSpan={COLS} style={{ background: color, color: '#fff', fontWeight: 800, borderColor: color }}><span style={{ display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><span className="num">{sub === undefined ? '' : `รวม ${m(sub)}`}</span></span></td></tr>
      {Array.from({ length: rows }, (_, r) => <tr key={`${key}${r}`} style={{ height: 22 }}>{Array.from({ length: COLS }, (_, c) => cell(items[c * rows + r], c, tint))}</tr>)}
    </>
  )
  return (
    <table className="sheetpaper" style={{ marginTop: 6, fontSize: many ? 10.5 : undefined, border: '2px solid #1a2b4c', borderTop: '4px solid #c4332a' }} aria-label="หมายเหตุ ต้องเบิก">
      <colgroup>{Array.from({ length: COLS }, (_, c) => <col key={c} style={{ width: `${100 / COLS}%` }} />)}</colgroup>
      <thead><tr><th colSpan={COLS} style={{ textAlign: 'left' }}>หมายเหตุ · ต้องเบิก</th></tr></thead>
      <tbody>
        {zone('■ เงินหมุนเวียน', summary ? sumC : undefined, circ, rC, '#1a2b4c', '#f4f7fd', 'c')}
        {fund.length > 0 && zone('▲ เงินกองทุน (เตรียมนำฝากเข้าบัญชีกองทุน)', sumF, fund, rF, '#b8860b', '#fff8e6', 'f')}
      </tbody>
      <tfoot><tr><td colSpan={COLS} style={{ textAlign: 'right', fontSize: many ? 12 : 14, background: '#eef1f7' }}>{summary && fund.length > 0 && <span style={{ fontWeight: 400, fontSize: 11.5 }}>(เงินหมุนเวียน {m(sumC)} + กองทุน {m(sumF)})&nbsp;&nbsp;</span>}รวมต้องเบิก&nbsp;&nbsp;<span className="num">{total === undefined ? '..............' : m(total)}</span> บาท</td></tr></tfoot>
    </table>
  )
}

/** ใบกองทุน: A4 แนวตั้งเต็มใบ 2 ชุด — ใบรับ (แถบเขียว) แล้วตามด้วยใบจ่าย (แถบแดง) · แถวแรกสีเทา = ยอดตั้งต้น แล้วบวกลบตามรายการต่อเนื่อง ไม่แยกสัปดาห์ · เกินแผ่นขึ้นแผ่นถัดไปพร้อมยอดยกมา · สรุปคงเหลือท้ายใบ */
export const FUND_ROWS = 35
export function FundLedgerPages({ church, fundName, kind, lines, sheets, refs, start }: { church: string; fundName: string; kind: 'in' | 'out'; lines: FundLine[]; sheets: FundSheets; refs: MutableRefObject<(HTMLDivElement | null)[]>; start: number }) {
  const ROWS = FUND_ROWS
  const open: FundLine = { key: 'open', date: '', label: 'ยอดตั้งต้น (ยกมา)', amount: 0, balance: sheets.opening }
  const pages = chunk([open, ...lines], ROWS)
  const title = kind === 'in' ? 'ใบรับ' : 'ใบจ่าย'
  const color = kind === 'in' ? '#1f8a4c' : '#c4332a', tint = kind === 'in' ? '#e3f3e9' : '#fbe4e2'
  const total = kind === 'in' ? sheets.totalIn : sheets.totalOut
  const span = lines.length ? `ตั้งแต่ ${fmtDate(lines[0].date)} ถึง ${fmtDate(lines[lines.length - 1].date)}` : 'ยังไม่มีรายการ'
  return (
    <>
      {pages.map((rs, pi) => {
        const last = pi === pages.length - 1
        const carry = pi > 0 ? pages[pi - 1][pages[pi - 1].length - 1].balance : undefined
        return (
          <ScaledPage key={`${kind}${pi}`} ref={(el) => { refs.current[start + pi] = el }}>
            <>
              <div style={{ height: 8, background: '#6b3fa0', margin: '-4px 0 6px', borderRadius: 4, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }} aria-hidden="true" />
              <PaperHead church={church} title={`ใบกองทุน · ${fundName}`} sub={`ต่อเนื่องทุกสัปดาห์ ไม่แยกรายสัปดาห์ · ${span}${pages.length > 1 ? ` · แผ่นที่ ${pi + 1}/${pages.length}` : ''}`} />
              <div style={{ textAlign: 'center', margin: '0 0 6px' }}><span style={{ display: 'inline-block', padding: '2px 18px', borderRadius: 999, background: color, color: '#fff', fontWeight: 800, fontSize: 15 }}>{kind === 'in' ? '● ' : '● '}{title} {kind === 'in' ? '(รายรับ)' : '(รายจ่าย)'}</span></div>
              <table className={`sheetpaper sheetpaper--full tkind-${kind}`} aria-label={`ใบกองทุน ${fundName} ${title} (A4)`}>
                <colgroup><col style={{ width: '14%' }} /><col style={{ width: '7%' }} /><col style={{ width: '43%' }} /><col style={{ width: '17%' }} /><col style={{ width: '19%' }} /></colgroup>
                <thead><tr style={{ background: tint }}><th style={{ background: tint }}>วันที่</th><th style={{ background: tint }}>ลำดับที่</th><th style={{ background: tint }}>รายการ</th><th style={{ background: tint, color }}>{kind === 'in' ? 'จำนวนเงินรับ' : 'จำนวนเงินจ่าย'}</th><th style={{ background: tint }}>เงินคงเหลือ</th></tr></thead>
                <tbody>
                  {carry !== undefined && <tr style={{ background: '#e9ebef' }}><td /><td /><td>ยอดยกมาจากแผ่นก่อน</td><td /><td className="num"><b>{m(carry)}</b></td></tr>}
                  {rs.map((l, i) => l.key === 'open' ? (
                    <tr key="open" style={{ background: '#e9ebef' }}><td /><td style={{ textAlign: 'center' }}>1</td><td><b>{l.label}</b></td><td /><td className="num"><b>{m(l.balance)}</b></td></tr>
                  ) : (
                    <tr key={l.key}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{fmtDate(l.date)}</td>
                      <td style={{ textAlign: 'center' }}>{pi * ROWS + i + 1}</td>
                      <td style={{ fontSize: 12 }}>{l.label}</td>
                      <td className="num" style={{ color }}><b>{kind === 'in' ? '+' : '−'}{m(l.amount)}</b></td>
                      <td className="num"><b>{m(l.balance)}</b></td>
                    </tr>
                  ))}
                  {Array.from({ length: Math.max(0, ROWS - rs.length - (carry !== undefined ? 1 : 0)) }, (_, i) => <tr key={`e${i}`}><td>&nbsp;</td><td /><td /><td /><td /></tr>)}
                </tbody>
                {last && <tfoot><tr><td colSpan={3} style={{ textAlign: 'center' }}>รวม{kind === 'in' ? 'รับ' : 'จ่าย'}ทั้งสิ้น</td><td className="num" style={{ color }}>{m(total)}</td><td className="num">{m(sheets.balance)}</td></tr></tfoot>}
              </table>
              {last && (
                <div style={{ border: `2px solid ${color}`, padding: 8, marginTop: 8, fontSize: 13, display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 16px' }}>
                  <span>ยอดตั้งต้น</span><span className="num">{m(sheets.opening)}</span>
                  <span style={{ color: '#1f8a4c' }}>+ รับทั้งหมด</span><span className="num" style={{ color: '#1f8a4c' }}>{m(sheets.totalIn)}</span>
                  <span style={{ color: '#c4332a' }}>− จ่ายทั้งหมด</span><span className="num" style={{ color: '#c4332a' }}>{m(sheets.totalOut)}</span>
                  <b>เงินคงเหลือกองทุน</b><b className="num">{m(sheets.balance)} บาท</b>
                </div>
              )}
              <div style={{ display: 'flex', gap: 18, marginTop: 'auto', fontSize: 13 }}>
                <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้บันทึกบัญชี</b><br />ลงชื่อ.................................................<br />วันที่........../........../..........</div>
                <div style={{ flex: 1, border: '1px solid #1a2b4c', padding: 6 }}><b>ผู้ตรวจสอบ</b><br />ลงชื่อ.................................................<br />วันที่........../........../..........</div>
              </div>
            </>
          </ScaledPage>
        )
      })}
    </>
  )
}

export function FundSheetPaper({ church, fundName, sheets, head, sel }: { church: string; fundName: string; sheets: FundSheets; /** แถบหัวข้อเหนือแต่ละใบ (ใบรับ/ใบจ่าย) */ head?: (kind: 'in' | 'out') => ReactNode; /** ใบไหนถูกติ๊กเลือกไว้ (ใช้ตอนสั่งพิมพ์เฉพาะที่เลือก) */ sel?: (kind: 'in' | 'out') => boolean }) {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const nIn = chunk([0, ...sheets.inn], FUND_ROWS).length
  const all = () => refs.current.filter((e): e is HTMLDivElement => !!e)
  /** แต่ละใบ (ใบรับ / ใบจ่าย) มีแถบไอคอน 4 ปุ่มของตัวเองใต้ใบ — ไฟล์สร้างจากหน้าของใบนั้นที่แสดงอยู่ */
  const tools = (kind: 'in' | 'out') => {
    const label = kind === 'in' ? 'ใบรับ' : 'ใบจ่าย'
    return <PdfTools els={() => all().slice(kind === 'in' ? 0 : nIn, kind === 'in' ? nIn : undefined)} file={`fund-${fundName}-${kind}.pdf`} title={`ใบกองทุน ${fundName} ${label}`} label={`ใบกองทุน ${label}`} />
  }
  return (
    <div>
      <div data-sheet="fin" data-sel={sel?.('in') ? '1' : undefined}>
        {head?.('in')}
        <FundLedgerPages church={church} fundName={fundName} kind="in" lines={sheets.inn} sheets={sheets} refs={refs} start={0} />
        {tools('in')}
      </div>
      <div data-sheet="fout" data-sel={sel?.('out') ? '1' : undefined}>
        {head?.('out')}
        <FundLedgerPages church={church} fundName={fundName} kind="out" lines={sheets.out} sheets={sheets} refs={refs} start={nIn} />
        {tools('out')}
      </div>
    </div>
  )
}
