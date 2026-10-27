import { useEffect, useMemo, useState } from 'react'
import { AtSign, Bell, Check, CheckCheck, UserCheck, UserMinus, UserPlus, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { resolveFileUrl } from '../config/runtimeConfig'
import { useNotifications } from '../context/NotificationContext'
import { friendService } from '../services/friendService'
import type { AppNotification } from '../types/notification'

type ActivityFilter = 'ALL' | 'UNREAD' | 'FRIEND' | 'MENTION'

function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return 'Vừa xong'
  try {
    const date = new Date(dateStr)
    if (Number.isNaN(date.getTime()) || date.getFullYear() < 2000) {
      return 'Vừa xong'
    }
    const diffMs = Date.now() - date.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'Vừa xong'
    if (diffMin < 60) return `${diffMin} phút`
    const diffHours = Math.floor(diffMin / 60)
    if (diffHours < 24) return `${diffHours} giờ`
    return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  } catch {
    return 'Vừa xong'
  }
}

export function ActivityPage() {
  const {
    notifications,
    unreadCount,
    isLoading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    setNotificationActionStatus,
  } = useNotifications()
  const [filter, setFilter] = useState<ActivityFilter>('ALL')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    void refreshNotifications()
  }, [refreshNotifications])

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'UNREAD') return !item.read
      if (filter === 'FRIEND') {
        return (
          item.type === 'FRIEND_REQUEST' ||
          item.type === 'FRIEND_ACCEPTED' ||
          item.type === 'FRIEND_REMOVED'
        )
      }
      if (filter === 'MENTION') return item.type === 'MENTION'
      return true
    })
  }, [notifications, filter])

  const handleOpenNotification = async (item: AppNotification) => {
    if (!item.read) {
      await markAsRead(item.id)
    }
    if (item.type === 'MENTION' && item.referenceId) {
      const params = new URLSearchParams({ conversationId: item.referenceId })
      if (item.messageId) {
        params.set('messageId', item.messageId)
      }
      navigate(`/chat?${params.toString()}`)
    } else if (item.type === 'FRIEND_ACCEPTED') {
      navigate('/friends')
    }
  }

  const handleAcceptFriend = async (e: React.MouseEvent, item: AppNotification) => {
    e.stopPropagation()
    if (!item.referenceId || busyId) return
    setBusyId(item.id)
    setFeedback(null)
    try {
      await friendService.acceptRequest(item.referenceId)
      setNotificationActionStatus(item.id, 'ACCEPTED')
      if (!item.read) await markAsRead(item.id)
      setFeedback(`Đã kết bạn với ${item.actorName}.`)
    } catch (err: any) {
      setFeedback(err?.message || 'Lời mời kết bạn không còn hiệu lực hoặc đã được xử lý.')
      if (!item.read) await markAsRead(item.id)
      await refreshNotifications()
    } finally {
      setBusyId(null)
    }
  }

  const handleDeclineFriend = async (e: React.MouseEvent, item: AppNotification) => {
    e.stopPropagation()
    if (!item.referenceId || busyId) return
    setBusyId(item.id)
    setFeedback(null)
    try {
      await friendService.declineOrCancelRequest(item.referenceId)
      setNotificationActionStatus(item.id, 'DECLINED')
      if (!item.read) await markAsRead(item.id)
      setFeedback(`Đã từ chối lời mời của ${item.actorName}.`)
    } catch (err: any) {
      setFeedback(err?.message || 'Lời mời kết bạn không còn hiệu lực hoặc đã được xử lý.')
      if (!item.read) await markAsRead(item.id)
      await refreshNotifications()
    } finally {
      setBusyId(null)
    }
  }

  const renderBadgeIcon = (item: AppNotification) => {
    if (item.type === 'FRIEND_REQUEST') {
      return (
        <span className="h-4 w-4 rounded-full bg-[var(--teams-brand)] text-white flex items-center justify-center ring-2 ring-[var(--teams-canvas-bg)]">
          <UserPlus size={9} />
        </span>
      )
    }
    if (item.type === 'FRIEND_ACCEPTED') {
      return (
        <span className="h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-[var(--teams-canvas-bg)]">
          <UserCheck size={9} />
        </span>
      )
    }
    if (item.type === 'FRIEND_REMOVED') {
      return (
        <span className="h-4 w-4 rounded-full bg-rose-600 text-white flex items-center justify-center ring-2 ring-[var(--teams-canvas-bg)]">
          <UserMinus size={9} />
        </span>
      )
    }
    return (
      <span className="h-4 w-4 rounded-full bg-amber-500 text-white flex items-center justify-center ring-2 ring-[var(--teams-canvas-bg)]">
        <AtSign size={9} />
      </span>
    )
  }

  return (
    <section className="flex h-full flex-col bg-[var(--teams-canvas-bg)] text-[var(--teams-text-primary)]">
      <header className="flex items-center justify-between border-b border-[var(--teams-border)] px-6 py-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-semibold">Hoạt động</h1>
          {unreadCount > 0 && (
            <span className="rounded-full bg-[var(--teams-brand)] px-2 py-0.5 text-[11px] font-medium text-white">
              {unreadCount}
            </span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllAsRead}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--teams-brand)] hover:underline"
          >
            <CheckCheck size={14} />
            <span>Đánh dấu đã đọc</span>
          </button>
        )}
      </header>

      <div className="flex items-center gap-1 border-b border-[var(--teams-border)] px-6 py-2 shrink-0 overflow-x-auto">
        {(
          [
            { key: 'ALL', label: 'Tất cả' },
            { key: 'UNREAD', label: `Chưa đọc (${unreadCount})` },
            { key: 'FRIEND', label: 'Kết bạn' },
            { key: 'MENTION', label: 'Nhắc tới (@)' },
          ] as { key: ActivityFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab.key
                ? 'bg-[var(--teams-brand)] text-white'
                : 'text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] hover:text-[var(--teams-text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="mx-auto max-w-3xl">
          {feedback && (
            <div className="mb-3 rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] px-3.5 py-2 text-xs text-[var(--teams-text-secondary)]">
              {feedback}
            </div>
          )}

          {isLoading && notifications.length === 0 ? (
            <div className="py-16 text-center text-sm text-[var(--teams-text-muted)]">
              Đang tải thông báo...
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="py-16 text-center">
              <Bell size={28} className="mx-auto mb-2.5 text-[var(--teams-text-muted)] opacity-60" />
              <p className="text-sm font-medium text-[var(--teams-text-secondary)]">
                Chưa có thông báo nào
              </p>
              <p className="mt-1 text-xs text-[var(--teams-text-muted)]">
                Lời mời kết bạn, hủy kết bạn và tin nhắn nhắc tên (@) sẽ hiển thị ở đây.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--teams-border)] rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] overflow-hidden">
              {filteredNotifications.map((item) => {
                const avatarSrc = resolveFileUrl(item.actorAvatarUrl ?? undefined)
                const reqState = item.actionStatus
                return (
                  <div
                    key={item.id}
                    onClick={() => handleOpenNotification(item)}
                    className={`flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer ${
                      item.read
                        ? 'hover:bg-[var(--teams-surface-hover)]'
                        : 'bg-[var(--teams-surface-muted)] hover:bg-[var(--teams-surface-hover)]'
                    }`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <div className="h-9 w-9 rounded-full overflow-hidden bg-[var(--teams-brand)] flex items-center justify-center text-xs font-semibold text-white">
                        {avatarSrc ? (
                          <img src={avatarSrc} alt={item.actorName} className="h-full w-full object-cover" />
                        ) : (
                          (item.actorName || 'U').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="absolute -bottom-0.5 -right-0.5">{renderBadgeIcon(item)}</div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={`text-sm ${item.read ? 'text-[var(--teams-text-primary)]' : 'font-semibold text-[var(--teams-text-primary)]'}`}>
                          {item.title}
                        </p>
                        <span className="text-[11px] text-[var(--teams-text-muted)] shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      {item.content && (
                        <p className="mt-0.5 text-xs text-[var(--teams-text-secondary)] line-clamp-2">
                          {item.content}
                        </p>
                      )}

                      {item.type === 'FRIEND_REQUEST' && item.referenceId && (
                        <div className="mt-2 flex items-center gap-2">
                          {reqState === 'ACCEPTED' ? (
                            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              Đã chấp nhận
                            </span>
                          ) : reqState === 'DECLINED' ? (
                            <span className="text-xs text-[var(--teams-text-muted)]">Đã từ chối</span>
                          ) : reqState === 'EXPIRED' ? (
                            <span className="text-xs text-[var(--teams-text-muted)]">Lời mời không còn hiệu lực</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={(e) => handleAcceptFriend(e, item)}
                                className="inline-flex items-center gap-1 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-2.5 py-1 text-xs font-medium text-white transition-colors disabled:opacity-50"
                              >
                                <Check size={12} />
                                <span>Chấp nhận</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={(e) => handleDeclineFriend(e, item)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--teams-border)] px-2.5 py-1 text-xs font-medium text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] transition-colors disabled:opacity-50"
                              >
                                <X size={12} />
                                <span>Từ chối</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {!item.read && (
                      <span className="h-2 w-2 rounded-full bg-[var(--teams-brand)] shrink-0 mt-2" />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
