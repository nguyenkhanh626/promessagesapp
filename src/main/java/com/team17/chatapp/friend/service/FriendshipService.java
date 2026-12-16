package com.team17.chatapp.friend.service;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.friend.dto.FriendRequestDto;
import com.team17.chatapp.friend.dto.PagedFriendsDto;
import com.team17.chatapp.friend.dto.SendFriendRequestPayload;
import com.team17.chatapp.friend.dto.UserLookupDto;

import java.util.List;
import java.util.UUID;

public interface FriendshipService {

    String ensureUserHasInviteCode(User user);

    String regenerateInviteCode(UUID userId);

    UserLookupDto lookupUserByInviteInput(UUID currentUserId, String rawInput);

    FriendRequestDto sendFriendRequest(UUID requesterId, SendFriendRequestPayload payload);

    FriendRequestDto acceptFriendRequest(UUID currentUserId, UUID requestId);

    void declineOrCancelRequest(UUID currentUserId, UUID requestId);

    void removeFriend(UUID currentUserId, UUID friendUserId);

    PagedFriendsDto getFriends(UUID currentUserId, String query, UserStatus statusFilter, int page, int size);

    List<FriendRequestDto> getIncomingRequests(UUID currentUserId);

    List<FriendRequestDto> getOutgoingRequests(UUID currentUserId);

    boolean areFriends(UUID userA, UUID userB);

    void ensureAcceptedFriendship(UUID userA, UUID userB);
}
