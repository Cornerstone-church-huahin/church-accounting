import { useEffect, useMemo, useRef, useState } from 'react'
import MoneyInput from '../components/MoneyInput'
import LedgerTable from '../components/LedgerTable'
import ScaledPage from '../components/ScaledPage'
import Sheet from '../components/Sheet'
import WeekBar from '../components/WeekBar'
import { makeExpenseGroup } from '../lib/catalog'
import CatOptions from '../components/CatOptions'
import CaptureBar from '../components/CaptureBar'
import SheetEntryList from '../components/SheetEntryList'
import { ExpenseRowEditor } from '../components/RowEditors'
import { VoucherPaper, monthHeading } from '../components/PaperSheets'
import { VoucherScan } from '../components/PaperScan'
import ManualExpense from '../components/ManualExpense'
import StoredImage, { LocalImage } from '../components/StoredImage'
import { can, canSeeBalances } from '../lib/access'
import { maskExpenses, maskPending } from '../lib/maskPay'
import { useFuelExpenses } from '../lib/useFuelExpenses'
import { useFundDeposits, usePassbook, useBudgetEntries, useBudgetLines, useExpenseCats, useExpenses, useFuelPaid, useFunds, useLoans, useIncomeTypes, useIncome, useRounds, useSettings, useVouchers } from '../lib/data'
import { ensureGemini, getGemini, readBill } from '../lib/gemini'
import { compressImage } from '../lib/image'
import { readSlip } from '../lib/slipOcr'
import { useRole } from '../lib/members'
import { addDays, fmtBaht, fmtDate, fmtDateLong, newId, sheetSunday, sundaysOf, todayISO, yearOf } from '../lib/money'
import { downloadPdf } from '../lib/pdf'
import PersonField from '../components/PersonField'
import PayeeField from '../components/PayeeField'
import AttachViewer from '../components/AttachViewer'
import { expFiles, filesField } from '../lib/expFiles'
import { cacheImage } from '../lib/imageCache'
import { loanExpenseRows, loanFlows, type FundScope } from '../lib/fundScope'
import { useBalances } from '../lib/useBalances'
import { circulatingOnly } from '../lib/balances'
import { ownLent } from '../lib/loans'
import { isFundZone } from '../lib/funds'
import { ownLoanLines } from '../lib/weekLoans'
import { computeWeekWithdraw } from '../lib/useWeekWithdraw'
import { downloadBlankSheet } from '../lib/blankSheet'
import { deleteFile, getSync, listDir, putBinary } from '../lib/sync'
import type { ExpenseEntry } from '../lib/types'
import { computeLedger, rangeOf } from '../lib/weekLedger'

type Channel = ExpenseEntry['channel']
type Sub = Channel | 'total' | null
/** ค่าที่ระบบอ่านจากรูปมาใส่ในฟอร์มล่วงหน้า (ผู้ใช้ตรวจแล้วกดบันทึก) */
interface ExpInit { file: File; date?: string; amount?: number; desc?: string; who?: string; catId?: string; method?: 'cash' | 'transfer'; ref?: string; due?: string; note?: string }

const CH: Record<Channel, { n: number; title: string; dateLabel: string; whoLabel: string; add: string; hint: string; openLabel: string; doneLabel: string }> = {
  manual: { n: 1, title: 'บันทึกด้วยมือ', dateLabel: 'วันที่จ่าย', whoLabel: 'ผู้รับเงิน/ร้านค้า', add: '＋ บันทึก', hint: 'รายจ่ายที่จ่ายไปแล้ว บันทึกได้ทุกวัน ระบุวันที่ หมวดรายจ่าย และจ่ายด้วยเงินสดหรือโอน', openLabel: '', doneLabel: '' },
  bill: { n: 2, title: 'วางบิล', dateLabel: 'วันที่ในบิล', whoLabel: 'ผู้ออกบิล/ร้านค้า', add: '＋ วางบิล', hint: 'บิลที่ได้รับแต่ยังไม่จ่าย (เช่น ค่าไฟ ค่าน้ำ) แนบรูปบิลได้ — กด “จ่ายแล้ว” เมื่อจ่าย (ยอดนับเป็นรายจ่ายทันที ช่อง “ค้างจ่าย” จนกว่าจะจ่าย)', openLabel: 'ค้างจ่าย', doneLabel: '✓ จ่ายแล้ว' },
  advance: { n: 3, title: 'สำรองจ่าย', dateLabel: 'วันที่สำรองจ่าย', whoLabel: 'ผู้สำรองจ่าย', add: '＋ สำรองจ่าย', hint: 'ผู้รับใช้ออกเงินส่วนตัวไปก่อน แนบใบเสร็จได้ — กด “คืนเงินแล้ว” เมื่อคริสตจักรคืนเงิน (ยอดนับเป็นรายจ่ายทันที ช่อง “ค้างจ่าย” จนกว่าจะคืน)', openLabel: 'รอคืนเงิน', doneLabel: '✓ คืนเงินแล้ว' },
}
/** วันที่ของรายการในใบ: บันทึกมือ = วันที่จ่าย · บิล/สำรองจ่าย = วันที่จ่ายจริง · ค่าน้ำมันอัตโนมัติ = วันที่เดินทาง เสมอ (ไม่ย้ายตามวันที่จ่ายคืน) */
const effDate = (x: ExpenseEntry) => (x.channel === 'manual' || x.derived === 'fuel' ? x.date : (x.paidDate ?? x.date))
const byDateDesc = (a: ExpenseEntry, b: ExpenseEntry) => (effDate(a) < effDate(b) ? 1 : effDate(a) > effDate(b) ? -1 : b.updated - a.updated)

