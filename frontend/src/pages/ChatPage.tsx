import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { ChatSidebar } from '../components/chat/ChatSidebar'
import { ChatWindow } from '../components/chat/ChatWindow'
import { ConversationAssetsDrawer } from '../components/chat/ConversationAssetsDrawer'
import { CreateGroupModal } from '../components/chat/CreateGroupModal'
import { FilePreviewModal, type PreviewableFile } from '../components/chat/FilePreviewModal'
import { FriendsAndQrModal, type FriendsModalTab } from '../components/chat/FriendsAndQrModal'
import { GroupMembersPanel } from '../components/chat/GroupMembersPanel'
import { chatService } from '../services/chatService'
import { friendService } from '../services/friendService'
import { useAuth } from '../context/AuthContext'
import { useChatWebSocket } from '../hooks/useChatWebSocket'
import type {
  Conversation,
  ConversationMediaItem,
  ConversationMember,
  Message,
  MessageUpdateEvent,
  PinMessageEvent,
  PollUpdateEvent,
  PresenceEvent,
  ReactionEvent,
  ReadReceiptEvent,
  TypingEvent,
  UserPresenceStatus,
} from '../types/chat'
import type { User } from '../types/auth'
import type { FriendRealtimeEvent, FriendRequestItem } from '../types/friend'

const MESSAGE_PAGE_SIZE = 30

