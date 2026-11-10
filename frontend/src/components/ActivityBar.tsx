import {
  Bell,
  MessageSquare,
  PanelsTopLeft,
  Phone,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useNotifications } from '../context/NotificationContext'

type ActivityItem = {
  label: string
  path: string
  icon: LucideIcon
}

const activityItems: ActivityItem[] = [
  { label: 'Hoạt động', path: '/activity', icon: Bell },
  { label: 'Trò chuyện', path: '/chat', icon: MessageSquare },
  { label: 'Bạn bè', path: '/friends', icon: Users },
  { label: 'Cuộc gọi', path: '/calls', icon: Phone },
  { label: 'Bảng vẽ', path: '/whiteboard', icon: PanelsTopLeft },
  { label: 'Trợ lý AI', path: '/ai-assistant', icon: Sparkles },
]

export function ActivityBar() {
  const { unreadCount } = useNotifications()

  return (
    <nav className="activity-bar" aria-label="Điều hướng chính">
      <div className="activity-items">
        {activityItems.map(({ label, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => `activity-link relative${isActive ? ' active' : ''}`}
            title={label}
            aria-label={label}
          >
            <span className="relative inline-flex">
              <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
              {path === '/activity' && unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
      <NavLink
        to="/settings"
        className={({ isActive }) => `activity-link activity-settings${isActive ? ' active' : ''}`}
        title="Cài đặt"
        aria-label="Cài đặt"
      >
        <Settings size={21} strokeWidth={1.8} aria-hidden="true" />
        <span>Cài đặt</span>
      </NavLink>
    </nav>
  )
}