/** โหมด "จ่าย": 1 บันทึกด้วยมือ · 2 วางบิล · 3 สำรองจ่าย · 4 รวมจ่าย (หักลบกับรายรับในแท็บสรุป) */
export default function Pay({ month, year, fund, view, weekCtl, hideWeekBar, compact, fourTools }: { /** แถบไอคอนเล็ก 4 ปุ่มใต้ใบ (หน้ากองทุน) */ fourTools?: boolean; /** หน้ากองทุน: ใบรายเดือน “YYYY-MM” (แทนรายสัปดาห์) */ month?: string; year: number; /** หน้า “บันทึก”: แสดงเฉพาะแผ่นใบ + แถบเครื่องมือเล็ก (ไม่มีสแกน รายการใต้ใบ ช่องบันทึก 1–4) */ compact?: boolean; /** หน้า “บันทึก” (รับ+จ่ายในหน้าเดียว): ใช้สัปดาห์ร่วมกัน + ซ่อนแถบสัปดาห์ของตัวเอง */ weekCtl?: { sunday: string; set: (s: string) => void }; hideWeekBar?: boolean; /** ดูอย่างเดียว: แสดงเฉพาะใบเบิก-จ่ายเงินสดรายสัปดาห์ (ย้อนดูได้) ไม่มีปุ่มแก้ไข/โหมดอื่น */ view?: boolean; /** หน้ากองทุน: จ่ายของกองทุนนี้เท่านั้น (แยกจากบัญชีหมุนเวียนโดยสิ้นเชิง) — balance = ยอดคงเหลือกองทุน */ fund?: FundScope }) {
  const role = useRole()
  const expRaw = useExpenses(year)
  const fuelItems = useFuelExpenses(year) // ค่าน้ำมันรถส่วนตัวที่ระบบคำนวณให้ (ค้างจ่าย/รอคืนเงิน) — แก้ไม่ได้ ทำได้แค่กดจ่ายคืนแล้ว
  const fuelPaid = useFuelPaid()
  const subsOn = !!fund?.subs?.length
  const fcat = subsOn ? fund?.sub ?? 'all' : 'all'
  const inSub = (x: { subId?: string }) => fcat === 'all' || (x.subId ?? '') === fcat
  /** รายจ่ายของกองทุนที่มีหมวด: ใหม่ต้องมีหมวด (ติดหมวดที่เลือกอยู่) · จ่ายเกินยอดหมวดต้องยืนยัน */
  const exp = {
    ...expRaw,
    items: [...expRaw.items, ...fuelItems],
    remove: (id: string) => { if (id.startsWith('fuel:')) { alert('รายการค่าน้ำมันอัตโนมัติลบ/แก้ตรงนี้ไม่ได้ — ปรับที่รายการเดินทาง/เช็คอินต้นทาง'); return false } return expRaw.remove(id) },
    put: (xs0: ExpenseEntry[]) => {
      const dv = xs0.filter((x) => x.derived === 'fuel')
      const xs = xs0.filter((x) => x.derived !== 'fuel')
      if (dv.length) { const ok = fuelPaid.put(dv.map((x) => ({ id: x.id, paidDate: x.paidDate ?? '', deleted: !(x.status === 'paid' && x.paidDate), updated: 0 }))); if (xs.length === 0) return ok }
      if (!subsOn || !fund) return expRaw.put(xs)
      if (xs.some((x) => x.subId && fund.lockedSubs?.includes(x.subId))) { alert('กิจกรรมนี้ปิดแล้ว — บันทึกหรือแก้รายการไม่ได้ (เปิดกิจกรรมอีกครั้งก่อน)'); return false }
      const out: ExpenseEntry[] = []
      for (const x of xs) {
        if (x.subId !== undefined || expRaw.items.some((i) => i.id === x.id)) { out.push(x); continue }
        if (fcat === 'all') { alert('เลือกหมวดของกองทุนก่อนบันทึกรายจ่าย (แถบ “หมวด” ด้านบน) — ไม่เลือกหมวดจะบันทึกไม่ได้'); return false }
        out.push(fcat ? { ...x, subId: fcat } : x)
      }
      const need: Record<string, number> = {}
      for (const x of out) if (!expRaw.items.some((i) => i.id === x.id)) need[x.subId ?? ''] = (need[x.subId ?? ''] ?? 0) + x.amount
      for (const [k, v] of Object.entries(need)) {
        const bal = fund.subBal?.[k] ?? 0
        if (v > bal && !confirm(`${k ? fund.subs?.find((q) => q.id === k)?.name ?? 'หมวดนี้' : 'ส่วนกลาง'} มีเงินคงเหลือ ${fmtBaht(bal)} บาท แต่จะจ่าย ${fmtBaht(v)} บาท (เกินยอดที่มี)\nบันทึกต่อหรือไม่?`)) return false
      }
      return expRaw.put(out)
    },
  }
  const passbook = usePassbook(year)
  const cats = useExpenseCats()
  const vouchers = useVouchers(year)
  const lines = useBudgetLines(year)
  const funds = useFunds()
  const entries = useBudgetEntries(year)
  const income = useIncome(year)
  const rounds = useRounds(year)
  const types = useIncomeTypes()
  const { settings } = useSettings()
  const canWrite = can(role, 'voucherPay')
  const [sub, setSub] = useState<Sub>(null)
  const [form, setForm] = useState<{ entry: ExpenseEntry | null; channel: Channel } | null>(null)
  const [scanFiles, setScanFiles] = useState<File[] | null>(null) // สแกนใบเบิก-จ่ายเงินสดที่เขียนมือไว้
  const [rowEdit, setRowEdit] = useState<{ entry: ExpenseEntry | null } | null>(null)
  const [viewer, setViewer] = useState<{ files: { path: string; name: string }[]; title: string } | null>(null)
  const [flow, setFlow] = useState<{ channel: Channel; file?: File } | null>(null)
  const [payFor, setPayFor] = useState<ExpenseEntry | null>(null)
  const [scope, setScope] = useState<'week' | 'year'>('year')
  const sundays = useMemo(() => sundaysOf(year), [year])
  const [sundayOwn, setSundayOwn] = useState(() => { const s = sheetSunday(todayISO()); return sundays.includes(s) ? s : (sundays.filter((d) => d <= todayISO()).pop() ?? sundays[0]) })
  const sunday = weekCtl ? weekCtl.sunday : sundayOwn
  const setSunday = weekCtl ? weekCtl.set : setSundayOwn
  const [allWeeks, setAllWeeks] = useState(true)
  const paperRef = useRef<HTMLDivElement>(null)
  const [pdfBusy, setPdfBusy] = useState(false)

  // บัญชีหมุนเวียนเท่านั้น: รายจ่ายของกองทุน (จ่ายจากกองทุน) อยู่ที่หน้ากองทุน ไม่แสดง/แก้/ลบที่นี่
  const fid = fund?.id
  const all = useMemo(() => [...exp.items].filter((x) => (fid ? x.fundId === fid && inSub(x) : !x.fundId)).sort(byDateDesc), [exp.items, fid, fcat])
  // รับ/จ่ายที่ใช้คำนวณใบสรุป: บัญชีหมุนเวียน = ตามปกติ · หน้ากองทุน = เฉพาะรายรับของกองทุนนั้นกับรายจ่ายที่จ่ายจากกองทุนนั้น (withFunds)
  const ledgerArgs = (range: { from: string; to: string }) => fid
    ? { range, income: income.items.filter((x) => x.typeId === fid && inSub(x)), rounds: [], vouchers: [], lines: [], funds: [], entries: [], types: types.list.filter((t) => t.id === fid), cats: cats.list, expenses: exp.items.filter((x) => x.fundId === fid && inSub(x)), passbook: [], withFunds: true }
    : { range, income: income.items.filter((x) => !isFundZone(x)), rounds: rounds.items, vouchers: vouchers.items, lines: lines.items, funds: funds.items, entries: entries.items, types: types.list, cats: cats.list, expenses: exp.items, passbook: passbook.items }
  // สรุป 3 กรอบใต้ใบ: รับ/จ่ายของสัปดาห์ (ทุกช่องทาง เฉพาะเงินหมุนเวียน) + เงินหมุนเวียนคงเหลือ ณ สิ้นสัปดาห์ (ไม่เกินวันนี้)
  const dataKey = [passbook.items, income.items, rounds.items, vouchers.items, lines.items, funds.items, entries.items, types.list, cats.list, exp.items]
  const weekL = useMemo(() => computeLedger(ledgerArgs(month ? rangeOf('month', year, { month: Number(month.slice(5, 7)) }) : rangeOf('week', year, { sunday }))), [year, sunday, month, fid, ...dataKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // สรุปสุทธิ (รับ − จ่าย เงินหมุนเวียน) ของเดือนและปีที่สัปดาห์นี้อยู่
  const monthNo = Number(sunday.slice(5, 7))
  const weekRange = month ? rangeOf('month', year, { month: Number(month.slice(5, 7)) }) : rangeOf('week', year, { sunday })
  // เงินยืม/คืนของกองทุนนี้ (ถ้ามี) นับเป็นเงินเข้า/ออกของช่วงนั้นด้วย — ให้ตรงกับแถวในใบและยอดคงเหลือกองทุน
  const netOf = (L: typeof weekL, r: { from: string; to: string }) => { const lf = loanFlows(fund, r.from, r.to); return L.inSum.cash + L.inSum.transfer - L.outSum.cash - L.outSum.transfer - L.outSum.pending + lf.inn - lf.out }
  const ledgerOf = (range: { from: string; to: string }) => computeLedger(ledgerArgs(range))
  const netMonth = useMemo(() => netOf(ledgerOf(rangeOf('month', year, { month: monthNo })), rangeOf('month', year, { month: monthNo })), [year, monthNo, fid, ...dataKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const netYear = useMemo(() => netOf(ledgerOf(rangeOf('year', year)), rangeOf('year', year)), [year, fid, ...dataKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const asOf = sunday <= todayISO() ? sunday : todayISO()
  const { balances: bal } = useBalances(year, asOf)
  const loansAll = useLoans()
  const fundWd = useFundDeposits()
  // เงินเข้ากองทุนในสัปดาห์ → มีรายจ่ายโอนออกเท่ากัน ชื่อกองทุนเดียวกัน ในตารางทันที (แสดงอย่างเดียว ไม่นับซ้ำเป็นรายจ่ายจริง)
  const wd = useMemo(() => fid ? null : computeWeekWithdraw({ expenses: exp.items, income: income.items, rounds: rounds.items, passbook: passbook.items, types: types.list, cats: cats.list, loans: loansAll.items, fundWd: fundWd.items }, year, sunday), [fid, fundWd.items, exp.items, income.items, rounds.items, passbook.items, types.list, cats.list, loansAll.items, year, sunday]) // ชุดคำนวณเดียวกับหน้า เตรียมเบิก
  const fundOut = wd ? wd.fund : []
  const fundRowsE: ExpenseEntry[] = fundOut.map((f, i) => ({ id: `fx:${i}`, channel: 'manual', date: sunday, amount: f.amount, desc: f.name, status: 'paid', updated: 1e15 + i }) as ExpenseEntry)
  const inWeek = (x: ExpenseEntry) => (month ? effDate(x).startsWith(month) : sheetSunday(effDate(x)) === sunday)
  const of = (c: Channel) => all.filter((x) => x.channel === c && (allWeeks || inWeek(x)))
  const ofAll = (c: Channel) => all.filter((x) => x.channel === c)
  // แถวในใบเบิก-จ่ายเงินสด: รายการบันทึกด้วยมือ + วางบิล/สำรองจ่าย (หมายเหตุขึ้นว่า วางบิล/สำรองจ่าย · ชื่อผู้นำบิลมาเบิก/ผู้สำรอง · รอเบิก)
  const sheetOf = (x: ExpenseEntry): ExpenseEntry => x.channel === 'manual' ? x : { ...x, date: effDate(x), biller: x.biller || (x.channel === 'advance' ? x.who : undefined), who: x.channel === 'bill' ? x.who : undefined, requester: [x.channel === 'bill' ? 'วางบิล' : 'สำรองจ่าย', x.status === 'open' ? 'รอจ่าย' : ''].filter(Boolean).join(' · ') }
  const weekAll = all.filter(inWeek)
  const fundNm = (id?: string) => (id === 'own' ? 'เงินหมุนเวียน' : types.byId(id ?? '')?.name ?? 'กองทุน')
  const loanLines = fid ? [] : ownLoanLines(loansAll.items, fundNm, weekRange.from, weekRange.to)
  const pendingBills = wd ? wd.circ : [...weekAll.filter((x) => x.status === 'open' || (x.channel === 'manual' && x.amount > 0 && !x.reimbursed)).map((x) => ({ desc: x.desc, person: x.biller || x.who || '', kind: x.channel, amount: x.amount })), ...loanLines]
  const weekLoan = loanFlows(fund, weekRange.from, weekRange.to)
  const weekSummary = { inn: { ...weekL.inSum, cash: weekL.inSum.cash + weekLoan.inn }, funds: fundOut, pending: pendingBills, out: { ...weekL.outSum, cash: weekL.outSum.cash + weekLoan.out }, balance: fund ? fund.balance : circulatingOnly(bal, loansAll.items), asOf, net: { week: netOf(weekL, weekRange), month: netMonth, year: netYear }, ...(fid ? {} : { lent: ownLent(loansAll.items, asOf) }), ...(fund ? { scopeName: fund.name } : {}) }
  /** เพิ่ม/แก้ชื่อ/ลบรายการจ่าย จากฟอร์มและป๊อปอัพ — ข้อมูลชุดเดียวกับ ตั้งค่า › รายการจ่าย */
  const expOps = can(role, 'settings') ? {
    add: (name: string) => { const g = makeExpenseGroup(cats.list, name); if (typeof g === 'string') return { error: g }; return cats.put([g]) ? { id: g.id } : { error: 'สิทธิ์ของท่านเพิ่มไม่ได้' } },
    rename: (id: string, cur: string) => { const n = prompt('แก้ชื่อรายการ', cur)?.trim(); const x = cats.byId(id); if (n && x && n !== cur) cats.put([{ ...x, name: n }]) },
    remove: (id: string, nm: string) => { if (confirm(`ลบ “${nm}” ออกจากรายการจ่าย?\n(รายจ่ายที่บันทึกไว้แล้วยังอยู่ แต่จะไม่มีหมวด)`)) cats.remove(id) },
  } : undefined
  const catName = (id?: string) => { const c = id ? cats.byId(id) : undefined; return c ? `${c.code} ${c.name}` : 'ยังไม่ระบุหมวด' }
  const L = useMemo(() => computeLedger(ledgerArgs(rangeOf(scope === 'year' ? 'year' : 'week', year, { sunday }))), [year, sunday, scope, fid, ...dataKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const pending = (c: Channel) => ofAll(c).filter((x) => x.status === 'open')
  const sum = (xs: ExpenseEntry[]) => xs.reduce((s, x) => s + x.amount, 0)

  /** ลบรูปที่แนบออกจาก repo ข้อมูลด้วย (ถ้าทำไม่ได้ ไม่เป็นไร — รายการถูกลบแล้ว) */
  const dropFile = async (path?: string) => {
    const cfg = getSync()
    if (!path || !cfg) return
    try {
      const f = (await listDir(cfg, path.slice(0, path.lastIndexOf('/')))).find((x) => x.path === path)
      if (f) await deleteFile(cfg, f.path, f.sha, 'บิล/ใบเสร็จที่ลบ')
    } catch { /* ignore */ }
  }
  /** แนบรูปบิล/สลิปเป็นหลักฐาน: อัปโหลดขึ้น repo ข้อมูล (ไม่ได้ซิงก์ = เก็บเฉพาะชื่อไฟล์ ไม่มีรูป) */
  const uploadPic = async (file: File) => {
    const cfg = getSync()
    if (!cfg) return { path: '', name: file.name }
    const { data, ext } = await compressImage(file)
    const path = `attachments/${year}/exp-${Date.now().toString(36)}.${ext}`
    await putBinary(cfg, path, data, 'บิล/ใบเสร็จ')
    void cacheImage(path, data)
    return { path, name: file.name }
  }
  const del = (x: ExpenseEntry) => { if (confirm(`ลบรายการ ${x.desc || catName(x.catId)} ${fmtBaht(x.amount)} ?`) && exp.remove(x.id)) for (const f of expFiles(x)) void dropFile(f.path) }

  const weekDefaultDate = (() => { const t = todayISO(); if (month) return t.startsWith(month) ? t : `${month}-01`; return sheetSunday(t) === sunday ? t : sunday })()
  const card = (x: ExpenseEntry) => (
    <li key={x.id} style={{ display: 'block', padding: '0.4rem 0', borderBottom: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <span className="grow">
          <b>{x.desc || catName(x.catId)}</b><br />
          <span className="small muted">{CH[x.channel].dateLabel} {fmtDate(x.date)}{x.who ? ` · ${x.who}` : ''} · {catName(x.catId)}{expFiles(x).length ? ` · 📎${expFiles(x).length > 1 ? expFiles(x).length : ''}` : ''}</span><br />
          {x.channel === 'manual'
            ? <span className="small muted">จ่ายด้วย{x.method === 'transfer' ? 'โอน' : 'เงินสด'}</span>
            : x.status === 'open'
              ? <span className="badge badge--gold">{CH[x.channel].openLabel}{x.due ? ` · ครบกำหนด ${fmtDate(x.due)}` : ''}</span>
              : <span className="badge">{x.channel === 'bill' ? 'จ่ายแล้ว' : 'คืนเงินแล้ว'} {x.paidDate ? fmtDate(x.paidDate) : ''} · {x.method === 'transfer' ? 'โอน' : 'เงินสด'}</span>}
        </span>
        <b className="num">{fmtBaht(x.amount)}</b>
      </div>
      {canWrite && (
        <span className="row" style={{ gap: 8, marginTop: 6 }}>
          {x.channel !== 'manual' && x.status === 'open' && <button type="button" className="mini" onClick={() => setPayFor(x)}>{CH[x.channel].doneLabel}</button>}
          {x.derived ? <span className="small muted">⛽ ระบบคำนวณจากการเดินทาง (แก้ที่ต้นทาง)</span> : <><button type="button" className="mini" onClick={() => setForm({ entry: x, channel: x.channel })}>✎ แก้ไข</button>
          <button type="button" className="mini" onClick={() => del(x)}>🗑️ ลบ</button></>}
        </span>
      )}
    </li>
  )

  const panel = (c: Channel) => {
    const xs = of(c)
    const open = pending(c)
    return (
      <section className="card no-print" role="tabpanel" aria-label={CH[c].title}>
        <h2>{CH[c].n} · {CH[c].title}</h2>
        {c === 'manual' && (
          <div className="capbar"><div className="capbar__row">
            <button type="button" className="act-btn" aria-label="ดาวน์โหลดใบเบิก-จ่ายเงินสด (เปล่า)" onClick={() => void downloadBlankSheet('voucher', settings.churchName.split(' ')[0], sunday)}><span className="act-btn__ico" aria-hidden="true">⬇️</span><span>ดาวน์โหลดใบเบิก</span></button>
            {canWrite && <>
              <label className="act-btn"><span className="act-btn__ico" aria-hidden="true">📎</span><span>แนบสลิป/บิล</span><input type="file" accept="image/*" aria-label="แนบไฟล์สลิปหรือบิล" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFlow({ channel: 'manual', file: f }) }} /></label>
              <label className="act-btn"><span className="act-btn__ico" aria-hidden="true">📷</span><span>ถ่ายรูปบิล</span><input type="file" accept="image/*" capture="environment" aria-label="ถ่ายรูปสลิปหรือบิล" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFlow({ channel: 'manual', file: f }) }} /></label>
            </>}
            {canWrite && <button type="button" className="act-btn" onClick={() => setForm({ entry: null, channel: c })}><span className="act-btn__ico" aria-hidden="true">✍️</span><span>บันทึกแบบละเอียด</span></button>}
          </div></div>
        )}
        {canWrite && (c === 'manual'
          ? null
          : <CaptureBar noun={c === 'bill' ? 'บิล' : 'ใบเสร็จ'} downloads={c === 'advance' ? [{ label: 'ใบเบิก-จ่ายเงินสด (เปล่า)', run: () => downloadBlankSheet('voucher', settings.churchName.split(' ')[0], sunday) }] : undefined} onFile={(file) => setFlow({ channel: c, file })}><button type="button" className="mini" onClick={() => setFlow({ channel: c })} style={{ marginTop: 6 }}>✍️ กรอกเอง (ไม่มีรูป)</button></CaptureBar>)}
        <p className="muted small">{CH[c].hint}</p>
        {c !== 'manual' && (
          <div className="row row--between" style={{ margin: '0.4rem 0' }}>
          <b>{xs.length} รายการ · รวม {fmtBaht(sum(xs))}</b>
          {(allWeeks || ofAll(c).length > xs.length) && <button type="button" className="mini" onClick={() => setAllWeeks(!allWeeks)}>{allWeeks ? 'เฉพาะสัปดาห์นี้' : `ดูทุกสัปดาห์ (อีก ${ofAll(c).length - xs.length})`}</button>}
        </div>
        )}
        {c !== 'manual' && open.length > 0 && <p><span className="badge badge--gold">{CH[c].openLabel} {open.length} · {fmtBaht(sum(open))}</span></p>}
        {c === 'manual'
          ? <ManualExpense subs={fund?.pickSubs ?? fund?.subs} acts={fund?.acts} subOps={fund?.subOps} subsOnly={fund?.subsOnly} defaultSub={fcat === 'all' ? (fund?.subs?.[0]?.id ?? '') : fcat} cats={cats.list} onManage={expOps} entries={ofAll('manual').filter(inWeek)} canWrite={canWrite} defaultDate={weekDefaultDate} onAdd={(e) => exp.put([fid ? { ...e, fundId: fid } : e])} onEdit={(x) => setForm({ entry: x, channel: 'manual' })} onDelete={del} />
          : xs.length === 0 ? <p className="muted small">ยังไม่มีรายการ</p> : <ul className="list">{xs.map(card)}</ul>}
      </section>
    )
  }
  const tab = (k: Exclude<Sub, null>, n: number, label: string, badge?: number) => (
    <button type="button" role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}><i className="dot">{n}</i><span>{label}{badge ? ` (${badge})` : ''}</span></button>
  )

  if (view) {
    return (
      <>
        {!hideWeekBar && <WeekBar sunday={sunday} sundays={sundays} onChange={setSunday} />}
        <div className="no-print"><VoucherPaper hideFundSheet church={settings.churchName.split(' ')[0]} fundRows={fundRowsE} entries={can(role, 'detail') ? [...weekAll.map(sheetOf)] : [...maskExpenses(weekAll.map(sheetOf))]} sunday={sunday} summary={can(role, 'detail') ? weekSummary : { ...weekSummary, pending: maskPending(weekSummary.pending) }} noDownload={!fourTools} fourTools={fourTools} noBalance={!canSeeBalances(role)} onFileClick={(x) => expFiles(x).length > 0 && setViewer({ files: expFiles(x), title: [x.desc, x.biller || x.who].filter(Boolean).join(' · ') })} /></div>
        {viewer && <AttachViewer title={viewer.title} files={viewer.files} onClose={() => setViewer(null)} />}
      </>
    )
  }
  return (
    <>
      {!hideWeekBar && <WeekBar sunday={sunday} sundays={sundays} onChange={setSunday} />}
      <div className="no-print">
        <VoucherPaper church={settings.churchName.split(' ')[0]} fundRows={fundRowsE} scope={fund ? `${fund.name}${fund.subLabel ? ` · ${fund.subLabel}` : ''}` : undefined} entries={[...weekAll.map(sheetOf), ...(fund && (fcat === 'all' || fcat === '') ? loanExpenseRows(fund).filter((x) => (month ? x.date.startsWith(month) : sheetSunday(x.date) === sunday)) : [])]} sunday={sunday} headingText={month ? monthHeading(month) : undefined} summary={month ? { ...weekSummary, period: 'month' as const } : weekSummary} withShare={compact} fourTools={fourTools} onScan={canWrite && !fid && !compact ? setScanFiles : undefined} onFileClick={(x) => expFiles(x).length > 0 && setViewer({ files: expFiles(x), title: [x.desc, x.biller || x.who].filter(Boolean).join(' · ') })} onRowClick={canWrite ? (x) => { if (x && /^(fx:|l[nrbq]:)/.test(x.id)) return; const o = x && all.find((e) => e.id === x.id); if (o?.derived) { if (o.status === 'open') setPayFor(o); return } if (o && o.channel !== 'manual') setForm({ entry: o, channel: o.channel }); else setRowEdit({ entry: o ?? null }) } : undefined} />
        {canWrite && !fid && !compact && <p className="muted small sheethint">แตะแถวในใบเพื่อแก้ไข หรือแตะแถวว่างเพื่อเพิ่มรายการ · เปลี่ยนสัปดาห์ด้วยลูกศรด้านบน ใบจะเปลี่ยนตาม</p>}
        {!fid && !compact && <SheetEntryList title="รายการในใบนี้ (เรียงตามวันที่)" canWrite={canWrite} items={weekAll.map(sheetOf).map((x) => ({ id: x.id, date: x.date, updated: x.updated, title: x.desc || catName(x.catId), sub: [x.requester || x.note, x.biller ? `ผู้วางบิล ${x.biller}` : '', x.who ? `ผู้รับเงิน ${x.who}` : '', expFiles(x).length ? '📎' : ''].filter(Boolean).join(' · '), amount: x.amount }))}
          onEdit={(id) => { const x = all.find((e) => e.id === id); if (!x || x.derived) return; if (x.channel === 'manual') setRowEdit({ entry: x }); else setForm({ entry: x, channel: x.channel }) }} onDelete={(id) => { const x = all.find((e) => e.id === id); if (x && !x.derived) del(x) }} />}
      </div>
      {viewer && <AttachViewer title={viewer.title} files={viewer.files} onClose={() => setViewer(null)} />}
      {scanFiles && <VoucherScan files={scanFiles} from={addDays(sunday, -6)} to={sunday} sunday={sunday} year={year} cats={cats.list} existing={all} fundId={fid} onClose={() => setScanFiles(null)} onSave={(es) => { const ok = exp.put(es); if (ok) { const w = sheetSunday(es[0].date); if (sundays.includes(w)) setSunday(w) } return ok }} />}
      {rowEdit && <ExpenseRowEditor fundItems={fund?.outItems} subs={fund?.pickSubs ?? fund?.subs} acts={fund?.acts} subOps={fund?.subOps} subsOnly={fund?.subsOnly} defaultSub={fcat === 'all' ? (fund?.subs?.[0]?.id ?? '') : fcat} onManage={fund ? fund.outOps : expOps} onUpload={uploadPic} onDropFile={(p) => void dropFile(p)} entry={rowEdit.entry} cats={cats.list} defaultDate={weekDefaultDate} onClose={() => setRowEdit(null)} onDelete={del}
        onSave={(e) => { if (yearOf(e.date) !== year) return `วันที่ต้องอยู่ในปี ${year + 543} (เปลี่ยนปีบัญชีที่มุมขวาบนก่อน)`; if (!exp.put([fid ? { ...e, fundId: fid } : e])) return 'สิทธิ์ของท่านบันทึกไม่ได้'; const w = sheetSunday(e.date); if (sundays.includes(w)) setSunday(w); return null }} />}
      {!fid && !compact && <div className="subtabs subtabs--out no-print" role="tablist" aria-label="ช่องบันทึกรายจ่าย">
        {tab('manual', 1, 'บันทึกด้วยมือ', of('manual').length)}
        {tab('bill', 2, 'วางบิล', of('bill').length)}
        {tab('advance', 3, 'สำรองจ่าย', of('advance').length)}
        {tab('total', 4, 'รวมจ่าย')}
      </div>}

      {sub === 'manual' && panel('manual')}
      {sub === 'bill' && panel('bill')}
      {sub === 'advance' && panel('advance')}

      {sub === 'total' && (
        <section className="card" role="tabpanel" aria-label="รวมจ่าย">
          <div className="no-print" style={{ display: 'grid', gap: 8 }}>
            <div className="seg" role="group" aria-label="ช่วงของใบสรุป">
              <button type="button" className={scope === 'week' ? 'on' : ''} onClick={() => setScope('week')}>สัปดาห์ที่เลือก</button>
              <button type="button" className={scope === 'year' ? 'on' : ''} onClick={() => setScope('year')}>ทั้งปี {year + 543}</button>
            </div>
            <div className="grid2">
              <button type="button" className="btn btn--gold" disabled={pdfBusy} onClick={async () => {
                if (!paperRef.current) return
                setPdfBusy(true)
                try { await downloadPdf(paperRef.current, `expense-${scope === 'year' ? year + 543 : sunday}.pdf`, { fullPage: true }) } catch (e) { console.error('pdf', e); alert('สร้างไฟล์ PDF ไม่สำเร็จ — ลองกด “พิมพ์” แล้วเลือกบันทึกเป็น PDF แทน') }
                setPdfBusy(false)
              }}>{pdfBusy ? 'กำลังสร้าง PDF…' : '⬇️ ดาวน์โหลด PDF'}</button>
              <button type="button" className="btn btn--ghost" onClick={() => window.print()}>🖨️ พิมพ์</button>
            </div>
            {(pending('bill').length > 0 || pending('advance').length > 0) && (
              <p className="note">นับเป็นรายจ่ายแล้ว (ช่อง “ค้างจ่าย”) แต่เงินยังไม่ออก — ต้องเตรียมเบิก {fmtBaht(sum(pending('bill')) + sum(pending('advance')))}: วางบิลค้างจ่าย {pending('bill').length} รายการ ({fmtBaht(sum(pending('bill')))}) · สำรองจ่ายรอคืนเงิน {pending('advance').length} รายการ ({fmtBaht(sum(pending('advance')))}) — เมื่อกด “จ่ายแล้ว/คืนเงินแล้ว” จะย้ายเข้าเงินสด/โอน</p>
            )}
          </div>
          <ScaledPage ref={paperRef} className="a4page a4page--doc a4page--exp">
            <>
          <header className="paper__head">
            <p className="muted small">{settings.churchName}</p>
            <h2 id="h-pay">รวมจ่ายประจำสัปดาห์</h2>
            <p>{scope === 'year' ? `ประจำปี ${year + 543} (รวมทุกสัปดาห์)` : `ประจำวันอาทิตย์ที่ ${fmtDateLong(sunday).replace('วันอาทิตย์ที่ ', '')}`}</p>
            {scope === 'week' && <p className="muted small">จ่ายระหว่างวันที่ {fmtDate(addDays(sunday, -6))} – {fmtDate(sunday)}</p>}
          </header>
          <LedgerTable labels={['หมวดรายจ่าย', 'รายการ', 'จำนวนโอน']} rows={L.outRows} total="รวมทั้งสิ้น" tone="out" minRows={0} pendingCol />
          <div className="sign" style={{ display: 'grid' }}>
            <div>ผู้จัดทำรายงาน (ผู้บันทึกบัญชี)<br /><span className="small">วันที่ ........../........../..........</span></div>
            <div>ผู้ตรวจสอบ<br /><span className="small">วันที่ ........../........../..........</span></div>
            <div>ผู้รับรอง (ผู้ปกครอง/ประธาน)<br /><span className="small">วันที่ ........../........../..........</span></div>
          </div>
            </>
          </ScaledPage>
          <p className="muted small no-print" style={{ textAlign: 'center' }}>แตะที่หน้ากระดาษเพื่อขยาย (แตะอีกครั้งเพื่อย่อ) หรือหมุนจอเป็นแนวนอน · พิมพ์/ดาวน์โหลดได้ขนาด A4 เต็มหน้า</p>
        </section>
      )}

      {flow && <ExpenseFlow year={year} fundId={fid} channel={flow.channel} initialFile={flow.file} exp={exp} onClose={() => setFlow(null)} />}
      {form && <ExpenseForm year={year} fundId={fid} entry={form.entry} channel={form.channel} exp={exp} onClose={() => setForm(null)} onDropFile={(p) => void dropFile(p)} />}
      {payFor && <MarkPaid entry={payFor} exp={exp} onClose={() => setPayFor(null)} />}
    </>
  )
}

/** ฟอร์มรายจ่าย: ใช้ร่วมกัน 3 ช่องทาง (ต่างกันที่ป้ายชื่อ/ช่องวันครบกำหนด/สถานะ/รูปแนบ) */
function ExpenseForm({ year, fundId, entry, channel, exp, onClose, init, onDropFile }: { year: number; fundId?: string; entry: ExpenseEntry | null; channel: Channel; exp: ReturnType<typeof useExpenses>; onClose: () => void; init?: ExpInit; onDropFile?: (path: string) => void }) {
  const cats = useExpenseCats()
  const c = CH[channel]
  const today = yearOf(todayISO()) === year ? todayISO() : `${year}-01-01`
  const [date, setDate] = useState(entry?.date ?? init?.date ?? today)
  const [who, setWho] = useState(entry?.who ?? init?.who ?? '')
  const [biller, setBiller] = useState(entry?.biller ?? '')
  const [catId, setCatId] = useState(entry?.catId ?? init?.catId ?? '')
  const [desc, setDesc] = useState(entry?.desc ?? init?.desc ?? '')
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? init?.amount ?? null)
  const [method, setMethod] = useState<'cash' | 'transfer'>(entry?.method ?? init?.method ?? 'cash')
  const [due, setDue] = useState(entry?.due ?? init?.due ?? '')
  const [status, setStatus] = useState<'open' | 'paid'>(channel === 'manual' ? 'paid' : (entry?.status ?? 'open'))
  const [paidDate, setPaidDate] = useState(entry?.paidDate ?? today)
  const [note, setNote] = useState(entry?.note ?? init?.note ?? '')
  const [ref, setRef] = useState(entry?.ref ?? init?.ref ?? '')
  const [kept, setKept] = useState(() => expFiles(entry))
  const [picks, setPicks] = useState<File[]>(() => (init?.file ? [init.file] : []))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (yearOf(date) !== year) return setErr(`วันที่ต้องอยู่ในปี ${year + 543} (เปลี่ยนปีบัญชีที่มุมขวาบนก่อน)`)
    if (!amount || amount <= 0) return setErr('ใส่จำนวนเงินมากกว่า 0')
    const name = desc.trim() || (catId ? cats.byId(catId)?.name ?? '' : '')
    if (!name) return setErr('เลือกหมวดรายจ่ายหรือพิมพ์ชื่อรายการ')
    if (status === 'paid' && yearOf(paidDate) !== year && channel !== 'manual') return setErr(`วันที่จ่ายต้องอยู่ในปี ${year + 543}`)
    const files = [...kept]
    if (picks.length) {
      const cfg = getSync()
      if (cfg) {
        setBusy(true)
        try {
          for (const pf of picks) {
            const { data, ext } = await compressImage(pf)
            const path = `attachments/${year}/exp-${Date.now().toString(36)}${files.length}.${ext}`
            await putBinary(cfg, path, data, 'บิล/ใบเสร็จ')
            void cacheImage(path, data)
            files.push({ path, name: pf.name })
          }
        } catch (e) { setBusy(false); return setErr(e instanceof Error ? e.message : 'แนบรูปไม่สำเร็จ') }
        setBusy(false)
      } else for (const pf of picks) files.push({ path: '', name: pf.name })
    }
    const rec: ExpenseEntry = {
      id: entry?.id ?? newId('ex'), channel, date, amount, desc: name, status, method, ...((fundId ?? entry?.fundId) ? { fundId: fundId ?? entry?.fundId } : {}),
      ...(catId ? { catId } : {}), ...(who.trim() ? { who: who.trim() } : {}), ...(biller ? { biller } : {}), ...(due && channel === 'bill' ? { due } : {}),
      ...(status === 'paid' ? { paidDate: channel === 'manual' ? date : paidDate } : {}), ...(note.trim() ? { note: note.trim() } : {}), ...(ref.trim() ? { ref: ref.trim() } : {}), ...filesField(files), ...(entry?.requester ? { requester: entry.requester } : {}), ...(entry?.reimbursed ? { reimbursed: entry.reimbursed } : {}), updated: 0,
    }
    if (exp.put([rec])) {
      for (const o of expFiles(entry)) if (o.path && !kept.some((k) => k.path === o.path)) void onDropFile?.(o.path)
      onClose()
    }
  }
  return (
    <Sheet title={init ? `ตรวจและยืนยัน${c.title}` : `${entry ? 'แก้ไข' : ''}${c.title}`} onClose={onClose}>
      {init && <LocalImage file={init.file} alt="รูปที่แนบ" />}
      <div className="field"><label htmlFor="e-date">{c.dateLabel}</label><input id="e-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="field"><label htmlFor="e-cat">หมวดรายจ่าย (เลือกจากรายการ)</label>
        <select id="e-cat" className="input" value={catId} onChange={(e) => { setCatId(e.target.value); const x = cats.byId(e.target.value); if (x && !desc.trim()) setDesc(x.name) }}>
          <option value="">— ยังไม่ระบุหมวด —</option>
          <CatOptions groups={cats.groups} itemsOf={cats.itemsOf} />
        </select>
      </div>
      <div className="field"><label htmlFor="e-desc">รายการ</label><input id="e-desc" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="เช่น ค่าไฟฟ้า ก.ย. 69" /></div>
      <div className="field"><label htmlFor="e-amt">จำนวนเงิน (บาท)</label><MoneyInput id="e-amt" value={amount} onChange={setAmount} /></div>
      {channel === 'manual' ? (
        <div className="seg" role="group" aria-label="จ่ายด้วย">
          <button type="button" className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>เงินสด</button>
          <button type="button" className={method === 'transfer' ? 'on' : ''} onClick={() => setMethod('transfer')}>โอนเงิน</button>
        </div>
      ) : (
        <>
          {channel === 'bill' && <div className="field"><label htmlFor="e-due">วันครบกำหนดจ่าย (ไม่บังคับ)</label><input id="e-due" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>}
          <div className="field"><label htmlFor="e-status">สถานะ</label>
            <select id="e-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as 'open' | 'paid')}>
              <option value="open">{c.openLabel} (นับเป็นรายจ่ายค้างจ่าย)</option>
              <option value="paid">{channel === 'bill' ? 'จ่ายแล้ว' : 'คืนเงินแล้ว'}</option>
            </select>
          </div>
          {status === 'paid' && (
            <>
              <div className="field"><label htmlFor="e-paid">วันที่{channel === 'bill' ? 'จ่าย' : 'คืนเงิน'}</label><input id="e-paid" className="input" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} /></div>
              <div className="seg" role="group" aria-label="จ่ายด้วย">
                <button type="button" className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>เงินสด</button>
                <button type="button" className={method === 'transfer' ? 'on' : ''} onClick={() => setMethod('transfer')}>โอนเงิน</button>
              </div>
            </>
          )}
        </>
      )}
      <PersonField id="e-biller" value={biller} onChange={setBiller} label={channel === 'advance' ? 'ผู้สำรองจ่าย (เลือกจากรายชื่อ)' : channel === 'bill' ? 'ผู้วางบิล (เลือกจากรายชื่อ)' : 'ผู้วางบิล / ผู้สำรองจ่าย (ถ้ามี)'} />
      <PayeeField id="e-who" label={c.whoLabel} value={who} onChange={setWho} />
      <div className="field"><label htmlFor="e-file">รูป{channel === 'bill' ? 'บิล' : 'สลิป/ใบเสร็จ'} (เลือกได้หลายรูป · ไม่บังคับ){kept.length + picks.length > 0 ? ` — ${kept.length + picks.length} รูป` : ''}</label>
        <input id="e-file" className="input" type="file" accept="image/*" multiple onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) setPicks((p) => [...p, ...fs]) }} />
        <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
          {kept.map((k) => <div key={k.path || k.name} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 6 }}>{k.path ? <StoredImage path={k.path} alt={`รูปที่แนบไว้ ${k.name}`} /> : <span className="small muted">{k.name}</span>}<button type="button" className="mini" onClick={() => setKept((a) => a.filter((x) => x !== k))}>✕ เอารูปนี้ออก</button></div>)}
          {picks.map((f, i) => <div key={`${f.name}${i}`} style={{ border: '1px dashed var(--line)', borderRadius: 8, padding: 6 }}>{init && i === 0 && init.file === f ? <span className="small muted">{f.name} (รูปที่ตรวจอ่านด้านบน)</span> : <LocalImage file={f} alt={`รูปที่เลือก ${f.name}`} />}<button type="button" className="mini" onClick={() => setPicks((a) => a.filter((_, j) => j !== i))}>✕ ไม่เอารูปนี้</button></div>)}
        </div>
      </div>
      <div className="field"><label htmlFor="e-ref">เลขที่บิล/เลขอ้างอิง (ไม่บังคับ)</label><input id="e-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
      <div className="field"><label htmlFor="e-note">หมายเหตุ (ไม่บังคับ)</label><input id="e-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row"><button type="button" className="btn btn--gold grow" disabled={busy} onClick={save}>{busy ? 'กำลังอัปโหลด…' : 'บันทึก'}</button></div>
    </Sheet>
  )
}

