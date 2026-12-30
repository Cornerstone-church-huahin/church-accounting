import { addDays, isISO, sheetSunday, todayISO, weekRange, weekTitle, yearOf } from '../lib/money'
import { useYear } from '../lib/year'

/** แถบเลือกสัปดาห์ (‹ วันอาทิตย์ที่ … ›) + ช่วงวันที่ — ใช้เหมือนกันทั้งฝั่งรับ จ่าย และสรุป */
export default function WeekBar({ sunday, sundays, onChange, label, disabled }: { sunday: string; sundays: string[]; onChange: (s: string) => void; label?: string; disabled?: boolean }) {
  const idx = sundays.indexOf(sunday)
  const { setYear } = useYear()
  // ปลายปี/ต้นปี: เลื่อนข้ามไปปีถัดไป/ก่อนหน้าได้ (เปลี่ยนปีบัญชีให้อัตโนมัติ) — ไม่ล็อกอยู่แค่ปีที่เลือก
  const nextSun = addDays(sunday, 7), prevSun = addDays(sunday, -7)
  const canNextYear = idx >= 0 && idx >= sundays.length - 1 && yearOf(nextSun) <= yearOf(todayISO()) + 1
  const canPrevYear = idx === 0 && yearOf(prevSun) >= 2000
  const go = (to: string) => { if (yearOf(to) !== yearOf(sunday)) setYear(yearOf(to)); onChange(to) }
  return (
    <>
      <div className="no-print weekbar" style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button type="button" className="mini" aria-label="สัปดาห์ก่อน" disabled={disabled || (idx <= 0 && !canPrevYear)} onClick={() => (idx > 0 ? onChange(sundays[idx - 1]) : go(prevSun))}>‹</button>
        <div className="weekbar__title" style={{ textAlign: 'center', lineHeight: 1.25 }}><b>{label ?? weekTitle(sunday)}</b>{!label && !disabled && <><br /><span className="small">ระหว่างวันที่ {weekRange(sunday)}</span></>}</div>
        {!disabled && (
          <label className="weekpick mini" aria-label="เลือกวันที่เพื่อไปสัปดาห์นั้น" title="เลือกวันที่จากปฏิทิน">📅
            <input type="date" value={sunday} onChange={(e) => { const w = isISO(e.target.value) ? sheetSunday(e.target.value) : ''; if (w && sundays.includes(w)) onChange(w) }} />
          </label>
        )}
        <button type="button" className="mini" aria-label="สัปดาห์ถัดไป" disabled={disabled || (idx >= sundays.length - 1 && !canNextYear)} onClick={() => (idx < sundays.length - 1 ? onChange(sundays[idx + 1]) : go(nextSun))}>›</button>
      </div>
      {disabled && <p className="muted small no-print weekbar__range" style={{ textAlign: 'center' }}>รวมทุกสัปดาห์ในปี</p>}
    </>
  )
}
