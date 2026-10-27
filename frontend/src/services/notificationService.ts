import { apiClient } from './apiClient'
import type { ApiResponse } from '../types/auth'
import type { AppNotification } from '../types/notification'

export const notificationService = {
  async getNotifications(): Promise<AppNotification[]> {
    const response = await apiClient.get<ApiResponse<AppNotification[]>>('/notifications')
    return response.data.data || []
  },

  async getUnreadCount(): Promise<number> {
    const response = await apiClient.get<ApiResponse<{ unreadCount: number }>>('/notifications/unread-count')
    return response.data.data?.unreadCount ?? 0
  },

  async markAsRead(id: string): Promise<AppNotification> {
    const response = await apiClient.patch<ApiResponse<AppNotification>>(`/notifications/${id}/read`)
    return response.data.data
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all')
  },
}
