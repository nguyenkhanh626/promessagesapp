import { useCallback, useEffect, useRef } from 'react'
import { getWebSocketUrl } from '../config/runtimeConfig'
import type {
  Conversation,
  Message,
  MessageUpdateEvent,
  PinMessageEvent,
  PollUpdateEvent,
  PresenceEvent,
  ReactionEvent,
  ReadReceiptEvent,
  TypingEvent,
} from '../types/chat'
import type { FriendRealtimeEvent } from '../types/friend'

function sendStompFrame(socket: WebSocket | null, lines: string[], body: string = '') {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  const frame = `${lines.join('\n')}\n\n${body}\0`
  socket.send(frame)
}

function subscribeConversationChannels(socket: WebSocket | null, convId: string) {
  sendStompFrame(socket, ['SUBSCRIBE', `id:sub-${convId}`, `destination:/topic/chat/${convId}`])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-typing-${convId}`,
    `destination:/topic/chat/${convId}/typing`,
  ])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-pin-${convId}`,
    `destination:/topic/chat/${convId}/pin`,
  ])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-reaction-${convId}`,
    `destination:/topic/chat/${convId}/reaction`,
  ])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-update-${convId}`,
    `destination:/topic/chat/${convId}/update`,
  ])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-read-${convId}`,
    `destination:/topic/chat/${convId}/read`,
  ])
  sendStompFrame(socket, [
    'SUBSCRIBE',
    `id:sub-poll-${convId}`,
    `destination:/topic/chat/${convId}/poll`,
  ])
}

function unsubscribeConversationChannels(socket: WebSocket | null, convId: string) {
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-typing-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-pin-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-reaction-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-update-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-read-${convId}`])
  sendStompFrame(socket, ['UNSUBSCRIBE', `id:sub-poll-${convId}`])
}

