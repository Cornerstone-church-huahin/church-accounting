import { describe, expect, it } from 'vitest'
import { addNeed } from './foodIngredients'

describe('รายการวัตถุดิบ', () => {
  it('ชื่อและหน่วยเดิม = เพิ่มจำนวน ไม่ซ้ำแถว', () => {
    const l = [{ id: 'a', name: 'น้ำปลา', unit: 'ขวด', qty: 2 }]
    expect(addNeed(l, 'น้ำปลา', 'ขวด')).toEqual({ id: 'a', qty: 3 })
    expect(addNeed(l, 'น้ำปลา', 'ถุง')).toBeNull()
    expect(addNeed(l, 'กะปิ', 'ขวด')).toBeNull()
  })
})
