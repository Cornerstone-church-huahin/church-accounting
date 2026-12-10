import { describe, expect, it } from 'vitest'
import { can, FINANCE_EDIT_PERMS, ROLES, ROLE_LABEL, type Perm } from './access'

const ACCOUNTING: Perm[] = ['income', 'count', 'verifyCount', 'deposit', 'statement', 'signoffRecon', 'voucherCreate', 'voucherReview', 'voucherApprove', 'voucherPay', 'attach', 'detail', 'budget', 'settings', 'members']

describe('สิทธิ์ผู้บันทึกการนมัสการ', () => {
  it('ทำได้เฉพาะลงชื่อ/แก้ข้อมูลพื้นฐานของสมาชิก ไม่แตะบัญชีและทะเบียนขั้นสูง', () => {
    expect(can('worship', 'worship')).toBe(true)
    for (const p of ACCOUNTING) expect(can('worship', p), p).toBe(false)
    expect(can('worship', 'registry')).toBe(false) // นำเข้า/เปลี่ยนสถานะ/ลบ
  })
  it('แอดมินและผู้บันทึกบัญชียังลงชื่อได้ ผู้ตรวจสอบและดูอย่างเดียวไม่ได้', () => {
    expect(can('admin', 'worship')).toBe(true)
    expect(can('bookkeeper', 'worship')).toBe(true)
    expect(can('auditor', 'worship')).toBe(false)
    expect(can('viewer', 'worship')).toBe(false)
  })
  it('ผู้ที่ถูกพักสิทธิ์หรือรออนุมัติทำอะไรไม่ได้เลย', () => {
    for (const r of ['paused', 'pending'] as const) for (const p of [...ACCOUNTING, 'worship', 'registry'] as Perm[]) expect(can(r, p), `${r}:${p}`).toBe(false)
  })
  it('มีชื่อเรียกครบทุกระดับ', () => {
    expect(ROLES).toContain('worship')
    for (const r of ROLES) expect(ROLE_LABEL[r]).toBeTruthy()
    expect(ROLE_LABEL.worship).toBe('ผู้บันทึกการนมัสการ')
  })
})

import { normalizeRoles, primaryRole, rolesOf, rolesLabel } from './access'
describe('หลายสิทธิ์ต่อคน', () => {
  it('rolesOf: รองรับข้อมูลเก่าที่มีแค่ role และข้อมูลใหม่ที่มี roles', () => {
    expect(rolesOf({ role: 'bookkeeper' })).toEqual(['bookkeeper'])
    expect(rolesOf({ role: 'bookkeeper', roles: ['bookkeeper', 'worship'] })).toEqual(['bookkeeper', 'worship'])
  })
  it('primaryRole เลือกสิทธิ์สูงสุด', () => {
    expect(primaryRole(['worship', 'auditor'])).toBe('auditor')
    expect(primaryRole(['worship', 'bookkeeper'])).toBe('bookkeeper')
    expect(primaryRole(['worship'])).toBe('worship')
  })
  it('normalizeRoles: แอดมินเดี่ยว · ดูอย่างเดียวไม่ร่วมกับอื่น · ไม่ซ้ำ · ไม่ว่าง', () => {
    expect(normalizeRoles(['admin', 'worship'])).toEqual(['admin'])
    expect(normalizeRoles(['viewer', 'worship'])).toEqual(['worship'])
    expect(normalizeRoles(['worship', 'bookkeeper', 'worship'])).toEqual(['bookkeeper', 'worship'])
    expect(normalizeRoles([])).toEqual(['viewer'])
  })
  it('rolesLabel เรียงอ่านง่าย', () => {
    expect(rolesLabel(['bookkeeper', 'worship'])).toBe('ผู้บันทึกบัญชี + ผู้บันทึกการนมัสการ')
  })
})

describe('ผู้ดูแลกองทุน', () => {
  it('ไม่มีสิทธิ์บันทึก/แก้ไขการเงิน (เฉพาะแอดมินและผู้ดูแลหลักงานเหรัญญิก) และไม่เห็นรายละเอียดเงินทั้งระบบ', () => {
    expect(can('fundkeeper', 'attach')).toBe(true)
    for (const p of ['income', 'voucherPay', 'detail', 'settings', 'members', 'statement', 'deposit', 'count', 'budget'] as Perm[]) expect(can('fundkeeper', p), p).toBe(false)
    expect(ROLE_LABEL.fundkeeper).toBe('ผู้ดูแลกองทุน')
  })
  it('อยู่เดี่ยว ๆ · ถ้ามีผู้บันทึกบัญชี/ผู้ตรวจสอบอยู่แล้วไม่ต้องมีซ้ำ', () => {
    expect(normalizeRoles(['fundkeeper', 'worship'])).toEqual(['fundkeeper'])
    expect(normalizeRoles(['fundkeeper', 'bookkeeper'])).toEqual(['bookkeeper'])
    expect(normalizeRoles(['fundkeeper', 'viewer'])).toEqual(['fundkeeper'])
    expect(normalizeRoles(['admin', 'fundkeeper'])).toEqual(['admin'])
  })
})

import { levelCan, WORK_PERMS, workLevelOf } from './access'
describe('ตำแหน่งในห้องงาน (ผู้ดูแลหลัก / ผู้ช่วย / ที่ปรึกษา)', () => {
  it('ตารางสิทธิ์: ผู้ดูแลแก้ไขทุกอย่าง · ผู้ช่วยลงปฏิทิน+แชท · ที่ปรึกษาแชทอย่างเดียว · ทุกคนดูได้', () => {
    expect(WORK_PERMS.lead).toEqual(['view', 'edit', 'calendar', 'chat'])
    expect(levelCan('helper', 'calendar') && levelCan('helper', 'chat') && !levelCan('helper', 'edit')).toBe(true)
    expect(levelCan('advisor', 'chat') && !levelCan('advisor', 'calendar') && !levelCan('advisor', 'edit')).toBe(true)
    for (const l of ['lead', 'helper', 'advisor'] as const) expect(levelCan(l, 'view')).toBe(true)
  })
  it('workLevelOf: ไม่ระบุตำแหน่งแต่อยู่ใน works = ผู้ดูแลหลัก (ข้อมูลเดิม) · ไม่อยู่ในงาน = null · ตำแหน่งที่ระบุใช้ได้เฉพาะงานที่อยู่ใน works', () => {
    expect(workLevelOf({ works: [4] }, 4)).toBe('lead')
    expect(workLevelOf({ works: [4] }, 5)).toBeNull()
    expect(workLevelOf({ works: [4, 5], workRoles: { '4': 'helper', '5': 'advisor' } }, 5)).toBe('advisor')
    expect(workLevelOf({ works: [4], workRoles: { '5': 'advisor' } }, 5)).toBeNull()
    expect(workLevelOf({}, 4)).toBeNull()
  })
})

describe('สิทธิ์บันทึกการเงิน', () => {
  it('บทบาทอื่นนอกจากแอดมินแก้การเงินไม่ได้ (รวมผู้บันทึกบัญชี/ผู้ตรวจสอบ)', () => {
    for (const r of ['bookkeeper', 'auditor', 'fundkeeper', 'viewer', 'worship'] as const) {
      for (const p of FINANCE_EDIT_PERMS) expect(can(r, p), `${r}:${p}`).toBe(false)
    }
    for (const p of FINANCE_EDIT_PERMS) expect(can('admin', p), p).toBe(true)
  })
})
