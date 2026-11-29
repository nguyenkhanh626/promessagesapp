import { LoaderCircle, Sparkles } from 'lucide-react'

interface SmartReplyBarProps {
  suggestions: string[]
  isLoading: boolean
  error: string | null
  onRequest: () => void
  onSelect: (suggestion: string) => void
}

export function SmartReplyBar({
  suggestions,
  isLoading,
  error,
  onRequest,
  onSelect,
}: SmartReplyBarProps) {
  return (
    <div className="mb-3 space-y-2">
      <button
        type="button"
        onClick={onRequest}
        disabled={isLoading}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#c5c6ff] hover:bg-[#383838] disabled:opacity-60"
      >
        {isLoading ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}
        {isLoading ? 'Đang tạo gợi ý...' : 'Gợi ý trả lời'}
      </button>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Gợi ý trả lời nhanh">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSelect(suggestion)}
              className="max-w-full rounded-full border border-[#4c4c62] bg-[#292936] px-3 py-1.5 text-left text-xs text-gray-100 transition-colors hover:border-[#7f85f5] hover:bg-[#343449]"
              title="Điền gợi ý vào ô soạn tin nhắn"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
