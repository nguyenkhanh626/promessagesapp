export type NotificationType = 'FRIEND_REQUEST' | 'FRIEND_ACCEPTED' | 'FRIEND_REMOVED' | 'MENTION'

export interface AppNotification {
  id: string
  recipientId: string
  actorId?: string | null
  actorName: string
  actorAvatarUrl?: string | null
  type: NotificationType
  title: string
  content?: string | null
  referenceId?: string | null
  messageId?: string | null
  read: boolean
  actionStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | null
  createdAt: string
}
