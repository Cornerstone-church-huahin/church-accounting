import { useState } from 'react'
import Sheet from './Sheet'
import { markPopupSeen, popupNotices, popupSeen } from '../lib/announce'
import { useAnnouncements } from '../lib/data'

/** ข่าวที่แอดมินติ๊ก “เด้งทุกครั้งที่เปิดแอป”: ขึ้นเป็นหน้าต่างหนึ่งครั้งต่อการเปิดแอป จนกว่าแอดมินจะลบข่าว */
export default function StartupNotice() {
  const ann = useAnnouncements()
  const [closed, setClosed] = useState(false)
  const list = popupNotices(ann.list).filter((x) => !popupSeen(x.id))
  if (closed || list.length === 0) return null
  const close = () => { markPopupSeen(list.map((x) => x.id)); setClosed(true) }
  return (
    <Sheet title="📢 ข่าวจากแอดมิน" onClose={close}>
      {list.map((x) => <p key={x.id} style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 17 }}>{x.text}</p>)}
      <button type="button" className="btn btn--gold btn--block" onClick={close}>รับทราบ</button>
    </Sheet>
  )
}
