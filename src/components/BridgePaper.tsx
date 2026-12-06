import { useRef, useState } from 'react'
import { PaperHead } from './PaperSheets'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import { loanBalance } from '../lib/loans'
import type { PeriodData } from '../lib/periodData'
import { fmtBaht, fmtDate } from '../lib/money'
import type { IncomeType, Loan } from '../lib/types'

const m = (x: number) => fmtBaht(x, { dec: x % 100 !== 0 })
const NAVY = '#1a2b4c', GREEN = '#1b6b3a', RED = '#b3261e', GOLD = '#8a6a00'
const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties
const th: React.CSSProperties = { padding: '4px 5px', fontSize: 12.5, textAlign: 'right' }
const td: React.CSSProperties = { padding: '4px 5px', fontSize: 13, textAlign: 'right', borderBottom: '1px solid #d6dbe8' }
const RECURRING = ['ประจำสัปดาห์', 'สิบลด', 'ขอบพระคุณ']

export interface BridgeRow { lender: string; person: boolean; to: string; date: string; principal: number; repaid: number; balance: number }
/** แปลงรายการเงินยืมเป็นแถวรายงาน (ชื่อบุคคลผู้ให้ยืมซ่อนได้) */
export function bridgeRows(loans: Loan[], nameOf: (id?: string) => string, showPerson: boolean, asOf?: string): BridgeRow[] {
  return loans.filter((l) => !l.deleted).map((l) => {
    const repaid = l.repayments.reduce((s, r) => s + r.amount, 0)
    return {
      lender: l.lender.kind === 'fund' ? nameOf(l.lender.fundId) : l.lender.kind === 'own' ? 'เงินหมุนเวียน' : showPerson ? (l.lender.name || 'บุคคล') : 'ผู้ให้ยืมภายนอก (บุคคล)',
      person: l.lender.kind === 'person', to: l.borrower === 'own' || !l.borrower ? 'เงินหมุนเวียน' : nameOf(l.borrower), date: l.date, principal: l.principal, repaid, balance: loanBalance(l, asOf),
    }
  }).sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * รายงาน 2 แผ่น (เพิ่มใหม่ ไม่แทนใบสรุปเดิม): แผ่น 1 เงินยืมและโครงการ — เงินยืมไปอยู่ที่ไหน คืนแล้ว/ค้างเท่าไร ·
 * แผ่น 2 รายรับประจำเทียบรายจ่ายหมุนเวียนรายเดือน — ช่องว่างและเงินเดือนผู้รับใช้ · ไม่มีชื่อผู้ถวาย
 */
export default function BridgePaper({ church, year, loans, types, months, ref0 }: { church: string; year: PeriodData; loans: Loan[]; types: IncomeType[]; months: PeriodData[]; /** วันอ้างอิง */ ref0: string }) {
  const [showPerson, setShowPerson] = useState(false)
  const pages = useRef<(HTMLDivElement | null)[]>([])
  const nameOf = (id?: string) => types.find((t) => t.id === id)?.name ?? 'กองทุน'
  const rows = bridgeRows(loans, nameOf, showPerson, ref0)
  const tot = rows.reduce((s, r) => ({ p: s.p + r.principal, rp: s.rp + r.repaid, b: s.b + r.balance }), { p: 0, rp: 0, b: 0 })
  const ext = rows.filter((r) => r.person).reduce((s, r) => s + r.balance, 0), inn = tot.b - ext
  // โครงการ (กองทุนที่รับเงินยืมเข้า): ยืมเข้า vs ใช้จ่ายจริงของกองทุนนั้นในปี
  const byTo = new Map<string, { to: string; borrowed: number; balance: number }>()
  for (const r of rows) { const e = byTo.get(r.to) ?? { to: r.to, borrowed: 0, balance: 0 }; e.borrowed += r.principal; e.balance += r.balance; byTo.set(r.to, e) }
  const spend = (to: string) => year.funds.find((f) => f.name === to)?.moneyOut
  const projects = [...byTo.values()].filter((x) => x.to !== 'เงินหมุนเวียน').sort((a, b) => b.borrowed - a.borrowed)
  // ผู้ให้ยืมที่เป็นกองทุน: ยืมไป/คืนแล้ว/รอคืน
  const lent = new Map<string, { name: string; out: number; back: number }>()
  for (const r of rows.filter((x) => x.lender !== 'เงินหมุนเวียน' && !x.person)) { const e = lent.get(r.lender) ?? { name: r.lender, out: 0, back: 0 }; e.out += r.principal; e.back += r.repaid; lent.set(r.lender, e) }
  const ms = months.filter((d) => d.r.inTotal || d.r.outTotal)
  const rec = (d: PeriodData) => d.incRows.filter((x) => RECURRING.some((k) => x.label.includes(k))).reduce((s, x) => s + x.amount, 0)
  const sal = (d: PeriodData) => d.catRows.filter((x) => x.label.includes('เงินเดือน')).reduce((s, x) => s + x.amount, 0)
  const avgRec = ms.length ? Math.round(ms.reduce((s, d) => s + rec(d), 0) / ms.length) : 0
  const avgOut = ms.length ? Math.round(ms.reduce((s, d) => s + d.r.outTotal, 0) / ms.length) : 0
  const maxV = Math.max(1, ...ms.flatMap((d) => [rec(d), d.r.outTotal]))
  const file = `เงินยืมและโครงการ-${ref0}`
  const els = () => pages.current.filter((x): x is HTMLDivElement => !!x)
  return (
    <div>
      <label className="small no-print" style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0', fontWeight: 700 }}><input type="checkbox" checked={showPerson} onChange={(e) => setShowPerson(e.target.checked)} style={{ width: '1.2rem', height: '1.2rem' }} /> แสดงชื่อผู้ให้ยืมที่เป็นบุคคล (ไม่ติ๊ก = "ผู้ให้ยืมภายนอก")</label>
      <PdfTools compact mode="full" els={els} file={`${file}.pdf`} title="เงินยืมและโครงการ" label="เงินยืมและโครงการ (2 แผ่น)" />
      <ScaledPage ref={(el) => { pages.current[0] = el }}>
        <div style={{ display: 'contents' }}>
          <PaperHead church={church} title="เงินยืมและโครงการ — เงินไปอยู่ที่ไหน" sub={`ข้อมูล ณ วันที่ ${fmtDate(ref0)}`} />
          <div style={{ display: 'flex', gap: 8, margin: '6px 0' }}>
            {[['ยืมมาทั้งหมด', tot.p, NAVY], ['คืนแล้ว', tot.rp, GREEN], ['ยังค้างคืน', tot.b, RED]].map(([l, v, c]) => <div key={l as string} style={{ ...keep, flex: 1, border: `2.5px solid ${c}`, borderRadius: 10, padding: '6px 4px', textAlign: 'center' }}><div style={{ fontSize: 12 }}>{l}</div><div style={{ fontSize: 22, fontWeight: 800, color: c as string }}>{m(v as number)}</div></div>)}
          </div>
          <div style={{ ...keep, background: '#eef1f7', border: `1.5px solid ${NAVY}`, borderRadius: 8, padding: '6px 10px', fontSize: 13.5, lineHeight: 1.45 }}>
            ค้างคืนทั้งหมด <b>{m(tot.b)}</b> บาท แบ่งเป็น <b>หนี้ภายใน {m(inn)}</b> (ยืมจากกองทุนของคริสตจักรเอง ยังคงเป็นเงินของคริสตจักร) และ <b>หนี้ภายนอก {m(ext)}</b> (ยืมจากบุคคล){projects.length > 0 && <> · เงินยืมนี้นำไปใช้ใน <b>{projects.map((p) => p.to.replace(/^กองทุน-?/, '')).join(' และ ')}</b></>}
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8 }}>1 · รายการเงินยืมทั้งหมด</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ ...keep, background: NAVY, color: '#fff' }}><th style={{ ...th, textAlign: 'left' }}>ผู้ให้ยืม</th><th style={{ ...th, textAlign: 'left' }}>นำไปใช้ที่</th><th style={{ ...th, textAlign: 'center' }}>วันที่</th><th style={th}>ยืม</th><th style={th}>คืนแล้ว</th><th style={th}>ค้างคืน</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} style={{ ...keep, background: i % 2 ? '#f3f6fc' : '#fff' }}><td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{r.lender}</td><td style={{ ...td, textAlign: 'left' }}>{r.to}</td><td style={{ ...td, textAlign: 'center' }}>{fmtDate(r.date)}</td><td style={td}>{m(r.principal)}</td><td style={{ ...td, color: GREEN }}>{r.repaid ? m(r.repaid) : '–'}</td><td style={{ ...td, fontWeight: 800, color: r.balance ? RED : GREEN }}>{m(r.balance)}</td></tr>)}</tbody>
            <tfoot><tr style={{ fontWeight: 800 }}><td style={{ ...td, textAlign: 'left' }} colSpan={3}>รวม</td><td style={td}>{m(tot.p)}</td><td style={td}>{m(tot.rp)}</td><td style={{ ...td, color: RED }}>{m(tot.b)}</td></tr></tfoot>
          </table>
          {projects.length > 0 && <>
            <div style={{ fontWeight: 800, fontSize: 14, marginTop: 10 }}>2 · โครงการที่รับเงินยืม — ได้เท่าไร ใช้ไปเท่าไร</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ ...keep, background: GOLD, color: '#fff' }}><th style={{ ...th, textAlign: 'left' }}>โครงการ/กองทุน</th><th style={th}>ยืมเข้ามา</th><th style={th}>ใช้จ่ายไปในปี</th><th style={th}>ยังค้างคืน</th></tr></thead>
              <tbody>{projects.map((p, i) => <tr key={p.to} style={{ ...keep, background: i % 2 ? '#fbf6e6' : '#fff' }}><td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{p.to}</td><td style={td}>{m(p.borrowed)}</td><td style={td}>{spend(p.to) === undefined ? '–' : m(spend(p.to) as number)}</td><td style={{ ...td, color: p.balance ? RED : GREEN, fontWeight: 800 }}>{m(p.balance)}</td></tr>)}</tbody>
            </table>
          </>}
          {lent.size > 0 && <>
            <div style={{ fontWeight: 800, fontSize: 14, marginTop: 10 }}>3 · กองทุนที่ถูกยืมไป (รอคืน)</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ ...keep, background: NAVY, color: '#fff' }}><th style={{ ...th, textAlign: 'left' }}>กองทุน</th><th style={th}>ถูกยืมไป</th><th style={th}>คืนแล้ว</th><th style={th}>รอคืน</th></tr></thead>
              <tbody>{[...lent.values()].map((x, i) => <tr key={x.name} style={{ ...keep, background: i % 2 ? '#f3f6fc' : '#fff' }}><td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>{x.name}</td><td style={td}>{m(x.out)}</td><td style={{ ...td, color: GREEN }}>{x.back ? m(x.back) : '–'}</td><td style={{ ...td, fontWeight: 800, color: RED }}>{m(x.out - x.back)}</td></tr>)}</tbody>
            </table>
          </>}
          <div style={{ fontSize: 11.5, color: '#444', marginTop: 8, borderTop: '1px solid #ccc', paddingTop: 4 }}>เงินยืมทุกรายการบันทึกไว้ในระบบ มีวันที่ ผู้ให้ยืม และการคืนเงิน · หนี้ภายใน = ยืมจากกองทุนของคริสตจักรเอง ต้องคืนกลับกองทุนนั้น</div>
        </div>
      </ScaledPage>
      <ScaledPage ref={(el) => { pages.current[1] = el }}>
        <div style={{ display: 'contents' }}>
          <PaperHead church={church} title="รายรับประจำเทียบรายจ่ายหมุนเวียนรายเดือน" sub={`ปี ${year.label} · ข้อมูล ณ วันที่ ${fmtDate(ref0)}`} />
          <div style={{ display: 'flex', gap: 8, margin: '6px 0' }}>
            {[['รายรับประจำเฉลี่ย/เดือน', avgRec, GREEN], ['รายจ่ายหมุนเวียนเฉลี่ย/เดือน', avgOut, NAVY], [avgRec >= avgOut ? 'เกินดุลเฉลี่ย/เดือน' : 'ขาดเฉลี่ย/เดือน', Math.abs(avgRec - avgOut), avgRec >= avgOut ? GREEN : RED]].map(([l, v, c]) => <div key={l as string} style={{ ...keep, flex: 1, border: `2.5px solid ${c}`, borderRadius: 10, padding: '6px 4px', textAlign: 'center' }}><div style={{ fontSize: 12 }}>{l}</div><div style={{ fontSize: 22, fontWeight: 800, color: c as string }}>{m(v as number)}</div></div>)}
          </div>
          <div style={{ ...keep, background: '#eef1f7', border: `1.5px solid ${NAVY}`, borderRadius: 8, padding: '6px 10px', fontSize: 13.5, lineHeight: 1.45 }}>
            รายรับประจำ = ประจำสัปดาห์ + สิบลด + ขอบพระคุณ (ไม่รวมเงินถวายเฉพาะกิจและเงินกองทุน) เทียบกับรายจ่ายหมุนเวียนของแต่ละเดือน{ms.length > 0 && avgRec < avgOut && <> · เฉลี่ยแล้วต้องมีรายรับประจำเพิ่มอีกเดือนละประมาณ <b>{m(avgOut - avgRec)}</b> บาท จึงจะสมดุล</>}
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, marginTop: 8 }}>แต่ละเดือน: <span style={{ color: GREEN }}>■ รายรับประจำ</span> · <span style={{ color: NAVY }}>■ รายจ่ายหมุนเวียน</span></div>
          {ms.length === 0 && <p style={{ fontSize: 13 }}>ยังไม่มีข้อมูลรายเดือน</p>}
          {ms.map((d) => {
            const r = rec(d), o = d.r.outTotal, s = sal(d)
            return (
              <div key={d.label} style={{ margin: '8px 0' }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{d.label} <span style={{ fontWeight: 400 }}>· ช่องว่าง <b style={{ color: r >= o ? GREEN : RED }}>{r >= o ? '+' : '−'}{m(Math.abs(r - o))}</b>{s > 0 ? ` · เงินเดือนผู้รับใช้ ${m(s)}${r > 0 ? ` (${Math.round((s / r) * 100)}% ของรายรับประจำ)` : ''}` : ''}</span></div>
                {[[r, GREEN, 'รายรับประจำ'], [o, NAVY, 'รายจ่าย']].map(([v, c, l]) => <div key={l as string} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0' }}><span style={{ width: 70, fontSize: 11.5 }}>{l}</span><span style={{ flex: 1, background: '#eef0f5', height: 14, borderRadius: 5, ...keep }}><span style={{ display: 'block', width: `${Math.max(1, ((v as number) / maxV) * 100)}%`, height: '100%', background: c as string, borderRadius: 5, ...keep }} /></span><b style={{ width: 80, textAlign: 'right', fontSize: 12.5 }}>{m(v as number)}</b></div>)}
              </div>
            )
          })}
          <div style={{ fontSize: 11.5, color: '#444', marginTop: 8, borderTop: '1px solid #ccc', paddingTop: 4 }}>ตัวเลขนี้เป็นเงินหมุนเวียนล้วน ไม่รวมเงินที่ถวายเข้ากองทุน (ที่ดิน สุสาน ห้องพัก ฯลฯ) และไม่รวมเงินยืม</div>
        </div>
      </ScaledPage>
    </div>
  )
}
