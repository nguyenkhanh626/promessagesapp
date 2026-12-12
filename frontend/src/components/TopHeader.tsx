import { useEffect, useRef, useState } from 'react'
import { ChevronDown, CircleHelp, KeyRound, Search, UserRound, LogOut, Moon, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { resolveFileUrl } from '../config/runtimeConfig'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import type { UserPresenceStatus } from '../types/chat'

const STATUS_OPTIONS: { key: UserPresenceStatus; label: string; dotClass: string }[] = [
  { key: 'ONLINE', label: 'Đang hoạt động', dotClass: 'online' },
  { key: 'BUSY', label: 'Đang bận', dotClass: 'busy' },
  { key: 'AWAY', label: 'Tạm vắng', dotClass: 'away' },
  { key: 'OFFLINE', label: 'Ngoại tuyến', dotClass: 'offline' },
]

const STATUS_DOT_CLASS: Record<UserPresenceStatus, string> = {
  ONLINE: 'online',
  BUSY: 'busy',
  AWAY: 'away',
  OFFLINE: 'offline',
}

export function TopHeader() {
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { user, myStatus, updateMyStatus, logout } = useAuth()
  const { isDark, toggleTheme } = useTheme()

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }

    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setIsAccountMenuOpen(false)
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsAccountMenuOpen(false)
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  const initial = user?.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'
  const currentDotClass = STATUS_DOT_CLASS[myStatus] || 'online'
  const resolvedAvatarUrl = resolveFileUrl(user?.avatarUrl)

  const handleLogoutClick = async () => {
    setIsAccountMenuOpen(false)
    await logout()
    navigate('/login')
  }

  return (
    <header className="top-header">
      <Link className="brand" to="/chat" aria-label="ProMessages - Trang trò chuyện">
        <span className="brand-mark" aria-hidden="true">
          <MessageMark />
        </span>
        <span>ProMessages</span>
      </Link>

      <label className="global-search">
        <Search size={18} strokeWidth={1.8} aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          placeholder="Tìm kiếm (Ctrl + E)"
          aria-label="Tìm kiếm"
        />
        <kbd>Ctrl E</kbd>
      </label>

      <div className="header-actions">
        <button
          className="icon-button theme-toggle-button"
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Chuyển sang giao diện Sáng (Light Mode)' : 'Chuyển sang giao diện Tối (Dark Mode)'}
          aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {isDark ? <Sun size={19} strokeWidth={1.9} /> : <Moon size={19} strokeWidth={1.9} />}
        </button>

        <button className="icon-button help-button" type="button" aria-label="Trợ giúp" title="Trợ giúp">
          <CircleHelp size={20} strokeWidth={1.8} />
        </button>

        <div className="account-menu-container" ref={accountMenuRef}>
          <button
            className={`account-trigger${isAccountMenuOpen ? ' is-open' : ''}`}
            type="button"
            aria-expanded={isAccountMenuOpen}
            aria-haspopup="menu"
            onClick={() => setIsAccountMenuOpen((open) => !open)}
          >
            <span className="avatar overflow-hidden">
              {resolvedAvatarUrl ? (
                <img src={resolvedAvatarUrl} alt={user?.displayName} className="h-full w-full object-cover" />
              ) : (
                initial
              )}
              <span className={`presence-dot ${currentDotClass}`} />
            </span>
            <span className="account-name">{user?.displayName || 'Người dùng'}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>

          {isAccountMenuOpen && (
            <div className="account-menu" role="menu">
              <div className="account-summary">
                <span className="avatar avatar-large overflow-hidden">
                  {resolvedAvatarUrl ? (
                    <img src={resolvedAvatarUrl} alt={user?.displayName} className="h-full w-full object-cover" />
                  ) : (
                    initial
                  )}
                  <span className={`presence-dot ${currentDotClass}`} />
                </span>
                <div>
                  <strong>{user?.displayName || 'Người dùng'}</strong>
                  <span className="truncate max-w-[180px] block">{user?.email || 'Tài khoản ProMessages'}</span>
                </div>
              </div>

              <button
                className="menu-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  navigate('/profile')
                  setIsAccountMenuOpen(false)
                }}
              >
                <UserRound size={17} aria-hidden="true" />
                Thông tin cá nhân
              </button>

              <button
                className="menu-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  navigate('/settings')
                  setIsAccountMenuOpen(false)
                }}
              >
                <KeyRound size={17} aria-hidden="true" />
                Đổi mật khẩu & Bảo mật
              </button>

              <button
                className="menu-item"
                type="button"
                role="menuitem"
                onClick={toggleTheme}
              >
                {isDark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
                {isDark ? 'Chế độ Sáng (Light Mode)' : 'Chế độ Tối (Dark Mode)'}
              </button>

              <div className="status-section">
                <span className="status-heading">Trạng thái</span>
                {STATUS_OPTIONS.map((option) => (
                  <button
                    className="status-option"
                    key={option.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={myStatus === option.key}
                    onClick={() => updateMyStatus(option.key)}
                  >
                    <span className={`presence-dot ${option.dotClass}`} />
                    {option.label}
                    {myStatus === option.key && <span className="status-check">✓</span>}
                  </button>
                ))}
              </div>

              <div className="menu-divider" />
              <button
                className="menu-item text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300"
                type="button"
                role="menuitem"
                onClick={handleLogoutClick}
              >
                <LogOut size={17} aria-hidden="true" />
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

function MessageMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 5.25h15v11h-8.1L6 19.5v-3.25H4.5v-11Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M8 9h8M8 12.5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
