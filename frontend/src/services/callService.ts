import { apiClient } from './apiClient'
import type { ApiResponse } from '../types/auth'
import type { CallHistoryItem, CallStats } from '../types/calling'

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun2.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
]

const LOCALHOST_ICE_URL_REGEX = /^(stun|turn|turns):(localhost|127\.0\.0\.1)(:|$)/i

function sanitizeIceServers(servers: RTCIceServer[]): RTCIceServer[] {
  const isRemoteHost =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'

  if (!isRemoteHost) {
    return servers
  }

  const filtered = servers
    .map((server) => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls]
      const validUrls = urls.filter((url) => !LOCALHOST_ICE_URL_REGEX.test(url.trim()))
      if (validUrls.length === 0) return null
      return {
        ...server,
        urls: Array.isArray(server.urls) ? validUrls : validUrls[0],
      }
    })
    .filter((server): server is RTCIceServer => server !== null)

  if (filtered.length === 0) {
    return DEFAULT_ICE_SERVERS
  }

  const hasCloudflareStun = filtered.some((server) => {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls]
    return urls.some((u) => u.includes('stun.cloudflare.com'))
  })

  if (!hasCloudflareStun) {
    filtered.push({ urls: ['stun:stun2.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] })
  }

  return filtered
}

let cachedIceServers: RTCIceServer[] | null = null

export const callService = {
  /**
   * Lấy danh sách STUN/TURN ICE Servers động từ Backend (có cache)
   */
  async getIceServers(forceRefresh = false): Promise<RTCIceServer[]> {
    if (cachedIceServers && !forceRefresh) {
      return cachedIceServers
    }
    try {
      const response = await apiClient.get<ApiResponse<{ iceServers: RTCIceServer[] }>>('/call/ice-servers')
      const servers = response.data?.data?.iceServers
      if (Array.isArray(servers) && servers.length > 0) {
        const sanitized = sanitizeIceServers(servers)
        cachedIceServers = sanitized
        return sanitized
      }
    } catch (err) {
      console.warn('⚠️ Không thể lấy ICE servers từ Backend, dùng STUN mặc định:', err)
    }
    return DEFAULT_ICE_SERVERS
  },

  /**
   * Lấy danh sách lịch sử cuộc gọi của người dùng (hỗ trợ lọc theo type & status)
   */
  async getCallHistory(
    userId: string,
    type = 'ALL',
    status = 'ALL',
    query = '',
    page = 0,
    size = 10
  ): Promise<{ content: CallHistoryItem[]; page: number; size: number; totalElements: number; totalPages: number }> {
    try {
      const params: Record<string, string> = {}
      if (type && type !== 'ALL') params.type = type
      if (status && status !== 'ALL') params.status = status
      if (query.trim()) params.q = query.trim()
      params.page = String(page)
      params.size = String(size)
      const response = await apiClient.get<ApiResponse<{
        content: CallHistoryItem[]
        page: number
        size: number
        totalElements: number
        totalPages: number
      }>>(`/call/history/${userId}`, {
        params,
      })
      const payload = response.data?.data
      if (payload && Array.isArray(payload.content)) {
        return payload
      }
      return { content: [], page, size, totalElements: 0, totalPages: 0 }
    } catch (err) {
      console.error('Lỗi khi tải lịch sử cuộc gọi:', err)
      return { content: [], page, size, totalElements: 0, totalPages: 0 }
    }
  },

  /**
   * Lấy thống kê tổng hợp lịch sử cuộc gọi
   */
  async getCallStats(userId: string): Promise<CallStats | null> {
    try {
      const response = await apiClient.get<ApiResponse<CallStats>>(`/call/stats/${userId}`)
      return response.data?.data || null
    } catch (err) {
      console.error('Lỗi khi tải thống kê cuộc gọi:', err)
      return null
    }
  },

  /**
   * Kiểm tra trạng thái máy chủ cuộc gọi
   */
  async getCallServerStatus(): Promise<any> {
    try {
      const response = await apiClient.get<ApiResponse<any>>('/call/status')
      return response.data?.data
    } catch {
      return null
    }
  },

  /**
   * Kiểm tra xem người dùng có đang bận nghe máy không
   */
  async isUserBusy(userId: string): Promise<boolean> {
    try {
      const response = await apiClient.get<ApiResponse<boolean>>(`/call/is-busy/${userId}`)
      return !!response.data?.data
    } catch {
      return false
    }
  },
}
