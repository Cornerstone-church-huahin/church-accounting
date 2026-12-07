const keep: React.CSSProperties = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties

/** หัวแผ่นรายงานการเงิน: ชื่อคริสตจักรตัวเล็ก + แถบชื่อรายงานตัวใหญ่สีประจำแผ่น (แยกแผ่นรวมเงิน/กองทุนด้วยสีให้ชัด) */
export default function SheetTitle({ church, title, sub, color }: { church: string; title: string; sub: string; color: string }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: 4 }}>
      <div style={{ fontSize: 12, color: '#444' }}>✝ {church}</div>
      <div style={{ ...keep, background: color, color: '#fff', borderRadius: 10, padding: '6px 10px', margin: '3px 0' }}>
        <div style={{ fontSize: 27, fontWeight: 800, lineHeight: 1.15 }}>{title}</div>
        <div style={{ fontSize: 12.5 }}>{sub}</div>
      </div>
    </div>
  )
}
