import { useRef } from 'react'
import { PaperHead } from './PaperSheets'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import type { PeriodData } from '../lib/periodData'
import { fmtBaht, fmtDate } from '../lib/money'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const NAVY = '#1a2b4c', GREEN = '#1b6b3a', RED = '#b3261e', GOLD = '#8a6a00'
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
type Item = { label: string; amount: number }

export interface FlowSummary {
  /** เงินเข้าเงินหมุนเวียน แยกที่มา */ circIn: Item[]; circInTotal: number
  /** เงินถวายเข้ากองทุนแต่ละกองทุน (ไม่นับเงินยืม) */ fundIn: Item[]; fundInTotal: number
  /** เงินยืมเข้ากองทุน (กองทุนที่รับเงินยืม) */ loanIn: Item[]; loanInTotal: number
  /** เงินหมุนเวียนใช้ไปกับอะไร */ circOut: Item[]; circOutTotal: number
  /** กองทุนใช้จ่ายโครงการ */ fundOut: Item[]; fundOutTotal: number
  /** กองทุนที่ถูกยืมไป */ lentOut: Item[]; lentOutTotal: number
}
const top = (xs: Item[], n: number): Item[] => {
  const s = xs.filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount)
  const rest = s.slice(n).reduce((t, x) => t + x.amount, 0)
  return rest > 0 ? [...s.slice(0, n), { label: `อื่น ๆ (${s.length - n} รายการ)`, amount: rest }] : s
}
/** สรุป "เงินเข้า → กระเป๋าไหน → ใช้ไปกับอะไร" ของช่วง จากรายงานช่วงเดิม (ไม่คำนวณใหม่) */
export function flowSummary(d: Pick<PeriodData, 'incRows' | 'catRows' | 'funds' | 'r'>): FlowSummary {
  const fl = d.funds.filter((f) => f.moneyIn || f.moneyOut || f.transfer)
  const fundIn = fl.map((f) => ({ label: f.name, amount: f.moneyIn }))
  const loanIn = fl.map((f) => ({ label: f.name, amount: f.transfer > 0 ? f.transfer : 0 }))
  const lentOut = fl.map((f) => ({ label: f.name, amount: f.transfer < 0 ? -f.transfer : 0 }))
  const fundOut = fl.map((f) => ({ label: f.name, amount: f.moneyOut }))
  const sum = (xs: Item[]) => xs.reduce((s, x) => s + Math.max(0, x.amount), 0)
  return {
    circIn: top(d.incRows.map((x) => ({ label: x.label.includes('ถูกลบ') ? 'รายได้อื่น (ประเภทเดิมที่ถูกลบ)' : x.label, amount: x.amount })), 6), circInTotal: d.r.inTotal,
    fundIn: top(fundIn, 6), fundInTotal: sum(fundIn), loanIn: top(loanIn, 6), loanInTotal: sum(loanIn),
    circOut: top(d.catRows, 7), circOutTotal: d.r.outTotal, fundOut: top(fundOut, 6), fundOutTotal: sum(fundOut), lentOut: top(lentOut, 6), lentOutTotal: sum(lentOut),
  }
}

