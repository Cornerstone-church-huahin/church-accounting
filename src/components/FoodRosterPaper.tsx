import { forwardRef } from 'react'
import FoodIcon, { type FoodKind } from './FoodIcons'
import { PaperHead } from './PaperSheets'
import ScaledPage from './ScaledPage'
import { be, fmtBaht, monthName } from '../lib/money'
import { sundaysOfMonth, shortThaiDate, type YM } from '../lib/foodRoster'
import type { FoodPay, FoodSlot } from '../lib/types'

const ICONS: [FoodKind, FoodKind][] = [['burger', 'taco'], ['donut', 'sandwich'], ['taco', 'donut']] // เดือนที่ 1 / 2 / 3 ของแผ่น
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ROWS = 5 // เดือนหนึ่งมีวันอาทิตย์ได้ 4–5 วัน — เว้นแถวไว้ 5 เสมอเพื่อให้ทุกเดือนหน้าตาเหมือนกัน

/**
 * ตารางถวายอาหาร A4 แนวตั้ง แผ่นละ 3 เดือน (ตามใบที่ติดบอร์ด): วันที่ (วันอาทิตย์ ถูกต้องตามปฏิทิน) · ชื่อผู้ถวาย · เนื่องในโอกาส
 * blank = ใบเปล่า (เหลือเฉพาะวันที่) สำหรับให้พี่น้องเขียนชื่อเอง · onRowClick = แตะแถวเพื่อบันทึก/แก้ชื่อ
 */
