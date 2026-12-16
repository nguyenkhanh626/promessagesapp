import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import {
  Camera,
  Check,
  Copy,
  Download,
  ImageUp,
  Link2,
  MessageSquare,
  RefreshCw,
  Search,
  UserMinus,
  Users,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { resolveFileUrl } from '../config/runtimeConfig'
import { useAuth } from '../context/AuthContext'
import { chatService } from '../services/chatService'
import { friendService } from '../services/friendService'
import type { User } from '../types/auth'
import type { UserPresenceStatus } from '../types/chat'
import type { UserLookupResult } from '../types/friend'

type FriendsTab = 'FRIENDS' | 'ADD_QR'

const STATUS_DOT: Record<UserPresenceStatus, string> = {
  ONLINE: 'bg-emerald-500',
  BUSY: 'bg-rose-500',
  AWAY: 'bg-amber-400',
  OFFLINE: 'bg-gray-400',
}

const STATUS_TEXT: Record<UserPresenceStatus, string> = {
  ONLINE: 'Đang hoạt động',
  BUSY: 'Đang bận',
  AWAY: 'Tạm vắng',
  OFFLINE: 'Ngoại tuyến',
}

export function FriendsPage() {
  const { user: currentUser, refreshUser } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<FriendsTab>('FRIENDS')
  const [friends, setFriends] = useState<User[]>([])
  const [friendQuery, setFriendQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserPresenceStatus>('ALL')
  const [isLoadingFriends, setIsLoadingFriends] = useState(false)
  const [friendPage, setFriendPage] = useState(0)
  const [friendPageSize, setFriendPageSize] = useState(10)
  const [friendTotalElements, setFriendTotalElements] = useState(0)
  const [friendTotalPages, setFriendTotalPages] = useState(0)

  const [busyId, setBusyId] = useState<string | null>(null)
  const [pendingUnfriend, setPendingUnfriend] = useState<User | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Kết bạn & QR
  const [myInviteCode, setMyInviteCode] = useState<string>(currentUser?.inviteCode || '')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [copiedType, setCopiedType] = useState<'CODE' | 'LINK' | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [lookupResult, setLookupResult] = useState<UserLookupResult | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [isSendingReq, setIsSendingReq] = useState(false)
  const [noteInput, setNoteInput] = useState('Xin chào! Kết bạn với mình trên ProMessages nhé.')
  const [isCameraScanning, setIsCameraScanning] = useState(false)

  const qrFileInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanRafRef = useRef<number | null>(null)

  const stopCameraScan = useCallback(() => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current)
      scanRafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsCameraScanning(false)
  }, [])

  useEffect(() => {
    return () => stopCameraScan()
  }, [stopCameraScan])

  useEffect(() => {
    if (activeTab !== 'ADD_QR') {
      stopCameraScan()
    }
  }, [activeTab, stopCameraScan])

  useEffect(() => {
    if (currentUser?.inviteCode) {
      setMyInviteCode(currentUser.inviteCode)
    }
  }, [currentUser?.inviteCode])

  const loadFriends = useCallback(async () => {
    setIsLoadingFriends(true)
    try {
      const result = await friendService.getFriendsPage(
        friendQuery.trim(),
        statusFilter === 'ALL' ? undefined : statusFilter,
        friendPage,
        friendPageSize
      )
      setFriends(result.content)
      setFriendPage(result.page)
      setFriendTotalElements(result.totalElements)
      setFriendTotalPages(result.totalPages)
    } catch {
      setFriends([])
      setFriendTotalElements(0)
      setFriendTotalPages(0)
    } finally {
      setIsLoadingFriends(false)
    }
  }, [friendQuery, statusFilter, friendPage, friendPageSize])

  useEffect(() => {
    loadFriends()
  }, [loadFriends])

  const inviteShareUrl = myInviteCode
    ? `${window.location.origin}/chat?invite=${encodeURIComponent(myInviteCode)}`
    : ''

  useEffect(() => {
    if (!inviteShareUrl) return
    let cancelled = false
    QRCode.toDataURL(inviteShareUrl, {
      width: 200,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [inviteShareUrl])

  const handleStartChat = async (targetUser: { id: string }) => {
    try {
      const conv = await chatService.getOrCreateDirectConversation(targetUser.id)
      navigate(`/chat?conversationId=${conv.id}`)
    } catch {
      setFeedback('Không thể mở cuộc trò chuyện lúc này.')
    }
  }

  useEffect(() => {
    if (!pendingUnfriend) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingUnfriend(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pendingUnfriend])

  const handleRemoveFriend = async (friend: User) => {
    if (busyId) return
    setBusyId(friend.id)
    setFeedback(null)
    try {
      await friendService.removeFriend(friend.id)
      setFriends((prev) => prev.filter((f) => f.id !== friend.id))
      setFeedback(`Đã hủy kết bạn với ${friend.displayName}.`)
      setPendingUnfriend(null)
    } catch (err: any) {
      setFeedback(err?.response?.data?.message || err?.message || 'Không thể hủy kết bạn lúc này.')
      setPendingUnfriend(null)
      await loadFriends()
    } finally {
      setBusyId(null)
    }
  }

  const handleCopy = async (text: string, type: 'CODE' | 'LINK') => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(type)
      setTimeout(() => setCopiedType(null), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleRegenerateCode = async () => {
    if (isRegenerating) return
    setIsRegenerating(true)
    try {
      const nextCode = await friendService.regenerateInviteCode()
      setMyInviteCode(nextCode)
      await refreshUser()
      setFeedback('Đã tạo mã giới thiệu mới.')
    } catch {
      setFeedback('Không thể tạo mã mới.')
    } finally {
      setIsRegenerating(false)
    }
  }

  const handleDownloadMyQr = () => {
    if (!qrDataUrl || !myInviteCode) return
    const a = document.createElement('a')
    a.href = qrDataUrl
    a.download = `ProMessages-QR-${myInviteCode}.png`
    a.click()
  }

  const performLookup = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim()
    if (!trimmed) return
    setIsLookingUp(true)
    setLookupError(null)
    setLookupResult(null)
    try {
      const res = await friendService.lookupByInviteCode(trimmed)
      setLookupResult(res)
    } catch (err: any) {
      setLookupError(err?.response?.data?.message || err?.message || 'Không tìm thấy người dùng với mã này.')
    } finally {
      setIsLookingUp(false)
    }
  }, [])

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    await performLookup(codeInput)
  }

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setLookupError(null)
    const img = new Image()
    const objUrl = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          setLookupError('Không thể xử lý hình ảnh QR.')
          return
        }
        ctx.drawImage(img, 0, 0)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const decoded = jsQR(imageData.data, imageData.width, imageData.height)
        if (decoded?.data) {
          setCodeInput(decoded.data)
          void performLookup(decoded.data)
        } else {
          setLookupError('Không nhận diện được mã QR trong ảnh đã chọn. Hãy chọn ảnh QR rõ nét hơn.')
        }
      } finally {
        URL.revokeObjectURL(objUrl)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objUrl)
      setLookupError('Tệp ảnh không hợp lệ.')
    }
    img.src = objUrl
  }

  const handleStartCameraScan = async () => {
    if (isCameraScanning) {
      stopCameraScan()
      return
    }
    setLookupError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setIsCameraScanning(true)

      setTimeout(() => {
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        video.play().catch(() => {})

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')

        const tick = () => {
          if (!videoRef.current || !streamRef.current) return
          if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const code = jsQR(imgData.data, imgData.width, imgData.height)
            if (code?.data) {
              stopCameraScan()
              setCodeInput(code.data)
              void performLookup(code.data)
              return
            }
          }
          scanRafRef.current = requestAnimationFrame(tick)
        }
        scanRafRef.current = requestAnimationFrame(tick)
      }, 150)
    } catch {
      setLookupError('Không thể truy cập Camera. Bạn có thể tải ảnh QR lên hoặc nhập mã giới thiệu trực tiếp.')
    }
  }

  const handleSendRequest = async () => {
    if (!lookupResult || isSendingReq) return
    setIsSendingReq(true)
    setFeedback(null)
    try {
      await friendService.sendFriendRequest({
        targetUserId: lookupResult.userId,
        note: noteInput.trim() || undefined,
      })
      setFeedback(`Đã gửi lời mời kết bạn tới ${lookupResult.displayName}.`)
      setLookupResult((prev) => (prev ? { ...prev, relationStatus: 'PENDING_SENT' } : prev))
    } catch (err: any) {
      setFeedback(err?.response?.data?.message || err?.message || 'Không thể gửi lời mời kết bạn.')
    } finally {
      setIsSendingReq(false)
    }
  }

  const handleAcceptFromLookup = async () => {
    if (!lookupResult?.pendingRequestId || isSendingReq) return
    setIsSendingReq(true)
    setFeedback(null)
    try {
      await friendService.acceptRequest(lookupResult.pendingRequestId)
      setFeedback(`Đã kết bạn với ${lookupResult.displayName}.`)
      setLookupResult((prev) => (prev ? { ...prev, relationStatus: 'FRIENDS', pendingRequestId: null } : prev))
      await loadFriends()
    } catch (err: any) {
      setFeedback(err?.response?.data?.message || err?.message || 'Không thể chấp nhận lời mời.')
    } finally {
      setIsSendingReq(false)
    }
  }

  return (
    <section className="flex h-full flex-col bg-[var(--teams-canvas-bg)] text-[var(--teams-text-primary)]">
      <div className="border-b border-[var(--teams-border)] px-6 py-3 shrink-0">
        <div className="mx-auto flex max-w-3xl items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('FRIENDS')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'FRIENDS'
                ? 'bg-[var(--teams-brand)] text-white'
                : 'text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] hover:text-[var(--teams-text-primary)]'
            }`}
          >
            Danh sách ({friendTotalElements})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ADD_QR')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'ADD_QR'
                ? 'bg-[var(--teams-brand)] text-white'
                : 'text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] hover:text-[var(--teams-text-primary)]'
            }`}
          >
            Mã QR &amp; Kết bạn
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-3xl">
          {feedback && (
            <div className="mb-3 rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] px-3.5 py-2 text-xs text-[var(--teams-text-secondary)]">
              {feedback}
            </div>
          )}

          {activeTab === 'FRIENDS' && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={14} className="absolute left-2.5 top-2.5 text-[var(--teams-text-muted)]" />
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => {
                      setFriendPage(0)
                      setFriendQuery(e.target.value)
                    }}
                    placeholder="Tìm bạn bè theo tên hoặc email..."
                    className="h-9 w-full rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] pl-8 pr-3 text-xs text-[var(--teams-text-primary)] placeholder-[var(--teams-text-muted)] focus:border-[var(--teams-brand)] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'ALL', label: 'Tất cả' },
                      { key: 'ONLINE', label: 'Online' },
                      { key: 'BUSY', label: 'Bận' },
                      { key: 'AWAY', label: 'Vắng' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setFriendPage(0)
                        setStatusFilter(st.key)
                      }}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        statusFilter === st.key
                          ? 'bg-[var(--teams-brand)] text-white'
                          : 'border border-[var(--teams-border)] text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoadingFriends ? (
                <div className="py-12 text-center text-sm text-[var(--teams-text-muted)]">
                  Đang tải danh sách bạn bè...
                </div>
              ) : friends.length === 0 ? (
                <div className="py-16 text-center">
                  <Users size={28} className="mx-auto mb-2.5 text-[var(--teams-text-muted)] opacity-60" />
                  <p className="text-sm font-medium text-[var(--teams-text-secondary)]">
                    Chưa có bạn bè nào
                  </p>
                  <p className="mt-1 text-xs text-[var(--teams-text-muted)]">
                    Chuyển sang mục &quot;Mã QR &amp; Kết bạn&quot; để kết nối với mọi người.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--teams-border)] rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] overflow-hidden">
                  {friends.map((friend) => {
                    const avatarSrc = resolveFileUrl(friend.avatarUrl)
                    const presence: UserPresenceStatus = friend.status || 'OFFLINE'
                    return (
                      <div
                        key={friend.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--teams-surface-hover)] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-9 w-9 shrink-0">
                            <div className="h-9 w-9 rounded-full overflow-hidden bg-[var(--teams-brand)] flex items-center justify-center text-xs font-semibold text-white">
                              {avatarSrc ? (
                                <img src={avatarSrc} alt={friend.displayName} className="h-full w-full object-cover" />
                              ) : (
                                (friend.displayName || 'U').charAt(0).toUpperCase()
                              )}
                            </div>
                            <span
                              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--teams-surface)] ${STATUS_DOT[presence]}`}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium truncate">{friend.displayName}</p>
                              <span className="text-[11px] text-[var(--teams-text-muted)] shrink-0">
                                {STATUS_TEXT[presence]}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--teams-text-muted)] truncate">{friend.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartChat(friend)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-3 text-xs font-medium text-white transition-colors"
                          >
                            <MessageSquare size={13} />
                            <span>Nhắn tin</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === friend.id}
                            onClick={() => setPendingUnfriend(friend)}
                            title="Hủy kết bạn"
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--teams-text-muted)] hover:bg-rose-500/10 hover:text-rose-500 transition-colors disabled:opacity-40"
                          >
                            <UserMinus size={15} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--teams-border)] pt-3 text-xs text-[var(--teams-text-secondary)]">
                <label className="flex items-center gap-2">
                  <span>Hiển thị</span>
                  <select
                    value={friendPageSize}
                    onChange={(e) => {
                      setFriendPageSize(Number(e.target.value))
                      setFriendPage(0)
                    }}
                    className="h-8 rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] px-2 text-[var(--teams-text-primary)] focus:border-[var(--teams-brand)] focus:outline-none"
                    aria-label="Số bạn bè mỗi trang"
                  >
                    {[3, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                  <span>dòng / trang</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFriendPage((page) => Math.max(0, page - 1))}
                    disabled={friendPage <= 0 || isLoadingFriends}
                    className="h-8 rounded-md border border-[var(--teams-border)] px-3 hover:bg-[var(--teams-surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span>Trang {friendTotalPages === 0 ? 1 : friendPage + 1}/{Math.max(1, friendTotalPages)}</span>
                  <button
                    type="button"
                    onClick={() => setFriendPage((page) => Math.min(friendTotalPages - 1, page + 1))}
                    disabled={friendTotalPages === 0 || friendPage >= friendTotalPages - 1 || isLoadingFriends}
                    className="h-8 rounded-md border border-[var(--teams-border)] px-3 hover:bg-[var(--teams-surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === 'ADD_QR' && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-semibold">Mã của bạn</h2>
                  <p className="text-xs text-[var(--teams-text-muted)] mt-0.5">
                    Chia sẻ mã hoặc QR để người khác kết bạn nhanh.
                  </p>
                </div>

                <div className="flex justify-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Mã QR kết bạn"
                      className="h-44 w-44 rounded-lg border border-[var(--teams-border)] bg-white p-2"
                    />
                  ) : (
                    <div className="h-44 w-44 rounded-lg border border-[var(--teams-border)] flex items-center justify-center text-xs text-[var(--teams-text-muted)]">
                      Đang tạo QR...
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] px-3 py-2">
                  <span className="font-mono text-sm font-semibold whitespace-nowrap">
                    {myInviteCode || '---'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!myInviteCode}
                      onClick={() => handleCopy(myInviteCode, 'CODE')}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-2.5 py-1 text-xs font-medium text-white transition-colors disabled:opacity-40"
                    >
                      {copiedType === 'CODE' ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedType === 'CODE' ? 'Đã chép' : 'Chép mã'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      disabled={isRegenerating}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--teams-border)] text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] disabled:opacity-40 transition-colors"
                      title="Tạo mã mới"
                    >
                      <RefreshCw size={13} className={isRegenerating ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!qrDataUrl}
                    onClick={handleDownloadMyQr}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] hover:bg-[var(--teams-surface-hover)] text-xs font-medium text-[var(--teams-text-primary)] transition-colors disabled:opacity-40"
                  >
                    <Download size={13} />
                    <span>Tải ảnh QR</span>
                  </button>
                  <button
                    type="button"
                    disabled={!inviteShareUrl}
                    onClick={() => handleCopy(inviteShareUrl, 'LINK')}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] hover:bg-[var(--teams-surface-hover)] text-xs font-medium text-[var(--teams-text-primary)] transition-colors disabled:opacity-40"
                  >
                    {copiedType === 'LINK' ? <Check size={13} /> : <Link2 size={13} />}
                    <span>{copiedType === 'LINK' ? 'Đã chép link' : 'Chép link'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] p-5 space-y-3.5">
                <div>
                  <h2 className="text-sm font-semibold">Tìm &amp; kết bạn qua mã giới thiệu / QR</h2>
                  <p className="text-xs text-[var(--teams-text-muted)] mt-0.5">
                    Nhập mã dạng PM-XXXXXX, dán link hoặc quét mã QR.
                  </p>
                </div>

                <form onSubmit={handleLookup} className="flex gap-2">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Nhập mã (VD: PM-8K3N9X) hoặc dán link..."
                    className="h-9 flex-1 rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] px-3 text-xs text-[var(--teams-text-primary)] placeholder-[var(--teams-text-muted)] focus:border-[var(--teams-brand)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isLookingUp || !codeInput.trim()}
                    className="h-9 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-3.5 text-xs font-medium text-white transition-colors disabled:opacity-50 shrink-0"
                  >
                    {isLookingUp ? 'Đang tìm...' : 'Tìm'}
                  </button>
                </form>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleQrImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => qrFileInputRef.current?.click()}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] hover:bg-[var(--teams-surface-hover)] text-xs font-medium text-[var(--teams-text-primary)] transition-colors"
                  >
                    <ImageUp size={14} className="text-[var(--teams-brand)]" />
                    <span>Quét từ ảnh QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartCameraScan}
                    className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition-colors ${
                      isCameraScanning
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                        : 'border-[var(--teams-border)] bg-[var(--teams-surface-muted)] hover:bg-[var(--teams-surface-hover)] text-[var(--teams-text-primary)]'
                    }`}
                  >
                    <Camera size={14} className={isCameraScanning ? 'text-rose-500' : 'text-[var(--teams-brand)]'} />
                    <span>{isCameraScanning ? 'Tắt Camera' : 'Quét bằng Camera'}</span>
                  </button>
                </div>

                {isCameraScanning && (
                  <div className="relative overflow-hidden rounded-lg border border-[var(--teams-brand)] bg-black aspect-video">
                    <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
                    <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-dashed border-emerald-400/80" />
                    <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] text-white whitespace-nowrap">
                      Đưa mã QR vào khung hình...
                    </span>
                  </div>
                )}

                {lookupError && (
                  <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                    {lookupError}
                  </p>
                )}

                {lookupResult && (
                  <div className="rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface-muted)] p-3.5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full overflow-hidden bg-[var(--teams-brand)] flex items-center justify-center text-sm font-semibold text-white shrink-0">
                        {lookupResult.avatarUrl ? (
                          <img
                            src={resolveFileUrl(lookupResult.avatarUrl)}
                            alt={lookupResult.displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          lookupResult.displayName.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{lookupResult.displayName}</p>
                        <p className="text-xs text-[var(--teams-text-muted)] truncate">{lookupResult.email}</p>
                      </div>
                    </div>

                    {lookupResult.relationStatus === 'FRIENDS' ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Đã là bạn bè
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartChat({ id: lookupResult.userId })}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-3 text-xs font-medium text-white transition-colors"
                        >
                          <MessageSquare size={13} />
                          <span>Nhắn tin</span>
                        </button>
                      </div>
                    ) : lookupResult.relationStatus === 'PENDING_SENT' ? (
                      <p className="text-xs text-[var(--teams-text-muted)]">
                        Đã gửi lời mời kết bạn, đang chờ phản hồi.
                      </p>
                    ) : lookupResult.relationStatus === 'PENDING_RECEIVED' ? (
                      <button
                        type="button"
                        disabled={isSendingReq}
                        onClick={handleAcceptFromLookup}
                        className="w-full h-8 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-3 text-xs font-medium text-white transition-colors disabled:opacity-50"
                      >
                        {isSendingReq ? 'Đang xử lý...' : 'Đồng ý kết bạn'}
                      </button>
                    ) : lookupResult.relationStatus === 'SELF' ? (
                      <p className="text-xs text-[var(--teams-text-muted)]">Đây là tài khoản của bạn.</p>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          placeholder="Lời chào kết bạn..."
                          className="h-8 w-full rounded-md border border-[var(--teams-border)] bg-[var(--teams-input-bg)] px-2.5 text-xs text-[var(--teams-text-primary)] placeholder-[var(--teams-text-muted)] focus:border-[var(--teams-brand)] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSendingReq}
                          onClick={handleSendRequest}
                          className="w-full h-8 rounded-md bg-[var(--teams-brand)] hover:bg-[var(--teams-brand-hover)] px-3 text-xs font-medium text-white transition-colors disabled:opacity-50"
                        >
                          {isSendingReq ? 'Đang gửi...' : 'Gửi lời mời kết bạn'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {pendingUnfriend && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !busyId && setPendingUnfriend(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unfriend-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] p-5 text-[var(--teams-text-primary)] shadow-xl"
          >
            <h2 id="unfriend-dialog-title" className="text-sm font-semibold">
              Hủy kết bạn với {pendingUnfriend.displayName}?
            </h2>
            <p className="mt-1.5 text-xs text-[var(--teams-text-secondary)]">
              Bạn sẽ cần gửi lại lời mời nếu muốn kết bạn lại sau này.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyId === pendingUnfriend.id}
                onClick={() => setPendingUnfriend(null)}
                className="rounded-md border border-[var(--teams-border)] px-3 py-1.5 text-xs font-medium text-[var(--teams-text-secondary)] hover:bg-[var(--teams-surface-hover)] transition-colors disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyId === pendingUnfriend.id}
                onClick={() => handleRemoveFriend(pendingUnfriend)}
                className="rounded-md bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-50"
              >
                {busyId === pendingUnfriend.id ? 'Đang xử lý...' : 'Hủy kết bạn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