function Bars({ items, total, color }: { items: Item[]; total: number; color: string }) {
  if (!items.length) return <div style={{ fontSize: 12, color: '#777', padding: '2px 0' }}>ไม่มีรายการ</div>
  return <>{items.map((x) => <div key={x.label} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0', fontSize: 12.5 }}><span style={{ width: 150, lineHeight: 1.15, overflow: 'hidden' }}>{x.label}</span><span style={{ flex: 1, background: '#eef0f5', height: 12, borderRadius: 4, ...keep }}><span style={{ display: 'block', width: `${Math.max(2, (x.amount / (total || 1)) * 100)}%`, height: '100%', background: color, borderRadius: 4, ...keep }} /></span><b style={{ width: 78, textAlign: 'right' }}>{m(x.amount)}</b></div>)}</>
}
const Box = ({ n, title, total, color, children }: { n: string; title: string; total: number; color: string; children: React.ReactNode }) => (
  <div style={{ ...keep, border: `2.5px solid ${color}`, borderRadius: 10, padding: '5px 8px', margin: '4px 0', background: '#fff' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 13.5, color }}><span>{n} · {title}</span><span>{m(total)}</span></div>
    {children}
  </div>
)
const Arrow = ({ txt }: { txt: string }) => <div style={{ textAlign: 'center', fontSize: 12, color: '#555', margin: '1px 0' }}>▼ {txt}</div>

/**
 * เส้นทางเงิน 1 แผ่น (เพิ่มใหม่ ทดลองใช้): เงินเข้า (หมุนเวียน · ถวายกองทุน · เงินยืม) → ใช้ไปกับอะไร (หมุนเวียน · โครงการ · คืน/ให้ยืม)
 * ใช้ตัวเลขชุดเดียวกับใบสรุปรายเดือน/รายปีเดิม ไม่มีชื่อบุคคล
 */
export default function FlowPaper({ church, d }: { church: string; d: Pick<PeriodData, 'incRows' | 'catRows' | 'funds' | 'r' | 'label' | 'ref' | 'kind' | 'tiles'> }) {
  const page = useRef<HTMLDivElement | null>(null)
  const f = flowSummary(d)
  const inAll = f.circInTotal + f.fundInTotal + f.loanInTotal
  const outAll = f.circOutTotal + f.fundOutTotal
  const net = f.circInTotal - f.circOutTotal
  const word = d.kind === 'month' ? 'เดือน' : 'ปี'
  return (
    <div>
      <PdfTools compact mode="full" els={() => (page.current ? [page.current] : [])} file={`เส้นทางเงิน-${d.label}.pdf`} title="เส้นทางเงิน" label="เส้นทางเงิน" />
      <ScaledPage ref={(el) => { page.current = el }}>
        <div style={{ display: 'contents' }}>
          <PaperHead church={church} title={`เส้นทางเงิน — เงินเข้าและเงินไปไหน (${word}นี้)`} sub={`${d.label} · ข้อมูล ณ วันที่ ${fmtDate(d.ref)}`} />
          <div style={{ ...keep, background: '#eef1f7', border: `1.5px solid ${NAVY}`, borderRadius: 8, padding: '5px 10px', fontSize: 13, lineHeight: 1.45 }}>
            เงินที่เข้า{word}นี้ทั้งหมด <b>{m(inAll)}</b> บาท (เงินหมุนเวียน {m(f.circInTotal)} · ถวายเข้ากองทุน {m(f.fundInTotal)}{f.loanInTotal > 0 ? ` · เงินยืมเข้ากองทุน ${m(f.loanInTotal)}` : ''}) และเงินที่ใช้จ่ายออกจริง <b>{m(outAll)}</b> บาท (เงินหมุนเวียน {m(f.circOutTotal)} · โครงการจากกองทุน {m(f.fundOutTotal)})
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, marginTop: 6, color: GREEN }}>เงินเข้ามาจากไหน</div>
          <Box n="ก" title="เข้าเงินหมุนเวียน (ใช้จ่ายประจำ)" total={f.circInTotal} color={NAVY}><Bars items={f.circIn} total={f.circInTotal} color={NAVY} /></Box>
          <Box n="ข" title="ถวายเข้ากองทุน (เฉพาะวัตถุประสงค์)" total={f.fundInTotal} color={GOLD}><Bars items={f.fundIn} total={f.fundInTotal} color={GOLD} /></Box>
          {f.loanInTotal > 0 && <Box n="ค" title="เงินยืมเข้ากองทุนโครงการ" total={f.loanInTotal} color="#7a3fb0"><Bars items={f.loanIn} total={f.loanInTotal} color="#7a3fb0" /></Box>}
          <Arrow txt="ใช้ไปกับอะไร" />
          <div style={{ fontWeight: 800, fontSize: 14, color: RED }}>เงินใช้ไปกับอะไร</div>
          <Box n="ง" title="รายจ่ายเงินหมุนเวียน" total={f.circOutTotal} color={RED}><Bars items={f.circOut} total={f.circOutTotal} color={RED} /></Box>
          <Box n="จ" title="ใช้จ่ายโครงการจากกองทุน" total={f.fundOutTotal} color="#c4332a"><Bars items={f.fundOut} total={f.fundOutTotal} color="#c4332a" /></Box>
          {f.lentOutTotal > 0 && <Box n="ฉ" title="กองทุนที่ถูกยืมไปให้โครงการอื่น" total={f.lentOutTotal} color="#7a3fb0"><Bars items={f.lentOut} total={f.lentOutTotal} color="#7a3fb0" /></Box>}
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            {[[`เงินหมุนเวียน${d.kind === 'month' ? 'เดือนนี้' : 'ปีนี้'}: รับ − จ่าย`, `${net < 0 ? '−' : ''}${m(Math.abs(net))}`, net >= 0 ? GREEN : RED], ['เงินกองทุนคงเหลือรวม ณ วันนี้', m(d.tiles.fund), GOLD], ['รวมเงินคริสตจักรทั้งหมด', m(d.tiles.total), GREEN]].map(([l, v, c]) => <div key={l} style={{ ...keep, flex: 1, border: `2px solid ${c}`, borderRadius: 8, padding: '4px', textAlign: 'center' }}><div style={{ fontSize: 11 }}>{l}</div><div style={{ fontSize: 18, fontWeight: 800, color: c }}>{v}</div></div>)}
          </div>
          <div style={{ fontSize: 11, color: '#444', marginTop: 6, borderTop: '1px solid #ccc', paddingTop: 3 }}>ตัวเลขชุดเดียวกับใบสรุปประจำ{word}ที่มีอยู่ · เงินยืมเป็นการย้ายเงินระหว่างกระเป๋า ไม่ใช่รายรับของคริสตจักร</div>
        </div>
      </ScaledPage>
    </div>
  )
}
