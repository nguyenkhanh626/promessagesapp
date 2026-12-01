import type { User } from './auth'

export type RelationStatus = 'NONE' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'FRIENDS' | 'SELF'

export interface UserLookupResult {
  userId: string
  displayName: string
  email: string
  avatarUrl?: string
  inviteCode: string
  relationStatus: RelationStatus
  pendingRequestId?: string | null
}

export interface FriendRequestItem {
  id: string
  requester: User
  addressee: User
  status: 'PENDING' | 'ACCEPTED'
  note?: string
  createdAt?: string
}

export interface FriendRealtimeEvent {
  type: 'REQUEST_RECEIVED' | 'REQUEST_ACCEPTED' | 'REQUEST_REMOVED' | 'UNFRIENDED'
  friendshipId: string
  actorId?: string
  actorName?: string
  actorAvatarUrl?: string
}
