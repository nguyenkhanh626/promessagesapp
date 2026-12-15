import React, { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Bot,
  Check,
  CheckCheck,
  ChevronUp,
  CornerUpRight,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  MoreVertical,
  PanelLeft,
  Paperclip,
  Pencil,
  Phone,
  PhoneMissed,
  Pin,
  PinOff,
  Plus,
  Reply,
  RotateCcw,
  Search,
  Send,
  Smile,
  SmilePlus,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react'
import type {
  Conversation,
  ConversationMember,
  Message,
  TypingEvent,
  UserPresenceStatus,
} from '../../types/chat'
import type { User } from '../../types/auth'
import { useCall } from '../../context/CallContext'
import { buildFileDownloadUrl, resolveFileUrl } from '../../config/runtimeConfig'
import { apiClient } from '../../services/apiClient'
import { aiService } from '../../services/aiService'
import { chatService } from '../../services/chatService'
import { STATUS_CONFIG } from './UserDirectoryModal'
import { AiMessageContent } from './AiMessageContent'
import { ChatSummaryModal } from './ChatSummaryModal'
import { CreatePollModal } from './CreatePollModal'
import { EmojiPickerPopover } from './EmojiPickerPopover'
import { ForwardMessageModal } from './ForwardMessageModal'
import { PollCard } from './PollCard'
import { SmartReplyBar } from './SmartReplyBar'
import { VoiceMessagePlayer } from './VoiceMessagePlayer'
import { VoiceRecorderBar } from './VoiceRecorderBar'
import { isPdfFile, type PreviewableFile } from './FilePreviewModal'

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const
const MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024 // 25MB

interface AiChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  streaming?: boolean
}

