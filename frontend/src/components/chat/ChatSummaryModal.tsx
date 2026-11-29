import { useEffect, useState } from 'react'
import { Check, Clipboard, Download, LoaderCircle, Sparkles, X } from 'lucide-react'
import { aiService } from '../../services/aiService'
import type { ChatSummary } from '../../types/ai'

interface ChatSummaryModalProps {
  conversationId: string
  conversationName: string
  onClose: () => void
}

export function ChatSummaryModal({ conversationId, conversationName, onClose }: ChatSummaryModalProps) {
  const [summary, setSummary] = useState<ChatSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isCopied, setIsCopied] = useState(false)
  const [isMeetingMinutes, setIsMeetingMinutes] = useState(false)

  useEffect(() => {
    let active = true
    aiService.summarizeConversation(conversationId, { messageLimit: 50, language: 'Vietnamese' })
      .then((result) => {
        if (active) setSummary(result)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'Không thể tạo bản tóm tắt. Vui lòng thử lại.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [conversationId])

  const getMarkdown = () => {
    if (!summary) return
    if (!isMeetingMinutes) {
      return [
        '## Tóm tắt cuộc trò chuyện',
        summary.summary,
        '',
        '## Các chủ đề chính',
        ...summary.keyTopics.map((topic) => `- ${topic}`),
        '',
        '## Việc cần làm',
        ...(summary.actionItems.length
          ? summary.actionItems.map((item) => `- [ ] ${item.description} — ${item.assignee}`)
          : ['- Không có việc cần làm được nêu.']),
      ].join('\n')
    }

    const formatDate = (value: string) => new Date(value).toLocaleString('vi-VN')
    const meetingTime = summary.meetingStartedAt === summary.meetingEndedAt
      ? formatDate(summary.meetingStartedAt)
      : `${formatDate(summary.meetingStartedAt)} – ${formatDate(summary.meetingEndedAt)}`
    return [
      `# Biên bản cuộc họp: ${conversationName || 'Cuộc họp'}`,
      '',
      `- **Thời gian:** ${meetingTime}`,
      `- **Thành phần:** ${summary.participants.length ? summary.participants.join(', ') : 'Chưa xác định'}`,
      `- **Tin nhắn được tổng hợp:** ${summary.messageCount}`,
      '',
      '## Nội dung chính',
      summary.summary,
      '',
      '## Các chủ đề',
      ...(summary.keyTopics.length ? summary.keyTopics.map((topic) => `- ${topic}`) : ['- Không có chủ đề được nêu.']),
      '',
      '## Quyết định đã thống nhất',
      ...(summary.decisions.length ? summary.decisions.map((decision) => `- ${decision}`) : ['- Chưa ghi nhận quyết định cụ thể.']),
      '',
      '## Đầu việc cần thực hiện',
      ...(summary.actionItems.length
        ? summary.actionItems.map((item) => `- [ ] ${item.description} — ${item.assignee}`)
        : ['- Không có đầu việc được nêu.']),
      '',
      `_${formatDate(summary.generatedAt)}_`,
    ].join('\n')
  }

  const copyMarkdown = async () => {
    const markdown = getMarkdown()
    if (!markdown) return
    try {
      await navigator.clipboard.writeText(markdown)
      setIsCopied(true)
      window.setTimeout(() => setIsCopied(false), 1800)
    } catch {
      setError('Không thể sao chép vào clipboard trên trình duyệt này.')
    }
  }

  const downloadMarkdown = () => {
    const markdown = getMarkdown()
    if (!markdown) return
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const safeName = conversationName.trim().replace(/[<>:"/\\|?*]+/g, '-').slice(0, 80)
    link.href = url
    link.download = `${isMeetingMinutes ? 'bien-ban' : 'tom-tat'}-${safeName || 'cuoc-tro-chuyen'}.md`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-summary-title"
        className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[#454545] bg-[#201f1f] text-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-[#383838] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <h2 id="chat-summary-title" className="flex items-center gap-2 font-semibold">
              <Sparkles size={18} className="shrink-0 text-[#b8baff]" />
              <span className="truncate">{isMeetingMinutes ? 'Biên bản cuộc họp' : 'Tóm tắt cuộc trò chuyện'}</span>
            </h2>
            <div className="flex shrink-0 rounded-lg bg-[#151515] p-1 text-xs">
              <button
                type="button"
                onClick={() => setIsMeetingMinutes(false)}
                aria-pressed={!isMeetingMinutes}
                className={`rounded-md px-2 py-1 ${!isMeetingMinutes ? 'bg-[#5b5fc7] text-white' : 'text-gray-400 hover:text-white'}`}
              >
                Tóm tắt
              </button>
              <button
                type="button"
                onClick={() => setIsMeetingMinutes(true)}
                aria-pressed={isMeetingMinutes}
                className={`rounded-md px-2 py-1 ${isMeetingMinutes ? 'bg-[#5b5fc7] text-white' : 'text-gray-400 hover:text-white'}`}
              >
                Biên bản
              </button>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-gray-300 hover:bg-[#383838]">
            <X size={18} />
          </button>
        </header>
        <div className="max-h-[calc(85vh-72px)] overflow-y-auto p-5">
          {isLoading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-300">
              <LoaderCircle size={20} className="animate-spin text-[#b8baff]" />
              Đang phân tích các tin nhắn gần đây...
            </div>
          ) : error ? (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">{error}</p>
          ) : summary && isMeetingMinutes ? (
            <div className="space-y-6">
              <section className="rounded-xl border border-[#45455b] bg-[#292936] p-4">
                <h3 className="mb-3 text-lg font-semibold text-white">{conversationName || 'Cuộc họp'}</h3>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-gray-400">Thời gian</dt>
                    <dd className="mt-1 text-gray-100">
                      {new Date(summary.meetingStartedAt).toLocaleString('vi-VN')}
                      {summary.meetingStartedAt !== summary.meetingEndedAt
                        && ` – ${new Date(summary.meetingEndedAt).toLocaleString('vi-VN')}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400">Thành phần tham dự</dt>
                    <dd className="mt-1 text-gray-100">
                      {summary.participants.length ? summary.participants.join(', ') : 'Chưa xác định'}
                    </dd>
                  </div>
                </dl>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Nội dung chính</h3>
                <p className="whitespace-pre-wrap text-sm leading-6 text-gray-100">{summary.summary}</p>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Quyết định đã thống nhất</h3>
                {summary.decisions.length ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-gray-100">
                    {summary.decisions.map((decision, index) => <li key={`${decision}-${index}`}>{decision}</li>)}
                  </ul>
                ) : <p className="text-sm text-gray-400">Chưa ghi nhận quyết định cụ thể.</p>}
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Bảng đầu việc cần làm</h3>
                {summary.actionItems.length ? (
                  <ul className="space-y-2">
                    {summary.actionItems.map((item, index) => (
                      <li key={`${item.description}-${index}`} className="flex gap-2 rounded-lg bg-[#292929] p-3 text-sm">
                        <span className="mt-0.5 h-4 w-4 shrink-0 rounded border border-[#898989]" />
                        <span>{item.description}<span className="ml-2 text-xs text-gray-400">— {item.assignee}</span></span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-gray-400">Không có đầu việc được nêu.</p>}
              </section>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#383838] pt-4">
                <span className="text-xs text-gray-400">
                  Dựa trên {summary.messageCount} tin nhắn • Tạo lúc {new Date(summary.generatedAt).toLocaleString()}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={downloadMarkdown}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#5b5fc7] px-3 py-2 text-sm font-medium hover:bg-[#4d51b8]"
                  >
                    <Download size={16} />
                    Tải Markdown
                  </button>
                  <button
                    type="button"
                    onClick={copyMarkdown}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#555] px-3 py-2 text-sm font-medium hover:bg-[#383838]"
                  >
                    {isCopied ? <Check size={16} /> : <Clipboard size={16} />}
                    {isCopied ? 'Đã sao chép' : 'Sao chép'}
                  </button>
                </div>
              </footer>
            </div>
          ) : summary && (
            <div className="space-y-6">
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Tóm tắt chung</h3>
                <p className="whitespace-pre-wrap text-sm leading-6 text-gray-100">{summary.summary}</p>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Các điểm thảo luận chính</h3>
                {summary.keyTopics.length ? (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-gray-100">
                    {summary.keyTopics.map((topic, index) => <li key={`${topic}-${index}`}>{topic}</li>)}
                  </ul>
                ) : <p className="text-sm text-gray-400">Không có chủ đề chính.</p>}
              </section>
              <section>
                <h3 className="mb-2 text-sm font-semibold text-[#b8baff]">Danh sách việc cần làm</h3>
                {summary.actionItems.length ? (
                  <ul className="space-y-2">
                    {summary.actionItems.map((item, index) => (
                      <li key={`${item.description}-${index}`} className="flex gap-2 rounded-lg bg-[#292929] p-3 text-sm">
                        <span className="mt-0.5 h-4 w-4 shrink-0 rounded border border-[#898989]" />
                        <span>{item.description}<span className="ml-2 text-xs text-gray-400">— {item.assignee}</span></span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-gray-400">Không có việc cần làm được nêu.</p>}
              </section>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#383838] pt-4">
                <span className="text-xs text-gray-400">
                  Dựa trên {summary.messageCount} tin nhắn • {new Date(summary.generatedAt).toLocaleString()}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={downloadMarkdown}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#5b5fc7] px-3 py-2 text-sm font-medium hover:bg-[#4d51b8]"
                  >
                    <Download size={16} />
                    Tải Markdown
                  </button>
                  <button
                    type="button"
                    onClick={copyMarkdown}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#555] px-3 py-2 text-sm font-medium hover:bg-[#383838]"
                  >
                    {isCopied ? <Check size={16} /> : <Clipboard size={16} />}
                    {isCopied ? 'Đã sao chép' : 'Sao chép'}
                  </button>
                </div>
              </footer>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
