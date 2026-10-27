import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { getWebSocketUrl } from '../config/runtimeConfig'
import { useAuth } from './AuthContext'
import { notificationService } from '../services/notificationService'
import type { AppNotification } from '../types/notification'

interface NotificationContextValue {
  notifications: AppNotification[]
  unreadCount: number
  isLoading: boolean
  refreshNotifications: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: () => Promise<void>
  setNotificationActionStatus: (id: string, status: 'ACCEPTED' | 'DECLINED' | 'EXPIRED') => void
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined)

function sendStompFrame(socket: WebSocket | null, lines: string[], body: string = '') {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  socket.send(`${lines.join('\n')}\n\n${body}\0`)
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { token, isAuthenticated } = useAuth()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState<number>(0)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const wsRef = useRef<WebSocket | null>(null)

  const refreshNotifications = useCallback(async () => {
    if (!token || !isAuthenticated) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    setIsLoading(true)
    try {
      const [items, count] = await Promise.all([
        notificationService.getNotifications(),
        notificationService.getUnreadCount(),
      ])
      setNotifications(items)
      setUnreadCount(count)
    } catch {
      // Ignore transient errors on initial load
    } finally {
      setIsLoading(false)
    }
  }, [token, isAuthenticated])

  useEffect(() => {
    refreshNotifications()
  }, [refreshNotifications])

  useEffect(() => {
    if (!token || !isAuthenticated) return

    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null
    let unmounted = false

    const connect = () => {
      if (unmounted) return
      const wsUrl = getWebSocketUrl()
      socket = new WebSocket(wsUrl)
      wsRef.current = socket

      socket.onopen = () => {
        if (unmounted) {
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
        if (typeof event.data !== 'string' || event.data === '\n') return
        const frames = event.data.split('\0')
        for (const frame of frames) {
          if (!frame.trim()) continue
          if (frame.startsWith('CONNECTED')) {
            sendStompFrame(socket, [
              'SUBSCRIBE',
              'id:sub-notifications',
              'destination:/user/queue/notifications',
            ])
            if (heartbeatTimer) clearInterval(heartbeatTimer)
            heartbeatTimer = setInterval(() => {
              if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send('\n')
              }
            }, 10000)
          } else if (frame.startsWith('MESSAGE')) {
            const sepIndex = frame.indexOf('\n\n')
            if (sepIndex === -1) continue
            const headersPart = frame.substring(0, sepIndex)
            if (!headersPart.includes('/queue/notifications')) continue
            const body = frame.substring(sepIndex + 2).replace(/\0$/, '').trim()
            try {
              const incoming = JSON.parse(body) as AppNotification
              if (incoming && incoming.id) {
                setNotifications((prev) => {
                  if (prev.some((n) => n.id === incoming.id)) return prev
                  return [incoming, ...prev]
                })
                if (!incoming.read) {
                  setUnreadCount((prev) => prev + 1)
                }
              }
            } catch {
              // Ignore non-JSON frames
            }
          }
        }
      }

      socket.onclose = () => {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer)
          heartbeatTimer = null
        }
        if (!unmounted) {
          reconnectTimer = setTimeout(connect, 4000)
        }
      }
    }

    connect()

    return () => {
      unmounted = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (heartbeatTimer) clearInterval(heartbeatTimer)
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        sendStompFrame(wsRef.current, ['DISCONNECT'])
      }
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [token, isAuthenticated])

  const markAsRead = useCallback(async (id: string) => {
    const target = notifications.find((n) => n.id === id)
    if (target && !target.read) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount((prev) => Math.max(0, prev - 1))
    }
    try {
      await notificationService.markAsRead(id)
    } catch {
      refreshNotifications()
    }
  }, [notifications, refreshNotifications])

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await notificationService.markAllAsRead()
    } catch {
      refreshNotifications()
    }
  }, [refreshNotifications])

  const setNotificationActionStatus = useCallback(
    (id: string, status: 'ACCEPTED' | 'DECLINED' | 'EXPIRED') => {
      setNotifications((prev) => {
        const target = prev.find((n) => n.id === id)
        if (target && !target.read) {
          setUnreadCount((count) => Math.max(0, count - 1))
        }
        return prev.map((n) => (n.id === id ? { ...n, actionStatus: status, read: true } : n))
      })
    },
    [],
  )

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isLoading,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        setNotificationActionStatus,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider')
  }
  return ctx
}
