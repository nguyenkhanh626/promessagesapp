import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Sun,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

interface LocationState {
  successMessage?: string
  prefillEmail?: string
}

export const LoginPage: React.FC = () => {
  const location = useLocation()
  const navState = (location.state as LocationState | null) || null

  const [email, setEmail] = useState(navState?.prefillEmail || '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successBanner, setSuccessBanner] = useState<string | null>(navState?.successMessage || null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { login } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessBanner(null)

    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu')
      return
    }

    setIsSubmitting(true)
    try {
      await login({ email: email.trim(), password })
      navigate('/chat')
    } catch (err: any) {
      const serverMessage =
        err.response?.data?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.'
      setError(serverMessage)
    } finally {
      setIsSubmitting(false)
    }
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
        <div className="flex flex-col items-center text-center mb-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5B5FC7] text-white shadow-lg mb-4">
            <MessageSquare size={30} strokeWidth={2.2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#242424] dark:text-white">
            Đăng nhập ProMessages
          </h1>
          <p className="text-sm text-[#616161] dark:text-gray-400 mt-1">
            Nền tảng họp & nhắn tin cộng tác trực tuyến
          </p>
        </div>

        {/* Success Alert (e.g. after Password Reset) */}
        {successBanner && (
          <div className="mb-6 flex items-start gap-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-emerald-700 dark:text-emerald-300 text-sm">
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            <span>{successBanner}</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-lg bg-red-500/10 border border-red-500/30 p-3.5 text-red-600 dark:text-red-400 text-sm animate-fadeIn">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300 mb-1.5">
              Email công việc hoặc học tập
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                <Mail size={18} />
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@congty.com"
                required
                className="w-full rounded-lg bg-[#faf9f8] dark:bg-[#1a1a1a] border border-[#d1d1d1] dark:border-[#404040] py-2.5 pl-10 pr-4 text-sm text-[#242424] dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none focus:ring-1 focus:ring-[#5B5FC7] transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#424242] dark:text-gray-300">
                Mật khẩu
              </label>
              <Link
                to="/forgot-password"
                state={{ email: email.trim() }}
                className="text-xs font-semibold text-[#5B5FC7] dark:text-[#7f85f5] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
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

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 flex items-center justify-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-50 disabled:cursor-not-allowed py-2.5 px-4 text-sm font-semibold text-white transition-all shadow-md active:scale-[0.99]"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Đang xác thực...</span>
              </>
            ) : (
              <span>Đăng nhập</span>
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-[#616161] dark:text-gray-400">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-[#5B5FC7] dark:text-[#7f85f5] hover:underline">
            Tạo tài khoản mới
          </Link>
        </div>
      </div>
    </div>
  )
}