interface ChatWindowProps {
  conversation: Conversation | null
  conversations?: Conversation[]
  conversationMembers?: ConversationMember[]
  messages: Message[]
  pinnedMessages?: Message[]
  hasMoreMessages?: boolean
  isLoadingMoreMessages?: boolean
  onLoadOlderMessages?: () => Promise<void>
  currentUser: User | null
  onSendMessage: (
    content: string,
    attachmentFile?: File | null,
    important?: boolean,
    replyToId?: string
  ) => Promise<void>
  onEditMessage?: (messageId: string, newContent: string) => Promise<void>
  onRecallMessage?: (messageId: string) => Promise<void>
  onTogglePinMessage?: (message: Message) => Promise<void>
  onToggleReaction?: (messageId: string, emoji: string) => Promise<void>
  onForwardMessage?: (message: Message, conversationIds: string[]) => Promise<void>
  onSendVoice?: (file: File, durationMs: number) => Promise<void>
  onCreatePoll?: (question: string, options: string[]) => Promise<void>
  onVotePoll?: (message: Message, optionId: string) => Promise<void>
  onAddPollOption?: (message: Message, text: string) => Promise<void>
  onTypingChange?: (typing: boolean) => void
  typingUsers?: TypingEvent[]
  isSending: boolean
  showMembersPanel: boolean
  onToggleMembersPanel: () => void
  assetsDrawerTab?: 'PINNED' | 'MEDIA' | null
  onOpenAssetsDrawer?: (tab: 'PINNED' | 'MEDIA') => void
  jumpToMessageId?: string | null
  onClearJumpToMessage?: () => void
  onPreviewFile?: (file: PreviewableFile) => void
  onOpenMobileSidebar?: () => void
  onMobileBack?: () => void
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  conversation,
  conversations = [],
  conversationMembers = [],
  messages,
  pinnedMessages = [],
  hasMoreMessages = false,
  isLoadingMoreMessages = false,
  onLoadOlderMessages,
  currentUser,
  onSendMessage,
  onEditMessage,
  onRecallMessage,
  onTogglePinMessage,
  onToggleReaction,
  onForwardMessage,
  onSendVoice,
  onCreatePoll,
  onVotePoll,
  onAddPollOption,
  onTypingChange,
  typingUsers = [],
  isSending,
  showMembersPanel,
  onToggleMembersPanel,
  assetsDrawerTab = null,
  onOpenAssetsDrawer,
  jumpToMessageId = null,
  onClearJumpToMessage,
  onPreviewFile,
  onOpenMobileSidebar,
  onMobileBack,
}) => {
  const [inputText, setInputText] = useState('')
  const [isImportant, setIsImportant] = useState(false)
  const [replyingTo, setReplyingTo] = useState<Message | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({})
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([])
  const [aiError, setAiError] = useState<string | null>(null)
  const [isAiSending, setIsAiSending] = useState(false)
  const [showSummaryModal, setShowSummaryModal] = useState(false)
  const [smartReplies, setSmartReplies] = useState<string[]>([])
  const [isLoadingSmartReplies, setIsLoadingSmartReplies] = useState(false)
  const [smartReplyError, setSmartReplyError] = useState<string | null>(null)

  // Trạng thái tìm kiếm tin nhắn trong hội thoại
  const [showMessageSearch, setShowMessageSearch] = useState(false)
  const [messageSearchQuery, setMessageSearchQuery] = useState('')
  const [searchedMessages, setSearchedMessages] = useState<Message[]>([])
  const [isSearchingMessages, setIsSearchingMessages] = useState(false)
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null)
  const [activeRoomCount, setActiveRoomCount] = useState<number>(0)
  const [showComposerEmojiPicker, setShowComposerEmojiPicker] = useState(false)
  const [activeReactionPickerMessageId, setActiveReactionPickerMessageId] = useState<string | null>(null)
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false)
  const [showPollModal, setShowPollModal] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false)
  const [confirmRecallMessageId, setConfirmRecallMessageId] = useState<string | null>(null)
  const [isRecallingId, setIsRecallingId] = useState<string | null>(null)
  const [mentionQuery, setMentionQuery] = useState<{ query: string; startIndex: number } | null>(null)
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0)
  const [showMobileHeaderMenu, setShowMobileHeaderMenu] = useState(false)
  const mobileHeaderMenuRef = useRef<HTMLDivElement>(null)
  const [showComposerActionsMenu, setShowComposerActionsMenu] = useState(false)
  const composerActionsMenuRef = useRef<HTMLDivElement>(null)

  const messageListRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const lastBottomMessageIdRef = useRef<string | null>(null)
  const prevScrollHeightRef = useRef<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const typingTimeoutRef = useRef<any>(null)
  const isTypingSentRef = useRef<boolean>(false)
  const aiRequestRef = useRef<AbortController | null>(null)
  const smartReplyRequestRef = useRef(0)
  const { startCall, joinGroupCall, callStatus } = useCall()

  // Kiểm tra phòng họp nhóm có đang diễn ra không
  useEffect(() => {
    if (!conversation || conversation.type !== 'GROUP') {
      setActiveRoomCount(0)
      return
    }

    let isCancelled = false
    const checkRoom = async () => {
      try {
        const res = await apiClient.get<{ data: string[] }>(`/call/rooms/${conversation.id}/participants`)
        if (!isCancelled && Array.isArray(res.data?.data)) {
          setActiveRoomCount(res.data.data.length)
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    }

    checkRoom()
    const interval = setInterval(checkRoom, 10000)
    return () => {
      isCancelled = true
      clearInterval(interval)
    }
  }, [conversation?.id, conversation?.type])

  // Tắt ngay banner phòng họp khi nhận được thông báo cuộc gọi đã kết thúc
  useEffect(() => {
    if (messages.length === 0) return
    const lastMsg = messages[messages.length - 1]
    if (lastMsg.messageType === 'SYSTEM' && lastMsg.content?.includes('Cuộc gọi nhóm đã kết thúc')) {
      setActiveRoomCount(0)
    }
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  // Bảo toàn vị trí cuộn khi tải thêm tin cũ, và chỉ tự cuộn xuống đáy khi có tin mới ở cuối
  useEffect(() => {
    const container = messageListRef.current
    if (prevScrollHeightRef.current !== null && container) {
      const diff = container.scrollHeight - prevScrollHeightRef.current
      if (diff > 0) {
        container.scrollTop = diff
      }
      prevScrollHeightRef.current = null
      return
    }

    const latestId = messages.length > 0 ? messages[messages.length - 1].id : null
    if (latestId && latestId !== lastBottomMessageIdRef.current) {
      lastBottomMessageIdRef.current = latestId
      scrollToBottom()
    }
  }, [messages])

  useEffect(() => {
    if (aiMessages.length > 0) {
      scrollToBottom()
    }
  }, [aiMessages])

  const focusMessageInput = () => {
    requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
  }

  useEffect(() => {
    aiRequestRef.current?.abort()
    aiRequestRef.current = null
    setAiMessages([])
    setAiError(null)
    setIsAiSending(false)
    setShowSummaryModal(false)
    smartReplyRequestRef.current += 1
    setSmartReplies([])
    setIsLoadingSmartReplies(false)
    setSmartReplyError(null)
    setSelectedFile(null)
    setFilePreviewUrl(null)
    setFileError(null)
    setIsDraggingFile(false)
    setInputText('')
    setIsImportant(false)
    setReplyingTo(null)
    setShowMessageSearch(false)
    setMessageSearchQuery('')
    setSearchedMessages([])
    setHighlightedMessageId(null)
    setShowComposerEmojiPicker(false)
    setActiveReactionPickerMessageId(null)
    setEditingMessageId(null)
    setEditingText('')
    setConfirmRecallMessageId(null)
    lastBottomMessageIdRef.current = null
    prevScrollHeightRef.current = null
    isTypingSentRef.current = false
    if (conversation?.id) {
      focusMessageInput()
    }
  }, [conversation?.id])

  const handleLoadOlderClick = async () => {
    if (!onLoadOlderMessages || isLoadingMoreMessages) return
    if (messageListRef.current) {
      prevScrollHeightRef.current = messageListRef.current.scrollHeight
    }
    await onLoadOlderMessages()
  }

  useEffect(() => {
    if (jumpToMessageId) {
      scrollToMessage(jumpToMessageId)
      onClearJumpToMessage?.()
    }
  }, [jumpToMessageId])

  useEffect(() => {
    setShowMobileHeaderMenu(false)
    setShowComposerActionsMenu(false)
  }, [conversation?.id])

  useEffect(() => {
    if (!showMobileHeaderMenu) return
    const handleOutside = (e: MouseEvent) => {
      if (!mobileHeaderMenuRef.current?.contains(e.target as Node)) {
        setShowMobileHeaderMenu(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [showMobileHeaderMenu])

  useEffect(() => {
    if (!showComposerActionsMenu) return
    const handleOutside = (e: MouseEvent) => {
      if (!composerActionsMenuRef.current?.contains(e.target as Node)) {
        setShowComposerActionsMenu(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [showComposerActionsMenu])

  useEffect(() => () => aiRequestRef.current?.abort(), [])

  const emitTyping = (typing: boolean) => {
    if (!onTypingChange) return
    if (typing && !isTypingSentRef.current) {
      isTypingSentRef.current = true
      onTypingChange(true)
    } else if (!typing && isTypingSentRef.current) {
      isTypingSentRef.current = false
      onTypingChange(false)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setInputText(val)

    const cursorPos = e.target.selectionStart ?? val.length
    const beforeCursor = val.slice(0, cursorPos)
    const mentionMatch = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/)
    if (mentionMatch) {
      const query = mentionMatch[1]
      const startIndex = cursorPos - query.length - 1
      setMentionQuery({ query, startIndex })
      setMentionSelectedIndex(0)
    } else {
      setMentionQuery(null)
    }

    if (val.trim().length > 0) {
      emitTyping(true)
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = setTimeout(() => {
        emitTyping(false)
      }, 2500)
    } else {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      emitTyping(false)
    }
  }

  const handleMessageSearch = async (query: string) => {
    setMessageSearchQuery(query)
    if (!conversation || !query.trim()) {
      setSearchedMessages([])
      return
    }

    setIsSearchingMessages(true)
    try {
      const results = await chatService.searchMessagesInConversation(conversation.id, query.trim())
      setSearchedMessages(results)
    } catch {
      // Fallback lọc trên danh sách tin nhắn đã tải
      const q = query.trim().toLowerCase()
      setSearchedMessages(
        messages.filter(
          (m) => m.messageType !== 'SYSTEM' && m.content.toLowerCase().includes(q)
        )
      )
    } finally {
      setIsSearchingMessages(false)
    }
  }

  const scrollToMessage = (messageId: string) => {
    setHighlightedMessageId(messageId)
    const el = document.getElementById(`msg-${messageId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    setTimeout(() => {
      setHighlightedMessageId((prev) => (prev === messageId ? null : prev))
    }, 3000)
  }

  const attachValidatedFile = (file: File) => {
    setFileError(null)
    if (file.size === 0) {
      setFileError('Tệp đã chọn đang trống (0 B), không thể gửi.')
      return
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setFileError(`Tệp "${file.name}" vượt quá giới hạn 25MB cho phép.`)
      return
    }

    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl)
    }

    setSelectedFile(file)
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setFilePreviewUrl(url)
    } else {
      setFilePreviewUrl(null)
    }
    focusMessageInput()
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    attachValidatedFile(file)
    e.target.value = ''
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.kind === 'file') {
        const pastedFile = item.getAsFile()
        if (pastedFile) {
          e.preventDefault()
          attachValidatedFile(pastedFile)
          break
        }
      }
    }
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return
    e.preventDefault()
    setIsDraggingFile(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return
    setIsDraggingFile(false)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDraggingFile(false)
    const droppedFile = e.dataTransfer?.files?.[0]
    if (droppedFile) {
      attachValidatedFile(droppedFile)
    }
  }

  const clearSelectedFile = () => {
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl)
    }
    setSelectedFile(null)
    setFilePreviewUrl(null)
    setFileError(null)
  }

  const handleRequestSmartReplies = async () => {
    if (!conversation || isLoadingSmartReplies) return
    const requestId = ++smartReplyRequestRef.current
    setSmartReplies([])
    setSmartReplyError(null)
    setIsLoadingSmartReplies(true)
    try {
      const response = await aiService.getSmartReplies(conversation.id)
      if (smartReplyRequestRef.current === requestId) {
        setSmartReplies(response.suggestions)
      }
    } catch (requestError) {
      if (smartReplyRequestRef.current === requestId) {
        setSmartReplyError(requestError instanceof Error
          ? requestError.message
          : 'Không thể tạo gợi ý trả lời. Vui lòng thử lại.')
      }
    } finally {
      if (smartReplyRequestRef.current === requestId) {
        setIsLoadingSmartReplies(false)
      }
    }
  }

  const handleSelectSmartReply = (suggestion: string) => {
    setInputText(suggestion)
    inputRef.current?.focus()
  }

  const handleStartEdit = (msg: Message) => {
    setConfirmRecallMessageId(null)
    setActiveReactionPickerMessageId(null)
    setEditingMessageId(msg.id)
    setEditingText(msg.content)
  }

  const handleCancelEdit = () => {
    setEditingMessageId(null)
    setEditingText('')
    focusMessageInput()
  }

  const handleSaveEdit = async (msg: Message) => {
    if (!onEditMessage || isSubmittingEdit) return
    const trimmed = editingText.trim()
    if (!trimmed) return
    if (trimmed === msg.content) {
      handleCancelEdit()
      return
    }
    setIsSubmittingEdit(true)
    try {
      await onEditMessage(msg.id, trimmed)
      setEditingMessageId(null)
      setEditingText('')
      focusMessageInput()
    } catch {
      // Giữ nguyên ô sửa nếu lỗi mạng
    } finally {
      setIsSubmittingEdit(false)
    }
  }

  const handleConfirmRecall = async (messageId: string) => {
    if (!onRecallMessage || isRecallingId) return
    setIsRecallingId(messageId)
    try {
      await onRecallMessage(messageId)
      setConfirmRecallMessageId(null)
      if (editingMessageId === messageId) {
        setEditingMessageId(null)
        setEditingText('')
      }
      if (replyingTo?.id === messageId) {
        setReplyingTo(null)
      }
    } finally {
      setIsRecallingId(null)
      focusMessageInput()
    }
  }

  const handleInsertComposerEmoji = (emoji: string) => {
    const inputEl = inputRef.current
    if (inputEl) {
      const start = inputEl.selectionStart ?? inputText.length
      const end = inputEl.selectionEnd ?? inputText.length
      const nextValue = inputText.slice(0, start) + emoji + inputText.slice(end)
      setInputText(nextValue)
      emitTyping(true)
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = setTimeout(() => {
        emitTyping(false)
      }, 2500)
      requestAnimationFrame(() => {
        inputEl.focus()
        const nextCursor = start + emoji.length
        inputEl.setSelectionRange(nextCursor, nextCursor)
      })
    } else {
      setInputText((prev) => prev + emoji)
      focusMessageInput()
    }
  }

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if ((!inputText.trim() && !selectedFile) || isSending) {
      focusMessageInput()
      return
    }

    setShowComposerEmojiPicker(false)
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    emitTyping(false)

    const textToSend = inputText.trim()
    const fileToSend = selectedFile

    if (!fileToSend && /^@AI-Assistant\b/i.test(textToSend)) {
      const question = textToSend.replace(/^@AI-Assistant\b\s*/i, '').trim()
      if (!question || !conversation || isAiSending) {
        focusMessageInput()
        return
      }
      setInputText('')
      focusMessageInput()
      setAiError(null)
      setIsAiSending(true)
      const requestId = crypto.randomUUID()
      const answerId = crypto.randomUUID()
      setAiMessages((current) => [
        ...current,
        { id: requestId, role: 'user', text: question },
        { id: answerId, role: 'assistant', text: '', streaming: true },
      ])
      const controller = new AbortController()
      aiRequestRef.current?.abort()
      aiRequestRef.current = controller
      try {
        await aiService.streamChat(
          { conversationId: conversation.id, prompt: question },
          (chunk) => setAiMessages((current) => current.map((message) => message.id === answerId
            ? { ...message, text: message.text + chunk }
            : message)),
          controller.signal
        )
        setAiMessages((current) => current.map((message) => message.id === answerId
          ? { ...message, streaming: false }
          : message))
      } catch (requestError) {
        if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) {
          setAiError(requestError instanceof Error ? requestError.message : 'Không thể nhận câu trả lời từ AI.')
        }
        setAiMessages((current) => current.map((message) => message.id === answerId
          ? { ...message, streaming: false }
          : message))
      } finally {
        if (aiRequestRef.current === controller) {
          aiRequestRef.current = null
          setIsAiSending(false)
        }
        focusMessageInput()
      }
      return
    }

    const importantFlag = isImportant
    const replyToId = replyingTo?.id

    try {
      await onSendMessage(textToSend, fileToSend, importantFlag, replyToId)
      setInputText('')
      setIsImportant(false)
      setReplyingTo(null)
      clearSelectedFile()
    } catch {
      // Giữ nguyên nội dung và tệp đính kèm để người dùng có thể gửi lại khi có lỗi mạng/dung lượng
    } finally {
      focusMessageInput()
    }
  }

  const mentionCandidates = React.useMemo(() => {
    if (!conversation) return []
    const members =
      conversationMembers && conversationMembers.length > 0
        ? conversationMembers
        : conversation.members || []
    const items: { id: string; label: string; tagValue: string; subtitle?: string; avatarUrl?: string | null }[] =
      members
        .filter((m) => m.userId !== currentUser?.id)
        .map((m) => ({
          id: m.userId,
          label: m.displayName,
          tagValue: m.displayName,
          subtitle: m.email || undefined,
          avatarUrl: m.avatarUrl,
        }))

    if (conversation.type === 'GROUP') {
      items.push({
        id: '__everyone__',
        label: 'everyone',
        tagValue: 'everyone',
        subtitle: 'Nhắc tất cả thành viên trong nhóm',
      })
    }
    items.push({
      id: '__ai__',
      label: 'AI-Assistant',
      tagValue: 'AI-Assistant',
      subtitle: 'Hỏi trợ lý AI ngay trong đoạn chat',
    })
    return items
  }, [conversation, conversationMembers, currentUser?.id])

  const filteredMentionOptions = React.useMemo(() => {
    if (!mentionQuery) return []
    const q = mentionQuery.query.trim().toLowerCase()
    if (!q) return mentionCandidates.slice(0, 6)
    return mentionCandidates
      .filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          (opt.subtitle && opt.subtitle.toLowerCase().includes(q))
      )
      .slice(0, 6)
  }, [mentionQuery, mentionCandidates])

  const handleSelectMention = (option: { tagValue: string }) => {
    if (!mentionQuery) return
    const inputEl = inputRef.current
    const cursorPos = inputEl?.selectionStart ?? inputText.length
    const before = inputText.slice(0, mentionQuery.startIndex)
    const after = inputText.slice(cursorPos)
    const inserted = `@${option.tagValue} `
    const nextValue = before + inserted + after
    setInputText(nextValue)
    setMentionQuery(null)
    requestAnimationFrame(() => {
      if (inputEl) {
        inputEl.focus()
        const nextCursor = before.length + inserted.length
        inputEl.setSelectionRange(nextCursor, nextCursor)
      }
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionQuery && filteredMentionOptions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setMentionSelectedIndex((prev) => (prev + 1) % filteredMentionOptions.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setMentionSelectedIndex(
          (prev) => (prev - 1 + filteredMentionOptions.length) % filteredMentionOptions.length
        )
        return
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.nativeEvent.isComposing) {
        e.preventDefault()
        const chosen = filteredMentionOptions[mentionSelectedIndex] || filteredMentionOptions[0]
        if (chosen) handleSelectMention(chosen)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setMentionQuery(null)
        return
      }
    }
    if (e.key === 'Escape' && showComposerEmojiPicker) {
      e.preventDefault()
      setShowComposerEmojiPicker(false)
      focusMessageInput()
      return
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSend()
    }
  }

  const triggerGroupCall = async (type: 'AUDIO' | 'VIDEO', sendInviteCard: boolean) => {
    if (!conversation || callStatus !== 'IDLE') return
    try {
      if (sendInviteCard && activeRoomCount === 0) {
        await chatService.sendMessage(conversation.id, {
          content: `GROUP_CALL_INVITE:${type}`,
          messageType: 'TEXT',
        })
      }
      await chatService.sendMessage(conversation.id, {
        content: `${currentUser?.displayName || 'Thành viên'} đã tham gia cuộc gọi ${
          type === 'VIDEO' ? 'video' : 'thoại'
        }.`,
        messageType: 'SYSTEM',
      })
    } catch {
      // Không chặn luồng gọi nếu gửi log chat lỗi tạm thời
    }
    joinGroupCall(conversation.id, conversation.name || 'Cuộc họp nhóm', type)
  }

  const handleStartVoiceCall = () => {
    if (!conversation) return
    if (conversation.type === 'GROUP') {
      triggerGroupCall('AUDIO', true)
      return
    }
    const otherId = conversation.otherUser?.id
    if (!otherId) return

    startCall({
      id: otherId,
      displayName: conversation.otherUser?.displayName || conversation.name || 'Người dùng',
      avatarUrl: conversation.otherUser?.avatarUrl || conversation.avatarUrl,
    }, 'AUDIO')
  }

  const handleStartVideoCall = () => {
    if (!conversation) return
    if (conversation.type === 'GROUP') {
      triggerGroupCall('VIDEO', true)
      return
    }
    const otherId = conversation.otherUser?.id
    if (!otherId) return

    startCall({
      id: otherId,
      displayName: conversation.otherUser?.displayName || conversation.name || 'Người dùng',
      avatarUrl: conversation.otherUser?.avatarUrl || conversation.avatarUrl,
    }, 'VIDEO')
  }

  const formatMessageTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr)
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return ''
    }
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  if (!conversation) {
    return (
      <div className="flex-1 h-full flex flex-col items-center justify-center bg-[#181818] text-gray-400 p-8 select-none">
        <div className="h-16 w-16 rounded-2xl bg-[#262626] flex items-center justify-center text-[#5B5FC7] mb-4 shadow-lg border border-[#383838]">
          <MessageSquare size={32} />
        </div>
        <h3 className="text-lg font-bold text-white mb-1">Chào mừng bạn đến với Trò chuyện</h3>
        <p className="text-sm text-gray-500 max-w-sm text-center">
          Chọn một cuộc trò chuyện từ danh sách bên trái, tạo nhóm chat mới hoặc tra cứu danh bạ người dùng.
        </p>
        {onOpenMobileSidebar && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden mt-5 inline-flex items-center gap-2 rounded-lg bg-[#5B5FC7] hover:bg-[#4f52b2] px-4 py-2 text-xs font-semibold text-white shadow-md transition-colors"
          >
            <PanelLeft size={16} />
            <span>Mở danh sách hội thoại</span>
          </button>
        )}
      </div>
    )
  }

  const isGroup = conversation.type === 'GROUP'
  const otherStatus = (conversation.otherUser?.status as UserPresenceStatus) || 'OFFLINE'
  const otherStatusCfg = STATUS_CONFIG[otherStatus] || STATUS_CONFIG.OFFLINE

  const activeTypers = typingUsers.filter((t) => t.userId !== currentUser?.id && t.typing)

  return (
    <div
      className="relative flex-1 h-full flex flex-col bg-[#181818] text-white min-w-0"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[#7f85f5] bg-[#5B5FC7]/15 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
          <Paperclip size={32} className="text-[#a5a9ff]" />
          <p className="text-sm font-bold">Thả hình ảnh hoặc tệp tài liệu vào đây để đính kèm</p>
          <p className="text-xs text-gray-300">Tối đa 25MB mỗi tệp</p>
        </div>
      )}
      {/* Header cuộc trò chuyện */}
      <header className="h-16 px-3 sm:px-6 border-b border-[#383838] bg-[#201f1f] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              className="md:hidden h-9 w-9 rounded-lg flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] shrink-0 transition-colors"
              title="Quay lại danh sách hội thoại"
              aria-label="Quay lại danh sách hội thoại"
            >
              <ArrowLeft size={19} />
            </button>
          )}
          {onOpenMobileSidebar && (
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              className="hidden md:flex lg:hidden h-9 w-9 rounded-lg items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] shrink-0 transition-colors"
              title="Mở danh sách hội thoại"
              aria-label="Mở danh sách hội thoại"
            >
              <PanelLeft size={18} />
            </button>
          )}
          <div className="relative h-10 w-10 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
            {conversation.avatarUrl ? (
              <img src={conversation.avatarUrl} alt={conversation.name} className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-bold text-sm text-white">
                {(conversation.name || 'U').charAt(0).toUpperCase()}
              </span>
            )}
            {!isGroup && (
              <span
                className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#201f1f] ${otherStatusCfg.dotColor}`}
              />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base text-white leading-tight truncate">
                {conversation.name || 'Cuộc trò chuyện'}
              </h3>
              {isGroup && (
                <span className="px-2 py-0.5 rounded-full bg-[#5B5FC7]/20 border border-[#5B5FC7]/40 text-[10px] font-semibold text-indigo-300 shrink-0">
                  Nhóm
                </span>
              )}
            </div>
            {isGroup ? (
              <button
                type="button"
                onClick={onToggleMembersPanel}
                className="text-xs text-gray-400 hover:text-indigo-300 flex items-center gap-1.5 mt-0.5 transition-colors"
              >
                <Users size={12} />
                <span>{conversation.memberCount} thành viên • Nhấn để xem danh sách</span>
              </button>
            ) : (
              <p className="text-xs text-gray-400 flex items-center gap-1.5 mt-0.5">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${otherStatusCfg.dotColor}`} />
                {otherStatusCfg.label}
              </p>
            )}
          </div>
        </div>

        {/* Nút thao tác nhanh trên Header */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Nút mở Tab Tin nhắn đã ghim */}
          {onOpenAssetsDrawer && (
            <button
              type="button"
              onClick={() => onOpenAssetsDrawer('PINNED')}
              className={`hidden sm:flex relative h-9 w-9 rounded-lg items-center justify-center transition-colors ${
                assetsDrawerTab === 'PINNED'
                  ? 'bg-[#5B5FC7] text-white'
                  : 'text-gray-300 hover:text-white hover:bg-[#383838]'
              }`}
              title={`Tin nhắn đã ghim (${pinnedMessages.length})`}
            >
              <Pin size={17} />
              {pinnedMessages.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-bold text-black flex items-center justify-center">
                  {pinnedMessages.length}
                </span>
              )}
            </button>
          )}

          {/* Nút mở Tab Tệp đã chia sẻ */}
          {onOpenAssetsDrawer && (
            <button
              type="button"
              onClick={() => onOpenAssetsDrawer('MEDIA')}
              className={`hidden sm:flex h-9 w-9 rounded-lg items-center justify-center transition-colors ${
                assetsDrawerTab === 'MEDIA'
                  ? 'bg-[#5B5FC7] text-white'
                  : 'text-gray-300 hover:text-white hover:bg-[#383838]'
              }`}
              title="Tệp và hình ảnh đã chia sẻ"
            >
              <FolderOpen size={17} />
            </button>
          )}

          {/* Nút tìm kiếm tin nhắn trong hội thoại */}
          <button
            type="button"
            onClick={() => setShowMessageSearch((prev) => !prev)}
            className={`hidden sm:flex h-9 w-9 rounded-lg items-center justify-center transition-colors ${
              showMessageSearch
                ? 'bg-[#5B5FC7] text-white'
                : 'text-gray-300 hover:text-white hover:bg-[#383838]'
            }`}
            title="Tìm kiếm tin nhắn trong cuộc trò chuyện"
          >
            <Search size={17} />
          </button>
          <button
            type="button"
            onClick={() => setShowSummaryModal(true)}
            className="hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-[#c5c6ff] hover:text-white hover:bg-[#383838] transition-colors"
            title="Tóm tắt cuộc trò chuyện bằng AI"
            aria-label="Tóm tắt cuộc trò chuyện bằng AI"
          >
            <Sparkles size={17} />
          </button>

          {isGroup && (
            <button
              type="button"
              onClick={onToggleMembersPanel}
              className={`hidden sm:flex h-9 px-3 rounded-lg items-center gap-1.5 text-xs font-semibold transition-colors ${
                showMembersPanel
                  ? 'bg-[#5B5FC7] text-white'
                  : 'text-gray-300 hover:text-white hover:bg-[#383838] bg-[#2a2a2a]'
              }`}
              title="Quản lý thành viên nhóm"
            >
              <Users size={16} />
              <span className="hidden sm:inline">{conversation.memberCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleStartVoiceCall}
            disabled={callStatus !== 'IDLE' || (!isGroup && !conversation.otherUser)}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] transition-colors disabled:opacity-40"
            title={isGroup ? 'Gọi thoại nhóm (Mesh Audio)' : 'Bắt đầu cuộc gọi thoại (WebRTC Audio)'}
          >
            <Phone size={18} />
          </button>
          <button
            type="button"
            onClick={handleStartVideoCall}
            disabled={callStatus !== 'IDLE' || (!isGroup && !conversation.otherUser)}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] transition-colors disabled:opacity-40"
            title={isGroup ? 'Họp video nhóm (Mesh Video Call)' : 'Bắt đầu cuộc gọi video (WebRTC Video)'}
          >
            <Video size={18} />
          </button>

          {isGroup && (
            <>
              <div className="hidden sm:block h-5 w-[1px] bg-[#383838] mx-1" />
              <button
                type="button"
                onClick={onToggleMembersPanel}
                title="Thành viên nhóm"
                className="hidden sm:flex h-9 w-9 rounded-lg items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] transition-colors"
              >
                <MoreVertical size={18} />
              </button>
            </>
          )}

          {/* Menu gom các thao tác phụ trên màn hình điện thoại (< 640px) */}
          <div className="relative sm:hidden" ref={mobileHeaderMenuRef}>
            <button
              type="button"
              onClick={() => setShowMobileHeaderMenu((prev) => !prev)}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-gray-300 hover:text-white hover:bg-[#383838] transition-colors"
              title="Thêm tùy chọn"
              aria-label="Thêm tùy chọn"
              aria-expanded={showMobileHeaderMenu}
            >
              <MoreVertical size={18} />
            </button>
            {showMobileHeaderMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-[#383838] bg-[#25242c] p-1.5 shadow-2xl z-50">
                {onOpenAssetsDrawer && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAssetsDrawer('PINNED')
                      setShowMobileHeaderMenu(false)
                    }}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs text-gray-200 hover:bg-[#343449]"
                  >
                    <span className="flex items-center gap-2"><Pin size={15} /> Tin nhắn đã ghim</span>
                    {pinnedMessages.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-[10px] font-bold text-black">
                        {pinnedMessages.length}
                      </span>
                    )}
                  </button>
                )}
                {onOpenAssetsDrawer && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAssetsDrawer('MEDIA')
                      setShowMobileHeaderMenu(false)
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-gray-200 hover:bg-[#343449]"
                  >
                    <FolderOpen size={15} /> Tệp & ảnh đã chia sẻ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowMessageSearch((prev) => !prev)
                    setShowMobileHeaderMenu(false)
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-gray-200 hover:bg-[#343449]"
                >
                  <Search size={15} /> Tìm kiếm tin nhắn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSummaryModal(true)
                    setShowMobileHeaderMenu(false)
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#c5c6ff] hover:bg-[#343449]"
                >
                  <Sparkles size={15} /> Tóm tắt bằng AI
                </button>
                {isGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMembersPanel()
                      setShowMobileHeaderMenu(false)
                    }}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs text-gray-200 hover:bg-[#343449]"
                  >
                    <span className="flex items-center gap-2"><Users size={15} /> Thành viên nhóm</span>
                    <span className="text-[11px] text-gray-400">{conversation.memberCount}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Banner thông báo phòng họp nhóm đang diễn ra */}
      {isGroup && activeRoomCount > 0 && callStatus === 'IDLE' && (
        <div className="px-6 py-2.5 bg-emerald-950/60 border-b border-emerald-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-200">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              Cuộc họp video nhóm đang diễn ra (<strong>{activeRoomCount}</strong> thành viên đang trong phòng)
            </span>
          </div>
          <button
            type="button"
            onClick={() => triggerGroupCall('VIDEO', false)}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-sm shrink-0"
          >
            Tham gia ngay
          </button>
        </div>
      )}

      {/* Banner Tin nhắn đã ghim đầu khung chat */}
      {pinnedMessages.length > 0 && (
        <div className="px-6 py-2 bg-[#25242d] border-b border-[#3a3947] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => scrollToMessage(pinnedMessages[0].id)}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity flex-1"
            title="Nhấn để cuộn tới tin nhắn đã ghim mới nhất"
          >
            <div className="h-7 w-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
              <Pin size={13} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300">
                Tin nhắn đã ghim ({pinnedMessages.length})
              </p>
              <p className="text-xs text-gray-200 truncate">
                <span className="font-semibold text-indigo-300">{pinnedMessages[0].senderName}: </span>
                {pinnedMessages[0].messageType === 'FILE'
                  ? `📎 ${pinnedMessages[0].fileName || pinnedMessages[0].content}`
                  : pinnedMessages[0].messageType === 'IMAGE'
                    ? `📷 ${pinnedMessages[0].fileName || pinnedMessages[0].content}`
                    : pinnedMessages[0].content}
              </p>
            </div>
          </button>
          {onOpenAssetsDrawer && (
            <button
              type="button"
              onClick={() => onOpenAssetsDrawer('PINNED')}
              className="px-2.5 py-1 rounded-lg bg-[#323140] hover:bg-[#414054] text-[11px] font-semibold text-indigo-200 shrink-0 transition-colors"
            >
              Xem tất cả
            </button>
          )}
        </div>
      )}

      {/* Thanh tìm kiếm tin nhắn trong hội thoại */}
      {showMessageSearch && (
        <div className="px-6 py-3 bg-[#242424] border-b border-[#383838] space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={messageSearchQuery}
                onChange={(e) => handleMessageSearch(e.target.value)}
                placeholder="Nhập từ khóa để tìm tin nhắn trong cuộc trò chuyện này..."
                autoFocus
                className="w-full bg-[#181818] border border-[#383838] focus:border-[#5B5FC7] rounded-lg py-1.5 pl-9 pr-3 text-xs text-white placeholder-gray-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMessageSearch(false)
                setMessageSearchQuery('')
                setSearchedMessages([])
              }}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-[#383838]"
              title="Đóng tìm kiếm"
            >
              <X size={16} />
            </button>
          </div>

          {messageSearchQuery.trim() && (
            <div className="max-h-44 overflow-y-auto rounded-lg bg-[#181818] border border-[#323232] divide-y divide-[#262626]">
              {isSearchingMessages ? (
                <p className="text-xs text-gray-400 py-3 text-center">Đang tìm kiếm tin nhắn...</p>
              ) : searchedMessages.length === 0 ? (
                <p className="text-xs text-gray-500 py-3 text-center">
                  Không tìm thấy tin nhắn nào khớp với "{messageSearchQuery}"
                </p>
              ) : (
                searchedMessages.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => scrollToMessage(m.id)}
                    className="w-full text-left px-3 py-2 hover:bg-[#2a2a2a] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#9ba0ff]">{m.senderName}</p>
                      <p className="text-xs text-gray-200 truncate">{m.content}</p>
                    </div>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      {formatMessageTime(m.createdAt)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Danh sách tin nhắn */}
      <div ref={messageListRef} className="flex-1 overflow-y-auto p-6 space-y-4">
        {hasMoreMessages && onLoadOlderMessages && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={handleLoadOlderClick}
              disabled={isLoadingMoreMessages}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#26262b] hover:bg-[#32323a] border border-[#3c3c45] text-xs font-semibold text-indigo-200 disabled:opacity-50 transition-colors"
            >
              <ChevronUp size={14} />
              <span>{isLoadingMoreMessages ? 'Đang tải tin nhắn cũ...' : 'Tải tin nhắn cũ hơn'}</span>
            </button>
          </div>
        )}
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-500 text-xs">
            <p className="mb-1 text-sm font-semibold text-gray-400">Chưa có tin nhắn nào</p>
            <p>Hãy gửi lời chào đầu tiên hoặc chia sẻ hình ảnh, tài liệu vào cuộc trò chuyện!</p>
          </div>
        ) : (
          (() => {
            const lastEndedCallIndex = messages.reduce((lastIdx, m, i) => {
              if (
                m.messageType === 'SYSTEM' &&
                (m.content?.includes('Cuộc gọi nhóm đã kết thúc') || m.content?.startsWith('CALL_LOG|'))
              ) {
                return i
              }
              return lastIdx
            }, -1)

            // Tính toán trạng thái Đã xem / Chưa xem của từng thành viên cho danh sách tin nhắn hiện tại
            const effectiveMembers =
              conversationMembers && conversationMembers.length > 0
                ? conversationMembers
                : conversation.members || []
            const otherMembers = effectiveMembers.filter((m) => m.userId !== currentUser?.id)
            const nonSystemMsgs = messages.filter(
              (m) => m.messageType !== 'SYSTEM' && !(m.content && m.content.startsWith('GROUP_CALL_INVITE:'))
            )

            let latestMyMsg: Message | null = null
            for (let i = nonSystemMsgs.length - 1; i >= 0; i--) {
              if (nonSystemMsgs[i].senderId === currentUser?.id) {
                latestMyMsg = nonSystemMsgs[i]
                break
              }
            }

            const readersByMessageId = new Map<string, ConversationMember[]>()
            const readIndexByUserId = new Map<string, number>()
            for (const member of otherMembers) {
              if (!member.lastReadAt && !member.lastReadMessageId) continue
              const readTs = member.lastReadAt ? new Date(member.lastReadAt).getTime() : 0

              let latestReadIndex = -1
              if (member.lastReadMessageId) {
                latestReadIndex = nonSystemMsgs.findIndex((m) => m.id === member.lastReadMessageId)
              }

              if (latestReadIndex === -1 && readTs > 0 && Number.isFinite(readTs)) {
                for (let i = nonSystemMsgs.length - 1; i >= 0; i--) {
                  if (!nonSystemMsgs[i].createdAt) continue
                  const msgTs = new Date(nonSystemMsgs[i].createdAt).getTime()
                  if (!Number.isFinite(msgTs) || msgTs <= 0) continue
                  if (msgTs <= readTs) {
                    latestReadIndex = i
                    break
                  }
                }
              }

              if (latestReadIndex >= 0) {
                readIndexByUserId.set(member.userId, latestReadIndex)
                const latestReadMsg = nonSystemMsgs[latestReadIndex]
                if (
                  latestReadMsg &&
                  (latestReadMsg.senderId !== member.userId || latestReadIndex < nonSystemMsgs.length - 1)
                ) {
                  const list = readersByMessageId.get(latestReadMsg.id) || []
                  list.push(member)
                  readersByMessageId.set(latestReadMsg.id, list)
                }
              }
            }

            const latestMyMsgIndex = latestMyMsg
              ? nonSystemMsgs.findIndex((m) => m.id === latestMyMsg!.id)
              : -1
            const hasAnyoneReadLatestMyMsg =
              latestMyMsg && latestMyMsgIndex >= 0
                ? otherMembers.some((member) => {
                    const memberReadIndex = readIndexByUserId.get(member.userId)
                    if (memberReadIndex !== undefined) {
                      return memberReadIndex >= latestMyMsgIndex
                    }
                    if (!member.lastReadAt || !latestMyMsg!.createdAt) return false
                    const readTs = new Date(member.lastReadAt).getTime()
                    const msgTs = new Date(latestMyMsg!.createdAt).getTime()
                    if (!Number.isFinite(readTs) || !Number.isFinite(msgTs) || msgTs <= 0) {
                      return false
                    }
                    return readTs >= msgTs
                  })
                : false

            return messages.map((msg, msgIndex) => {
              if (msg.messageType === 'POLL') {
                return (
                  <div
                    key={msg.id}
                    id={`msg-${msg.id}`}
                    className="flex w-full justify-center px-2 py-1"
                  >
                    <PollCard
                      message={msg}
                      currentUserId={currentUser?.id}
                      onVote={(optionId) => onVotePoll?.(msg, optionId)}
                      onAddOption={(text) => onAddPollOption?.(msg, text)}
                    />
                  </div>
                )
              }
              if (msg.messageType === 'SYSTEM') {
                if (msg.content && msg.content.startsWith('CALL_LOG|')) {
                  const parts = msg.content.split('|')
                  const logCallType = parts[1] === 'VIDEO' ? 'VIDEO' : 'AUDIO'
                  const logStatus = parts[2] || 'ENDED'
                  const durationSec = Math.max(0, Number.parseInt(parts[3] || '0', 10) || 0)
                  const isNegative =
                    logStatus === 'MISSED' ||
                    logStatus === 'REJECTED' ||
                    logStatus === 'CANCELLED' ||
                    logStatus === 'BUSY'
                  const isMeCall = msg.senderId === currentUser?.id

                  const formatDuration = (sec: number) => {
                    const m = Math.floor(sec / 60)
                    const s = sec % 60
                    return `${m} phút ${s < 10 ? `0${s}` : s} giây`.replace(/^0 phút /, '')
                  }

                  const statusLabel =
                    logStatus === 'MISSED'
                      ? 'Cuộc gọi nhỡ'
                      : logStatus === 'REJECTED'
                        ? 'Đã từ chối'
                        : logStatus === 'CANCELLED'
                          ? 'Đã hủy'
                          : logStatus === 'BUSY'
                            ? 'Người nhận đang bận'
                            : durationSec > 0
                              ? formatDuration(durationSec)
                              : 'Đã kết thúc'

                  return (
                    <div
                      id={`msg-${msg.id}`}
                      key={msg.id}
                      className={`flex ${isMeCall ? 'justify-end' : 'justify-start'} my-1.5`}
                    >
                      <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[var(--teams-surface-muted)] border border-[var(--teams-border)] shadow-xs max-w-xs">
                        <div
                          className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                            isNegative
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isNegative && logCallType === 'AUDIO' ? (
                            <PhoneMissed size={17} />
                          ) : logCallType === 'VIDEO' ? (
                            <Video size={17} />
                          ) : (
                            <Phone size={17} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[var(--teams-text-primary)]">
                            {logCallType === 'VIDEO' ? 'Cuộc gọi video' : 'Cuộc gọi thoại'}
                          </p>
                          <p
                            className={`text-[11px] mt-0.5 ${
                              isNegative
                                ? 'text-rose-600 dark:text-rose-300'
                                : 'text-[var(--teams-text-secondary)]'
                            }`}
                          >
                            {statusLabel} • {formatMessageTime(msg.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={logCallType === 'VIDEO' ? handleStartVideoCall : handleStartVoiceCall}
                          disabled={callStatus !== 'IDLE'}
                          className="px-2.5 py-1 rounded-lg bg-[var(--teams-surface-hover)] hover:bg-[var(--teams-brand)] text-[11px] font-medium text-[var(--teams-brand)] hover:text-white border border-[var(--teams-border)] transition-colors disabled:opacity-50 shrink-0"
                        >
                          Gọi lại
                        </button>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={msg.id} className="flex justify-center my-2">
                    <span className="px-3 py-1 rounded-full bg-[#262626] border border-[#363636] text-[11px] text-gray-400">
                      {msg.content}
                    </span>
                  </div>
                )
              }

              if (msg.content && msg.content.startsWith('GROUP_CALL_INVITE:')) {
                const inviteCallType: 'AUDIO' | 'VIDEO' = msg.content.endsWith('AUDIO') ? 'AUDIO' : 'VIDEO'
                const isMeCall = msg.senderId === currentUser?.id
                const isCallEnded = msgIndex < lastEndedCallIndex
                return (
                  <div
                    id={`msg-${msg.id}`}
                    key={msg.id}
                    className={`flex flex-col ${isMeCall ? 'items-end' : 'items-start'} my-1.5`}
                  >
                    {!isMeCall && (
                      <span className="text-[11px] text-gray-400 ml-10 mb-1">
                        {msg.senderName}
                      </span>
                    )}
                    <div className="flex items-end gap-2.5">
                      {!isMeCall && (
                        <div className="h-7 w-7 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0">
                          {msg.senderAvatarUrl ? (
                            <img src={msg.senderAvatarUrl} alt={msg.senderName} className="h-full w-full object-cover" />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                              {(msg.senderName || 'U').charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => triggerGroupCall(inviteCallType, false)}
                        disabled={isCallEnded || callStatus !== 'IDLE'}
                        className={`flex items-center gap-3.5 px-4 py-3 rounded-2xl border shadow-md transition-all text-left group ${
                          isCallEnded
                            ? 'bg-[#232327] border-white/5 opacity-75 cursor-default'
                            : 'bg-[#2a2a30] hover:bg-[#35353d] border-white/10 disabled:opacity-60 disabled:cursor-default'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm shrink-0 transition-transform ${
                            isCallEnded
                              ? 'bg-[#3f3f46] text-gray-300'
                              : 'bg-emerald-500 text-white group-hover:scale-105'
                          }`}
                        >
                          {inviteCallType === 'VIDEO' ? <Video size={20} /> : <Phone size={20} />}
                        </div>
                        <div className="pr-2">
                          <p className={`text-sm font-semibold ${isCallEnded ? 'text-gray-300' : 'text-white'}`}>
                            {inviteCallType === 'VIDEO' ? 'Cuộc gọi video nhóm' : 'Cuộc gọi thoại nhóm'}
                          </p>
                          <p className={`text-xs mt-0.5 ${isCallEnded ? 'text-gray-400' : 'text-gray-300'}`}>
                            {isCallEnded
                              ? 'Cuộc gọi đã kết thúc'
                              : callStatus !== 'IDLE'
                                ? 'Đang trong cuộc gọi'
                                : 'Nhấn để tham gia'}
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>
                )
              }

            const isMe = msg.senderId === currentUser?.id
            const isRecalled = Boolean(msg.recalled)
            const isEditingThis = editingMessageId === msg.id && !isRecalled
        const isImage = !isRecalled && msg.messageType === 'IMAGE' && msg.fileUrl
        const isFile = !isRecalled && msg.messageType === 'FILE' && msg.fileUrl
        const isVoice = !isRecalled && msg.messageType === 'VOICE' && msg.fileUrl
            const isHighlighted = highlightedMessageId === msg.id
            const reactions = isRecalled ? [] : msg.reactions || []
            const msgReaders = readersByMessageId.get(msg.id) || []
            const showUnreadIndicator =
              isMe &&
              latestMyMsg?.id === msg.id &&
              !hasAnyoneReadLatestMyMsg &&
              msgReaders.length === 0 &&
              otherMembers.length > 0

            const canEditThis =
              isMe &&
              !isRecalled &&
              Boolean(onEditMessage) &&
              (msg.messageType === 'TEXT' || Boolean(msg.content))

            const quickActionToolbar = isRecalled ? null : (
              <div
                className={`${
                  activeReactionPickerMessageId === msg.id || confirmRecallMessageId === msg.id
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                } relative flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[#26262c] border border-[#3c3c46] shadow-lg transition-opacity shrink-0 mb-1`}
              >
                {confirmRecallMessageId === msg.id ? (
                  <div className="flex items-center gap-1.5 px-1.5 py-0.5 text-[11px]">
                    <span className="text-gray-200 font-medium">Thu hồi?</span>
                    <button
                      type="button"
                      disabled={isRecallingId === msg.id}
                      onClick={() => handleConfirmRecall(msg.id)}
                      className="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors disabled:opacity-50"
                    >
                      {isRecallingId === msg.id ? 'Đang xử lý...' : 'Thu hồi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRecallMessageId(null)}
                      className="px-1.5 py-0.5 rounded-full text-gray-300 hover:text-white hover:bg-[#3a3a44]"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <>
                    {onToggleReaction && (
                      <>
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, emoji)}
                            className="h-6 w-6 rounded-full hover:bg-[#3a3a44] hover:scale-115 flex items-center justify-center text-sm transition-transform"
                            title={`Thả cảm xúc ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                        <button
                          type="button"
                          data-emoji-toggle="true"
                          onClick={() =>
                            setActiveReactionPickerMessageId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors ${
                            activeReactionPickerMessageId === msg.id
                              ? 'bg-[#5B5FC7]/30 text-[#a5a9ff]'
                              : 'text-gray-300 hover:text-white hover:bg-[#3a3a44]'
                          }`}
                          title="Chọn thêm biểu cảm khác"
                        >
                          <SmilePlus size={13} />
                        </button>
                        {activeReactionPickerMessageId === msg.id && (
                          <EmojiPickerPopover
                            align={isMe ? 'right' : 'left'}
                            onSelectEmoji={(emoji) => {
                              onToggleReaction(msg.id, emoji)
                              setActiveReactionPickerMessageId(null)
                            }}
                            onClose={() => setActiveReactionPickerMessageId(null)}
                          />
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(msg)
                        inputRef.current?.focus()
                      }}
                      className="h-6 w-6 rounded-full text-gray-300 hover:text-white hover:bg-[#3a3a44] flex items-center justify-center transition-colors"
                      title="Trả lời tin nhắn này"
                    >
                      <Reply size={13} />
                    </button>
                    {onForwardMessage && !isRecalled && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReactionPickerMessageId(null)
                          setForwardingMessage(msg)
                        }}
                        className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors ${
                          forwardingMessage?.id === msg.id
                            ? 'bg-[#5B5FC7]/30 text-[#a5a9ff]'
                            : 'text-gray-300 hover:text-white hover:bg-[#3a3a44]'
                        }`}
                        title="Chuyển tiếp tin nhắn"
                      >
                        <CornerUpRight size={13} />
                      </button>
                    )}
                    {onTogglePinMessage && (
                      <button
                        type="button"
                        onClick={() => onTogglePinMessage(msg)}
                        className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors ${
                          msg.pinned
                            ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/35'
                            : 'text-gray-300 hover:text-white hover:bg-[#3a3a44]'
                        }`}
                        title={msg.pinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
                      >
                        {msg.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                      </button>
                    )}
                    {canEditThis && (
                      <button
                        type="button"
                        onClick={() => handleStartEdit(msg)}
                        className="h-6 w-6 rounded-full text-gray-300 hover:text-white hover:bg-[#3a3a44] flex items-center justify-center transition-colors"
                        title="Chỉnh sửa tin nhắn"
                      >
                        <Pencil size={12} />
                      </button>
                    )}
                    {isMe && onRecallMessage && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReactionPickerMessageId(null)
                          setConfirmRecallMessageId(msg.id)
                        }}
                        className="h-6 w-6 rounded-full text-gray-300 hover:text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors"
                        title="Thu hồi tin nhắn với mọi người"
                      >
                        <RotateCcw size={12} />
                      </button>
                    )}
                  </>
                )}
              </div>
            )

            return (
              <React.Fragment key={msg.id}>
                <div
                  id={`msg-${msg.id}`}
                  className={`group flex items-end gap-2 transition-all rounded-xl p-1 ${
                    isMe ? 'justify-end' : 'justify-start'
                  } ${isHighlighted ? 'ring-2 ring-amber-400 bg-amber-500/10' : ''}`}
                >
                {!isMe && (
                  <div className="h-7 w-7 rounded-full overflow-hidden bg-[#5B5FC7] shrink-0 mb-1">
                    {msg.senderAvatarUrl ? (
                      <img src={msg.senderAvatarUrl} alt={msg.senderName} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                        {(msg.senderName || 'U').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                )}

                {isMe && quickActionToolbar}

                <div className={`max-w-[70%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`w-full rounded-2xl px-4 py-2.5 text-sm shadow-md transition-all ${
                      isRecalled
                        ? isMe
                          ? 'bg-[#232329]/80 text-gray-400 rounded-br-sm border border-dashed border-[#4a4a57]'
                          : 'bg-[#1e1e22]/80 text-gray-400 rounded-bl-sm border border-dashed border-[#40404a]'
                        : msg.important
                          ? isMe
                            ? 'bg-[#5B5FC7] text-white rounded-br-sm border-2 border-rose-400 shadow-rose-500/15'
                            : 'bg-[#2a2225] text-gray-100 rounded-bl-sm border-2 border-rose-500/70'
                          : isMe
                            ? 'bg-[#5B5FC7] text-white rounded-br-sm'
                            : 'bg-[#262626] text-gray-100 rounded-bl-sm border border-[#383838]'
                    }`}
                  >
                    {!isRecalled && msg.forwarded && (
                      <p
                        className={`text-[10px] font-semibold italic mb-1 flex items-center gap-1 ${
                          isMe ? 'text-indigo-200' : 'text-[#9ba0ff]'
                        }`}
                      >
                        <CornerUpRight size={10} />
                        Tin nhắn chuyển tiếp
                      </p>
                    )}
                    {!isRecalled && (msg.important || msg.pinned) && (
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        {msg.important && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-[10px] font-bold text-rose-200 uppercase tracking-wide">
                            <AlertCircle size={10} />
                            Quan trọng
                          </span>
                        )}
                        {msg.pinned && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200">
                            <Pin size={10} />
                            Đã ghim
                          </span>
                        )}
                      </div>
                    )}

                    {!isMe && (
                      <p className="text-[11px] font-bold text-[#9ba0ff] mb-1">
                        {msg.senderName}
                      </p>
                    )}

                    {/* Khối trích dẫn tin nhắn gốc (Reply/Quote) */}
                    {!isRecalled && msg.replyTo && (
                      <button
                        type="button"
                        onClick={() => scrollToMessage(msg.replyTo!.id)}
                        className={`w-full text-left mb-2 pl-2.5 pr-2 py-1.5 rounded-lg border-l-2 transition-colors ${
                          isMe
                            ? 'bg-black/20 hover:bg-black/30 border-indigo-200'
                            : 'bg-[#1b1b20] hover:bg-[#222228] border-[#7f85f5]'
                        }`}
                        title="Nhấn để cuộn tới tin nhắn gốc"
                      >
                        <p className={`text-[10px] font-bold ${isMe ? 'text-indigo-200' : 'text-[#9ba0ff]'}`}>
                          <Reply size={10} className="inline mr-1" />
                          {msg.replyTo.senderName}
                        </p>
                        <p
                          className={`text-xs truncate ${
                            msg.replyTo.recalled
                              ? 'italic opacity-75'
                              : isMe
                                ? 'text-indigo-100/90'
                                : 'text-gray-300'
                          }`}
                        >
                          {msg.replyTo.recalled
                            ? 'Tin nhắn đã được thu hồi'
                            : msg.replyTo.messageType === 'IMAGE'
                              ? `📷 ${msg.replyTo.fileName || msg.replyTo.content}`
                              : msg.replyTo.messageType === 'FILE'
                                ? `📎 ${msg.replyTo.fileName || msg.replyTo.content}`
                                : msg.replyTo.content}
                        </p>
                      </button>
                    )}

                    {/* Render tin nhắn thoại (Voice Message) */}
                    {isVoice && (
                      <VoiceMessagePlayer
                        src={resolveFileUrl(msg.fileUrl as string)}
                        durationMs={msg.durationMs}
                        isMe={isMe}
                      />
                    )}

                    {/* Render Hình ảnh đính kèm */}
                    {isImage && (
                      <div className="mb-2 overflow-hidden rounded-xl border border-white/10 bg-black/20">
                        {failedImageIds[msg.id] ? (
                          <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-gray-300">
                            <ImageIcon size={16} className="shrink-0 opacity-75" />
                            <span className="truncate">{msg.fileName || msg.content || 'Không thể tải hình ảnh'}</span>
                          </div>
                        ) : (
                          <img
                            src={resolveFileUrl(msg.fileUrl)}
                            alt={msg.fileName || msg.content}
                            loading="lazy"
                            onError={() =>
                              setFailedImageIds((prev) => ({ ...prev, [msg.id]: true }))
                            }
                            onClick={() =>
                              onPreviewFile?.({
                                fileUrl: resolveFileUrl(msg.fileUrl),
                                fileName: msg.fileName || msg.content,
                                messageType: 'IMAGE',
                                fileSize: msg.fileSize,
                              })
                            }
                            className="max-h-72 w-auto object-contain cursor-pointer hover:opacity-95 transition-opacity"
                          />
                        )}
                      </div>
                    )}

                    {/* Render Tệp tài liệu đính kèm */}
                    {isFile && (
                      <div
                        className={`mb-1.5 flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                          isMe
                            ? 'bg-black/20 border-white/15'
                            : 'bg-[#1b1b1b] border-[#383838]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 rounded-lg bg-[#5B5FC7]/30 flex items-center justify-center text-white shrink-0">
                            <FileText size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate max-w-[200px]">
                              {msg.fileName || msg.content || 'Tệp đính kèm'}
                            </p>
                            {msg.fileSize && (
                              <p className="text-[10px] text-gray-300 opacity-80">
                                {formatFileSize(msg.fileSize)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isPdfFile(msg.fileName, msg.fileUrl) && onPreviewFile && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewFile({
                                  fileUrl: resolveFileUrl(msg.fileUrl),
                                  fileName: msg.fileName || msg.content,
                                  messageType: 'FILE',
                                  fileSize: msg.fileSize,
                                })
                              }
                              className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                              title="Xem trước PDF trực tiếp"
                            >
                              <Eye size={15} />
                            </button>
                          )}
                          <a
                            href={buildFileDownloadUrl(msg.fileUrl, msg.fileName)}
                            download={msg.fileName || true}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
                            title="Tải tệp xuống"
                          >
                            <Download size={15} />
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Nội dung chữ / Đang chỉnh sửa / Đã thu hồi */}
                    {isRecalled ? (
                      <p className="flex items-center gap-1.5 italic text-xs sm:text-sm text-gray-400 select-none">
                        <RotateCcw size={13} className="shrink-0 opacity-75" />
                        <span>Tin nhắn đã được thu hồi</span>
                      </p>
                    ) : isEditingThis ? (
                      <div className="space-y-2 min-w-[220px] sm:min-w-[280px]">
                        <input
                          type="text"
                          value={editingText}
                          autoFocus
                          disabled={isSubmittingEdit}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                              e.preventDefault()
                              handleSaveEdit(msg)
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              handleCancelEdit()
                            }
                          }}
                          className="w-full rounded-lg bg-black/30 border border-white/30 px-2.5 py-1.5 text-sm text-white placeholder-indigo-200/60 focus:border-white focus:outline-none"
                        />
                        <div className="flex items-center justify-end gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            disabled={isSubmittingEdit}
                            className="px-2.5 py-1 rounded-md bg-black/25 hover:bg-black/40 text-indigo-100 transition-colors"
                          >
                            Hủy (Esc)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(msg)}
                            disabled={isSubmittingEdit || !editingText.trim()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-[#43479b] font-bold hover:bg-indigo-50 disabled:opacity-50 transition-colors"
                          >
                            {isSubmittingEdit ? <Loader2 size={12} className="animate-spin" /> : <Check size={13} />}
                            <span>Lưu</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      msg.content &&
                      (!isFile || (msg.fileName && msg.content !== msg.fileName)) &&
                      (!isImage || (msg.fileName && msg.content !== msg.fileName)) && (
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {(() => {
                            if (!msg.content.includes('@')) return msg.content
                            const membersForTag =
                              conversationMembers && conversationMembers.length > 0
                                ? conversationMembers
                                : conversation.members || []
                            const tagTokens = [
                              '@AI-Assistant',
                              '@everyone',
                              '@all',
                              ...membersForTag.map((m) => `@${m.displayName}`),
                            ]
                              .filter((t) => t.length > 1)
                              .sort((a, b) => b.length - a.length)
                              .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                            if (tagTokens.length === 0) return msg.content
                            const regex = new RegExp(`(${tagTokens.join('|')})`, 'gi')
                            const parts = msg.content.split(regex)
                            return parts.map((part, idx) => {
                              if (!part.startsWith('@')) return part
                              const lowerPart = part.toLowerCase()
                              const isMeTagged =
                                lowerPart === '@everyone' ||
                                lowerPart === '@all' ||
                                (currentUser?.displayName &&
                                  lowerPart === `@${currentUser.displayName.toLowerCase()}`)
                              return (
                                <span
                                  key={idx}
                                  className={`px-1 py-0.5 rounded font-semibold ${
                                    isMeTagged
                                      ? 'bg-amber-400/25 text-amber-200'
                                      : isMe
                                        ? 'bg-white/20 text-white'
                                        : 'bg-[#5B5FC7]/30 text-[#c4c8ff]'
                                  }`}
                                >
                                  {part}
                                </span>
                              )
                            })
                          })()}
                        </p>
                      )
                    )}

                    <p
                      className={`text-[10px] mt-1 text-right select-none ${
                        isRecalled
                          ? 'text-gray-500'
                          : isMe
                            ? 'text-indigo-200'
                            : 'text-gray-400'
                      }`}
                    >
                      {!isRecalled && msg.edited && (
                        <span
                          className="mr-1.5 italic opacity-85"
                          title={
                            msg.editedAt
                              ? `Đã chỉnh sửa lúc ${formatMessageTime(msg.editedAt)}`
                              : 'Tin nhắn đã được chỉnh sửa'
                          }
                        >
                          (đã chỉnh sửa)
                        </span>
                      )}
                      {formatMessageTime(msg.createdAt)}
                    </p>
                  </div>

                  {/* Nhãn Emoji Reactions dưới bong bóng chat */}
                  {reactions.length > 0 && (
                    <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                      {reactions.map((r) => {
                        const reactedByMe = currentUser?.id ? r.userIds.includes(currentUser.id) : false
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => onToggleReaction?.(msg.id, r.emoji)}
                            title={r.userNames.join(', ')}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors ${
                              reactedByMe
                                ? 'bg-[#5B5FC7]/30 border-[#7f85f5] text-white font-semibold'
                                : 'bg-[#26262b] border-[#3c3c46] text-gray-200 hover:bg-[#32323a]'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-[11px]">{r.count}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                </div>

                {!isMe && quickActionToolbar}
              </div>

              {/* Trạng thái Đã xem / Chưa xem (luôn căn lề phải) */}
              {msgReaders.length > 0 && (
                <div
                  className="mt-0.5 mb-1 flex items-center justify-end gap-1.5 pr-1 text-[11px] text-gray-400 select-none"
                  title={`Đã xem bởi: ${msgReaders.map((r) => r.displayName).join(', ')}`}
                >
                  {isMe && (
                    <span className="inline-flex items-center gap-0.5 text-[#9ba0ff] font-medium">
                      <CheckCheck size={13} />
                      <span>
                        {conversation.type === 'GROUP' && msgReaders.length > 1
                          ? `Đã xem (${msgReaders.length})`
                          : 'Đã xem'}
                      </span>
                    </span>
                  )}
                  <div className="flex items-center -space-x-1">
                    {msgReaders.slice(0, 5).map((reader) => {
                      const avatarSrc = resolveFileUrl(reader.avatarUrl)
                      return (
                        <div
                          key={reader.userId}
                          title={`Đã xem bởi ${reader.displayName}`}
                          className="h-4 w-4 rounded-full overflow-hidden bg-[#5B5FC7] ring-1 ring-[#1b1a19] flex items-center justify-center text-[9px] font-bold text-white shrink-0"
                        >
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={reader.displayName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            (reader.displayName || 'U').charAt(0).toUpperCase()
                          )}
                        </div>
                      )
                    })}
                    {msgReaders.length > 5 && (
                      <span className="pl-1.5 text-[10px] font-semibold text-gray-400">
                        +{msgReaders.length - 5}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {showUnreadIndicator && (
                <div
                  className="mt-0.5 mb-1 flex items-center justify-end gap-1 pr-1 text-[11px] text-gray-400 select-none"
                  title="Tin nhắn đã gửi thành công, người nhận chưa mở xem"
                >
                  <Check size={12} className="text-gray-400" />
                  <span>Chưa xem</span>
                </div>
              )}
              </React.Fragment>
            )
          })
          })()
        )}
        {aiMessages.map((message) => (
          <article
            key={message.id}
            className={`flex items-start gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
            aria-live={message.streaming ? 'polite' : undefined}
          >
            <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
              message.role === 'assistant' ? 'bg-[#eeefff] text-[#5b5fc7]' : 'bg-[#e8def8] text-[#4e3b72]'
            }`}>
              {message.role === 'assistant' ? <Bot size={17} /> : <span className="text-xs font-semibold">Bạn</span>}
            </div>
            <div className={`max-w-[min(85%,640px)] rounded-2xl px-4 py-3 text-sm leading-6 ${
              message.role === 'assistant'
                ? 'rounded-tl-sm border border-[#383838] bg-[#262626] text-gray-100'
                : 'rounded-tr-sm bg-[#5B5FC7] text-white'
            }`}>
              {message.role === 'assistant' && (
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#b8baff]">
                  <Sparkles size={12} /> AI-Assistant
                </p>
              )}
              {message.role === 'assistant'
                ? message.text
                  ? <AiMessageContent content={message.text} />
                  : message.streaming
                    ? <span className="animate-pulse">AI đang soạn câu trả lời...</span>
                    : null
                : <p className="whitespace-pre-wrap">{message.text}</p>}
              {message.streaming && message.text && <span className="ml-1 inline-block h-3 w-1 animate-pulse bg-[#b8baff] align-middle" />}
            </div>
          </article>
        ))}
        {aiError && (
          <p role="alert" className="ml-11 text-xs text-red-300">{aiError}</p>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Dòng chữ động Typing Indicator: "[Tên người dùng] đang nhập tin nhắn..." */}
      {activeTypers.length > 0 && (
        <div className="px-6 py-1.5 bg-[#1b1b1b] border-t border-[#2a2a2a] flex items-center gap-2 text-xs text-indigo-300">
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7f85f5] animate-bounce [animation-delay:-0.3s]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#7f85f5] animate-bounce [animation-delay:-0.15s]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#7f85f5] animate-bounce" />
          </div>
          <span className="italic">
            {activeTypers.map((t) => t.displayName).join(', ')} đang nhập tin nhắn...
          </span>
        </div>
      )}

      {/* Thanh hiển thị tin nhắn đang trả lời trích dẫn (Reply Preview Banner) */}
      {!isRecordingVoice && replyingTo && (
        <div className="px-4 py-2 bg-[#24242c] border-t border-[#383844] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 border-l-2 border-[#7f85f5] pl-3">
            <Reply size={15} className="text-[#9ba0ff] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#9ba0ff]">
                Đang trả lời {replyingTo.senderName}
              </p>
              <p className="text-xs text-gray-300 truncate">
                {replyingTo.messageType === 'IMAGE'
                  ? `📷 ${replyingTo.fileName || replyingTo.content}`
                  : replyingTo.messageType === 'FILE'
                    ? `📎 ${replyingTo.fileName || replyingTo.content}`
                    : replyingTo.content}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="h-7 w-7 rounded-full bg-[#34343e] hover:bg-[#444452] flex items-center justify-center text-gray-300 hover:text-white transition-colors shrink-0"
            title="Hủy trả lời"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Cảnh báo lỗi chọn tệp (quá 25MB hoặc tệp rỗng) */}
      {fileError && (
        <div className="px-4 py-2 bg-red-950/60 border-t border-red-500/40 flex items-center justify-between gap-3 text-xs text-red-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle size={15} className="text-red-400 shrink-0" />
            <span className="truncate">{fileError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFileError(null)}
            className="p-1 text-red-300 hover:text-white shrink-0"
            title="Đóng cảnh báo"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Thanh xem trước File/Ảnh đã chọn trước khi gửi */}
      {!isRecordingVoice && selectedFile && (
        <div className="px-4 py-2.5 bg-[#252525] border-t border-[#383838] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {filePreviewUrl ? (
              <img
                src={filePreviewUrl}
                alt="Preview"
                className="h-12 w-12 rounded-lg object-cover border border-[#484848] shrink-0"
              />
            ) : (
              <div className="h-11 w-11 rounded-lg bg-[#5B5FC7]/25 border border-[#5B5FC7]/50 flex items-center justify-center text-[#9ba0ff] shrink-0">
                <FileText size={20} />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{selectedFile.name}</p>
              <p className="text-[11px] text-gray-400">
                {formatFileSize(selectedFile.size)} • Sẵn sàng gửi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearSelectedFile}
            className="h-7 w-7 rounded-full bg-[#383838] hover:bg-[#4a4a4a] flex items-center justify-center text-gray-300 hover:text-white transition-colors shrink-0"
            title="Hủy đính kèm"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Thanh soạn thảo tin nhắn */}
      <div className="px-3 py-2.5 sm:px-4 bg-[#201f1f] border-t border-[#383838]">
        {/* Input file ẩn */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileChange}
          className="hidden"
        />

        <SmartReplyBar
          suggestions={smartReplies}
          isLoading={isLoadingSmartReplies}
          error={smartReplyError}
          onRequest={handleRequestSmartReplies}
          onSelect={handleSelectSmartReply}
          onDismiss={() => {
            setSmartReplies([])
            setSmartReplyError(null)
          }}
        />

        <form onSubmit={handleSend} className="relative flex items-center gap-2">
          {isRecordingVoice && onSendVoice ? (
            <VoiceRecorderBar
              isSending={isSending}
              onCancel={() => {
                setIsRecordingVoice(false)
                focusMessageInput()
              }}
              onSend={async (file, durationMs) => {
                await onSendVoice(file, durationMs)
                setIsRecordingVoice(false)
                focusMessageInput()
              }}
            />
          ) : (
          <>
          {mentionQuery && filteredMentionOptions.length > 0 && (
            <div className="absolute bottom-full left-0 mb-2 w-80 max-w-full rounded-xl bg-[#25242c] border border-[#3d3c49] shadow-2xl overflow-hidden z-40">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-gray-400 border-b border-[#34333e]">
                Nhắc tên thành viên (@)
              </div>
              <div className="max-h-52 overflow-y-auto py-1">
                {filteredMentionOptions.map((opt, idx) => {
                  const avatarSrc = resolveFileUrl(opt.avatarUrl ?? undefined)
                  const isActive = idx === mentionSelectedIndex
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        handleSelectMention(opt)
                      }}
                      className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${
                        isActive ? 'bg-[#5B5FC7]/35 text-white' : 'text-gray-200 hover:bg-[#31303b]'
                      }`}
                    >
                      <div className="h-7 w-7 rounded-full overflow-hidden bg-[#5B5FC7] flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {opt.id === '__ai__' ? (
                          <Bot size={15} />
                        ) : avatarSrc ? (
                          <img src={avatarSrc} alt={opt.label} className="h-full w-full object-cover" />
                        ) : (
                          opt.label.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">@{opt.label}</p>
                        {opt.subtitle && (
                          <p className="text-[11px] text-gray-400 truncate">{opt.subtitle}</p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {/* Nút thao tác bên trái kiểu Messenger */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="relative" ref={composerActionsMenuRef}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowComposerEmojiPicker(false)
                  setShowComposerActionsMenu((prev) => !prev)
                }}
                className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${
                  showComposerActionsMenu || isImportant
                    ? 'bg-[#5B5FC7] text-white'
                    : 'text-[#8b8fe8] hover:bg-[#2c2c34] hover:text-white'
                }`}
                title="Thêm tùy chọn"
                aria-label="Thêm tùy chọn"
                aria-expanded={showComposerActionsMenu}
              >
                <Plus size={20} className={`transition-transform duration-150 ${showComposerActionsMenu ? 'rotate-45' : ''}`} />
              </button>

              {showComposerActionsMenu && (
                <div className="absolute bottom-full left-0 mb-2 w-56 rounded-2xl border border-[#383838] bg-[#25242c] p-1.5 shadow-2xl z-50">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setShowComposerActionsMenu(false)
                      fileInputRef.current?.click()
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-200 hover:bg-[#343449] transition-colors"
                  >
                    <Paperclip size={15} className="text-[#8b8fe8]" />
                    <span>Đính kèm tệp tài liệu</span>
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setShowComposerActionsMenu(false)
                      imageInputRef.current?.click()
                    }}
                    className={`${inputText.trim() ? 'flex' : 'hidden'} sm:hidden w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-200 hover:bg-[#343449] transition-colors`}
                  >
                    <ImageIcon size={15} className="text-[#8b8fe8]" />
                    <span>Gửi hình ảnh</span>
                  </button>

                  {onSendVoice && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setShowComposerActionsMenu(false)
                        setShowComposerEmojiPicker(false)
                        setIsRecordingVoice(true)
                      }}
                      disabled={isSending || isAiSending}
                      className={`${inputText.trim() ? 'flex' : 'hidden'} sm:hidden w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-200 hover:bg-[#343449] transition-colors disabled:opacity-50`}
                    >
                      <Mic size={15} className="text-[#8b8fe8]" />
                      <span>Ghi âm tin nhắn thoại</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setShowComposerActionsMenu(false)
                      setInputText((current) =>
                        current.startsWith('@AI-Assistant ') ? current : `@AI-Assistant ${current}`
                      )
                      focusMessageInput()
                    }}
                    disabled={isAiSending || isSending || !!selectedFile}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#c5c6ff] hover:bg-[#343449] transition-colors disabled:opacity-50"
                  >
                    <Sparkles size={15} />
                    <span>Hỏi AI (@AI-Assistant)</span>
                  </button>

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setIsImportant((prev) => !prev)
                      setShowComposerActionsMenu(false)
                      focusMessageInput()
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isImportant
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'text-gray-200 hover:bg-[#343449]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <AlertCircle size={15} className={isImportant ? 'text-rose-400' : 'text-[#8b8fe8]'} />
                      <span>Tin nhắn quan trọng</span>
                    </span>
                    {isImportant && <span className="text-[10px] font-bold">BẬT</span>}
                  </button>

                  {onCreatePoll && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setShowComposerActionsMenu(false)
                        setShowComposerEmojiPicker(false)
                        setShowPollModal(true)
                      }}
                      disabled={isSending || isAiSending}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-200 hover:bg-[#343449] transition-colors disabled:opacity-50"
                    >
                      <BarChart3 size={15} className="text-[#8b8fe8]" />
                      <span>Tạo khảo sát</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => imageInputRef.current?.click()}
              className={`${inputText.trim() ? 'hidden sm:flex' : 'flex'} h-9 w-9 rounded-full items-center justify-center text-[#8b8fe8] hover:bg-[#2c2c34] hover:text-white transition-colors`}
              title="Gửi hình ảnh"
              aria-label="Gửi hình ảnh"
            >
              <ImageIcon size={20} />
            </button>

            {onSendVoice && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowComposerEmojiPicker(false)
                  setShowComposerActionsMenu(false)
                  setIsRecordingVoice(true)
                }}
                disabled={isSending || isAiSending}
                className={`${inputText.trim() ? 'hidden sm:flex' : 'flex'} h-9 w-9 rounded-full items-center justify-center text-[#8b8fe8] hover:bg-[#2c2c34] hover:text-white transition-colors disabled:opacity-50`}
                title="Ghi âm tin nhắn thoại"
                aria-label="Ghi âm tin nhắn thoại"
              >
                <Mic size={20} />
              </button>
            )}
          </div>

          {/* Ô nhập tin nhắn dạng viên thuốc gọn gàng */}
          <div
            className={`relative flex-1 min-w-0 min-h-[40px] flex items-center bg-[#181818] border rounded-full pl-3.5 pr-1.5 py-1 transition-colors ${
              isImportant
                ? 'border-rose-500 ring-1 ring-rose-500/40'
                : 'border-[#383838] focus-within:border-[#5B5FC7]'
            }`}
          >
            {isImportant && (
              <span className="mr-2 px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300 shrink-0">
                !
              </span>
            )}
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              autoFocus
              placeholder={selectedFile ? 'Thêm chú thích...' : 'Tin nhắn'}
              className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-white placeholder-gray-500 focus:outline-none"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRequestSmartReplies}
              disabled={isLoadingSmartReplies}
              className={`ml-1 h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 ${
                smartReplies.length > 0
                  ? 'bg-[#5B5FC7]/25 text-[#a5a9ff]'
                  : 'text-[#8b8fe8] hover:bg-[#2c2c34] hover:text-white'
              }`}
              title="Gợi ý trả lời bằng AI"
              aria-label="Gợi ý trả lời bằng AI"
            >
              {isLoadingSmartReplies ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
            </button>
            <button
              type="button"
              data-emoji-toggle="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setActiveReactionPickerMessageId(null)
                setShowComposerActionsMenu(false)
                setShowComposerEmojiPicker((prev) => !prev)
                focusMessageInput()
              }}
              className={`ml-1 h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                showComposerEmojiPicker
                  ? 'bg-[#5B5FC7]/25 text-[#a5a9ff]'
                  : 'text-[#8b8fe8] hover:bg-[#2c2c34] hover:text-white'
              }`}
              title="Chèn biểu tượng cảm xúc"
              aria-label="Chèn biểu tượng cảm xúc"
            >
              <Smile size={20} />
            </button>

            {showComposerEmojiPicker && (
              <EmojiPickerPopover
                align="right"
                onSelectEmoji={handleInsertComposerEmoji}
                onClose={() => {
                  setShowComposerEmojiPicker(false)
                  focusMessageInput()
                }}
              />
            )}
          </div>

          <button
            type="submit"
            onMouseDown={(e) => e.preventDefault()}
            disabled={(!inputText.trim() && !selectedFile) || isSending || isAiSending}
            className="h-10 w-10 rounded-full bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-white transition-all shadow-md active:scale-95 shrink-0"
            title="Gửi tin nhắn (Enter)"
            aria-label="Gửi tin nhắn"
          >
            {isSending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
          </>
          )}
        </form>
      </div>

      {showSummaryModal && conversation && (
        <ChatSummaryModal
          conversationId={conversation.id}
          conversationName={conversation.name}
          onClose={() => setShowSummaryModal(false)}
        />
      )}

      {forwardingMessage && onForwardMessage && (
        <ForwardMessageModal
          message={forwardingMessage}
          conversations={conversations}
          onClose={() => setForwardingMessage(null)}
          onForward={(conversationIds) => onForwardMessage(forwardingMessage, conversationIds)}
        />
      )}

      {showPollModal && onCreatePoll && (
        <CreatePollModal onClose={() => setShowPollModal(false)} onCreate={onCreatePoll} />
      )}
    </div>
  )
}
