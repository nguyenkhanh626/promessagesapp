import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react'
import { OtpCodeInput } from '../components/auth/OtpCodeInput'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { authService } from '../services/authService'

const AVATAR_PRESETS = [
  'https://ui-avatars.com/api/?name=User&background=5B5FC7&color=fff&bold=true',
  'https://ui-avatars.com/api/?name=User&background=0078D4&color=fff&bold=true',
  'https://ui-avatars.com/api/?name=User&background=107C41&color=fff&bold=true',
  'https://ui-avatars.com/api/?name=User&background=D83B01&color=fff&bold=true',
  'https://ui-avatars.com/api/?name=User&background=881798&color=fff&bold=true',
]

export const RegisterPage: React.FC = () => {
  const [step, setStep] = useState<'FORM' | 'VERIFY_OTP'>('FORM')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_PRESETS[0])
  const [showPassword, setShowPassword] = useState(false)

  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [expiryCountdown, setExpiryCountdown] = useState(0)
  const [deliveryMode, setDeliveryMode] = useState<string>('BREVO')
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)

  const { completeRegistrationWithOtp } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()

  useEffect(() => {
    if (step !== 'VERIFY_OTP') return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0))
      setExpiryCountdown((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [step])

  const buildAvatarUrl = () =>
    selectedAvatar.replace('name=User', `name=${encodeURIComponent(displayName.trim() || 'User')}`)

  const handleSendOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfoMessage(null)

    if (!displayName.trim() || !email.trim() || !password) {
      setError('Vui lòng điền đầy đủ tất cả các trường thông tin')
      return
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự')
      return
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp')
      return
    }

    setIsSubmitting(true)
    try {
      const res = await authService.sendRegistrationOtp({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        avatarUrl: buildAvatarUrl(),
      })
      setOtpCode('')
      setDeliveryMode(res.data?.deliveryMode || 'BREVO')
      setResendCooldown(res.data?.resendCooldownSeconds ?? 60)
      setExpiryCountdown(res.data?.expiresInSeconds ?? 300)
      setInfoMessage(res.message || 'Đã gửi mã xác thực 6 chữ số tới email của bạn.')
      setStep('VERIFY_OTP')
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Không thể gửi mã xác thực email. Vui lòng kiểm tra lại.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isResending) return
    setError(null)
    setInfoMessage(null)
    setIsResending(true)
    try {
      const res = await authService.sendRegistrationOtp({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        avatarUrl: buildAvatarUrl(),
      })
      setOtpCode('')
      setDeliveryMode(res.data?.deliveryMode || 'BREVO')
      setResendCooldown(res.data?.resendCooldownSeconds ?? 60)
      setExpiryCountdown(res.data?.expiresInSeconds ?? 300)
      setInfoMessage('Đã gửi lại mã xác thực OTP mới tới email của bạn!')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Không thể gửi lại mã OTP lúc này.')
    } finally {
      setIsResending(false)
    }
  }

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (otpCode.trim().length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số của mã xác thực OTP')
      return
    }

    setIsSubmitting(true)
    try {
      await completeRegistrationWithOtp({
        email: email.trim(),
        otp: otpCode.trim(),
      })
      navigate('/chat')
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Mã xác thực OTP không chính xác hoặc đã hết hạn.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatCountdown = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-[#f3f2f1] dark:bg-[#181818] px-4 py-8 text-[#242424] dark:text-white transition-colors duration-200">
      {/* Theme Toggle Button */}
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        className="fixed top-5 right-5 z-10 flex h-10 w-10 items-center justify-center rounded-xl border border-gray-300 dark:border-[#383838] bg-white dark:bg-[#242424] text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-100 dark:hover:bg-[#323232] transition-colors"
      >
        {isDark ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#242424] p-8 shadow-xl dark:shadow-2xl border border-[#e1dfdd] dark:border-[#383838] transition-colors duration-200">
        {/* Logo & Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5B5FC7] text-white shadow-lg mb-4">
            {step === 'FORM' ? (
              <MessageSquare size={30} strokeWidth={2.2} />
            ) : (
              <ShieldCheck size={30} strokeWidth={2.2} />
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#242424] dark:text-white">
            {step === 'FORM' ? 'Tạo tài khoản mới' : 'Xác thực Email của bạn'}
          </h1>
          <p className="text-sm text-[#616161] dark:text-gray-400 mt-1">
            {step === 'FORM'
              ? 'Đăng ký và xác thực email bảo mật trên ProMessages'
              : `Nhập mã gồm 6 chữ số vừa được gửi tới ${email.trim()}`}
          </p>
        </div>

        {/* Info / Success Alert */}
        {infoMessage && (
          <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-lg bg-red-500/10 border border-red-500/30 p-3.5 text-red-600 dark:text-red-400 text-xs sm:text-sm">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'FORM' ? (
          <form onSubmit={handleSendOtpSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Họ và tên hiển thị
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <User size={18} />
                </span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  required
                  className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Địa chỉ Email thật (nhận mã OTP)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <Mail size={18} />
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@gmail.com"
                  required
                  className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Mật khẩu (tối thiểu 6 ký tự)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <Lock size={18} />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-11 text-sm text-[#242424] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
                Xác nhận mật khẩu
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <Lock size={18} />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
                />
              </div>
            </div>

            {/* Avatar Color Picker */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-2">
                Màu ảnh đại diện
              </label>
              <div className="flex items-center gap-3">
                {AVATAR_PRESETS.map((presetUrl, idx) => {
                  const previewUrl = presetUrl.replace(
                    'name=User',
                    `name=${encodeURIComponent(displayName.trim() || 'U')}`
                  )
                  const isSelected = selectedAvatar === presetUrl
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedAvatar(presetUrl)}
                      className={`relative h-10 w-10 rounded-full overflow-hidden border-2 transition-all ${
                        isSelected
                          ? 'border-[#5B5FC7] dark:border-white scale-110 ring-2 ring-[#5B5FC7]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={previewUrl} alt={`Avatar ${idx + 1}`} className="h-full w-full object-cover" />
                      {isSelected && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                          <CheckCircle2 size={16} className="text-white" />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 flex items-center justify-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 disabled:cursor-not-allowed py-2.5 px-4 text-sm font-semibold text-white transition-all shadow-md active:scale-[0.99]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Đang gửi mã OTP...</span>
                </>
              ) : (
                <>
                  <Mail size={17} />
                  <span>Tiếp tục & Nhận mã xác thực Email</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtpSubmit} className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300">
                  Nhập mã OTP 6 chữ số
                </label>
                {expiryCountdown > 0 && (
                  <span className="text-xs font-medium text-[#5B5FC7] dark:text-[#9ea2ff]">
                    Hiệu lực: {formatCountdown(expiryCountdown)}
                  </span>
                )}
              </div>

              <OtpCodeInput value={otpCode} onChange={setOtpCode} disabled={isSubmitting} />
            </div>

            {deliveryMode !== 'CONSOLE_FALLBACK' && (
              <p className="text-xs text-[#616161] dark:text-gray-400 bg-[#f8f8f8] dark:bg-[#1d1d1d] border border-[#e5e5e5] dark:border-[#333] rounded-lg p-3 leading-relaxed">
                💡 Nếu chưa thấy email trong <strong>Hộp thư đến (Inbox)</strong> sau vài giây, bạn vui lòng kiểm tra thêm mục <strong>Quảng cáo</strong> hoặc <strong>Thư rác (Spam)</strong> nhé.
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || otpCode.length !== 6}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 disabled:cursor-not-allowed py-2.5 px-4 text-sm font-semibold text-white transition-all shadow-md active:scale-[0.99]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Đang kích hoạt tài khoản...</span>
                </>
              ) : (
                <>
                  <KeyRound size={17} />
                  <span>Xác thực & Kích hoạt tài khoản</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep('FORM')
                  setError(null)
                  setInfoMessage(null)
                }}
                className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400 hover:text-[#242424] dark:hover:text-white transition-colors"
              >
                <ArrowLeft size={15} />
                <span>Sửa thông tin / Email</span>
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || isResending}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1.5 font-semibold text-[#5B5FC7] dark:text-[#7f85f5] disabled:text-gray-400 dark:disabled:text-gray-500 disabled:cursor-not-allowed hover:underline"
              >
                <RefreshCw size={14} className={isResending ? 'animate-spin' : ''} />
                <span>
                  {resendCooldown > 0
                    ? `Gửi lại mã (${resendCooldown}s)`
                    : 'Gửi lại mã OTP'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-[#616161] dark:text-gray-400">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-[#5B5FC7] dark:text-[#7f85f5] hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  )
}