const FoodRosterPaper = forwardRef<HTMLDivElement, { church: string; months: YM[]; slots: Map<string, FoodSlot>; blank?: boolean; onRowClick?: (date: string) => void; /** แตะไอคอน 📝/🧾 ดูหมายเหตุ/สลิป (ไม่ติดไปกับไฟล์ที่ดาวน์โหลด/พิมพ์) */ onInfo?: (date: string) => void; pageNo?: string; /** บัญชีธนาคารรับถวาย (แสดงกรอบท้ายแผ่นเมื่อมีเลขที่บัญชี) */ pay?: FoodPay }>(function FoodRosterPaper({ church, months, slots, blank, onRowClick, onInfo, pageNo, pay }, ref) {
  const title = months.map((x) => `${monthName(x.m)}`).join(' – ')
  const yrs = [...new Set(months.map((x) => be(x.y)))].join('–')
  return (
    <ScaledPage ref={ref}>
      <>
        <PaperHead church={church} title="ตารางถวายอาหารในโอกาสพิเศษ" sub={`เดือน${title} ${yrs}${pageNo ? ` · ${pageNo}` : ''}`} />
        <div style={{ textAlign: 'center', margin: '0 0 6px' }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#1a2b4c', lineHeight: 1.15 }}>Cornerstone Church · Special Occasion Food Offering Schedule</div>
          <div style={{ display: 'inline-block', marginTop: 4, padding: '3px 14px', border: '2px solid #b8860b', borderRadius: 999, background: '#fff8e6', fontSize: 16, fontWeight: 800 }}>🎉 ถวายอาหารในโอกาสพิเศษ · Food offering for a special occasion</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
          {months.map((x) => {
            const sun = sundaysOfMonth(x.y, x.m)
            const sum = (ds: string[]) => ds.reduce((t, d) => t + (slots.get(d)?.amount ?? 0), 0)
            return (
              <section key={`${x.y}-${x.m}`} aria-label={`เดือน${monthName(x.m)} ${be(x.y)}`} style={{ border: '2.5px solid #1a2b4c', borderRadius: 14, padding: '5px 9px 7px', background: '#eef5fb' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '0 0 4px' }}>
                  <FoodIcon kind={ICONS[months.indexOf(x) % 3][0]} size={44} />
                  <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 18, lineHeight: 1.1, background: '#fff', border: '2px solid #1a2b4c', borderRadius: 18, padding: '1px 12px', flex: 1, maxWidth: '62%' }}>เดือน{monthName(x.m)} {be(x.y)}<div style={{ fontSize: 16, fontWeight: 700, color: '#1a2b4c' }}>{MONTH_EN[x.m - 1]} {x.y}</div></div>
                  <FoodIcon kind={ICONS[months.indexOf(x) % 3][1]} size={44} />
                </div>
                <table className="sheetpaper sheetpaper--foodrow sheetpaper--food3" aria-label={`ตารางถวายอาหาร เดือน${monthName(x.m)} ${be(x.y)}`} style={{ background: '#fff' }}>
                  <colgroup><col style={{ width: '14%' }} /><col style={{ width: '28%' }} /><col style={{ width: '27%' }} /><col style={{ width: '12%' }} /><col style={{ width: '19%' }} /></colgroup>
                  <thead><tr><th>วันที่<br /><small>Date</small></th><th>ชื่อผู้ถวาย<br /><small>Donor</small></th><th>เนื่องในโอกาส<br /><small>Occasion</small></th><th>สถานะ<br /><small>Status</small></th><th>จำนวนเงิน<br /><small>Amount (฿)</small></th></tr></thead>
                  <tbody>
                    {Array.from({ length: ROWS }, (_, i) => {
                      const d = sun[i], s = d && !blank ? slots.get(d) : undefined
                      return (
                        <tr key={i} style={s?.donor ? { background: '#fff3c4' } : undefined} className={onRowClick && d ? 'sheetrow' : undefined} onClick={onRowClick && d ? (e) => { e.stopPropagation(); onRowClick(d) } : undefined}>
                          <td style={{ textAlign: 'center', fontWeight: 800, fontSize: 17, ...(s?.donor ? { borderLeft: '6px solid #c4332a', color: '#c4332a', background: '#fff3c4' } : {}) }}>{d ? shortThaiDate(d) : ''}</td>
                          <td style={s?.donor ? { background: '#fff3c4', color: '#0b4a8f', fontWeight: 800 } : undefined}>{s?.donor ? s.donor : ''}{onInfo && d && (s?.note || s?.slip) && <span className="no-print" style={{ marginLeft: 4 }}>{s.note && <button type="button" aria-label="ดูหมายเหตุ" title="ดูหมายเหตุ" onClick={(e) => { e.stopPropagation(); onInfo(d) }} style={{ border: 0, background: 'none', fontSize: 16, padding: 2 }}>📝</button>}{s.slip && <button type="button" aria-label="ดูสลิป" title="ดูสลิป" onClick={(e) => { e.stopPropagation(); onInfo(d) }} style={{ border: 0, background: 'none', fontSize: 16, padding: 2 }}>🧾</button>}</span>}</td>
                          <td style={s?.donor ? { background: '#fff3c4', color: '#8a3b00', fontWeight: 800 } : undefined}>{s?.occasion ?? ''}</td>
                          <td style={{ textAlign: 'center', fontWeight: 800, fontSize: 12, ...(s?.donor ? { background: '#fff3c4', color: s.status === 'paid' ? '#0b6b2e' : '#b45309' } : {}) }}>{s?.donor ? (s.status === 'paid' ? '✓ จ่ายแล้ว' : 'จอง') : ''}</td>
                          <td style={{ textAlign: 'right', ...(s?.donor ? { background: '#fff3c4', color: '#0b6b2e', fontWeight: 800 } : {}) }}>{s?.amount ? fmtBaht(s.amount, { dec: s.amount % 100 !== 0 }) : ''}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot><tr style={{ background: '#e4edf7' }}><td colSpan={4} style={{ textAlign: 'right', fontWeight: 800 }}>รวม / Total</td><td style={{ textAlign: 'right', fontWeight: 800, color: '#0b6b2e' }}>{!blank && sum(sun) ? fmtBaht(sum(sun), { dec: sum(sun) % 100 !== 0 }) : ''}</td></tr></tfoot>
                </table>
              </section>
            )
          })}
        </div>
        {pay?.accNo.trim() && (
          <aside aria-label="บัญชีรับถวายอาหาร" style={{ marginTop: 10, border: '2.5px solid #1a2b4c', borderRadius: 14, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 12, background: '#fff8e6' }}>
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" focusable="false" style={{ flex: 'none' }}>
              <path d="M4 16 L22 5 L40 16 Z" fill="#1a2b4c" /><rect x="7" y="18" width="5" height="14" fill="#1a2b4c" /><rect x="15" y="18" width="5" height="14" fill="#1a2b4c" /><rect x="24" y="18" width="5" height="14" fill="#1a2b4c" /><rect x="32" y="18" width="5" height="14" fill="#1a2b4c" /><rect x="4" y="34" width="36" height="5" rx="1" fill="#b8860b" />
            </svg>
            <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
              <div style={{ fontSize: 17, fontWeight: 800 }}>ถวายด้วยการโอนเงิน{pay.note.trim() ? ` · ${pay.note.trim()}` : ''} <span style={{ fontWeight: 700 }}>/ Give by bank transfer</span></div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{[pay.bank.trim(), pay.accName.trim() && `ชื่อบัญชี ${pay.accName.trim()}`].filter(Boolean).join(' · ')}</div>
              <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 1.5, color: '#1a2b4c' }}>เลขที่บัญชี / Account No. {pay.accNo.trim()}</div>
            </div>
          </aside>
        )}
      </>
    </ScaledPage>
  )
})
export default FoodRosterPaper
