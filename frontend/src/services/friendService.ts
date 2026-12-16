import { apiClient } from './apiClient'
import type { ApiResponse, User } from '../types/auth'
import type { UserPresenceStatus } from '../types/chat'
import type { FriendRequestItem, UserLookupResult } from '../types/friend'

export const friendService = {
  async getFriendsPage(
    query: string = '',
    status?: UserPresenceStatus,
    page = 0,
    size = 10
  ): Promise<{ content: User[]; page: number; size: number; totalElements: number; totalPages: number }> {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (status) params.set('status', status)
    params.set('page', String(page))
    params.set('size', String(size))
    const response = await apiClient.get<ApiResponse<{
      content: User[]
      page: number
      size: number
      totalElements: number
      totalPages: number
    }>>(`/friends?${params.toString()}`)
    return response.data.data
  },

  async getFriends(query: string = '', status?: UserPresenceStatus): Promise<User[]> {
    const firstPage = await this.getFriendsPage(query, status, 0, 100)
    const remainingPages = await Promise.all(
      Array.from({ length: Math.max(0, firstPage.totalPages - 1) }, (_, index) =>
        this.getFriendsPage(query, status, index + 1, firstPage.size)
      )
    )
    return [firstPage, ...remainingPages].flatMap((page) => page.content)
  },

  async lookupByInviteCode(code: string): Promise<UserLookupResult> {
    const response = await apiClient.get<ApiResponse<UserLookupResult>>(
      `/friends/lookup?code=${encodeURIComponent(code)}`
    )
    return response.data.data
  },

  async getIncomingRequests(): Promise<FriendRequestItem[]> {
    const response = await apiClient.get<ApiResponse<FriendRequestItem[]>>('/friends/requests/incoming')
    return response.data.data
  },

  async getOutgoingRequests(): Promise<FriendRequestItem[]> {
    const response = await apiClient.get<ApiResponse<FriendRequestItem[]>>('/friends/requests/outgoing')
    return response.data.data
  },

  async sendFriendRequest(payload: {
    inviteCode?: string
    targetUserId?: string
    note?: string
  }): Promise<FriendRequestItem> {
    const response = await apiClient.post<ApiResponse<FriendRequestItem>>('/friends/requests', payload)
    return response.data.data
  },

  async acceptRequest(requestId: string): Promise<FriendRequestItem> {
    const response = await apiClient.post<ApiResponse<FriendRequestItem>>(
      `/friends/requests/${requestId}/accept`
    )
    return response.data.data
  },

  async declineOrCancelRequest(requestId: string): Promise<void> {
    await apiClient.delete(`/friends/requests/${requestId}`)
  },

  async removeFriend(friendUserId: string): Promise<void> {
    await apiClient.delete(`/friends/${friendUserId}`)
  },

  async regenerateInviteCode(): Promise<string> {
    const response = await apiClient.post<ApiResponse<{ inviteCode: string }>>(
      '/friends/invite-code/regenerate'
    )
    return response.data.data.inviteCode
  },
}
