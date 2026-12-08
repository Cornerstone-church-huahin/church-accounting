import { loanBalance } from './loans'
import type { ExpenseCat, ExpenseEntry, Loan } from './types'

/** รายจ่ายหมวด “ใช้คืนกองทุน…” = ใช้คืนเงินยืมของกองทุนนั้น · เงินออกจากเงินหมุนเวียนจริง (รายจ่ายปกติ) */
export const REPAY_PREFIX = 'ex:'
const norm = (s: string) => s.replace(/ศบ\./g, '').replace(/[\s\-–]/g, '').replace(/^กองทุนเพื่อ/, '').replace(/^กองทุน/, '')
export const repayKey = (catName: string) => (/^ใช้คืนกองทุน/.test(catName) ? norm(catName.replace(/^ใช้คืน/, '')) : '')

/** คำนวณใหม่ว่าเงินยืมใดควรมีรายการใช้คืนจากรายจ่าย — คืนเฉพาะเงินยืมที่เปลี่ยน (ทำซ้ำกี่ครั้งก็ได้ผลเดิม ไม่นับซ้ำ) */
export function syncExpenseRepayments(loans: Loan[], expenses: ExpenseEntry[], cats: ExpenseCat[], fundName: (id?: string) => string, now = Date.now()): Loan[] {
  const catKey = (id?: string) => { const c = cats.find((x) => x.id === id); return c ? repayKey(c.name) : '' }
  const live = loans.filter((l) => !l.deleted)
  // ตั้งต้นจากเงินยืมที่ไม่มีรายการ ex: เพื่อคำนวณยอดค้างจริง
  const base = new Map(live.map((l) => [l.id, { ...l, repayments: l.repayments.filter((r) => !r.id.startsWith(REPAY_PREFIX)) }]))
  const want = new Map<string, Loan['repayments']>()
  const exps = expenses.filter((x) => !x.deleted && x.status === 'paid' && catKey(x.catId)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  for (const x of exps) {
    const key = catKey(x.catId)
    const target = [...base.values()].filter((l) => l.lender.kind === 'fund' && l.borrower !== 'own' && l.date <= x.date && norm(fundName(l.lender.fundId)) === key && loanBalance(l) > 0).sort((a, b) => a.date.localeCompare(b.date))[0]
    if (!target) continue
    const take = Math.min(x.amount, loanBalance(target))
    target.repayments = [...target.repayments, { id: `${REPAY_PREFIX}${x.id}`, date: x.date, amount: take, viaOwn: true, note: `${x.desc || 'ใช้คืน'} (จากรายจ่ายหมวดใช้คืน)` }]
    want.set(target.id, [...(want.get(target.id) ?? []), target.repayments[target.repayments.length - 1]])
  }
  const out: Loan[] = []
  for (const l of live) {
    const cur = l.repayments.filter((r) => r.id.startsWith(REPAY_PREFIX))
    const w = want.get(l.id) ?? []
    const same = cur.length === w.length && cur.every((r) => { const n = w.find((y) => y.id === r.id); return n && n.amount === r.amount && n.date === r.date && n.note === r.note })
    if (!same) out.push({ ...l, updated: now, repayments: [...l.repayments.filter((r) => !r.id.startsWith(REPAY_PREFIX)), ...w] })
  }
  return out
}
