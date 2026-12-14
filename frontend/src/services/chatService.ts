import { apiClient } from './apiClient'
import type { ApiResponse, User } from '../types/auth'
import type {
  Conversation,
  ConversationMediaItem,
  ConversationMember,
  CreateGroupPayload,
  FileUploadResponse,
  Message,
  MessageUpdateEvent,
  PagedMessagesResponse,
  PinMessageEvent,
  PollUpdateEvent,
  PresenceEvent,
  ReactionEvent,
  ReadReceiptEvent,
  SendMessagePayload,
  UserPresenceStatus,
} from '../types/chat'

export const chatService = {
  async getConversations(): Promise<Conversation[]> {
    const response = await apiClient.get<ApiResponse<Conversation[]>>('/conversations')
    return response.data.data
  },

  async getOrCreateDirectConversation(targetUserId: string): Promise<Conversation> {
    const response = await apiClient.post<ApiResponse<Conversation>>('/conversations/direct', {
      targetUserId,
    })
    return response.data.data
  },

  async createGroupConversation(payload: CreateGroupPayload): Promise<Conversation> {
    const response = await apiClient.post<ApiResponse<Conversation>>('/conversations/group', payload)
    return response.data.data
  },

  async updateGroupConversation(
    conversationId: string,
    payload: { name?: string; avatarUrl?: string }
  ): Promise<Conversation> {
    const response = await apiClient.put<ApiResponse<Conversation>>(
      `/conversations/${conversationId}/group`,
      payload
    )
    return response.data.data
  },

  async getConversationDetail(conversationId: string): Promise<Conversation> {
    const response = await apiClient.get<ApiResponse<Conversation>>(`/conversations/${conversationId}`)
    return response.data.data
  },

  async getConversationMembers(conversationId: string): Promise<ConversationMember[]> {
    const response = await apiClient.get<ApiResponse<ConversationMember[]>>(
      `/conversations/${conversationId}/members`
    )
    return response.data.data
  },

  async addGroupMembers(conversationId: string, userIds: string[]): Promise<Conversation> {
    const response = await apiClient.post<ApiResponse<Conversation>>(
      `/conversations/${conversationId}/members`,
      { userIds }
    )
    return response.data.data
  },

  async removeGroupMember(conversationId: string, userId: string): Promise<void> {
    await apiClient.delete(`/conversations/${conversationId}/members/${userId}`)
  },

  async getMessages(conversationId: string): Promise<Message[]> {
    const response = await apiClient.get<ApiResponse<Message[]>>(`/conversations/${conversationId}/messages`)
    return response.data.data
  },

  async getMessagesPaged(
    conversationId: string,
    page: number = 0,
    size: number = 30
  ): Promise<PagedMessagesResponse> {
    const response = await apiClient.get<ApiResponse<PagedMessagesResponse>>(
      `/conversations/${conversationId}/messages/paged?page=${page}&size=${size}`
    )
    return response.data.data
  },

  async toggleReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<ReactionEvent> {
    const response = await apiClient.post<ApiResponse<ReactionEvent>>(
      `/conversations/${conversationId}/messages/${messageId}/reactions`,
      { emoji }
    )
    return response.data.data
  },

  async pinMessage(conversationId: string, messageId: string): Promise<PinMessageEvent> {
    const response = await apiClient.post<ApiResponse<PinMessageEvent>>(
      `/conversations/${conversationId}/messages/${messageId}/pin`
    )
    return response.data.data
  },

  async unpinMessage(conversationId: string, messageId: string): Promise<PinMessageEvent> {
    const response = await apiClient.delete<ApiResponse<PinMessageEvent>>(
      `/conversations/${conversationId}/messages/${messageId}/pin`
    )
    return response.data.data
  },

  async getPinnedMessages(conversationId: string): Promise<Message[]> {
    const response = await apiClient.get<ApiResponse<Message[]>>(
      `/conversations/${conversationId}/pinned-messages`
    )
    return response.data.data
  },

  async getConversationMedia(
    conversationId: string,
    type: 'ALL' | 'IMAGE' | 'FILE' = 'ALL'
  ): Promise<ConversationMediaItem[]> {
    const response = await apiClient.get<ApiResponse<ConversationMediaItem[]>>(
      `/conversations/${conversationId}/media?type=${type}`
    )
    return response.data.data
  },

  async searchMessagesInConversation(conversationId: string, query: string): Promise<Message[]> {
    const response = await apiClient.get<ApiResponse<Message[]>>(
      `/conversations/${conversationId}/messages/search?q=${encodeURIComponent(query)}`
    )
    return response.data.data
  },

  async searchAllMessages(query: string): Promise<Message[]> {
    const response = await apiClient.get<ApiResponse<Message[]>>(
      `/messages/search?q=${encodeURIComponent(query)}`
    )
    return response.data.data
  },

  async sendMessage(conversationId: string, payload: SendMessagePayload): Promise<Message> {
    const response = await apiClient.post<ApiResponse<Message>>(
      `/conversations/${conversationId}/messages`,
      { messageType: 'TEXT', ...payload }
    )
    return response.data.data
  },

  async forwardMessage(
    sourceConversationId: string,
    messageId: string,
    conversationIds: string[]
  ): Promise<Message[]> {
    const response = await apiClient.post<ApiResponse<Message[]>>(
      `/conversations/${sourceConversationId}/messages/${messageId}/forward`,
      { conversationIds }
    )
    return response.data.data
  },

  async createPoll(
    conversationId: string,
    payload: { question: string; options: string[] }
  ): Promise<Message> {
    const response = await apiClient.post<ApiResponse<Message>>(
      `/conversations/${conversationId}/polls`,
      payload
    )
    return response.data.data
  },

  async votePoll(
    conversationId: string,
    messageId: string,
    optionId: string
  ): Promise<PollUpdateEvent> {
    const response = await apiClient.post<ApiResponse<PollUpdateEvent>>(
      `/conversations/${conversationId}/messages/${messageId}/poll/vote`,
      { optionId }
    )
    return response.data.data
  },

  async addPollOption(
    conversationId: string,
    messageId: string,
    text: string
  ): Promise<PollUpdateEvent> {
    const response = await apiClient.post<ApiResponse<PollUpdateEvent>>(
      `/conversations/${conversationId}/messages/${messageId}/poll/options`,
      { text }
    )
    return response.data.data
  },

  async editMessage(
    conversationId: string,
    messageId: string,
    content: string
  ): Promise<MessageUpdateEvent> {
    const response = await apiClient.put<ApiResponse<MessageUpdateEvent>>(
      `/conversations/${conversationId}/messages/${messageId}`,
      { content }
    )
    return response.data.data
  },

  async recallMessage(conversationId: string, messageId: string): Promise<MessageUpdateEvent> {
    const response = await apiClient.delete<ApiResponse<MessageUpdateEvent>>(
      `/conversations/${conversationId}/messages/${messageId}`
    )
    return response.data.data
  },

  async markConversationAsRead(conversationId: string): Promise<ReadReceiptEvent> {    const response = await apiClient.post<ApiResponse<ReadReceiptEvent>>(
      `/conversations/${conversationId}/read`
    )
    return response.data.data
  },

  async sendTypingIndicator(conversationId: string, typing: boolean): Promise<void> {
    await apiClient.post(`/conversations/${conversationId}/typing`, {
      conversationId,
      typing,
    })
  },

  async updateMyStatus(status: UserPresenceStatus): Promise<PresenceEvent> {
    const response = await apiClient.put<ApiResponse<PresenceEvent>>('/users/me/status', { status })
    return response.data.data
  },

  async getUserDirectory(query: string = '', status?: UserPresenceStatus): Promise<User[]> {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (status) params.set('status', status)
    const response = await apiClient.get<ApiResponse<User[]>>(`/users/directory?${params.toString()}`)
    return response.data.data
  },

  async uploadFile(file: File): Promise<FileUploadResponse> {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post<ApiResponse<FileUploadResponse>>('/files/upload', formData)
    return response.data.data
  },

  async searchUsers(query: string = ''): Promise<User[]> {
    const response = await apiClient.get<ApiResponse<User[]>>(`/users/search?q=${encodeURIComponent(query)}`)
    return response.data.data
  },
}
