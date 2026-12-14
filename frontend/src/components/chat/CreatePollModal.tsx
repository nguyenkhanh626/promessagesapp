import React, { useEffect, useState } from 'react'
import { BarChart3, Plus, X } from 'lucide-react'

interface CreatePollModalProps {
  onClose: () => void
  onCreate: (question: string, options: string[]) => Promise<void>
}

export const CreatePollModal: React.FC<CreatePollModalProps> = ({ onClose, onCreate }) => {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState<string[]>(['', ''])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const updateOption = (index: number, value: string) => {
    setOptions((prev) => prev.map((option, i) => (i === index ? value : option)))
  }

  const addOption = () => {
    setOptions((prev) => (prev.length < 10 ? [...prev, ''] : prev))
  }

  const removeOption = (index: number) => {
    setOptions((prev) => (prev.length > 2 ? prev.filter((_, i) => i !== index) : prev))
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedQuestion = question.trim()
    const cleanOptions = options.map((option) => option.trim()).filter((option) => option.length > 0)

    if (!trimmedQuestion) {
      setError('Vui lòng nhập câu hỏi khảo sát')
      return
    }
    if (cleanOptions.length < 2) {
      setError('Khảo sát cần ít nhất 2 lựa chọn')
      return
    }
    const lowered = cleanOptions.map((option) => option.toLowerCase())
    if (new Set(lowered).size !== lowered.length) {
      setError('Các lựa chọn không được trùng nhau')
      return
    }

    setError(null)
    setIsSubmitting(true)
    try {
      await onCreate(trimmedQuestion, cleanOptions)
      onClose()
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Không thể tạo khảo sát. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tạo khảo sát"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#201f1f] border border-[#383838] shadow-2xl overflow-hidden text-white"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383838] bg-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#5B5FC7]/20 border border-[#5B5FC7]/40 flex items-center justify-center text-[#7f85f5]">
              <BarChart3 size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Tạo khảo sát</h3>
              <p className="text-xs text-gray-400">Đặt câu hỏi và thêm các lựa chọn</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#383838] transition-colors"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              Câu hỏi <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="VD: Chúng ta họp vào lúc nào?"
              maxLength={300}
              autoFocus
              className="w-full bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] rounded-lg px-3.5 py-2 text-sm text-white placeholder-gray-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              Các lựa chọn <span className="text-rose-400">*</span>
            </label>
            <div className="space-y-2">
              {options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={option}
                    onChange={(event) => updateOption(index, event.target.value)}
                    placeholder={`Lựa chọn ${index + 1}`}
                    maxLength={200}
                    className="flex-1 bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] rounded-lg px-3.5 py-2 text-sm text-white placeholder-gray-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeOption(index)}
                    disabled={options.length <= 2}
                    className="h-9 w-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-rose-300 hover:bg-rose-500/15 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    title="Xóa lựa chọn"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            {options.length < 10 && (
              <button
                type="button"
                onClick={addOption}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#9ba0ff] hover:text-white transition-colors"
              >
                <Plus size={14} />
                Thêm lựa chọn
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#323232]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-300 hover:text-white hover:bg-[#323232] transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all shadow-md"
            >
              {isSubmitting ? 'Đang tạo...' : 'Tạo khảo sát'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
