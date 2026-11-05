import React, { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import {
  Camera,
  Check,
  Copy,
  Download,
  ImageUp,
  Link2,
  Loader2,
  MessageSquare,
  QrCode,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import type { User } from '../../types/auth'
import type { UserPresenceStatus } from '../../types/chat'
import type { FriendRequestItem, UserLookupResult } from '../../types/friend'
import { friendService } from '../../services/friendService'
import { useAuth } from '../../context/AuthContext'
import { STATUS_CONFIG } from './UserDirectoryModal'

export type FriendsModalTab = 'QR_INVITE' | 'REQUESTS' | 'FRIENDS'

interface FriendsAndQrModalProps {
  isOpen: boolean
  initialTab?: FriendsModalTab
  initialInviteCode?: string | null
  incomingRequests: FriendRequestItem[]
  outgoingRequests: FriendRequestItem[]
  onRefreshRequests: () => Promise<void>
  onClose: () => void
  onStartDirectChat: (targetUser: User) => void
  onShowToast?: (message: string, type?: 'error' | 'success') => void
}

export const FriendsAndQrModal: React.FC<FriendsAndQrModalProps> = ({
  isOpen,
  initialTab = 'QR_INVITE',
  initialInviteCode = null,
  incomingRequests,
  outgoingRequests,
  onRefreshRequests,
  onClose,
  onStartDirectChat,
  onShowToast,
}) => {
  const { user: currentUser, refreshUser } = useAuth()
  const [activeTab, setActiveTab] = useState<FriendsModalTab>(initialTab)
  const [myInviteCode, setMyInviteCode] = useState<string>(currentUser?.inviteCode || '')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [copiedType, setCopiedType] = useState<'CODE' | 'LINK' | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)

  // Tra cứu & kết bạn bằng mã giới thiệu / QR
  const [codeInput, setCodeInput] = useState('')
  const [noteInput, setNoteInput] = useState('Xin chào! Kết bạn với mình trên ProMessages nhé.')
  const [lookupResult, setLookupResult] = useState<UserLookupResult | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [isSendingReq, setIsSendingReq] = useState(false)

  // Quét QR từ ảnh tải lên hoặc Camera trực tiếp
  const qrFileInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanRafRef = useRef<number | null>(null)
  const [isCameraScanning, setIsCameraScanning] = useState(false)

  // Danh bạ bạn bè
  const [friends, setFriends] = useState<User[]>([])
  const [friendQuery, setFriendQuery] = useState('')
  const [friendStatusFilter, setFriendStatusFilter] = useState<'ALL' | UserPresenceStatus>('ALL')
  const [isLoadingFriends, setIsLoadingFriends] = useState(false)

  const stopCameraScan = useCallback(() => {
    if (scanRafRef.current) {
      cancelAnimationFrame(scanRafRef.current)
      scanRafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setIsCameraScanning(false)
  }, [])

  useEffect(() => {
    if (currentUser?.inviteCode) {
      setMyInviteCode(currentUser.inviteCode)
    }
  }, [currentUser?.inviteCode])

  const inviteShareUrl = myInviteCode
    ? `${window.location.origin}/chat?invite=${encodeURIComponent(myInviteCode)}`
    : ''

  // Tạo ảnh QR sắc nét ngay trên trình duyệt
  useEffect(() => {
    if (!inviteShareUrl) return
    let cancelled = false
    QRCode.toDataURL(inviteShareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#1e1b4b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [inviteShareUrl])

  const loadFriends = useCallback(async (q: string, st: 'ALL' | UserPresenceStatus) => {
    setIsLoadingFriends(true)
    try {
      const list = await friendService.getFriends(q, st === 'ALL' ? undefined : st)
      setFriends(list)
    } catch {
      // Ignore
    } finally {
      setIsLoadingFriends(false)
    }
  }, [])

  const performLookup = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim()
    if (!trimmed) {
      setLookupError('Vui lòng nhập mã giới thiệu hoặc quét mã QR.')
      return
    }
    setLookupError(null)
    setIsLookingUp(true)
    try {
      const found = await friendService.lookupByInviteCode(trimmed)
      setLookupResult(found)
    } catch (err: any) {
      setLookupResult(null)
      setLookupError(
        err?.response?.data?.message || 'Không tìm thấy người dùng với mã giới thiệu này.'
      )
    } finally {
      setIsLookingUp(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) {
      stopCameraScan()
      return
    }
    setActiveTab(initialTab)
    setLookupError(null)
    onRefreshRequests()
    if (!currentUser?.inviteCode) {
      refreshUser()
    }
    if (initialInviteCode) {
      setActiveTab('QR_INVITE')
      setCodeInput(initialInviteCode)
      performLookup(initialInviteCode)
    } else {
      setLookupResult(null)
      setCodeInput('')
    }
    loadFriends('', 'ALL')
  }, [isOpen, initialTab, initialInviteCode])

  useEffect(() => {
    if (isOpen && activeTab === 'FRIENDS') {
      loadFriends(friendQuery, friendStatusFilter)
    }
  }, [isOpen, activeTab, incomingRequests.length])

  useEffect(() => {
    return () => stopCameraScan()
  }, [stopCameraScan])

  if (!isOpen) return null

  const handleCopy = async (text: string, kind: 'CODE' | 'LINK') => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(kind)
      setTimeout(() => setCopiedType(null), 2000)
    } catch {
      onShowToast?.('Không thể sao chép tự động, vui lòng bôi đen mã để chép.')
    }
  }

  const handleDownloadMyQr = () => {
    if (!qrDataUrl || !myInviteCode) return
    const a = document.createElement('a')
    a.href = qrDataUrl
    a.download = `ProMessages-QR-${myInviteCode}.png`
    a.click()
  }

  const handleRegenerateCode = async () => {
    setIsRegenerating(true)
    try {
      const nextCode = await friendService.regenerateInviteCode()
      setMyInviteCode(nextCode)
      await refreshUser()
      onShowToast?.(`Đã tạo mã giới thiệu mới: ${nextCode}`, 'success')
    } catch (err: any) {
      onShowToast?.(err?.response?.data?.message || 'Không thể đổi mã giới thiệu.')
    } finally {
      setIsRegenerating(false)
    }
  }

  // Quét mã QR từ tệp ảnh tải lên (.png / .jpg)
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
          performLookup(decoded.data)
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

  // Quét mã QR trực tiếp bằng Camera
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
              performLookup(code.data)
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

  const handleSendFriendRequest = async () => {
    if (!lookupResult) return
    setIsSendingReq(true)
    try {
      const res = await friendService.sendFriendRequest({
        targetUserId: lookupResult.userId,
        note: noteInput,
      })
      await onRefreshRequests()
      if (res.status === 'ACCEPTED') {
        setLookupResult({ ...lookupResult, relationStatus: 'FRIENDS' })
        onShowToast?.(`Đã trở thành bạn bè với ${lookupResult.displayName}!`, 'success')
      } else {
        setLookupResult({ ...lookupResult, relationStatus: 'PENDING_SENT', pendingRequestId: res.id })
        onShowToast?.(`Đã gửi lời mời kết bạn tới ${lookupResult.displayName}!`, 'success')
      }
    } catch (err: any) {
      onShowToast?.(err?.response?.data?.message || 'Không thể gửi lời mời kết bạn.')
    } finally {
      setIsSendingReq(false)
    }
  }

  const handleAcceptRequest = async (requestId: string, actorName?: string) => {
    try {
      await friendService.acceptRequest(requestId)
      await onRefreshRequests()
      await loadFriends(friendQuery, friendStatusFilter)
      if (lookupResult?.pendingRequestId === requestId) {
        setLookupResult({ ...lookupResult, relationStatus: 'FRIENDS', pendingRequestId: null })
      }
      onShowToast?.(`Đã kết bạn thành công${actorName ? ` với ${actorName}` : ''}!`, 'success')
    } catch (err: any) {
      onShowToast?.(err?.response?.data?.message || 'Không thể chấp nhận lời mời.')
    }
  }

  const handleDeclineOrCancel = async (requestId: string) => {
    try {
      await friendService.declineOrCancelRequest(requestId)
      await onRefreshRequests()
      if (lookupResult?.pendingRequestId === requestId) {
        setLookupResult({ ...lookupResult, relationStatus: 'NONE', pendingRequestId: null })
      }
    } catch (err: any) {
      onShowToast?.(err?.response?.data?.message || 'Không thể hủy lời mời.')
    }
  }

  const handleRemoveFriend = async (friend: User) => {
    if (!window.confirm(`Bạn có chắc muốn hủy kết bạn với ${friend.displayName}?`)) {
      return
    }
    try {
      await friendService.removeFriend(friend.id)
      await loadFriends(friendQuery, friendStatusFilter)
      onShowToast?.(`Đã hủy kết bạn với ${friend.displayName}.`, 'success')
    } catch (err: any) {
      onShowToast?.(err?.response?.data?.message || 'Không thể hủy kết bạn.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#201f1f] border border-[#383838] shadow-2xl overflow-hidden text-white flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383838] bg-[#262626] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#5B5FC7]/20 border border-[#5B5FC7]/40 flex items-center justify-center text-[#7f85f5]">
              <UserPlus size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Kết bạn, Mã QR & Danh bạ Bạn bè</h3>
              <p className="text-xs text-gray-400">
                Kết nối bạn bè qua mã QR hoặc mã giới thiệu trước khi bắt đầu trò chuyện
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraScan()
              onClose()
            }}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#383838] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#323232] bg-[#1b1b1b] px-4 pt-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('QR_INVITE')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'QR_INVITE'
                ? 'border-[#5B5FC7] text-[#9ba0ff] bg-[#242424]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <QrCode size={15} />
            <span>Mã QR & Kết bạn</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCameraScan()
              setActiveTab('REQUESTS')
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'REQUESTS'
                ? 'border-[#5B5FC7] text-[#9ba0ff] bg-[#242424]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <UserCheck size={15} />
            <span>Lời mời kết bạn</span>
            {incomingRequests.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {incomingRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              stopCameraScan()
              setActiveTab('FRIENDS')
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'FRIENDS'
                ? 'border-[#5B5FC7] text-[#9ba0ff] bg-[#242424]'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Users size={15} />
            <span>Bạn bè của tôi ({friends.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'QR_INVITE' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Cột trái: Mã QR & Mã giới thiệu của bản thân */}
              <div className="md:col-span-5 rounded-2xl bg-[#181818] border border-[#323232] p-4 flex flex-col items-center text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-[#9ba0ff] mb-2">
                  Mã kết bạn của tôi
                </p>

                <div className="p-2.5 rounded-2xl bg-white shadow-lg border border-gray-200 mb-3">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR kết bạn ${myInviteCode}`}
                      className="h-40 w-40 object-contain"
                    />
                  ) : (
                    <div className="h-40 w-40 flex items-center justify-center text-gray-400 text-xs">
                      Đang tạo QR...
                    </div>
                  )}
                </div>

                <div className="w-full rounded-xl bg-[#242424] border border-[#383838] px-3 py-2 mb-3 flex items-center justify-between gap-2">
                  <div className="text-left min-w-0">
                    <span className="block text-[10px] uppercase text-gray-400">Mã giới thiệu</span>
                    <strong className="font-mono text-sm tracking-wider text-white">
                      {myInviteCode || '---'}
                    </strong>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(myInviteCode, 'CODE')}
                      className="h-8 px-2.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="Sao chép mã giới thiệu"
                    >
                      {copiedType === 'CODE' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedType === 'CODE' ? 'Đã chép' : 'Chép mã'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      disabled={isRegenerating}
                      className="h-8 w-8 rounded-lg bg-[#323232] hover:bg-[#404040] text-gray-300 flex items-center justify-center transition-colors"
                      title="Đổi mã giới thiệu mới"
                    >
                      <RefreshCw size={13} className={isRegenerating ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={handleDownloadMyQr}
                    className="py-2 px-2.5 rounded-lg bg-[#262626] hover:bg-[#323232] border border-[#383838] text-xs font-medium text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download size={13} />
                    <span>Tải ảnh QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(inviteShareUrl, 'LINK')}
                    className="py-2 px-2.5 rounded-lg bg-[#262626] hover:bg-[#323232] border border-[#383838] text-xs font-medium text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {copiedType === 'LINK' ? <Check size={13} /> : <Link2 size={13} />}
                    <span>{copiedType === 'LINK' ? 'Đã chép link' : 'Chép link'}</span>
                  </button>
                </div>
              </div>

              {/* Cột phải: Nhập mã giới thiệu hoặc Quét mã QR để thêm bạn */}
              <div className="md:col-span-7 flex flex-col gap-3.5">
                <div className="rounded-2xl bg-[#181818] border border-[#323232] p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-300">
                    Tìm & Kết bạn qua Mã giới thiệu / Mã QR
                  </p>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      performLookup(codeInput)
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value)}
                      placeholder="Nhập mã (VD: PM-8K3N9X) hoặc dán link QR..."
                      className="flex-1 rounded-xl bg-[#242424] border border-[#383838] focus:border-[#5B5FC7] px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isLookingUp || !codeInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      {isLookingUp ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                      <span>Tìm</span>
                    </button>
                  </form>

                  {/* Quét từ ảnh QR hoặc Camera */}
                  <div className="flex flex-wrap gap-2">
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
                      className="flex-1 py-2 px-3 rounded-xl bg-[#262626] hover:bg-[#323232] border border-[#383838] text-xs font-semibold text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ImageUp size={14} className="text-[#9ba0ff]" />
                      <span>Quét từ ảnh QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartCameraScan}
                      className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        isCameraScanning
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                          : 'bg-[#262626] hover:bg-[#323232] border-[#383838] text-gray-200'
                      }`}
                    >
                      <Camera size={14} className="text-[#9ba0ff]" />
                      <span>{isCameraScanning ? 'Tắt Camera quét' : 'Quét bằng Camera'}</span>
                    </button>
                  </div>

                  {isCameraScanning && (
                    <div className="relative overflow-hidden rounded-xl border border-[#5B5FC7] bg-black aspect-video">
                      <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
                      <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-emerald-400/80 rounded-xl" />
                      <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-black/70 text-[11px] text-white">
                        Đưa mã QR vào khung hình...
                      </span>
                    </div>
                  )}

                  {lookupError && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                      {lookupError}
                    </div>
                  )}
                </div>

                {/* Kết quả tra cứu người dùng */}
                {lookupResult && (
                  <div className="rounded-2xl bg-[#24242c] border border-[#5B5FC7]/40 p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
                        {lookupResult.avatarUrl ? (
                          <img
                            src={lookupResult.avatarUrl}
                            alt={lookupResult.displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center font-bold text-base text-white">
                            {lookupResult.displayName.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-white truncate">
                          {lookupResult.displayName}
                        </p>
                        <p className="text-xs text-gray-400 truncate">{lookupResult.email}</p>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#181818] border border-[#383838] font-mono text-[10px] text-indigo-300">
                          Mã: {lookupResult.inviteCode}
                        </span>
                      </div>
                    </div>

                    {lookupResult.relationStatus === 'NONE' && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          maxLength={200}
                          placeholder="Lời chào kết bạn..."
                          className="w-full rounded-lg bg-[#181818] border border-[#383838] px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSendingReq}
                          onClick={handleSendFriendRequest}
                          className="w-full py-2 rounded-xl bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                        >
                          {isSendingReq ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <UserPlus size={14} />
                          )}
                          <span>Gửi lời mời kết bạn</span>
                        </button>
                      </div>
                    )}

                    {lookupResult.relationStatus === 'PENDING_SENT' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-amber-300 font-medium">
                          ⏳ Đã gửi lời mời kết bạn, đang chờ đối phương đồng ý
                        </span>
                        {lookupResult.pendingRequestId && (
                          <button
                            type="button"
                            onClick={() => handleDeclineOrCancel(lookupResult.pendingRequestId!)}
                            className="px-3 py-1.5 rounded-lg bg-[#323232] hover:bg-[#404040] text-xs text-gray-200 shrink-0"
                          >
                            Thu hồi
                          </button>
                        )}
                      </div>
                    )}

                    {lookupResult.relationStatus === 'PENDING_RECEIVED' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-emerald-300 font-medium">
                          Người này đã gửi lời mời kết bạn cho bạn!
                        </span>
                        {lookupResult.pendingRequestId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAcceptRequest(lookupResult.pendingRequestId!, lookupResult.displayName)
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] text-xs font-semibold text-white shrink-0"
                          >
                            Đồng ý kết bạn
                          </button>
                        )}
                      </div>
                    )}

                    {lookupResult.relationStatus === 'FRIENDS' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-emerald-400 font-semibold">
                          ✓ Hai bạn đã là bạn bè
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onStartDirectChat({
                              id: lookupResult.userId,
                              displayName: lookupResult.displayName,
                              email: lookupResult.email,
                              avatarUrl: lookupResult.avatarUrl,
                              status: 'ONLINE',
                              role: 'ROLE_USER',
                            })
                            onClose()
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] text-xs font-semibold text-white flex items-center gap-1.5"
                        >
                          <MessageSquare size={13} />
                          <span>Nhắn tin ngay</span>
                        </button>
                      </div>
                    )}

                    {lookupResult.relationStatus === 'SELF' && (
                      <p className="text-xs text-gray-400 italic">
                        Đây là mã giới thiệu của chính bạn. Hãy gửi mã hoặc ảnh QR này cho bạn bè nhé!
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'REQUESTS' && (
            <div className="space-y-5">
              {/* Lời mời nhận được */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-300 mb-2.5">
                  Lời mời kết bạn nhận được ({incomingRequests.length})
                </h4>
                {incomingRequests.length === 0 ? (
                  <div className="rounded-xl bg-[#181818] border border-[#2e2e2e] py-8 text-center text-xs text-gray-500">
                    Chưa có lời mời kết bạn mới nào.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-[#181818] border border-[#323232] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
                            {req.requester?.avatarUrl ? (
                              <img
                                src={req.requester.avatarUrl}
                                alt={req.requester.displayName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center font-bold text-sm text-white">
                                {(req.requester?.displayName || 'U').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {req.requester?.displayName}
                            </p>
                            <p className="text-[11px] text-gray-400 truncate">{req.requester?.email}</p>
                            {req.note && (
                              <p className="text-xs text-indigo-300 mt-0.5 italic truncate">
                                “{req.note}”
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAcceptRequest(req.id, req.requester?.displayName)}
                            className="px-3 py-1.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] text-xs font-semibold text-white transition-colors"
                          >
                            Chấp nhận
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeclineOrCancel(req.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#2e2e2e] hover:bg-[#3a3a3a] text-xs font-medium text-gray-300 transition-colors"
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Lời mời đã gửi */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-300 mb-2.5">
                  Lời mời đã gửi đi ({outgoingRequests.length})
                </h4>
                {outgoingRequests.length === 0 ? (
                  <div className="rounded-xl bg-[#181818] border border-[#2e2e2e] py-6 text-center text-xs text-gray-500">
                    Bạn chưa gửi lời mời nào đang chờ phản hồi.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {outgoingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-[#181818] border border-[#323232] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-9 w-9 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
                            {req.addressee?.avatarUrl ? (
                              <img
                                src={req.addressee.avatarUrl}
                                alt={req.addressee.displayName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center font-bold text-xs text-white">
                                {(req.addressee?.displayName || 'U').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {req.addressee?.displayName}
                            </p>
                            <p className="text-[11px] text-gray-400 truncate">{req.addressee?.email}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeclineOrCancel(req.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#2e2e2e] hover:bg-[#3a3a3a] text-xs text-gray-300 shrink-0 transition-colors"
                        >
                          Thu hồi
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'FRIENDS' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => {
                      const q = e.target.value
                      setFriendQuery(q)
                      loadFriends(q, friendStatusFilter)
                    }}
                    placeholder="Tìm trong danh sách bạn bè..."
                    className="w-full rounded-xl bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] py-2 pl-9 pr-3 text-xs text-white placeholder-gray-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { key: 'ALL', label: 'Tất cả' },
                      { key: 'ONLINE', label: 'Online' },
                      { key: 'BUSY', label: 'Bận' },
                      { key: 'AWAY', label: 'Vắng' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        setFriendStatusFilter(f.key)
                        loadFriends(friendQuery, f.key)
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        friendStatusFilter === f.key
                          ? 'bg-[#5B5FC7] border-[#5B5FC7] text-white'
                          : 'bg-[#181818] border-[#383838] text-gray-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoadingFriends ? (
                <p className="py-10 text-center text-xs text-gray-400">Đang tải danh sách bạn bè...</p>
              ) : friends.length === 0 ? (
                <div className="rounded-xl bg-[#181818] border border-[#2e2e2e] py-10 px-4 text-center space-y-2">
                  <Users size={28} className="mx-auto text-gray-500 opacity-50" />
                  <p className="text-xs font-semibold text-gray-300">Chưa có bạn bè nào trong danh sách</p>
                  <p className="text-xs text-gray-500">
                    Chuyển sang tab "Mã QR & Kết bạn" để nhập mã giới thiệu hoặc quét QR thêm bạn mới!
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#2a2a2a] rounded-xl bg-[#181818] border border-[#323232] overflow-hidden">
                  {friends.map((friend) => {
                    const st = (friend.status as UserPresenceStatus) || 'OFFLINE'
                    const cfg = STATUS_CONFIG[st] || STATUS_CONFIG.OFFLINE
                    return (
                      <div
                        key={friend.id}
                        className="flex items-center justify-between p-3 hover:bg-[#242424] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-10 w-10 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
                            {friend.avatarUrl ? (
                              <img
                                src={friend.avatarUrl}
                                alt={friend.displayName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center font-bold text-sm text-white">
                                {friend.displayName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span
                              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#181818] ${cfg.dotColor}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-white truncate">
                                {friend.displayName}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${cfg.badgeClass}`}
                              >
                                {cfg.label}
                              </span>
                            </div>
                            <p className="text-xs text-gray-400 truncate">{friend.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={() => {
                              onStartDirectChat(friend)
                              onClose()
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                          >
                            <MessageSquare size={13} />
                            <span>Nhắn tin</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFriend(friend)}
                            className="h-8 w-8 rounded-lg bg-[#2a2a2a] hover:bg-rose-500/20 text-gray-400 hover:text-rose-400 flex items-center justify-center transition-colors"
                            title="Hủy kết bạn"
                          >
                            <UserMinus size={14} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
