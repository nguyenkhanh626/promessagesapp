import React, { useEffect, useMemo, useState } from 'react'
import { Check, CornerUpRight, Search, Users, X } from 'lucide-react'
import type { Conversation, Message } from '../../types/chat'

interface ForwardMessageModalProps {
  message: Message
  conversations: Conversation[]
  onClose: () => void
  onForward: (conversationIds: string[]) => Promise<void>
}

const conversationLabel = (conversation: Conversation) =>
  conversation.name || conversation.otherUser?.displayName || 'Cuộc trò chuyện'

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  message,
  conversations,
  onClose,
  onForward,
}) => {
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setQuery('')
    setSelectedIds([])
    setError(null)
  }, [message.id])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const filteredConversations = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return conversations
    return conversations.filter((conversation) => {
      const name = conversationLabel(conversation).toLowerCase()
      const email = conversation.otherUser?.email?.toLowerCase() ?? ''
      return name.includes(keyword) || email.includes(keyword)
    })
  }, [conversations, query])

  const toggle = (conversationId: string) => {
    setSelectedIds((prev) =>
      prev.includes(conversationId)
        ? prev.filter((id) => id !== conversationId)
        : [...prev, conversationId]
    )
  }

  const handleSubmit = async () => {
    if (selectedIds.length === 0 || isSubmitting) return
    setError(null)
    setIsSubmitting(true)
    try {
      await onForward(selectedIds)
      onClose()
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Không thể chuyển tiếp tin nhắn. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const previewText = message.recalled
    ? 'Tin nhắn đã được thu hồi'
    : message.messageType === 'IMAGE'
      ? `📷 ${message.fileName || message.content}`
      : message.messageType === 'FILE'
        ? `📎 ${message.fileName || message.content}`
        : message.content

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chuyển tiếp tin nhắn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#201f1f] border border-[#383838] shadow-2xl overflow-hidden text-white"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383838] bg-[#262626]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#5B5FC7]/20 border border-[#5B5FC7]/40 flex items-center justify-center text-[#7f85f5]">
              <CornerUpRight size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Chuyển tiếp tin nhắn</h3>
              <p className="text-xs text-gray-400">Chọn một hoặc nhiều cuộc trò chuyện để gửi</p>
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

        <div className="p-5 space-y-4">
          {/* Xem trước nội dung chuyển tiếp */}
          <div className="rounded-lg bg-[#181818] border border-[#323232] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-gray-400 mb-1">Nội dung chuyển tiếp</p>
            <p className="text-xs text-gray-200 line-clamp-2 break-words">{previewText}</p>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Tìm kiếm hội thoại */}
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm cuộc trò chuyện theo tên..."
              autoFocus
              className="w-full bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] rounded-lg py-2 pl-9 pr-3 text-xs text-white placeholder-gray-500 focus:outline-none"
            />
          </div>

          {/* Danh sách hội thoại */}
          <div className="max-h-72 overflow-y-auto rounded-lg bg-[#181818] border border-[#323232] divide-y divide-[#262626]">
            {filteredConversations.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">Không tìm thấy cuộc trò chuyện phù hợp</p>
            ) : (
              filteredConversations.map((conversation) => {
                const isSelected = selectedIds.includes(conversation.id)
                const label = conversationLabel(conversation)
                const avatarUrl = conversation.avatarUrl || conversation.otherUser?.avatarUrl
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => toggle(conversation.id)}
                    className={`w-full flex items-center justify-between p-2.5 text-left transition-colors ${
                      isSelected ? 'bg-[#5B5FC7]/15' : 'hover:bg-[#262626]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0 flex items-center justify-center">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt={label} className="h-full w-full object-cover" />
                        ) : conversation.type === 'GROUP' ? (
                          <Users size={16} className="text-white" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                            {label.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{label}</p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {conversation.type === 'GROUP'
                            ? `Nhóm · ${conversation.memberCount} thành viên`
                            : conversation.otherUser?.email || 'Trò chuyện trực tiếp'}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`h-5 w-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                        isSelected ? 'bg-[#5B5FC7] border-[#5B5FC7] text-white' : 'border-[#484848] bg-transparent'
                      }`}
                    >
                      {isSelected && <Check size={13} />}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-300 hover:text-white hover:bg-[#323232] transition-colors"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedIds.length === 0 || isSubmitting}
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-all shadow-md"
          >
            {isSubmitting ? 'Đang gửi...' : `Gửi (${selectedIds.length})`}
          </button>
        </div>
      </div>
    </div>
  )
}