/** กด "จ่ายแล้ว/คืนเงินแล้ว": ใส่วันที่และวิธีจ่าย แล้วยอดเข้ารวมจ่าย */
function MarkPaid({ entry, exp, onClose }: { entry: ExpenseEntry; exp: ReturnType<typeof useExpenses>; onClose: () => void }) {
  const [paidDate, setPaidDate] = useState(todayISO())
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash')
  const [ref, setRef] = useState('')
  return (
    <Sheet title={entry.channel === 'bill' ? 'บันทึกการจ่ายบิล' : 'บันทึกการคืนเงินสำรองจ่าย'} onClose={onClose}>
      <p><b>{entry.desc}</b> · {fmtBaht(entry.amount)}</p>
      <div className="field"><label htmlFor="mp-date">วันที่{entry.channel === 'bill' ? 'จ่าย' : 'คืนเงิน'}</label><input id="mp-date" className="input" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} /></div>
      <div className="seg" role="group" aria-label="จ่ายด้วย">
        <button type="button" className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>เงินสด</button>
        <button type="button" className={method === 'transfer' ? 'on' : ''} onClick={() => setMethod('transfer')}>โอนเงิน</button>
      </div>
      {method === 'transfer' && <div className="field"><label htmlFor="mp-ref">เลขอ้างอิงการโอน (ไม่บังคับ)</label><input id="mp-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></div>}
      <button type="button" className="btn btn--gold" onClick={() => { if (exp.put([{ ...entry, status: 'paid', paidDate, method, ...(ref.trim() ? { ref: ref.trim() } : {}), updated: 0 }])) onClose() }}>ยืนยัน</button>
    </Sheet>
  )
}

