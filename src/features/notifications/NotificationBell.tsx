import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useNotificationInbox } from '../../hooks/useNotificationInbox'
import { useNotifications } from '../../hooks/useNotifications'
import { notificationIcon, notificationTarget, notificationTime, notificationTone, type NotificationTone } from './notificationLabels'

const dayKey = (date: string) => Number.isNaN(new Date(date).getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(date))
function relativeTime(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000))
  return minutes < 1 ? 'Vừa xong' : minutes < 60 ? `${minutes} phút` : minutes < 1440 ? `${Math.floor(minutes / 60)} giờ` : `${Math.floor(minutes / 1440)} ngày`
}

// The big circle says what the notification is about; the small badge says how it went.
const TONE: Record<NotificationTone, { circle: string; badge: string; glyph: string | null }> = {
  success: { circle: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-500', glyph: 'check' },
  danger: { circle: 'bg-red-100 text-red-600', badge: 'bg-red-500', glyph: 'priority_high' },
  warning: { circle: 'bg-amber-100 text-amber-700', badge: 'bg-amber-500', glyph: 'schedule' },
  info: { circle: 'bg-sky-100 text-sky-700', badge: '', glyph: null },
}

function Inbox({ onClose, panelId }: { onClose: () => void; panelId: string }) {
  const inbox = useNotificationInbox()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    const away = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) setMenuOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [menuOpen])

  const today = dayKey(new Date().toISOString())
  const groups = [
    { label: 'Hôm nay', items: inbox.items.filter(i => dayKey(i.createdAt) === today) },
    { label: 'Trước đó', items: inbox.items.filter(i => dayKey(i.createdAt) !== today) },
  ].filter(group => group.items.length > 0)

  // Header, tabs and list scroll as one piece, so the whole height is used for notifications.
  return <section id={panelId} aria-label="Bảng thông báo" className="max-h-[min(720px,calc(100dvh-90px))] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-2 text-slate-800 shadow-2xl [scrollbar-width:thin]">
    <div className="flex items-center justify-between px-2 pt-1">
      <h2 className="text-2xl font-bold tracking-tight text-slate-900">Thông báo</h2>
      <div ref={menu} className="relative">
        <button type="button" aria-label="Tùy chọn thông báo" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="flex size-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100">
          <span className="material-symbols-outlined" aria-hidden="true">more_horiz</span>
        </button>
        {menuOpen && <div role="menu" className="absolute right-0 top-10 z-10 w-64 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl">
          <button type="button" role="menuitem" disabled={inbox.disabled || !inbox.unreadCount} onClick={() => { setMenuOpen(false); void inbox.markAllRead() }} className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-[15px] font-medium hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent">
            <span className="material-symbols-outlined text-xl text-slate-600" aria-hidden="true">done_all</span>Đánh dấu tất cả đã đọc
          </button>
          <Link role="menuitem" to="/notifications" onClick={onClose} className="flex items-center gap-3 rounded-md px-2.5 py-2 text-[15px] font-medium hover:bg-slate-100">
            <span className="material-symbols-outlined text-xl text-slate-600" aria-hidden="true">open_in_new</span>Mở trang thông báo
          </Link>
        </div>}
      </div>
    </div>

    <div className="mt-2 flex gap-1 px-2">
      {([['', 'Tất cả'], ['UNREAD', 'Chưa đọc']] as const).map(([value, label]) =>
        <button type="button" key={value} aria-pressed={inbox.filter === value} disabled={Boolean(inbox.busy)} onClick={() => inbox.changeFilter(value)} className={`rounded-full px-3 py-1.5 text-[15px] font-semibold transition-colors ${inbox.filter === value ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100'}`}>{label}</button>)}
    </div>

    <div aria-busy={inbox.loading}>
      {(inbox.loadError || inbox.actionError) && <p role="alert" className="m-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{inbox.loadError || inbox.actionError}<button type="button" onClick={inbox.reload} className="ml-2 underline">Thử lại</button></p>}
      {inbox.page > 1 && !inbox.loading && <button type="button" disabled={inbox.disabled} onClick={() => inbox.setPage(inbox.page - 1)} className="mt-2 w-full rounded-lg py-1.5 text-sm font-medium text-blue-700 hover:bg-slate-100 disabled:opacity-50">Quay lại thông báo mới hơn</button>}
      {inbox.loading
        ? <p role="status" className="p-8 text-center text-sm text-slate-500">Đang tải thông báo…</p>
        : !inbox.loadError && !inbox.items.length
          ? <div className="space-y-2 p-8 text-center"><span className="material-symbols-outlined text-4xl text-slate-300" aria-hidden="true">notifications_none</span><p className="text-sm text-slate-500">{inbox.filter ? 'Bạn đã đọc hết thông báo.' : 'Bạn chưa có thông báo nào.'}</p></div>
          : groups.map((group, index) => <div key={group.label}>
            <div className="flex items-center justify-between px-2 pb-1 pt-3">
              <h3 className="text-[17px] font-semibold text-slate-900">{group.label}</h3>
              {index === 0 && <Link to="/notifications" onClick={onClose} className="rounded-md px-2 py-1 text-[15px] text-blue-600 hover:bg-slate-100">Xem tất cả</Link>}
            </div>
            {group.items.map(item => {
              const unread = item.status === 'UNREAD', target = notificationTarget(item), tone = TONE[notificationTone(item.notificationType)]
              return <button type="button" key={item.id} data-notification-id={item.id} disabled={inbox.disabled} onClick={async () => { if (unread) await inbox.markRead(item.id); if (target) { onClose(); navigate(target) } }} className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-slate-100 disabled:opacity-60">
                <span className={`relative flex size-14 shrink-0 items-center justify-center rounded-full ${tone.circle}`}>
                  <span className="material-symbols-outlined text-[28px]" aria-hidden="true">{notificationIcon(item.notificationType)}</span>
                  {tone.glyph && <span className={`absolute -bottom-0.5 -right-0.5 flex size-6 items-center justify-center rounded-full ring-2 ring-white text-white ${tone.badge}`} aria-hidden="true"><span className="material-symbols-outlined text-[15px] font-bold">{tone.glyph}</span></span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-3 text-[15px] leading-5">
                    <span className={`font-semibold ${unread ? 'text-slate-900' : 'text-slate-700'}`}>{item.title}</span>
                    {item.message && <span className={unread ? 'text-slate-700' : 'text-slate-500'}>: {item.message}</span>}
                  </span>
                  <time dateTime={item.createdAt} title={notificationTime(item.createdAt)} className={`mt-1 block text-[13px] ${unread ? 'font-semibold text-blue-600' : 'text-slate-500'}`}>{relativeTime(item.createdAt)}</time>
                </span>
                {unread && <span className="size-3 shrink-0 rounded-full bg-blue-600" aria-label="Thông báo chưa đọc" />}
              </button>
            })}
          </div>)}
      {inbox.page < inbox.totalPages && !inbox.loading && <button type="button" disabled={inbox.disabled} onClick={() => inbox.setPage(inbox.page + 1)} className="mt-2 w-full rounded-lg bg-slate-100 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-50">Xem thông báo trước đó</button>}
    </div>
  </section>
}

export default function NotificationBell() {
  const { unreadCount } = useNotifications()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 70, right: 12 })
  const anchor = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null)
  const panelId = useId(), location = useLocation()
  const [pathname, setPathname] = useState(location.pathname)
  if (pathname !== location.pathname) { setPathname(location.pathname); setOpen(false) }
  useEffect(() => {
    if (!open) return
    const positionPanel = () => { const rect = anchor.current?.getBoundingClientRect(); if (rect) setPosition({ top: rect.bottom + 10, right: 12 }) }
    const click = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node) && !anchor.current?.contains(event.target as Node)) setOpen(false) }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); anchor.current?.focus() } }
    positionPanel(); panel.current?.querySelector<HTMLButtonElement>('button')?.focus()
    document.addEventListener('pointerdown', click); document.addEventListener('keydown', key); window.addEventListener('resize', positionPanel)
    return () => { document.removeEventListener('pointerdown', click); document.removeEventListener('keydown', key); window.removeEventListener('resize', positionPanel) }
  }, [open])
  return <><button ref={anchor} type="button" title="Thông báo của tôi" aria-label={unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className={`relative flex size-10 items-center justify-center rounded-full transition-colors ${open ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-100'}`}><span className="material-symbols-outlined text-[24px]" aria-hidden="true">notifications</span>{unreadCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button>{open && createPortal(<div ref={panel} data-lenis-prevent className="fixed z-[100] w-[min(390px,calc(100vw-24px))]" style={position}><Inbox panelId={panelId} onClose={() => { setOpen(false); anchor.current?.focus() }} /></div>, document.body)}</>
}
