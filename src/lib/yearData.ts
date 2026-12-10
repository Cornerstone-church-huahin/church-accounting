/**
 * รวมรายการจากไฟล์หลายปีเป็นชุดเดียว โดยตัดรายการ id ซ้ำ (กันยอดนับซ้ำเมื่อไฟล์ปีหนึ่งมีสำเนาของอีกปี)
 * id เดียวกันอยู่หลายปี → เก็บชุดที่อยู่ในไฟล์ปีเดียวกับวันที่ของรายการ (ถ้าไม่มีวันที่ เก็บชุดแรก)
 */
export function flatYears<T extends { id: string; date?: string }>(lists: T[][], ys: number[]): T[] {
  const best = new Map<string, { x: T; ok: boolean }>()
  const order: string[] = []
  lists.forEach((items, i) => {
    for (const x of items) {
      const ok = !x.date || x.date.slice(0, 4) === String(ys[i])
      const cur = best.get(x.id)
      if (!cur) { best.set(x.id, { x, ok }); order.push(x.id) } else if (!cur.ok && ok) best.set(x.id, { x, ok })
    }
  })
  return order.map((id) => best.get(id)!.x)
}
