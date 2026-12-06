import type { MutableRefObject } from 'react'
import { FundBars, HBarRows } from './PeriodCharts'
import { PaperHead } from './PaperSheets'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import type { PeriodData } from '../lib/periodData'
import { fmtBaht, fmtDate } from '../lib/money'
import type { PaperTools } from './PeriodPaper'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const NAVY = '#1a2b4c', GOLD = '#8a6a00', GREEN = '#1b6b3a', RED = '#b3261e'
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
const sgn = (x: number) => `${x < 0 ? '−' : ''}${m(Math.abs(x))}`

/** ข้อความอธิบายภาษาง่าย ๆ ให้พี่น้องเข้าใจ: เงินหมุนเวียนติดลบ ≠ เงินหมด ถ้ายังมีเงินกองทุน */
export function combinedNote(own: number, fund: number, total: number): { tone: 'ok' | 'warn' | 'bad'; text: string } {
  if (total < 0) return { tone: 'bad', text: `เงินคริสตจักรรวมทั้งสองส่วนติดลบ ${sgn(total)} บาท ควรตรวจสอบและวางแผนเติมเงิน` }
  if (own < 0) return { tone: 'warn', text: `เงินหมุนเวียนติดลบ ${sgn(own)} บาท แต่ไม่ได้แปลว่าเงินหมด เพราะคริสตจักรยังมีเงินกองทุน ${m(fund)} บาท รวมเงินทั้งหมดที่มีอยู่ ${m(total)} บาท` }
  return { tone: 'ok', text: `เงินคริสตจักรทั้งหมด ${m(total)} บาท แบ่งเป็นเงินหมุนเวียน ${m(own)} บาท และเงินกองทุน ${m(fund)} บาท` }
}

/**
 * ภาพรวมเงินคริสตจักร (เงินหมุนเวียน + เงินกองทุน) 1 แผ่น — เพิ่มจากใบสรุป/กราฟเดิม ไม่แทนที่
 * ไม่มีชื่อบุคคล ใช้แสดงให้สมาชิกได้ · ตัวเลขชุดเดียวกับช่องเงินคริสตจักรหน้าแรก (ยอด ณ วันสิ้นช่วงแต่ไม่เกินวันนี้)
 */
