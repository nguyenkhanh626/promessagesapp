import React, { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react'
import { resolveFileUrl } from '../config/runtimeConfig'
import { useAuth } from '../context/AuthContext'
import { authService } from '../services/authService'
import { chatService } from '../services/chatService'
import { friendService } from '../services/friendService'

export const AccountSecurityPage: React.FC = () => {
  const { user, updateUserLocal, refreshUser } = useAuth()
  const avatarInputRef = useRef<HTMLInputElement | null>(null)

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [myInviteCode, setMyInviteCode] = useState<string>(user?.inviteCode || '')
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [copiedType, setCopiedType] = useState<'CODE' | 'LINK' | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [inviteMessage, setInviteMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    if (!file.type.startsWith('image/')) {
      setProfileMessage({ type: 'error', text: 'Vui lòng chọn tệp định dạng hình ảnh (PNG, JPG, WEBP).' })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileMessage({ type: 'error', text: 'Ảnh đại diện tối đa 5MB.' })
      return
    }

    setProfileMessage(null)
    setIsUploadingAvatar(true)
    try {
      const uploaded = await chatService.uploadFile(file)
      setAvatarUrl(uploaded.fileUrl)
      const updated = await authService.updateProfile({
        displayName: displayName.trim() || user?.displayName || 'Người dùng',
        avatarUrl: uploaded.fileUrl,
      })
      updateUserLocal(updated)
      setProfileMessage({ type: 'success', text: 'Đã cập nhật ảnh đại diện mới!' })
    } catch (err: any) {
      setProfileMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể tải ảnh đại diện lên.',
      })
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileMessage(null)

    if (!displayName.trim()) {
      setProfileMessage({ type: 'error', text: 'Tên hiển thị không được để trống.' })
      return
    }

    setIsSavingProfile(true)
    try {
      const updated = await authService.updateProfile({
        displayName: displayName.trim(),
        avatarUrl: avatarUrl || undefined,
      })
      updateUserLocal(updated)
      setProfileMessage({ type: 'success', text: 'Đã lưu thông tin cá nhân thành công!' })
    } catch (err: any) {
      setProfileMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể cập nhật thông tin cá nhân.',
      })
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordMessage(null)

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Vui lòng điền đầy đủ mật khẩu hiện tại và mật khẩu mới.' })
      return
    }
    if (newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới phải chứa ít nhất 6 ký tự.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Xác nhận mật khẩu mới không khớp.' })
      return
    }
    if (newPassword === currentPassword) {
      setPasswordMessage({ type: 'error', text: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.' })
      return
    }

    setIsChangingPassword(true)
    try {
      const res = await authService.changePassword({
        currentPassword,
        newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMessage({
        type: 'success',
        text: res.message || 'Thay đổi mật khẩu thành công!',
      })
    } catch (err: any) {
      setPasswordMessage({
        type: 'error',
        text: err.response?.data?.message || 'Không thể thay đổi mật khẩu. Vui lòng kiểm tra lại.',
      })
    } finally {
      setIsChangingPassword(false)
    }
  }

  useEffect(() => {
    if (user?.inviteCode) {
      setMyInviteCode(user.inviteCode)
    }
  }, [user?.inviteCode])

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

  const handleCopyInvite = async (text: string, type: 'CODE' | 'LINK') => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(type)
      setTimeout(() => setCopiedType(null), 1800)
    } catch {
      // ignore
    }
  }

  const handleRegenerateCode = async () => {
    if (isRegenerating) return
    setIsRegenerating(true)
    setInviteMessage(null)
    try {
      const newCode = await friendService.regenerateInviteCode()
      setMyInviteCode(newCode)
      await refreshUser?.()
      setInviteMessage({ type: 'success', text: 'Đã tạo mã giới thiệu mới!' })
    } catch {
      setInviteMessage({ type: 'error', text: 'Không thể tạo mã giới thiệu mới lúc này.' })
    } finally {
      setIsRegenerating(false)
    }
  }

  const handleDownloadQr = () => {
    if (!qrDataUrl) return
    const link = document.createElement('a')
    link.href = qrDataUrl
    link.download = `promessages-qr-${myInviteCode || 'invite'}.png`
    link.click()
  }

  const resolvedAvatar = resolveFileUrl(avatarUrl || user?.avatarUrl)
  const initial = (user?.displayName || 'U').charAt(0).toUpperCase()

  return (
    <div className="h-full w-full overflow-y-auto bg-[#f3f2f1] dark:bg-[#1b1a19] p-4 sm:p-8 text-[#242424] dark:text-white">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tài khoản & Bảo mật</h1>
          <p className="text-sm text-[#616161] dark:text-gray-400 mt-1">
            Quản lý hồ sơ hiển thị, trạng thái xác thực email và thay đổi mật khẩu đăng nhập
          </p>
        </div>

        {/* Card 1: Hồ sơ cá nhân */}
        <section className="rounded-2xl bg-white dark:bg-[#242424] border border-[#e1dfdd] dark:border-[#383838] p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-5">
            <UserIcon size={20} className="text-[#5B5FC7] dark:text-[#7f85f5]" />
            <h2 className="text-lg font-semibold">Thông tin cá nhân</h2>
          </div>

          {profileMessage && (
            <div
              className={`mb-5 flex items-start gap-2.5 rounded-lg p-3.5 text-sm border ${
                profileMessage.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              {profileMessage.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
              )}
              <span>{profileMessage.text}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-5 mb-6">
            <div className="relative h-20 w-20 shrink-0">
              <div className="h-20 w-20 rounded-full overflow-hidden bg-[#5B5FC7] text-white flex items-center justify-center text-2xl font-bold ring-2 ring-[#5B5FC7]/40">
                {resolvedAvatar ? (
                  <img src={resolvedAvatar} alt={user?.displayName} className="h-full w-full object-cover" />
                ) : (
                  initial
                )}
              </div>
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                title="Tải ảnh đại diện mới"
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#5B5FC7] hover:bg-[#4f52b2] text-white shadow-md border-2 border-white dark:border-[#242424] transition-colors"
              >
                {isUploadingAvatar ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold truncate">{user?.displayName}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck size={13} />
                  <span>Email đã xác thực</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-[#616161] dark:text-gray-400">
                <Mail size={14} />
                <span className="truncate">{user?.email}</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Họ và tên hiển thị
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={100}
                required
                className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 px-3.5 text-sm text-[#242424] dark:text-white focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 py-2 px-4 text-sm font-semibold text-white transition-colors shadow-sm"
              >
                {isSavingProfile && <Loader2 size={16} className="animate-spin" />}
                <span>Lưu hồ sơ</span>
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Mã QR & Mã giới thiệu */}
        <section className="rounded-2xl bg-white dark:bg-[#242424] border border-[#e1dfdd] dark:border-[#383838] p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-1.5">
            <QrCode size={20} className="text-[#5B5FC7] dark:text-[#7f85f5]" />
            <h2 className="text-lg font-semibold">Mã QR &amp; Mã giới thiệu</h2>
          </div>
          <p className="text-xs text-[#616161] dark:text-gray-400 mb-5">
            Chia sẻ mã giới thiệu hoặc mã QR cá nhân để bạn bè kết nối nhanh với bạn.
          </p>

          {inviteMessage && (
            <div
              className={`mb-5 flex items-start gap-2.5 rounded-lg p-3.5 text-sm border ${
                inviteMessage.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              {inviteMessage.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
              )}
              <span>{inviteMessage.text}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="shrink-0 rounded-xl bg-white p-3 border border-[#e1dfdd] shadow-xs">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Mã QR kết bạn" className="h-[148px] w-[148px] object-contain" />
              ) : (
                <div className="h-[148px] w-[148px] flex items-center justify-center text-xs text-gray-400">
                  Đang tạo QR...
                </div>
              )}
            </div>

            <div className="flex-1 w-full space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#616161] dark:text-gray-400 mb-2">
                  Mã giới thiệu của bạn
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <code className="rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] px-3.5 py-2 text-base font-bold tracking-wider text-[#5B5FC7] dark:text-[#9ea2ff] whitespace-nowrap">
                    {myInviteCode || '---'}
                  </code>
                  <button
                    type="button"
                    disabled={!myInviteCode}
                    onClick={() => handleCopyInvite(myInviteCode, 'CODE')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    {copiedType === 'CODE' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedType === 'CODE' ? 'Đã chép' : 'Chép mã'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRegenerating}
                    onClick={handleRegenerateCode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1d1d1] dark:border-[#404040] hover:bg-[#f3f2f1] dark:hover:bg-[#323232] disabled:opacity-50 px-3 py-2 text-xs font-medium text-[#242424] dark:text-gray-200 transition-colors"
                    title="Tạo mã giới thiệu mới"
                  >
                    <RefreshCw size={14} className={isRegenerating ? 'animate-spin' : ''} />
                    <span>Tạo mã mới</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!qrDataUrl}
                  onClick={handleDownloadQr}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1d1d1] dark:border-[#404040] hover:bg-[#f3f2f1] dark:hover:bg-[#323232] disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-[#242424] dark:text-gray-200 transition-colors"
                >
                  <Download size={14} />
                  <span>Tải ảnh QR</span>
                </button>
                <button
                  type="button"
                  disabled={!inviteShareUrl}
                  onClick={() => handleCopyInvite(inviteShareUrl, 'LINK')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1d1d1] dark:border-[#404040] hover:bg-[#f3f2f1] dark:hover:bg-[#323232] disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-[#242424] dark:text-gray-200 transition-colors"
                >
                  {copiedType === 'LINK' ? <Check size={14} /> : <Link2 size={14} />}
                  <span>{copiedType === 'LINK' ? 'Đã chép link' : 'Chép link'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Card 3: Thay đổi mật khẩu */}
        <section className="rounded-2xl bg-white dark:bg-[#242424] border border-[#e1dfdd] dark:border-[#383838] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <KeyRound size={20} className="text-[#5B5FC7] dark:text-[#7f85f5]" />
              <h2 className="text-lg font-semibold">Thay đổi mật khẩu</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-[#242424] dark:hover:text-white"
            >
              {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
              <span>{showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
            </button>
          </div>

          {passwordMessage && (
            <div
              className={`mb-5 flex items-start gap-2.5 rounded-lg p-3.5 text-sm border ${
                passwordMessage.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
              }`}
            >
              {passwordMessage.type === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
              )}
              <span>{passwordMessage.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Mật khẩu hiện tại
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <Lock size={17} />
                </span>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại"
                  required
                  className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                  Mật khẩu mới (tối thiểu 6 ký tự)
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                    <Lock size={17} />
                  </span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                    className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                  Xác nhận mật khẩu mới
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                    <Lock size={17} />
                  </span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    required
                    className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isChangingPassword}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 py-2 px-4 text-sm font-semibold text-white transition-colors shadow-sm"
              >
                {isChangingPassword && <Loader2 size={16} className="animate-spin" />}
                <span>Cập nhật mật khẩu mới</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
