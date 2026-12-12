import React, { useEffect, useRef } from 'react'

interface OtpCodeInputProps {
  value: string
  onChange: (nextOtp: string) => void
  disabled?: boolean
  autoFocus?: boolean
}

const OTP_LENGTH = 6

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
  value,
  onChange,
  disabled = false,
  autoFocus = true,
}) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRefs.current[0]?.focus()
    }
  }, [autoFocus, disabled])

  const digits = Array.from({ length: OTP_LENGTH }, (_, idx) => value[idx] || '')

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      const next = [...digits]
      next[index] = ''
      onChange(next.join(''))
      return
    }

    // Nếu người dùng dán hoặc gõ nhiều số vào 1 ô
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, OTP_LENGTH).split('')
      const next = [...digits]
      chars.forEach((ch, offset) => {
        if (index + offset < OTP_LENGTH) {
          next[index + offset] = ch
        }
      })
      onChange(next.join(''))
      const focusIdx = Math.min(index + chars.length, OTP_LENGTH - 1)
      inputRefs.current[focusIdx]?.focus()
      return
    }

    const next = [...digits]
    next[index] = cleaned
    onChange(next.join(''))

    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits]
        next[index] = ''
        onChange(next.join(''))
      } else if (index > 0) {
        const next = [...digits]
        next[index - 1] = ''
        onChange(next.join(''))
        inputRefs.current[index - 1]?.focus()
      }
      e.preventDefault()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    e.preventDefault()
    onChange(pasted)
    const focusIdx = Math.min(pasted.length, OTP_LENGTH) - 1
    if (focusIdx >= 0) {
      inputRefs.current[focusIdx]?.focus()
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-2.5" role="group" aria-label="Mã xác thực OTP 6 chữ số">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={digit}
          disabled={disabled}
          aria-label={`Chữ số OTP thứ ${index + 1}`}
          onChange={(e) => handleDigitChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className="h-12 w-11 sm:h-13 sm:w-12 rounded-xl bg-[#faf9f8] dark:bg-[#1a1a1a] border-2 border-[#d1d1d1] dark:border-[#404040] text-center text-xl font-bold tracking-wider text-[#242424] dark:text-white focus:border-[#5B5FC7] dark:focus:border-[#7f85f5] focus:outline-none focus:ring-2 focus:ring-[#5B5FC7]/30 disabled:opacity-50 transition-all"
        />
      ))}
    </div>
  )
}
