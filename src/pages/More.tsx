import { Link } from 'react-router-dom'
import { can, canWork, isWorkStaffOnly } from '../lib/access'
import { useRole } from '../lib/members'

export default function More() {
  const role = useRole()
  const staffOnly = isWorkStaffOnly() // ผู้ดูแล/ผู้ช่วยงาน/ที่ปรึกษา: เห็นเฉพาะ “ตั้งค่า”
  const items = [
    { to: '/settings', icon: '⚙️', title: 'ตั้งค่า', sub: 'เชื่อมออนไลน์ ผู้ใช้ ประเภทถวาย บัญชีธนาคาร', show: true },
    { to: '/funds', icon: '💰', title: 'กองทุน', sub: 'ยอดแต่ละกองทุน เงินถวายที่เข้า เงินที่จ่ายออก', show: true },
    { to: '/budget', icon: '📊', title: 'งบประมาณรายปี', sub: 'แยกหมวด ปรับเพิ่มลด ประวัติ งบฉุกเฉิน', show: true },
    { to: '/reports', icon: '🖨️', title: 'รายงาน (สัปดาห์ · เดือน · ปี)', sub: 'กราฟแท่ง พิมพ์ติดประกาศพร้อมช่องเซ็นชื่อ', show: true },
    { to: '/rounds/statement', icon: '🏦', title: 'เทียบสเตตเมนต์ธนาคาร', sub: 'อัปโหลดไฟล์ จับคู่กับยอดฝากและรายจ่าย', show: can(role, 'detail') },
    { to: '/donors', icon: '👤', title: 'ผู้ถวาย', sub: 'รายชื่อผู้ถวาย ยอดรวม และประวัติเรียงตามวันที่', show: can(role, 'settings') || canWork(3, 'view') },
    { to: '/members', icon: '👥', title: 'สมาชิก', sub: 'ทะเบียนรายชื่อ ข้อมูลรายคน ตรวจคุณสมบัติ ลงชื่อนมัสการ', show: can(role, 'detail') },
  ]
  return (
    <>
      <div className="page-head"><h1>เพิ่มเติม</h1></div>
      <ul className="list card">
        {items.filter((i) => (staffOnly ? i.to === '/settings' : i.show)).map((i) => (
          <li key={i.to}><Link to={i.to} className="item"><span style={{ fontSize: '1.6rem' }} aria-hidden>{i.icon}</span><span className="grow"><b>{i.title}</b><br /><span className="muted small">{i.sub}</span></span><span aria-hidden>›</span></Link></li>
        ))}
      </ul>
    </>
  )
}
