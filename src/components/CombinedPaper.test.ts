import { describe, expect, it } from 'vitest'
import { combinedNote } from './CombinedPaper'

describe('combinedNote', () => {
  it('หมุนเวียนติดลบแต่มีกองทุน = ไม่ใช่เงินหมด', () => {
    const n = combinedNote(-1413030, 8259420, 6846390)
    expect(n.tone).toBe('warn')
    expect(n.text).toContain('ไม่ได้แปลว่าเงินหมด')
    expect(n.text).toContain('68,463.90')
  })
  it('รวมติดลบ = เตือน · ปกติ = ok', () => {
    expect(combinedNote(-100, -50, -150).tone).toBe('bad')
    expect(combinedNote(100, 50, 150).tone).toBe('ok')
  })
})