export default function CombinedPaper({ church, d, pageRef, tools }: { church: string; d: PeriodData; pageRef: MutableRefObject<HTMLDivElement | null>; tools?: PaperTools }) {
  const own = d.tiles.own, fund = d.tiles.fund, total = d.tiles.total
  const net = d.r.inTotal - d.r.outTotal
  const note = combinedNote(own, fund, total)
  const tone = { ok: ['#e6f4ea', GREEN], warn: ['#fff4d6', '#8a5a00'], bad: ['#fdecea', RED] }[note.tone]
  const funds = d.funds.filter((f) => f.moneyIn || f.moneyOut || f.transfer || (f.end ?? 0)).map((f) => ({ label: f.name, amount: f.end ?? 0 }))
  const negFunds = funds.filter((f) => f.amount < 0)
  const pos = Math.max(0, own) + Math.max(0, fund) || 1
  const word = d.kind === 'month' ? 'ประจำเดือน' : 'ประจำปี'
  const tile = (icon: string, label: string, val: number, color: string, big?: boolean) => (
    <div style={{ ...keep, flex: 1, border: `3px solid ${color}`, borderRadius: 12, padding: '8px 6px', textAlign: 'center', background: big ? color : '#fff', color: big ? '#fff' : '#111' }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>{icon} {label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: big ? '#fff' : val < 0 ? RED : color }}>{sgn(val)}</div>
      <div style={{ fontSize: 11 }}>บาท</div>
    </div>
  )
  return (
    <div>
      {tools?.canExport && <PdfTools compact mode="full" els={() => (pageRef.current ? [pageRef.current] : [])} file={`${tools.file}-ภาพรวมเงินทั้งหมด.pdf`} title="ภาพรวมเงินคริสตจักร" label="ภาพรวมเงินคริสตจักร" />}
      <ScaledPage ref={(el) => { pageRef.current = el }}>
        <div style={{ display: 'contents' }}>
          <PaperHead church={church} title={`ภาพรวมเงินคริสตจักร${word}`} sub={`${d.label} · ยอด ณ วันที่ ${fmtDate(d.ref)}`} />
          <div aria-label="เงินคริสตจักร" style={{ display: 'flex', gap: 8, margin: '6px 0' }}>
            {tile('🏠', 'เงินหมุนเวียน', own, NAVY)}
            {tile('💰', 'เงินกองทุน', fund, GOLD)}
            {tile('✅', 'รวมเงินคริสตจักรทั้งหมด', total, GREEN, true)}
          </div>
          <div role="note" style={{ ...keep, background: tone[0], border: `2px solid ${tone[1]}`, color: tone[1], borderRadius: 10, padding: '8px 12px', fontSize: 15, fontWeight: 700, lineHeight: 1.4 }}>{note.text}</div>
          <div aria-label="สัดส่วนเงิน" style={{ margin: '8px 0 2px' }}>
            <div style={{ ...keep, display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', border: '1px solid #bbb' }}>
              <div style={{ width: `${(Math.max(0, own) / pos) * 100}%`, background: NAVY }} />
              <div style={{ width: `${(Math.max(0, fund) / pos) * 100}%`, background: '#c99a14' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginTop: 2 }}><span><b style={{ color: NAVY }}>■</b> เงินหมุนเวียน {own > 0 ? `${Math.round((own / pos) * 100)}%` : 'ไม่มีเงินเหลือ'}</span><span><b style={{ color: '#c99a14' }}>■</b> เงินกองทุน {fund > 0 ? `${Math.round((fund / pos) * 100)}%` : 'ไม่มีเงินเหลือ'}</span></div>
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8 }}>1 · เงินหมุนเวียน{d.kind === 'month' ? 'เดือนนี้' : 'ปีนี้'} — รับ / จ่าย</div>
          <div style={{ display: 'flex', gap: 8, margin: '4px 0' }}>
            {[['รายรับหมุนเวียน', m(d.r.inTotal), GREEN], ['รายจ่ายหมุนเวียน', m(d.r.outTotal), RED], [net >= 0 ? 'รับมากกว่าจ่าย' : 'จ่ายมากกว่ารับ', sgn(net), net >= 0 ? GREEN : RED]].map(([l, v, c]) => <div key={l} style={{ flex: 1, border: '1.5px solid #1a2b4c', borderRadius: 8, padding: '4px 6px', textAlign: 'center' }}><div style={{ fontSize: 11 }}>{l}</div><div style={{ fontSize: 17, fontWeight: 800, color: c }}>{v}</div></div>)}
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, marginTop: 6 }}>2 · เงินกองทุนคงเหลือ แยกรายกองทุน</div>
          <FundBars rows={funds} />
          {negFunds.length > 0 && <div style={{ fontSize: 12, color: RED }}>กองทุนที่ยอดติดลบ ({negFunds.map((f) => f.label).join(' · ')}) คือใช้จ่ายไปก่อนเกินเงินที่มี ต้องรอเงินกองทุนนั้นเข้ามาชดเชย</div>}
          {d.catRows.length > 0 && <>
            <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8 }}>3 · เงินหมุนเวียนใช้ไปกับอะไร (5 อันดับแรก)</div>
            <HBarRows rows={d.catRows.slice(0, 5)} />
          </>}
          {(d.tiles.inDebt > 0 || d.tiles.outDebt > 0) && <div style={{ fontSize: 12.5, marginTop: 8 }}>หนี้สินที่ยังค้าง: หนี้ภายใน (ยืมจากกองทุน) <b>{m(d.tiles.inDebt)}</b> บาท · หนี้ภายนอก <b>{m(d.tiles.outDebt)}</b> บาท</div>}
          <div style={{ fontSize: 11.5, color: '#444', marginTop: 8, borderTop: '1px solid #ccc', paddingTop: 4 }}>เงินหมุนเวียน = เงินใช้จ่ายประจำของคริสตจักร · เงินกองทุน = เงินที่ถวายเพื่อวัตถุประสงค์เฉพาะ (ที่ดิน สุสาน ห้องพัก ฯลฯ) แยกบัญชี ไม่นำไปปนกับเงินหมุนเวียน</div>
        </div>
      </ScaledPage>
    </div>
  )
}
