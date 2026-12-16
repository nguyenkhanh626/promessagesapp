import React, { useEffect, useState, useCallback } from 'react'
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  RefreshCw,
  Search,
  Video,
  Users,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useCall } from '../context/CallContext'
import { callService } from '../services/callService'
import type { CallHistoryItem, CallStats } from '../types/calling'

type TypeFilter = 'ALL' | 'AUDIO' | 'VIDEO' | 'GROUP'
type StatusFilter = 'ALL' | 'COMPLETED' | 'MISSED' | 'REJECTED'

export const CallsPage: React.FC = () => {
  const { user } = useAuth()
  const { startCall, joinGroupCall, callStatus } = useCall()
  const [history, setHistory] = useState<CallHistoryItem[]>([])
  const [stats, setStats] = useState<CallStats | null>(null)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  const loadHistory = useCallback(async () => {
    if (!user?.id) return
    setIsLoading(true)
    try {
      const result = await callService.getCallHistory(
        user.id,
        typeFilter,
        statusFilter,
        debouncedSearchQuery,
        currentPage,
        pageSize
      )
      setHistory(result.content)
      setCurrentPage(result.page)
      setTotalPages(result.totalPages)
    } catch (err) {
      console.error('Lỗi khi tải lịch sử cuộc gọi:', err)
      setHistory([])
      setTotalPages(0)
    } finally {
      setIsLoading(false)
    }
  }, [user?.id, typeFilter, statusFilter, debouncedSearchQuery, currentPage, pageSize])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setCurrentPage(0)
      setDebouncedSearchQuery(searchQuery)
    }, 300)
    return () => window.clearTimeout(timeoutId)
  }, [searchQuery])

  const loadStats = useCallback(async () => {
    if (!user?.id) return
    setStats(await callService.getCallStats(user.id))
  }, [user?.id])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const refreshData = useCallback(() => {
    void loadHistory()
    void loadStats()
  }, [loadHistory, loadStats])

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return '00:00'
    const hrs = Math.floor(seconds / 3600)
    const mins = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    if (hrs > 0) {
      return `${hrs}h ${mins}m ${secs.toString().padStart(2, '0')}s`
    }
    return `${mins}m ${secs.toString().padStart(2, '0')}s`
  }

  const formatCallTime = (dateStr?: any) => {
    if (!dateStr) return ''
    try {
      if (Array.isArray(dateStr)) {
        const [year, month, day, hour = 0, minute = 0] = dateStr
        const date = new Date(year, month - 1, day, hour, minute)
        return date.toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      }
      const date = new Date(dateStr)
      return isNaN(date.getTime())
        ? String(dateStr)
        : date.toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          })
    } catch {
      return String(dateStr)
    }
  }

  const safeHistory = Array.isArray(history) ? history : []

  const getCallMeta = (item: CallHistoryItem) => {
    const isGroup = Boolean(item.isGroup)
    const isCaller =
      item.initiatorId === user?.id ||
      item.initiatorId === user?.email ||
      item.initiatorName === user?.displayName

    const displayName = isGroup
      ? item.groupName || item.otherUserName || 'Cuộc họp nhóm'
      : item.otherUserName ||
        (isCaller ? item.receiverName : item.initiatorName) ||
        (isCaller ? item.receiverId : item.initiatorId) ||
        'Người dùng'

    const avatarUrl = isGroup
      ? undefined
      : item.otherUserAvatar || (isCaller ? item.receiverAvatar : item.initiatorAvatar)

    const targetId = isGroup
      ? item.roomId
      : item.otherUserId || (isCaller ? item.receiverId : item.initiatorId)

    const isMissedOrFailed =
      item.status === 'MISSED' ||
      item.status === 'REJECTED' ||
      item.status === 'CANCELLED' ||
      item.status === 'BUSY'

    return {
      isGroup,
      isCaller,
      displayName,
      avatarUrl,
      targetId,
      isMissedOrFailed,
    }
  }

  const handleQuickCall = (item: CallHistoryItem, callType: 'AUDIO' | 'VIDEO') => {
    const { isGroup, targetId, displayName, avatarUrl } = getCallMeta(item)
    if (!targetId) return

    if (isGroup) {
      joinGroupCall(targetId, displayName, callType)
      return
    }

    startCall(
      {
        id: targetId,
        displayName,
        avatarUrl,
      },
      callType
    )
  }

  const getInitials = (name: string) => {
    if (!name) return 'U'
    const parts = name.trim().split(/\s+/)
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }

  const getStatusLabel = (item: CallHistoryItem, isCaller: boolean) => {
    if (item.status === 'MISSED') {
      return {
        label: 'Cuộc gọi nhỡ',
        cls: 'text-rose-400 font-semibold bg-rose-500/10',
        icon: <PhoneMissed size={12} />,
      }
    }
    if (item.status === 'REJECTED' || item.status === 'CANCELLED' || item.status === 'BUSY') {
      return {
        label: item.status === 'REJECTED' ? 'Đã từ chối' : item.status === 'BUSY' ? 'Máy bận' : 'Đã hủy',
        cls: 'text-amber-400 font-medium bg-amber-500/10',
        icon: <PhoneMissed size={12} />,
      }
    }
    if (item.isGroup) {
      return {
        label: 'Hoàn tất',
        cls: 'text-emerald-400 font-medium bg-emerald-500/10',
        icon: <Users size={12} />,
      }
    }
    if (isCaller) {
      return {
        label: 'Cuộc gọi đi',
        cls: 'text-indigo-400 font-medium bg-indigo-500/10',
        icon: <PhoneOutgoing size={12} />,
      }
    }
    return {
      label: 'Cuộc gọi đến',
      cls: 'text-emerald-400 font-medium bg-emerald-500/10',
      icon: <PhoneIncoming size={12} />,
    }
  }

  return (
    <div className="flex h-full w-full flex-col bg-[var(--teams-canvas-bg)] text-[var(--teams-text-primary)]">
      {/* Header gọn nhẹ */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--teams-border)] px-3 sm:px-6 py-3 sm:py-4 shrink-0">
        <div>
          <h1 className="text-lg font-semibold">Cuộc gọi</h1>
          <p className="text-xs text-[var(--teams-text-muted)] mt-0.5">
            {stats?.totalCalls ?? safeHistory.length} cuộc gọi
            {' • '}
            {stats?.missedCalls ?? 0} nhỡ
            {' • '}
            {stats?.groupCalls ?? 0} nhóm
            {' • '}
            {formatDuration(stats?.totalDurationSeconds ?? 0)}
          </p>
        </div>

        <button
          type="button"
          onClick={refreshData}
          disabled={isLoading}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--teams-border)] px-3 text-xs font-medium text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] hover:text-[var(--teams-text-primary)] transition-colors"
        >
          <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </header>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--teams-border)] px-3 sm:px-6 py-2.5 shrink-0">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              { key: 'ALL', label: 'Tất cả' },
              { key: 'AUDIO', label: 'Thoại' },
              { key: 'VIDEO', label: 'Video' },
              { key: 'GROUP', label: 'Nhóm' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setCurrentPage(0)
                setTypeFilter(tab.key)
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === tab.key
                  ? 'bg-[var(--teams-brand)] text-white'
                  : 'text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] hover:text-[var(--teams-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <select
            value={statusFilter}
            onChange={(e) => {
              setCurrentPage(0)
              setStatusFilter(e.target.value as StatusFilter)
            }}
            className="ml-1 h-7 rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] px-2 text-xs text-[var(--teams-text-primary)] focus:border-[var(--teams-brand)] focus:outline-none"
            aria-label="Lọc theo trạng thái cuộc gọi"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="COMPLETED">Thành công</option>
            <option value="MISSED">Cuộc gọi nhỡ</option>
            <option value="REJECTED">Từ chối / Hủy</option>
          </select>
        </div>

        <div className="relative w-56">
          <Search size={14} className="absolute left-2.5 top-2 text-[var(--teams-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên..."
            className="h-8 w-full rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] pl-8 pr-3 text-xs text-[var(--teams-text-primary)] placeholder-[var(--teams-text-muted)] focus:border-[var(--teams-brand)] focus:outline-none"
          />
        </div>

      </div>

      {/* Danh sách các cuộc gọi */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {safeHistory.length === 0 ? (
          <div className="py-16 text-center">
            <Phone size={28} className="mx-auto mb-2.5 text-[var(--teams-text-muted)] opacity-60" />
            <p className="text-sm font-medium text-[var(--teams-text-secondary)]">
              Không có lịch sử cuộc gọi nào
            </p>
            <p className="text-xs text-[var(--teams-text-muted)] mt-1">
              Các cuộc gọi 1-1 và cuộc họp nhóm sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl divide-y divide-[var(--teams-border)] rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] overflow-hidden">
            {safeHistory.map((item) => {
              const { isGroup, isCaller, displayName, avatarUrl, isMissedOrFailed } = getCallMeta(item)
              const statusBadge = getStatusLabel(item, isCaller)

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--teams-surface-hover)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[var(--teams-brand)]/15 text-[var(--teams-brand)] flex items-center justify-center font-semibold text-xs">
                      {isGroup ? (
                        <Users size={17} />
                      ) : avatarUrl ? (
                        <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                      ) : (
                        getInitials(displayName)
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-medium truncate">{displayName}</h4>
                        {isGroup && (
                          <span className="text-[11px] text-[var(--teams-text-muted)] shrink-0">
                            • Nhóm{item.participantCount ? ` (${item.participantCount})` : ''}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--teams-text-secondary)] mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          {statusBadge.icon}
                          <span className={isMissedOrFailed ? 'text-rose-500 font-medium' : ''}>
                            {statusBadge.label}
                          </span>
                        </span>
                        <span>•</span>
                        <span>{item.callType === 'VIDEO' ? 'Video' : 'Thoại'}</span>
                        <span>•</span>
                        <span>{formatCallTime(item.createdAt)}</span>
                        {!isMissedOrFailed && (
                          <>
                            <span>•</span>
                            <span className="font-mono">{formatDuration(item.durationSeconds)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickCall(item, 'AUDIO')}
                      disabled={callStatus !== 'IDLE'}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--teams-text-secondary)] hover:bg-[var(--teams-brand)] hover:text-white transition-colors disabled:opacity-40"
                      title={isGroup ? `Gọi thoại nhóm ${displayName}` : `Gọi thoại lại cho ${displayName}`}
                    >
                      <Phone size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickCall(item, 'VIDEO')}
                      disabled={callStatus !== 'IDLE'}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--teams-text-secondary)] hover:bg-[var(--teams-brand)] hover:text-white transition-colors disabled:opacity-40"
                      title={isGroup ? `Họp video nhóm ${displayName}` : `Gọi video lại cho ${displayName}`}
                    >
                      <Video size={15} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div className="mx-auto mt-3 flex max-w-3xl flex-wrap items-center justify-between gap-3 border-t border-[var(--teams-border)] pt-3 text-xs text-[var(--teams-text-secondary)]">
          <label className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setCurrentPage(0)
              }}
              className="h-8 rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] px-2 text-[var(--teams-text-primary)] focus:border-[var(--teams-brand)] focus:outline-none"
              aria-label="Số cuộc gọi mỗi trang"
            >
              {[3, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            <span>dòng / trang</span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(0, page - 1))}
              disabled={currentPage <= 0 || isLoading}
              className="h-8 rounded-md border border-[var(--teams-border)] px-3 hover:bg-[var(--teams-surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Prev
            </button>
            <span>Trang {totalPages === 0 ? 1 : currentPage + 1}/{Math.max(1, totalPages)}</span>
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(totalPages - 1, page + 1))}
              disabled={totalPages === 0 || currentPage >= totalPages - 1 || isLoading}
              className="h-8 rounded-md border border-[var(--teams-border)] px-3 hover:bg-[var(--teams-surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