export const ChatPage: React.FC = () => {
  const { user: currentUser, token, myStatus, updateMyStatus, syncMyStatusLocal } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [messagePage, setMessagePage] = useState(0)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [isLoadingMoreMessages, setIsLoadingMoreMessages] = useState(false)
  const [pinnedMessages, setPinnedMessages] = useState<Message[]>([])
  const [mediaItems, setMediaItems] = useState<ConversationMediaItem[]>([])
  const [isLoadingMedia, setIsLoadingMedia] = useState(false)
  const [groupMembers, setGroupMembers] = useState<ConversationMember[]>([])
  const [typingUsers, setTypingUsers] = useState<TypingEvent[]>([])
  const [showMembersPanel, setShowMembersPanel] = useState(false)
  const [assetsDrawerTab, setAssetsDrawerTab] = useState<'PINNED' | 'MEDIA' | null>(null)
  const [previewFile, setPreviewFile] = useState<PreviewableFile | null>(null)
  const [jumpToMessageId, setJumpToMessageId] = useState<string | null>(null)
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false)
  const [friendsModalTab, setFriendsModalTab] = useState<FriendsModalTab | null>(null)
  const [prefilledInviteCode, setPrefilledInviteCode] = useState<string | null>(null)
  const [incomingFriendRequests, setIncomingFriendRequests] = useState<FriendRequestItem[]>([])
  const [outgoingFriendRequests, setOutgoingFriendRequests] = useState<FriendRequestItem[]>([])
  const [searchResults, setSearchResults] = useState<User[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [mobileView, setMobileView] = useState<'LIST' | 'CHAT'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'LIST' : 'CHAT'
  )
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({})
  const [toast, setToast] = useState<{ type: 'error' | 'success'; message: string } | null>(null)

  const showToast = useCallback((message: string, type: 'error' | 'success' = 'error') => {
    setToast({ type, message })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  // 1. Tải danh sách các cuộc trò chuyện của người dùng
  const loadConversations = useCallback(async () => {
    setIsLoadingConversations(true)
    try {
      const data = await chatService.getConversations()
      setConversations(data)
      const persistedUnreads: Record<string, number> = {}
      for (const conv of data) {
        if (conv.unreadCount && conv.unreadCount > 0) {
          persistedUnreads[conv.id] = conv.unreadCount
        }
      }
      setUnreadCounts(persistedUnreads)
      if (data.length > 0 && !activeConversation && (typeof window === 'undefined' || window.innerWidth >= 768)) {
        setActiveConversation(data[0])
      }
    } catch (err) {
      console.error('Không thể tải danh sách cuộc trò chuyện:', err)
      showToast('Không thể tải danh sách hội thoại. Vui lòng kiểm tra kết nối máy chủ.')
    } finally {
      setIsLoadingConversations(false)
    }
  }, [activeConversation, showToast])

  const refreshFriendRequests = useCallback(async () => {
    try {
      const [incoming, outgoing] = await Promise.all([
        friendService.getIncomingRequests(),
        friendService.getOutgoingRequests(),
      ])
      setIncomingFriendRequests(incoming)
      setOutgoingFriendRequests(outgoing)
    } catch {
      // Ignore transient error
    }
  }, [])

  useEffect(() => {
    loadConversations()
    refreshFriendRequests()
  }, [])

  // Tự động mở hộp thoại Kết bạn khi người dùng truy cập từ đường dẫn mã QR (?invite=PM-XXXXXX)
  useEffect(() => {
    const inviteParam = searchParams.get('invite')
    if (inviteParam && inviteParam.trim()) {
      setPrefilledInviteCode(inviteParam.trim())
      setFriendsModalTab('QR_INVITE')
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('invite')
      setSearchParams(nextParams, { replace: true })
    }
  }, [searchParams, setSearchParams])

  // Tự động mở đúng đoạn chat & cuộn tới tin nhắn được @tag khi nhảy từ tab Hoạt động
  const pendingJumpRef = useRef<{ conversationId: string; messageId?: string } | null>(null)
  useEffect(() => {
    const targetConvId = searchParams.get('conversationId')
    const targetMsgId = searchParams.get('messageId') || undefined
    if (!targetConvId) return
    pendingJumpRef.current = { conversationId: targetConvId, messageId: targetMsgId }
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('conversationId')
    nextParams.delete('messageId')
    setSearchParams(nextParams, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    const pending = pendingJumpRef.current
    if (!pending || conversations.length === 0) return
    const targetConv = conversations.find((c) => c.id === pending.conversationId)
    if (!targetConv) return
    if (activeConversation?.id !== targetConv.id) {
      setActiveConversation(targetConv)
      setMobileView('CHAT')
    } else if (pending.messageId && !isLoadingMedia && messages.length > 0) {
      setJumpToMessageId(pending.messageId)
      setMobileView('CHAT')
      pendingJumpRef.current = null
    } else if (!pending.messageId) {
      setMobileView('CHAT')
      pendingJumpRef.current = null
    }
  }, [conversations, activeConversation?.id, isLoadingMedia, messages.length])

  const activeConversationIdRef = useRef<string | null>(null)
  activeConversationIdRef.current = activeConversation?.id || null
  const mobileViewRef = useRef<'LIST' | 'CHAT'>(mobileView)
  mobileViewRef.current = mobileView
  const conversationsRef = useRef<Conversation[]>([])
  conversationsRef.current = conversations
  const processedMessageIdsRef = useRef<Set<string>>(new Set())

  const applyMemberReadReceipt = useCallback((receipt: ReadReceiptEvent) => {
    if (!receipt || !receipt.conversationId || !receipt.userId) return

    const updateMemberList = (list?: ConversationMember[]) => {
      if (!list || list.length === 0) return list
      const found = list.some((m) => m.userId === receipt.userId)
      if (!found) return list
      return list.map((m) =>
        m.userId === receipt.userId
          ? {
              ...m,
              lastReadAt: receipt.lastReadAt,
              lastReadMessageId: receipt.lastReadMessageId,
            }
          : m
      )
    }

    setGroupMembers((prev) => updateMemberList(prev) || prev)

    setActiveConversation((prev) => {
      if (!prev || prev.id !== receipt.conversationId) return prev
      return {
        ...prev,
        members: updateMemberList(prev.members),
        unreadCount: receipt.userId === currentUser?.id ? 0 : prev.unreadCount,
      }
    })

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== receipt.conversationId) return c
        return {
          ...c,
          members: updateMemberList(c.members),
          unreadCount: receipt.userId === currentUser?.id ? 0 : c.unreadCount,
        }
      })
    )

    if (receipt.userId === currentUser?.id) {
      setUnreadCounts((prev) => {
        if (!prev[receipt.conversationId]) return prev
        const next = { ...prev }
        delete next[receipt.conversationId]
        return next
      })
    }
  }, [currentUser?.id])

  const markConversationReadQuietly = useCallback(
    async (convId: string) => {
      if (!convId) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }
      if (typeof window !== 'undefined' && window.innerWidth < 768 && mobileViewRef.current !== 'CHAT') {
        return
      }
      try {
        const receipt = await chatService.markConversationAsRead(convId)
        applyMemberReadReceipt(receipt)
      } catch {
        // Ignore transient network errors
      }
    },
    [applyMemberReadReceipt]
  )

  useEffect(() => {
    if (!activeConversation?.id) return
    setUnreadCounts((prev) => {
      if (!prev[activeConversation.id]) return prev
      const next = { ...prev }
      delete next[activeConversation.id]
      return next
    })
  }, [activeConversation?.id])

  // Tự động đánh dấu "Đã xem" ngay khi người dùng quay trở lại tab trình duyệt đang mở hội thoại
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeConversationIdRef.current) {
        markConversationReadQuietly(activeConversationIdRef.current)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [markConversationReadQuietly])

  // 2. Tải lịch sử tin nhắn (phân trang), tin nhắn đã ghim, tệp đã chia sẻ & thành viên
  useEffect(() => {
    setTypingUsers([])
    setMessages([])
    setMessagePage(0)
    setHasMoreMessages(false)
    setIsLoadingMoreMessages(false)
    setPinnedMessages([])
    setMediaItems([])
    setGroupMembers([])
    setJumpToMessageId(null)
    if (!activeConversation) {
      setShowMembersPanel(false)
      setAssetsDrawerTab(null)
      return
    }

    let isMounted = true
    async function fetchConversationData() {
      const convId = activeConversation!.id
      setIsLoadingMedia(true)
      try {
        const [paged, pinned, media, members] = await Promise.all([
          chatService.getMessagesPaged(convId, 0, MESSAGE_PAGE_SIZE),
          chatService.getPinnedMessages(convId).catch(() => []),
          chatService.getConversationMedia(convId, 'ALL').catch(() => []),
          chatService.getConversationMembers(convId).catch(() => activeConversation!.members || []),
        ])
        if (isMounted) {
          setMessages(paged.content)
          setMessagePage(paged.page)
          setHasMoreMessages(paged.hasMore)
          setPinnedMessages(pinned)
          setMediaItems(media)
          setGroupMembers(members)
        }

        if (activeConversation!.type !== 'GROUP') {
          setShowMembersPanel(false)
        }

        markConversationReadQuietly(convId)
      } catch (err) {
        console.error('Không thể tải dữ liệu cuộc trò chuyện:', err)
      } finally {
        if (isMounted) {
          setIsLoadingMedia(false)
        }
      }
    }

    fetchConversationData()
    return () => {
      isMounted = false
    }
  }, [activeConversation?.id, activeConversation?.type])

  // Tải thêm tin nhắn cũ hơn (Pagination)
  const handleLoadOlderMessages = async () => {
    if (!activeConversation || !hasMoreMessages || isLoadingMoreMessages) return
    const nextPage = messagePage + 1
    setIsLoadingMoreMessages(true)
    try {
      const paged = await chatService.getMessagesPaged(
        activeConversation.id,
        nextPage,
        MESSAGE_PAGE_SIZE
      )
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id))
        const olderUnique = paged.content.filter((m) => !existingIds.has(m.id))
        return [...olderUnique, ...prev]
      })
      setMessagePage(paged.page)
      setHasMoreMessages(paged.hasMore)
    } catch (err) {
      console.error('Không thể tải thêm tin nhắn cũ:', err)
    } finally {
      setIsLoadingMoreMessages(false)
    }
  }

  // 3. Xử lý nhận tin nhắn mới từ WebSocket STOMP thời gian thực (cả phòng đang mở & cuộc trò chuyện mới)
  const handleIncomingMessage = useCallback(
    (newMsg: Message) => {
      const isFirstTimeSeeingMsg = !processedMessageIdsRef.current.has(newMsg.id)
      if (isFirstTimeSeeingMsg) {
        processedMessageIdsRef.current.add(newMsg.id)
      }

      if (newMsg.conversationId === activeConversationIdRef.current) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev
          return [...prev, newMsg]
        })

        if ((newMsg.messageType === 'IMAGE' || newMsg.messageType === 'FILE') && newMsg.fileUrl) {
          setMediaItems((prev) => {
            if (prev.some((item) => item.messageId === newMsg.id)) return prev
            const mediaItem: ConversationMediaItem = {
              messageId: newMsg.id,
              conversationId: newMsg.conversationId,
              senderId: newMsg.senderId,
              senderName: newMsg.senderName,
              senderAvatarUrl: newMsg.senderAvatarUrl,
              messageType: newMsg.messageType as 'IMAGE' | 'FILE',
              fileUrl: newMsg.fileUrl!,
              fileName: newMsg.fileName || newMsg.content,
              fileSize: newMsg.fileSize,
              createdAt: newMsg.createdAt,
            }
            return [mediaItem, ...prev]
          })
        }

        setTypingUsers((prev) => prev.filter((t) => t.userId !== newMsg.senderId))
        if (newMsg.senderId !== currentUser?.id) {
          markConversationReadQuietly(newMsg.conversationId)
        }
      } else if (isFirstTimeSeeingMsg && newMsg.senderId !== currentUser?.id) {
        setUnreadCounts((prev) => ({
          ...prev,
          [newMsg.conversationId]: (prev[newMsg.conversationId] || 0) + 1,
        }))
      }

      const formatCallLogPreview = (raw: string) => {
        const [, type, status, secStr] = raw.split('|')
        const prefix = type === 'VIDEO' ? 'Cuộc gọi video' : 'Cuộc gọi thoại'
        const sec = Number.parseInt(secStr || '0', 10) || 0
        if (status === 'MISSED') return `${prefix} nhỡ`
        if (status === 'REJECTED') return `${prefix} bị từ chối`
        if (status === 'CANCELLED') return `${prefix} đã hủy`
        if (status === 'BUSY') return `${prefix} (đang bận)`
        if (sec > 0) {
          const m = Math.floor(sec / 60)
          const s = sec % 60
          return `${prefix} • ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        }
        return `${prefix} đã kết thúc`
      }

      const basePreview =
        newMsg.messageType === 'IMAGE'
          ? `📷 [Hình ảnh] ${newMsg.content}`
          : newMsg.messageType === 'FILE'
            ? `📎 [Tệp] ${newMsg.fileName || newMsg.content}`
            : newMsg.content?.startsWith('CALL_LOG|')
              ? formatCallLogPreview(newMsg.content)
              : newMsg.content
      const previewText = newMsg.important ? `❗ ${basePreview}` : basePreview

      const alreadyInList = conversationsRef.current.some((c) => c.id === newMsg.conversationId)

      if (alreadyInList) {
        setConversations((prev) => {
          const updated = prev.map((c) => {
            if (c.id === newMsg.conversationId) {
              return {
                ...c,
                lastMessageContent: previewText,
                lastMessageAt: newMsg.createdAt,
              }
            }
            return c
          })
          return updated.sort((a, b) => {
            const timeA = new Date(a.lastMessageAt || 0).getTime()
            const timeB = new Date(b.lastMessageAt || 0).getTime()
            return timeB - timeA
          })
        })
      } else if (isFirstTimeSeeingMsg) {
        // Nếu là tin nhắn đầu tiên từ một người chưa từng trò chuyện trước đó (chưa có trong sidebar),
        // tự động tải ngay thông tin hội thoại cá nhân hóa và hiển thị tức thì không cần F5!
        chatService
          .getConversationDetail(newMsg.conversationId)
          .then((fetchedConv) => {
            setConversations((prev) => {
              const exists = prev.some((c) => c.id === fetchedConv.id)
              const merged = exists
                ? prev.map((c) => (c.id === fetchedConv.id ? fetchedConv : c))
                : [fetchedConv, ...prev]
              return merged.sort((a, b) => {
                const timeA = new Date(a.lastMessageAt || 0).getTime()
                const timeB = new Date(b.lastMessageAt || 0).getTime()
                return timeB - timeA
              })
            })
            if (!activeConversationIdRef.current) {
              setActiveConversation(fetchedConv)
            }
          })
          .catch(() => {})
      }
    },
    [currentUser?.id, markConversationReadQuietly]
  )

  // 4. Xử lý nhận sự kiện Typing Indicator thời gian thực
  const handleTypingEvent = useCallback((event: TypingEvent) => {
    if (!event || !event.userId) return
    setTypingUsers((prev) => {
      const filtered = prev.filter((t) => t.userId !== event.userId)
      if (event.typing) {
        return [...filtered, event]
      }
      return filtered
    })
  }, [])

  // 5. Xử lý nhận sự kiện Presence (Online/Offline/Busy/Away) thời gian thực
  const handlePresenceEvent = useCallback(
    (event: PresenceEvent) => {
      if (!event || !event.userId) return

      if (currentUser?.id && event.userId === currentUser.id) {
        syncMyStatusLocal(event.status)
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.otherUser && c.otherUser.id === event.userId) {
            return {
              ...c,
              otherUser: { ...c.otherUser, status: event.status },
            }
          }
          return c
        })
      )

      setActiveConversation((prev) => {
        if (prev && prev.otherUser && prev.otherUser.id === event.userId) {
          return {
            ...prev,
            otherUser: { ...prev.otherUser, status: event.status },
          }
        }
        return prev
      })

      setGroupMembers((prev) =>
        prev.map((m) => (m.userId === event.userId ? { ...m, status: event.status } : m))
      )

      setSearchResults((prev) =>
        prev.map((u) => (u.id === event.userId ? { ...u, status: event.status } : u))
      )
    },
    [currentUser?.id, syncMyStatusLocal]
  )

  // Hợp nhất hội thoại theo id để tránh hiển thị trùng lặp khi HTTP response và WebSocket event về cùng lúc
  const upsertConversation = useCallback((list: Conversation[], incoming: Conversation): Conversation[] => {
    const byId = new Map<string, Conversation>()
    for (const item of list) {
      if (item?.id) {
        byId.set(item.id, item)
      }
    }
    if (incoming?.id) {
      byId.set(incoming.id, incoming)
    }
    return Array.from(byId.values()).sort((a, b) => {
      const timeA = new Date(a.lastMessageAt || 0).getTime()
      const timeB = new Date(b.lastMessageAt || 0).getTime()
      return timeB - timeA
    })
  }, [])

  // 6. Xử lý khi được mời vào nhóm mới hoặc thông tin nhóm cập nhật theo thời gian thực
  const handleConversationUpdate = useCallback((updatedConv: Conversation) => {
    setConversations((prev) => upsertConversation(prev, updatedConv))

    if (updatedConv.id === activeConversationIdRef.current) {
      setActiveConversation(updatedConv)
      if (updatedConv.members) {
        setGroupMembers(updatedConv.members)
      }
    } else {
      if (typeof updatedConv.unreadCount === 'number') {
        setUnreadCounts((prev) => {
          const next = { ...prev }
          if (updatedConv.unreadCount && updatedConv.unreadCount > 0) {
            next[updatedConv.id] = updatedConv.unreadCount
          } else {
            delete next[updatedConv.id]
          }
          return next
        })
      }
      if (!activeConversationIdRef.current) {
        setActiveConversation(updatedConv)
        if (updatedConv.members) {
          setGroupMembers(updatedConv.members)
        }
      }
    }
  }, [upsertConversation])

  // 7. Xử lý sự kiện Ghim / Bỏ ghim tin nhắn thời gian thực
  const handlePinEvent = useCallback((event: PinMessageEvent) => {
    if (!event || event.conversationId !== activeConversationIdRef.current) return

    setMessages((prev) =>
      prev.map((m) =>
        m.id === event.messageId
          ? {
              ...m,
              pinned: event.pinned,
              pinnedBy: event.pinnedById,
              pinnedByName: event.pinnedByName,
              pinnedAt: event.pinnedAt,
            }
          : m
      )
    )

    setPinnedMessages((prev) => {
      const withoutTarget = prev.filter((m) => m.id !== event.messageId)
      if (event.pinned && event.message) {
        return [event.message, ...withoutTarget]
      }
      return withoutTarget
    })
  }, [])

  // 8. Xử lý sự kiện Thả cảm xúc Emoji Reaction thời gian thực
  const handleReactionEvent = useCallback((event: ReactionEvent) => {
    if (!event || event.conversationId !== activeConversationIdRef.current) return
    setMessages((prev) =>
      prev.map((m) => (m.id === event.messageId ? { ...m, reactions: event.reactions } : m))
    )
  }, [])

  // 9. Xử lý sự kiện Kết bạn thời gian thực (lời mời mới, đồng ý kết bạn, hủy kết bạn)
  const handleFriendEvent = useCallback(
    (event: FriendRealtimeEvent) => {
      refreshFriendRequests()
      if (event.type === 'REQUEST_RECEIVED') {
        showToast(
          `👋 ${event.actorName || 'Một người dùng'} vừa gửi lời mời kết bạn cho bạn!`,
          'success'
        )
      } else if (event.type === 'REQUEST_ACCEPTED' && event.actorId !== currentUser?.id) {
        showToast(
          `🎉 Bạn và ${event.actorName || 'người dùng'} đã trở thành bạn bè!`,
          'success'
        )
      }
    },
    [currentUser?.id, refreshFriendRequests, showToast]
  )

  // 10. Xử lý sự kiện Chỉnh sửa / Thu hồi tin nhắn thời gian thực
  const handleMessageUpdateEvent = useCallback((event: MessageUpdateEvent) => {
    if (!event || !event.message) return
    const updatedMsg = event.message

    if (event.conversationId === activeConversationIdRef.current) {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === event.messageId) {
            return updatedMsg
          }
          if (m.replyTo && m.replyTo.id === event.messageId) {
            return {
              ...m,
              replyTo: {
                ...m.replyTo,
                content: updatedMsg.content,
                fileName: updatedMsg.fileName,
                recalled: updatedMsg.recalled,
              },
            }
          }
          return m
        })
      )

      if (event.eventType === 'RECALLED') {
        setPinnedMessages((prev) => prev.filter((m) => m.id !== event.messageId))
        setMediaItems((prev) => prev.filter((item) => item.messageId !== event.messageId))
      } else if (event.eventType === 'EDITED') {
        setPinnedMessages((prev) =>
          prev.map((m) => (m.id === event.messageId ? updatedMsg : m))
        )
      }
    }
  }, [])

  // 11. Xử lý sự kiện khảo sát (bình chọn / thêm lựa chọn) thời gian thực → cập nhật và kéo xuống cuối
  const handlePollEvent = useCallback((event: PollUpdateEvent) => {
    if (!event || !event.message) return
    setMessages((prev) => {
      if (event.conversationId !== activeConversationIdRef.current) return prev
      const withoutPoll = prev.filter((m) => m.id !== event.messageId)
      return [...withoutPoll, event.message]
    })
  }, [])

  // Lắng nghe WebSocket (Chat + Typing + Presence + Nhóm mới + Pin + Reaction + Kết bạn + Sửa/Thu hồi + Đã xem + Khảo sát)
  const { sendTypingSignal } = useChatWebSocket(
    activeConversation ? activeConversation.id : null,
    token,
    handleIncomingMessage,
    handleTypingEvent,
    handlePresenceEvent,
    handleConversationUpdate,
    handlePinEvent,
    handleReactionEvent,
    handleFriendEvent,
    handleMessageUpdateEvent,
    applyMemberReadReceipt,
    handlePollEvent
  )

  const handleTypingChange = useCallback(
    (typing: boolean) => {
      if (!activeConversation) return
      sendTypingSignal(typing)
      chatService.sendTypingIndicator(activeConversation.id, typing).catch(() => {})
    },
    [activeConversation, sendTypingSignal]
  )

  // Đổi trạng thái hoạt động cá nhân (đồng bộ thống nhất với TopHeader & AuthContext)
  const handleChangeMyStatus = async (status: UserPresenceStatus) => {
    await updateMyStatus(status)
  }

  // Gửi tin nhắn mới (hỗ trợ đính kèm hình ảnh / file, gắn cờ Quan trọng & trả lời trích dẫn Reply)
  const handleSendMessage = async (
    content: string,
    attachmentFile?: File | null,
    important: boolean = false,
    replyToId?: string
  ) => {
    if (!activeConversation) return
    setIsSending(true)
    try {
      if (attachmentFile) {
        const uploaded = await chatService.uploadFile(attachmentFile)
        const sentMsg = await chatService.sendMessage(activeConversation.id, {
          content: content || uploaded.originalFileName,
          messageType: uploaded.messageType,
          fileUrl: uploaded.fileUrl,
          fileName: uploaded.originalFileName,
          fileSize: uploaded.fileSize,
          important,
          replyToId,
        })
        handleIncomingMessage(sentMsg)
      } else if (content) {
        const sentMsg = await chatService.sendMessage(activeConversation.id, {
          content,
          messageType: 'TEXT',
          important,
          replyToId,
        })
        handleIncomingMessage(sentMsg)
      }
      } catch (err: any) {
      console.error('Lỗi gửi tin nhắn:', err)
      const detail = err?.response?.data?.message || err?.message || 'Không thể gửi tin nhắn. Vui lòng thử lại.'
      showToast(detail)
      throw err
    } finally {
      setIsSending(false)
    }
  }

  // Chỉnh sửa nội dung tin nhắn đã gửi
  const handleEditMessage = async (messageId: string, newContent: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.editMessage(activeConversation.id, messageId, newContent)
      handleMessageUpdateEvent(event)
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể chỉnh sửa tin nhắn.')
      throw err
    }
  }

  // Thu hồi tin nhắn với mọi người
  const handleRecallMessage = async (messageId: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.recallMessage(activeConversation.id, messageId)
      handleMessageUpdateEvent(event)
      showToast('Đã thu hồi tin nhắn', 'success')
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể thu hồi tin nhắn.')
    }
  }

  // Chuyển tiếp tin nhắn tới một hoặc nhiều cuộc trò chuyện khác
  const handleForwardMessage = async (message: Message, conversationIds: string[]) => {
    if (!activeConversation) return
    try {
      const forwarded = await chatService.forwardMessage(activeConversation.id, message.id, conversationIds)
      forwarded
        .filter((dto) => dto.conversationId === activeConversation.id)
        .forEach((dto) => handleIncomingMessage(dto))
      showToast(`Đã chuyển tiếp tới ${conversationIds.length} cuộc trò chuyện`, 'success')
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể chuyển tiếp tin nhắn.')
      throw err
    }
  }

  // Gửi tin nhắn thoại (bản ghi âm đã được tạo phía client)
  const handleSendVoice = async (file: File, durationMs: number) => {
    if (!activeConversation) return
    setIsSending(true)
    try {
      const uploaded = await chatService.uploadFile(file)
      const sentMsg = await chatService.sendMessage(activeConversation.id, {
        content: 'Tin nhắn thoại',
        messageType: 'VOICE',
        fileUrl: uploaded.fileUrl,
        fileName: uploaded.originalFileName,
        fileSize: uploaded.fileSize,
        durationMs,
      })
      handleIncomingMessage(sentMsg)
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể gửi tin nhắn thoại.')
      throw err
    } finally {
      setIsSending(false)
    }
  }

  // Tạo khảo sát mới trong hội thoại
  const handleCreatePoll = async (question: string, options: string[]) => {
    if (!activeConversation) return
    try {
      const pollMessage = await chatService.createPoll(activeConversation.id, { question, options })
      handleIncomingMessage(pollMessage)
      showToast('Đã tạo khảo sát', 'success')
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể tạo khảo sát.')
      throw err
    }
  }

  // Bình chọn / hủy bình chọn một lựa chọn trong khảo sát
  const handleVotePoll = async (message: Message, optionId: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.votePoll(activeConversation.id, message.id, optionId)
      if (event?.message) {
        setMessages((prev) => [...prev.filter((m) => m.id !== event.messageId), event.message])
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể bình chọn.')
    }
  }

  // Thêm lựa chọn mới vào khảo sát
  const handleAddPollOption = async (message: Message, text: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.addPollOption(activeConversation.id, message.id, text)
      if (event?.message) {
        setMessages((prev) => [...prev.filter((m) => m.id !== event.messageId), event.message])
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể thêm lựa chọn.')
    }
  }

  // Thả / Gỡ cảm xúc Emoji
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.toggleReaction(activeConversation.id, messageId, emoji)
      handleReactionEvent(event)
    } catch (err) {
      console.error('Không thể cập nhật cảm xúc tin nhắn:', err)
    }
  }

  // Ghim / Bỏ ghim một tin nhắn
  const handleTogglePinMessage = async (message: Message) => {
    if (!activeConversation) return
    try {
      const event = message.pinned
        ? await chatService.unpinMessage(activeConversation.id, message.id)
        : await chatService.pinMessage(activeConversation.id, message.id)
      handlePinEvent(event)
    } catch (err) {
      console.error('Không thể cập nhật trạng thái ghim tin nhắn:', err)
    }
  }

  const handleUnpinById = async (messageId: string) => {
    if (!activeConversation) return
    try {
      const event = await chatService.unpinMessage(activeConversation.id, messageId)
      handlePinEvent(event)
    } catch (err) {
      console.error('Không thể bỏ ghim tin nhắn:', err)
    }
  }

  const handleOpenAssetsDrawer = (tab: 'PINNED' | 'MEDIA') => {
    setShowMembersPanel(false)
    setAssetsDrawerTab((prev) => (prev === tab ? null : tab))
  }

  const handleToggleMembersPanel = () => {
    setAssetsDrawerTab(null)
    setShowMembersPanel((prev) => !prev)
  }

  const handleSearchUsers = async (query: string) => {
    setIsSearching(true)
    try {
      const results = await chatService.searchUsers(query)
      setSearchResults(results)
    } catch (err) {
      console.error('Lỗi tìm kiếm người dùng:', err)
    } finally {
      setIsSearching(false)
    }
  }

  const handleStartDirectChat = async (targetUser: User) => {
    try {
      const conversation = await chatService.getOrCreateDirectConversation(targetUser.id)
      setActiveConversation(conversation)
      setConversations((prev) => upsertConversation(prev, conversation))
    } catch (err: any) {
      console.error('Lỗi bắt đầu chat 1-1:', err)
      showToast(
        err?.response?.data?.message ||
          'Hai bạn chưa kết bạn. Vui lòng kết bạn qua mã QR hoặc mã giới thiệu trước!'
      )
    }
  }

  const handleCreateGroup = async (name: string, memberIds: string[]) => {
    const newGroup = await chatService.createGroupConversation({ name, memberIds })
    setConversations((prev) => upsertConversation(prev, newGroup))
    setActiveConversation(newGroup)
    if (newGroup.members) {
      setGroupMembers(newGroup.members)
    }
  }

  const handleAddMembers = async (userIds: string[]) => {
    if (!activeConversation) return
    try {
      const updatedConv = await chatService.addGroupMembers(activeConversation.id, userIds)
      setActiveConversation(updatedConv)
      if (updatedConv.members) {
        setGroupMembers(updatedConv.members)
      }
      setConversations((prev) =>
        prev.map((c) => (c.id === updatedConv.id ? updatedConv : c))
      )
      const paged = await chatService.getMessagesPaged(activeConversation.id, 0, MESSAGE_PAGE_SIZE)
      setMessages(paged.content)
      setMessagePage(paged.page)
      setHasMoreMessages(paged.hasMore)
    } catch (err) {
      console.error('Lỗi thêm thành viên vào nhóm:', err)
    }
  }

  const handleRemoveMember = async (targetUserId: string) => {
    if (!activeConversation) return
    try {
      await chatService.removeGroupMember(activeConversation.id, targetUserId)

      if (targetUserId === currentUser?.id) {
        const remaining = conversations.filter((c) => c.id !== activeConversation.id)
        setConversations(remaining)
        setActiveConversation(remaining.length > 0 ? remaining[0] : null)
        setShowMembersPanel(false)
      } else {
        const updatedMembers = await chatService.getConversationMembers(activeConversation.id)
        setGroupMembers(updatedMembers)
        setActiveConversation((prev) =>
          prev ? { ...prev, memberCount: updatedMembers.length } : null
        )
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id ? { ...c, memberCount: updatedMembers.length } : c
          )
        )
        const paged = await chatService.getMessagesPaged(activeConversation.id, 0, MESSAGE_PAGE_SIZE)
        setMessages(paged.content)
        setMessagePage(paged.page)
        setHasMoreMessages(paged.hasMore)
      }
    } catch (err) {
      console.error('Lỗi xóa/rời nhóm:', err)
    }
  }

  const isRightOverlayOpen =
    Boolean(activeConversation) &&
    ((activeConversation?.type === 'GROUP' && showMembersPanel) || Boolean(assetsDrawerTab))

  return (
    <div className="teams-chat-shell relative flex h-full w-full overflow-hidden">
      {/* Toast thông báo trạng thái / lỗi thân thiện */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl transition-all ${
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
              : 'border-red-500/40 bg-red-950/90 text-red-200'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 rounded p-0.5 opacity-75 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Lớp phủ mờ cho Sidebar hội thoại trên Tablet (768px - 1023px) */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] hidden md:block lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar danh sách hội thoại: full-width master view trên Mobile (< 768px), drawer trên Tablet, cố định trên Desktop */}
      <div
        className={`h-full shrink-0 transition-transform duration-200 ease-out max-md:w-full ${
          mobileView === 'LIST' ? 'max-md:flex' : 'max-md:hidden'
        } md:max-lg:fixed md:max-lg:inset-y-0 md:max-lg:left-0 md:max-lg:z-40 md:max-lg:shadow-2xl ${
          isMobileSidebarOpen ? 'md:max-lg:translate-x-0' : 'md:max-lg:-translate-x-full'
        }`}
      >
        <ChatSidebar
          conversations={conversations}
          activeConversationId={activeConversation?.id || null}
          unreadCounts={unreadCounts}
          isLoadingConversations={isLoadingConversations}
          onSelectConversation={(conv) => {
            mobileViewRef.current = 'CHAT'
            setMobileView('CHAT')
            setIsMobileSidebarOpen(false)
            if (activeConversation?.id === conv.id) {
              markConversationReadQuietly(conv.id)
            } else {
              setActiveConversation(conv)
            }
          }}
          onStartDirectChat={(user) => {
            mobileViewRef.current = 'CHAT'
            handleStartDirectChat(user)
            setMobileView('CHAT')
            setIsMobileSidebarOpen(false)
          }}
          onOpenCreateGroup={() => {
            setShowCreateGroupModal(true)
            setIsMobileSidebarOpen(false)
          }}
          onOpenDirectory={() => {
            setPrefilledInviteCode(null)
            setFriendsModalTab('FRIENDS')
            setIsMobileSidebarOpen(false)
          }}
          onOpenAddFriend={() => {
            setPrefilledInviteCode(null)
            setFriendsModalTab(incomingFriendRequests.length > 0 ? 'REQUESTS' : 'QR_INVITE')
            setIsMobileSidebarOpen(false)
          }}
          pendingFriendRequestsCount={incomingFriendRequests.length}
          onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
          currentUserStatus={myStatus}
          onChangeMyStatus={handleChangeMyStatus}
          searchResults={searchResults}
          onSearchUsers={handleSearchUsers}
          isSearching={isSearching}
        />
      </div>

      <div className={`flex-1 min-w-0 h-full ${mobileView === 'LIST' ? 'max-md:hidden' : 'flex'}`}>
        <ChatWindow
          conversation={activeConversation}
          conversations={conversations}
          conversationMembers={groupMembers}
          messages={messages}
          pinnedMessages={pinnedMessages}
          hasMoreMessages={hasMoreMessages}
          isLoadingMoreMessages={isLoadingMoreMessages}
          onLoadOlderMessages={handleLoadOlderMessages}
          currentUser={currentUser}
          onSendMessage={handleSendMessage}
          onEditMessage={handleEditMessage}
          onRecallMessage={handleRecallMessage}
          onTogglePinMessage={handleTogglePinMessage}
          onToggleReaction={handleToggleReaction}
          onForwardMessage={handleForwardMessage}
          onSendVoice={handleSendVoice}
          onCreatePoll={handleCreatePoll}
          onVotePoll={handleVotePoll}
          onAddPollOption={handleAddPollOption}
          onTypingChange={handleTypingChange}
          typingUsers={typingUsers}
          isSending={isSending}
          showMembersPanel={showMembersPanel}
          onToggleMembersPanel={handleToggleMembersPanel}
          assetsDrawerTab={assetsDrawerTab}
          onOpenAssetsDrawer={handleOpenAssetsDrawer}
          jumpToMessageId={jumpToMessageId}
          onClearJumpToMessage={() => setJumpToMessageId(null)}
          onPreviewFile={(file) => setPreviewFile(file)}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onMobileBack={() => setMobileView('LIST')}
        />
      </div>

      {/* Lớp phủ mờ cho Drawer bên phải trên Tablet & Laptop nhỏ (< 1280px) */}
      {isRightOverlayOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] xl:hidden"
          onClick={() => {
            setShowMembersPanel(false)
            setAssetsDrawerTab(null)
          }}
          aria-hidden="true"
        />
      )}

      {activeConversation && activeConversation.type === 'GROUP' && showMembersPanel && (
        <div className="h-full shrink-0 max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:shadow-2xl max-sm:w-full">
          <GroupMembersPanel
            conversation={activeConversation}
            members={groupMembers}
            currentUserId={currentUser?.id}
            onClose={() => setShowMembersPanel(false)}
            onAddMembers={handleAddMembers}
            onRemoveMember={handleRemoveMember}
            searchResults={searchResults}
            onSearchUsers={handleSearchUsers}
          />
        </div>
      )}

      {activeConversation && assetsDrawerTab && (
        <div className="h-full shrink-0 max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:shadow-2xl max-sm:w-full">
          <ConversationAssetsDrawer
            activeTab={assetsDrawerTab}
            onTabChange={(tab) => setAssetsDrawerTab(tab)}
            pinnedMessages={pinnedMessages}
            mediaItems={mediaItems}
            isLoadingMedia={isLoadingMedia}
            onClose={() => setAssetsDrawerTab(null)}
            onJumpToMessage={(messageId) => {
              setJumpToMessageId(messageId)
              if (window.innerWidth < 1280) {
                setAssetsDrawerTab(null)
              }
            }}
            onUnpinMessage={handleUnpinById}
            onPreviewFile={(file) => setPreviewFile(file)}
          />
        </div>
      )}

      <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />

      <CreateGroupModal
        isOpen={showCreateGroupModal}
        onClose={() => setShowCreateGroupModal(false)}
        onCreateGroup={handleCreateGroup}
        searchResults={searchResults}
        onSearchUsers={handleSearchUsers}
        isSearching={isSearching}
      />

      <FriendsAndQrModal
        isOpen={friendsModalTab !== null}
        initialTab={friendsModalTab || 'QR_INVITE'}
        initialInviteCode={prefilledInviteCode}
        incomingRequests={incomingFriendRequests}
        outgoingRequests={outgoingFriendRequests}
        onRefreshRequests={refreshFriendRequests}
        onClose={() => {
          setFriendsModalTab(null)
          setPrefilledInviteCode(null)
        }}
        onStartDirectChat={handleStartDirectChat}
        onShowToast={showToast}
      />
    </div>
  )
}