export function useChatWebSocket(
  conversationId: string | null,
  token: string | null,
  onNewMessage: (message: Message) => void,
  onTypingEvent?: (event: TypingEvent) => void,
  onPresenceEvent?: (event: PresenceEvent) => void,
  onConversationUpdate?: (conversation: Conversation) => void,
  onPinEvent?: (event: PinMessageEvent) => void,
  onReactionEvent?: (event: ReactionEvent) => void,
  onFriendEvent?: (event: FriendRealtimeEvent) => void,
  onMessageUpdateEvent?: (event: MessageUpdateEvent) => void,
  onReadReceiptEvent?: (event: ReadReceiptEvent) => void,
  onPollEvent?: (event: PollUpdateEvent) => void
) {
  const wsRef = useRef<WebSocket | null>(null)
  const isConnectedRef = useRef<boolean>(false)
  const activeSubscribedConvRef = useRef<string | null>(null)
  const desiredConvRef = useRef<string | null>(conversationId)
  desiredConvRef.current = conversationId

  // Giữ tham chiếu hàm xử lý mới nhất để không phải đóng/mở lại WebSocket khi chuyển hội thoại
  const handlersRef = useRef({
    onNewMessage,
    onTypingEvent,
    onPresenceEvent,
    onConversationUpdate,
    onPinEvent,
    onReactionEvent,
    onFriendEvent,
    onMessageUpdateEvent,
    onReadReceiptEvent,
    onPollEvent,
  })
  handlersRef.current = {
    onNewMessage,
    onTypingEvent,
    onPresenceEvent,
    onConversationUpdate,
    onPinEvent,
    onReactionEvent,
    onFriendEvent,
    onMessageUpdateEvent,
    onReadReceiptEvent,
    onPollEvent,
  }

  // 1. Duy trì MỘT kết nối STOMP WebSocket bền vững duy nhất xuyên suốt phiên đăng nhập
  useEffect(() => {
    if (!token) return

    let socket: WebSocket | null = null
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null
    let heartbeatInterval: ReturnType<typeof setInterval> | null = null
    let isUnmounted = false

    function connect() {
      if (isUnmounted) return
      try {
        const wsUrl = getWebSocketUrl()
        socket = new WebSocket(wsUrl)
        wsRef.current = socket

        socket.onopen = () => {
          if (isUnmounted) {
            socket?.close()
            return
          }
          sendStompFrame(socket, [
            'CONNECT',
            'accept-version:1.2,1.1,1.0',
            'heart-beat:10000,10000',
            `Authorization:Bearer ${token}`,
          ])
        }

        socket.onmessage = (event) => {
          if (isUnmounted) return
          const raw = String(event.data || '')
          if (!raw || raw === '\n' || raw === '\r\n') return

          if (raw.startsWith('CONNECTED')) {
            isConnectedRef.current = true

            // Gửi heartbeat định kỳ để Nginx / Broker không đóng kết nối nhàn rỗi
            if (heartbeatInterval) clearInterval(heartbeatInterval)
            heartbeatInterval = setInterval(() => {
              if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send('\n')
              }
            }, 10000)

            sendStompFrame(socket, [
              'SUBSCRIBE',
              'id:sub-presence',
              'destination:/topic/presence',
            ])
            sendStompFrame(socket, [
              'SUBSCRIBE',
              'id:sub-user-conversations',
              'destination:/user/queue/conversations',
            ])
            sendStompFrame(socket, [
              'SUBSCRIBE',
              'id:sub-user-messages',
              'destination:/user/queue/messages',
            ])
            sendStompFrame(socket, [
              'SUBSCRIBE',
              'id:sub-user-friends',
              'destination:/user/queue/friends',
            ])

            const currentConvId = desiredConvRef.current
            if (currentConvId) {
              subscribeConversationChannels(socket, currentConvId)
              activeSubscribedConvRef.current = currentConvId
            }
            return
          }

          if (raw.startsWith('MESSAGE')) {
            const doubleCrlf = raw.indexOf('\r\n\r\n')
            const doubleLf = raw.indexOf('\n\n')
            const bodyStart =
              doubleCrlf !== -1 ? doubleCrlf + 4 : doubleLf !== -1 ? doubleLf + 2 : -1
            const headerEnd = doubleCrlf !== -1 ? doubleCrlf : doubleLf

            if (bodyStart !== -1 && headerEnd !== -1) {
              const headersPart = raw.substring(0, headerEnd)
              const body = raw.substring(bodyStart).replace(/\0$/, '').trim()

              try {
                const parsed = JSON.parse(body)
                const h = handlersRef.current
                if (headersPart.includes('/topic/presence')) {
                  if (h.onPresenceEvent && parsed && parsed.userId) {
                    h.onPresenceEvent(parsed as PresenceEvent)
                  }
                } else if (headersPart.includes('/queue/conversations')) {
                  if (h.onConversationUpdate && parsed && parsed.id) {
                    h.onConversationUpdate(parsed as Conversation)
                  }
                } else if (headersPart.includes('/queue/messages')) {
                  if (parsed && parsed.id) {
                    h.onNewMessage(parsed as Message)
                  }
                } else if (headersPart.includes('/queue/friends')) {
                  if (h.onFriendEvent && parsed && parsed.type) {
                    h.onFriendEvent(parsed as FriendRealtimeEvent)
                  }
                } else if (headersPart.includes('/reaction')) {
                  if (h.onReactionEvent && parsed && parsed.messageId) {
                    h.onReactionEvent(parsed as ReactionEvent)
                  }
                } else if (headersPart.includes('/update')) {
                  if (h.onMessageUpdateEvent && parsed && parsed.messageId) {
                    h.onMessageUpdateEvent(parsed as MessageUpdateEvent)
                  }
                } else if (headersPart.includes('/read')) {
                  if (h.onReadReceiptEvent && parsed && parsed.userId) {
                    h.onReadReceiptEvent(parsed as ReadReceiptEvent)
                  }
                } else if (headersPart.includes('/pin')) {
                  if (h.onPinEvent && parsed && parsed.messageId) {
                    h.onPinEvent(parsed as PinMessageEvent)
                  }
                } else if (headersPart.includes('/poll')) {
                  if (h.onPollEvent && parsed && parsed.messageId) {
                    h.onPollEvent(parsed as PollUpdateEvent)
                  }
                } else if (headersPart.includes('/typing')) {
                  if (h.onTypingEvent && parsed && parsed.conversationId) {
                    h.onTypingEvent(parsed as TypingEvent)
                  }
                } else if (parsed && parsed.id) {
                  h.onNewMessage(parsed as Message)
                }
              } catch {
                // Bỏ qua lỗi parse bản tin không phải JSON
              }
            }
          }
        }

        socket.onerror = () => {
          isConnectedRef.current = false
        }

        socket.onclose = () => {
          isConnectedRef.current = false
          activeSubscribedConvRef.current = null
          if (heartbeatInterval) {
            clearInterval(heartbeatInterval)
            heartbeatInterval = null
          }
          if (!isUnmounted) {
            reconnectTimeout = setTimeout(() => {
              if (token && !isUnmounted) connect()
            }, 3000)
          }
        }
      } catch {
        // Fallback
      }
    }

    connect()

    return () => {
      isUnmounted = true
      if (reconnectTimeout) clearTimeout(reconnectTimeout)
      if (heartbeatInterval) clearInterval(heartbeatInterval)
      if (socket) {
        if (isConnectedRef.current && socket.readyState === WebSocket.OPEN) {
          if (activeSubscribedConvRef.current) {
            unsubscribeConversationChannels(socket, activeSubscribedConvRef.current)
          }
          sendStompFrame(socket, ['UNSUBSCRIBE', 'id:sub-presence'])
          sendStompFrame(socket, ['UNSUBSCRIBE', 'id:sub-user-conversations'])
          sendStompFrame(socket, ['UNSUBSCRIBE', 'id:sub-user-messages'])
          sendStompFrame(socket, ['UNSUBSCRIBE', 'id:sub-user-friends'])
          sendStompFrame(socket, ['DISCONNECT'])
        }
        socket.close()
      }
      wsRef.current = null
      isConnectedRef.current = false
      activeSubscribedConvRef.current = null
    }
  }, [token])

  // 2. Chuyển đổi kênh SUBSCRIBE khi đổi cuộc trò chuyện mà KHÔNG ngắt kết nối WebSocket
  useEffect(() => {
    const socket = wsRef.current
    if (!socket || !isConnectedRef.current || socket.readyState !== WebSocket.OPEN) {
      return
    }

    const prevConvId = activeSubscribedConvRef.current
    if (prevConvId && prevConvId !== conversationId) {
      unsubscribeConversationChannels(socket, prevConvId)
      activeSubscribedConvRef.current = null
    }

    if (conversationId && activeSubscribedConvRef.current !== conversationId) {
      subscribeConversationChannels(socket, conversationId)
      activeSubscribedConvRef.current = conversationId
    }
  }, [conversationId])

  const sendTypingSignal = useCallback(
    (typing: boolean) => {
      if (!conversationId || !wsRef.current || !isConnectedRef.current) return
      if (wsRef.current.readyState !== WebSocket.OPEN) return

      const payload = JSON.stringify({
        conversationId,
        typing,
      })

      sendStompFrame(
        wsRef.current,
        ['SEND', 'destination:/app/chat.typing', 'content-type:application/json'],
        payload
      )
    },
    [conversationId]
  )

  return { sendTypingSignal }
}