/** วางบิล / สำรองจ่าย: เลือกรูป → ระบบอ่าน (Gemini ถ้ามีรหัส · ไม่มีใช้อ่านสลิปในเครื่อง) → ใส่ในฟอร์มให้ตรวจและยืนยัน */
function ExpenseFlow({ year, fundId, channel, initialFile, exp, onClose }: { year: number; fundId?: string; channel: Channel; initialFile?: File; exp: ReturnType<typeof useExpenses>; onClose: () => void }) {
  const cats = useExpenseCats()
  const c = CH[channel]
  const [stage, setStage] = useState<'pick' | 'read' | 'form'>(initialFile ? 'read' : 'form')
  const [init, setInit] = useState<ExpInit | null>(null)
  const [msg, setMsg] = useState('')
  const choose = async (file: File) => {
    setStage('read'); setMsg('')
    const hasKey = !!(await ensureGemini()).key
    const out: ExpInit = { file }
    try {
      if (hasKey) {
        const r = await readBill(file, cats.list.filter((x) => x.active && (x.kind === 'item' || cats.itemsOf(x.id).length === 0)).map((x) => ({ code: x.code, name: x.name })))
        const cat = r.category ? cats.list.find((x) => x.active && x.code === r.category && (x.kind === 'item' || cats.itemsOf(x.id).length === 0)) : undefined
        Object.assign(out, {
          date: r.date, amount: r.total, desc: r.summary ?? cat?.name, catId: cat?.id, method: r.method, ref: r.ref, due: r.due,
          ...(channel !== 'advance' ? { who: r.vendor } : r.vendor ? { note: `ร้าน/ผู้รับเงิน: ${r.vendor}` } : {}),
        })
        const miss = [!r.date && 'วันที่', !r.total && 'ยอดเงิน'].filter(Boolean)
        if (miss.length) setMsg(`อ่าน${miss.join('และ')}ไม่ได้ — กรุณากรอกเอง`)
      } else {
        const r = await readSlip(file)
        Object.assign(out, { date: r.date, amount: r.amount, ref: r.ref, method: 'transfer', desc: r.memo })
        setMsg('ยังไม่ได้ใส่รหัส Gemini — อ่านได้เฉพาะสลิปโอน (วันที่ ยอด เลขอ้างอิง) ถ้าเป็นบิลร้านค้าให้ใส่รหัสที่ ตั้งค่า › ตัวอ่านใบถวาย (Gemini) หรือกรอกเอง')
      }
    } catch (e) { setMsg(e instanceof Error ? e.message : 'อ่านรูปไม่สำเร็จ — กรอกเอง') }
    setInit(out); setStage('form')
  }
  useEffect(() => { if (initialFile) void choose(initialFile) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (stage === 'form') return (
    <>
      {msg && <p className="role-toast" role="alert" onClick={() => setMsg('')} style={{ position: 'fixed', top: 8, left: 8, right: 8, bottom: 'auto', transform: 'none', maxWidth: 'none', borderRadius: 16, zIndex: 100 }}>{msg}</p>}
      <ExpenseForm year={year} fundId={fundId} entry={null} channel={channel} exp={exp} onClose={onClose} init={init ?? undefined} />
    </>
  )
  return (
    <Sheet title={c.title} onClose={onClose}>
      {stage === 'pick' ? (
        <>
          <p className="muted small">{channel === 'bill' ? 'เลือกรูปบิลหรือใบแจ้งหนี้ (บิลซื้อของ ค่าไฟ ค่าน้ำ ฯลฯ)' : 'เลือกรูปใบเสร็จหรือสลิปโอนที่ผู้สำรองจ่ายจ่ายไปก่อน'} ระบบจะอ่านวันที่ ยอดเงิน ร้านค้า และเสนอหมวดรายจ่ายให้ ท่านตรวจแล้วกดยืนยัน{getGemini().key ? '' : ' (ยังไม่ได้ใส่รหัส Gemini: อ่านได้เฉพาะสลิปโอน)'}</p>
          <label className="btn btn--gold" style={{ display: 'block', textAlign: 'center' }}>
            📷 เลือกรูป{channel === 'bill' ? 'บิล' : 'ใบเสร็จ/สลิป'}
            <input type="file" accept="image/*" aria-label={`เลือกรูป${channel === 'bill' ? 'บิล' : 'ใบเสร็จหรือสลิป'}`} style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f) }} />
          </label>
          <button type="button" className="btn btn--ghost" style={{ marginTop: 8 }} onClick={() => { setInit(null); setStage('form') }}>กรอกเอง (ไม่มีรูป)</button>
        </>
      ) : (
        <div role="status" aria-live="polite"><p><b>กำลังอ่าน{channel === 'bill' ? 'บิล' : 'ใบเสร็จ'}…</b></p><progress style={{ width: '100%' }} /><p className="muted small">ใช้เวลาประมาณ 5–15 วินาที</p></div>
      )}
    </Sheet>
  )
}
