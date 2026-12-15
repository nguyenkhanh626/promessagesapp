import { LoaderCircle, X } from 'lucide-react'

interface SmartReplyBarProps {
  suggestions: string[]
  isLoading: boolean
  error: string | null
  onRequest?: () => void
  onSelect: (suggestion: string) => void
  onDismiss?: () => void
}

export function SmartReplyBar({
  suggestions,
  isLoading,
  error,
  onSelect,
  onDismiss,
}: SmartReplyBarProps) {
  if (!isLoading && !error && suggestions.length === 0) {
    return null
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      {isLoading && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#292936] px-2.5 py-1 text-xs text-[#c5c6ff]">
          <LoaderCircle size={13} className="animate-spin" />
          Đang tạo gợi ý...
        </span>
      )}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Gợi ý trả lời nhanh">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSelect(suggestion)}
              className="max-w-full rounded-full border border-[#4c4c62] bg-[#292936] px-2.5 py-1 text-left text-xs text-gray-100 transition-colors hover:border-[#7f85f5] hover:bg-[#343449]"
              title="Điền gợi ý vào ô soạn tin nhắn"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
      {onDismiss && !isLoading && (
        <button
          type="button"
          onClick={onDismiss}
          className="h-6 w-6 rounded-full flex items-center justify-center text-gray-400 hover:bg-[#383838] hover:text-white transition-colors"
          title="Ẩn gợi ý"
          aria-label="Ẩn gợi ý"
        >
          <X size={13} />
        </button>
      )}
    </div>
  )
}
