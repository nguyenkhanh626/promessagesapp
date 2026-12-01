import { apiClient } from './apiClient'
import type { ApiResponse, User } from '../types/auth'
import type { UserPresenceStatus } from '../types/chat'
import type { FriendRequestItem, UserLookupResult } from '../types/friend'

export const friendService = {
  async getFriends(query: string = '', status?: UserPresenceStatus): Promise<User[]> {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (status) params.set('status', status)
    const response = await apiClient.get<ApiResponse<User[]>>(`/friends?${params.toString()}`)
    return response.data.data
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
