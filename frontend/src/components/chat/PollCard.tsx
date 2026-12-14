import React, { useState } from 'react'
import { BarChart3, Check, Plus } from 'lucide-react'
import type { Message } from '../../types/chat'

interface PollCardProps {
  message: Message
  currentUserId?: string
  onVote: (optionId: string) => void
  onAddOption: (text: string) => Promise<void> | void
}

export const PollCard: React.FC<PollCardProps> = ({ message, currentUserId, onVote, onAddOption }) => {
  const [newOption, setNewOption] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  const poll = message.poll
  if (!poll) {
    return null
  }

  const total = poll.totalVoters
  const myOptionId = poll.options.find(
    (option) => currentUserId && option.voterIds.includes(currentUserId)
  )?.id

  const handleAdd = async () => {
    const text = newOption.trim()
    if (!text || isAdding) return
    setIsAdding(true)
    try {
      await onAddOption(text)
      setNewOption('')
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <div className="w-full max-w-[440px] rounded-2xl border border-[#3a3a44] bg-[#262626] shadow-lg overflow-hidden">
      <div className="flex items-start gap-2.5 px-4 pt-3.5 pb-2">
        <div className="h-8 w-8 rounded-lg bg-[#5B5FC7]/20 border border-[#5B5FC7]/40 flex items-center justify-center text-[#7f85f5] shrink-0">
          <BarChart3 size={16} />
        </div>
        <div className="min-w-0 pt-0.5">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#9ba0ff]">Khảo sát</p>
          <p className="text-sm font-semibold text-white break-words">{message.content}</p>
        </div>
      </div>

      <div className="px-4 pb-2 space-y-2">
        {poll.options.map((option) => {
          const ratio = total > 0 ? option.voteCount / total : 0
          const percent = Math.round(ratio * 100)
          const isMine = option.id === myOptionId
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onVote(option.id)}
              title={isMine ? 'Bấm để hủy bình chọn' : 'Bình chọn lựa chọn này'}
              className={`w-full text-left rounded-lg px-3 py-2 border transition-colors ${
                isMine
                  ? 'border-[#5B5FC7] bg-[#5B5FC7]/15'
                  : 'border-[#3a3a44] bg-[#1e1e22] hover:bg-[#2a2a30]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs text-gray-100 flex items-center gap-1.5 min-w-0">
                  {isMine && <Check size={13} className="text-[#8f93ff] shrink-0" />}
                  <span className="truncate">{option.text}</span>
                </span>
                <span className="text-[11px] tabular-nums text-gray-400 shrink-0">
                  {option.voteCount} · {percent}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-black/30 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    isMine ? 'bg-[#8f93ff]' : 'bg-[#5B5FC7]'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </button>
          )
        })}
      </div>

      <div className="px-4 pb-2 flex items-center gap-2">
        <input
          type="text"
          value={newOption}
          onChange={(event) => setNewOption(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void handleAdd()
            }
          }}
          placeholder="Thêm lựa chọn..."
          maxLength={200}
          className="flex-1 bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void handleAdd()}
          disabled={!newOption.trim() || isAdding}
          className="h-8 w-8 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 transition-colors"
          title="Thêm lựa chọn"
        >
          <Plus size={16} />
        </button>
      </div>

      <div className="px-4 pb-3 text-[11px] text-gray-500">
        {total} người đã bình chọn
      </div>
    </div>
  )
}
