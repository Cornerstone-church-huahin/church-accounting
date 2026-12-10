import { useMemo, useRef, useState } from 'react'
import MoneyInput from './MoneyInput'
import PdfTools from './PdfTools'
import ScaledPage from './ScaledPage'
import Sheet from './Sheet'
import logoUrl from '../assets/logo.png'
import { getMe } from '../lib/access'
import { bahtText } from '../lib/bahtText'
import { installments, TH_MONTHS } from '../lib/grave'
import { be, fmtBaht, todayISO } from '../lib/money'
import type { GravePay, GravePerson } from '../lib/types'

const ADDRESS = 'เลขที่ 6/303 ซอยหัวหิน 94 ตำบลหัวหิน อำเภอหัวหิน จังหวัดประจวบคีรีขันธ์ 77110'
const ROWS = 13
const INK = '#14264a'
const b = (n: number) => fmtBaht(n, { dec: n % 100 !== 0 })

/** เส้นประสำหรับกรอกด้วยมือ/แสดงข้อความที่กรอกไว้ */
const Line = ({ children, w, align = 'center' }: { children?: React.ReactNode; w?: number | string; align?: 'center' | 'left' }) => (
  <span style={{ display: 'inline-block', width: w, minWidth: 40, borderBottom: '1.5px dotted #333', textAlign: align, padding: '0 6px', fontWeight: 700, color: INK, minHeight: 22 }}>{children}</span>
)

