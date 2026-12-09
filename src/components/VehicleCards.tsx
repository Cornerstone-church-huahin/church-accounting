import { LIGHT } from '../lib/lightBox'
import { VEHICLES, inkOf } from '../lib/vehicles'

/** ปุ่มเลือกรถแบบรูป (หน้าตาเดียวกับหน้าปักหมุดด่วน) — ใช้ซ้ำในทุกฟอร์มแก้จุด */
export default function VehicleCards({ value, onChange, disabled }: { value: string; onChange: (id: string) => void; disabled?: boolean }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }} role="radiogroup" aria-label="รถ">
      {VEHICLES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} disabled={disabled} onClick={() => onChange(c.id)} style={{ ...LIGHT, background: '#fff', padding: 3, borderRadius: 10, border: `3px solid ${value === c.id ? inkOf(c.color) : '#d6dbe8'}`, font: 'inherit', textAlign: 'center', opacity: disabled && value !== c.id ? 0.5 : 1 }}>
          <img src={c.img} alt={c.name} style={{ width: '100%', height: 44, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
          <div style={{ fontSize: 10.5, fontWeight: 700 }}>{c.name.replace('รถ', '')}{value === c.id ? ' ✓' : ''}</div>
        </button>))}
    </div>
  )
}