/** ใบเสร็จรับเงิน (แนวตั้ง สัดส่วนเดียวกับ A4/A5): เล่มที่/เลขที่ · โลโก้ · วันที่ · ชื่อ · ที่อยู่ · ตารางรายการ · รวมเงิน · ผู้รับเงิน */
export function ReceiptPaper({ r }: { r: ReceiptData }) {
  const [y, m, d] = r.date.split('-').map(Number)
  const rows = Array.from({ length: ROWS }, (_, i) => r.items[i])
  const total = r.items.reduce((n, x) => n + x.amount, 0)
  const th: React.CSSProperties = { border: '1.5px solid #222', padding: '3px 4px', textAlign: 'center', fontSize: 15, lineHeight: 1.15, background: '#fff' }
  const td: React.CSSProperties = { border: '1.5px solid #222', padding: '0 6px', height: 50, fontSize: 19, fontWeight: 700, color: INK }
  const split = (n: number) => [Math.floor(n / 100).toLocaleString('en-US'), n % 100 ? String(n % 100).padStart(2, '0') : '-']
  return (
    <div style={{ color: '#111', height: '100%', display: 'flex', flexDirection: 'column', padding: '34px 44px 30px', boxSizing: 'border-box', background: '#fff' }}>
      <div className="row" style={{ justifyContent: 'space-between', fontSize: 18 }}>
        <span>เล่มที่ <Line w={110}>{r.book}</Line></span>
        <span>เลขที่ <Line w={110}>{r.no}</Line></span>
      </div>
      <div style={{ textAlign: 'center', marginTop: 4 }}>
        <img src={logoUrl} alt="" style={{ height: 96, objectFit: 'contain' }} />
        <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }}>คริสตจักรศิลาเอก</div>
        <div style={{ fontSize: 20, fontWeight: 800, fontFamily: 'Georgia, serif' }}>Cornerstone Church</div>
        <div style={{ fontSize: 17, marginTop: 4 }}>{r.address}</div>
      </div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14 }}>
        <div style={{ background: '#111', color: '#fff', borderRadius: 10, padding: '6px 22px', fontSize: 30, fontWeight: 800, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties}>ใบเสร็จรับเงิน</div>
        <div style={{ fontSize: 18 }}>วันที่ <Line w={56}>{d || ''}</Line> เดือน <Line w={130}>{m ? TH_MONTHS[m - 1] : ''}</Line> พ.ศ. <Line w={80}>{y ? be(y) : ''}</Line></div>
      </div>
      <div style={{ fontSize: 18, marginTop: 12 }}>นามลูกค้า/Name <Line w="calc(100% - 140px)" align="left">{r.name}</Line></div>
      <div style={{ fontSize: 18, marginTop: 8 }}>ที่อยู่/Address <Line w="calc(100% - 128px)" align="left">{r.addr}</Line></div>
      <div style={{ marginTop: 8 }}><Line w="100%" align="left">{r.addr2}</Line></div>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', marginTop: 12 }}>
        <colgroup><col style={{ width: '11%' }} /><col style={{ width: '43%' }} /><col style={{ width: '14%' }} /><col style={{ width: '22%' }} /><col style={{ width: '10%' }} /></colgroup>
        <thead>
          <tr><th style={th} rowSpan={2}>จำนวน<br />Quantity</th><th style={th} rowSpan={2}>รายการ<br />Particulars</th><th style={th} rowSpan={2}>หน่วยละ<br />Unit</th><th style={th} colSpan={2}>จำนวนเงิน/Amount</th></tr>
          <tr><th style={th}>บาท/Baht</th><th style={th}>ส.ต.<br />Stg.</th></tr>
        </thead>
        <tbody>
          {rows.map((x, i) => (
            <tr key={i}>
              <td style={{ ...td, textAlign: 'center' }}>{x?.qty ?? ''}</td>
              <td style={td}>{x?.title ?? ''}</td>
              <td style={{ ...td, textAlign: 'right' }}>{x?.unit ? `${b(x.unit)}-` : ''}</td>
              <td style={{ ...td, textAlign: 'right' }}>{x ? split(x.amount)[0] : ''}</td>
              <td style={{ ...td, textAlign: 'center' }}>{x ? split(x.amount)[1] : ''}</td>
            </tr>))}
        </tbody>
      </table>
      <div className="row" style={{ alignItems: 'stretch', marginTop: 0 }}>
        <div style={{ flex: 1, background: '#d9d9d9', padding: '8px 10px', fontSize: 22, fontWeight: 800, color: INK, display: 'flex', alignItems: 'center', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties}>{total ? `(${bahtText(total)})` : ''}</div>
        <div style={{ width: 70, textAlign: 'right', fontSize: 14, lineHeight: 1.1, padding: '10px 6px 0 0' }}>รวมเงิน<br />Total</div>
        <div style={{ width: '22%', border: '1.5px solid #222', borderTop: 'none', fontSize: 22, fontWeight: 800, color: INK, textAlign: 'right', padding: '8px 8px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>{total ? split(total)[0] : ''}</div>
        <div style={{ width: '10%', border: '1.5px solid #222', borderTop: 'none', borderLeft: 'none', fontSize: 22, textAlign: 'center', padding: '8px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{total ? split(total)[1] : ''}</div>
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ fontSize: 18 }}>ผู้รับเงิน <Line w={300}>{r.receiver}</Line></div>
      <div style={{ fontSize: 16, fontFamily: 'Georgia, serif', marginTop: 2 }}>Received By</div>
    </div>
  )
}

export interface ReceiptData { book: string; no: string; date: string; name: string; addr: string; addr2: string; address: string; receiver: string; items: { qty: string; title: string; unit: number; amount: number }[] }

/** ออกใบเสร็จรับเงิน: เลือกผู้ซื้อ + ครั้งที่ชำระ → เติมข้อมูลให้ แก้ไขได้ · ดาวน์โหลด/แชร์ PDF · แชร์เป็นรูป · พิมพ์ */
export default function GraveReceipt({ people, pays, onClose }: { people: GravePerson[]; pays: GravePay[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pid, setPid] = useState('')
  const [payId, setPayId] = useState('')
  const [book, setBook] = useState('')
  const [no, setNo] = useState('')
  const [date, setDate] = useState(todayISO())
  const [name, setName] = useState('')
  const [addr, setAddr] = useState('')
  const [addr2, setAddr2] = useState('')
  const [address, setAddress] = useState(ADDRESS)
  const [receiver, setReceiver] = useState(getMe()?.name ?? '')
  const [title, setTitle] = useState('ค่าสุสาน 1 ยูนิต')
  const [qty, setQty] = useState('1')
  const [unit, setUnit] = useState<number | null>(null)
  const [amount, setAmount] = useState<number | null>(null)
  const mine = useMemo(() => installments(undefined, pays.filter((x) => x.personId === pid && x.kind !== 'event')), [pays, pid])
  const person = people.find((p) => p.id === pid)
  const pickPerson = (id: string) => {
    setPid(id); setPayId('')
    const p = people.find((x) => x.id === id)
    setName(p?.name ?? ''); setUnit(p?.price ?? null); setTitle(p?.price ? `ค่าสุสาน 1 ยูนิต (${b(p.price)} บาท)` : 'ค่าสุสาน 1 ยูนิต')
  }
  const pickPay = (id: string) => {
    setPayId(id)
    const x = mine.find((m) => m.pay.id === id)
    if (!x) return
    setAmount(x.pay.amount); setDate(`${x.pay.ym}-${String(x.pay.day ?? 1).padStart(2, '0')}`)
  }
  const data: ReceiptData = { book, no, date, name, addr, addr2, address, receiver, items: amount ? [{ qty, title, unit: unit ?? 0, amount }] : [] }
  void person
  return (
    <Sheet title="🧾 ใบเสร็จรับเงิน" onClose={onClose}>
      <div className="row" style={{ gap: 6 }}>
        <div className="field grow"><label htmlFor="rc-p">ผู้ซื้อ</label><select id="rc-p" className="input" value={pid} onChange={(e) => pickPerson(e.target.value)}><option value="">— เลือก (หรือพิมพ์ชื่อเองด้านล่าง) —</option>{people.map((p) => <option key={p.id} value={p.id}>{p.no ? `${p.no}. ` : ''}{p.name}</option>)}</select></div>
        <div className="field grow"><label htmlFor="rc-y">ครั้งที่ชำระ</label><select id="rc-y" className="input" value={payId} disabled={!pid} onChange={(e) => pickPay(e.target.value)}><option value="">— เลือก —</option>{[...mine].reverse().map((m) => <option key={m.pay.id} value={m.pay.id}>ครั้งที่ {m.n} · {TH_MONTHS[Number(m.pay.ym.slice(5)) - 1]} {Number(m.pay.ym.slice(0, 4)) + 543} · {b(m.pay.amount)}</option>)}</select></div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <div className="field grow"><label htmlFor="rc-b">เล่มที่</label><input id="rc-b" className="input" value={book} onChange={(e) => setBook(e.target.value)} /></div>
        <div className="field grow"><label htmlFor="rc-n">เลขที่</label><input id="rc-n" className="input" value={no} onChange={(e) => setNo(e.target.value)} /></div>
        <div className="field grow"><label htmlFor="rc-d">วันที่</label><input id="rc-d" type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="rc-nm">นามลูกค้า</label><input id="rc-nm" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="rc-ad">ที่อยู่ (2 บรรทัด)</label><input id="rc-ad" className="input" value={addr} onChange={(e) => setAddr(e.target.value)} /><input aria-label="ที่อยู่บรรทัดที่ 2" className="input" style={{ marginTop: 4 }} value={addr2} onChange={(e) => setAddr2(e.target.value)} /></div>
      <div className="row" style={{ gap: 6 }}>
        <div className="field" style={{ width: '4.5rem' }}><label htmlFor="rc-q">จำนวน</label><input id="rc-q" className="input" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
        <div className="field grow"><label htmlFor="rc-t">รายการ</label><input id="rc-t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <div className="field grow"><label htmlFor="rc-u">หน่วยละ (บาท)</label><MoneyInput key={`u${pid}`} id="rc-u" value={unit} onChange={setUnit} /></div>
        <div className="field grow"><label htmlFor="rc-a">จำนวนเงินที่รับ (บาท)</label><MoneyInput key={`a${payId}`} id="rc-a" value={amount} onChange={setAmount} /></div>
      </div>
      <div className="field"><label htmlFor="rc-r">ผู้รับเงิน</label><input id="rc-r" className="input" value={receiver} onChange={(e) => setReceiver(e.target.value)} /></div>
      <details><summary className="small">ที่อยู่คริสตจักรบนหัวใบเสร็จ</summary><input aria-label="ที่อยู่คริสตจักร" className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></details>
      <PdfTools compact mode="full" els={() => (ref.current ? [ref.current] : [])} file={`ใบเสร็จ-${name || 'ค่าสุสาน'}-${date}.pdf`} title={`ใบเสร็จรับเงิน ${name}`} label="ใบเสร็จรับเงิน" />
      <ScaledPage ref={ref} noCredit><ReceiptPaper r={data} /></ScaledPage>
    </Sheet>
  )
}
