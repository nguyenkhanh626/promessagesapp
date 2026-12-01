package com.team17.chatapp.friend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FriendRealtimeEventDto {

    private String type; // REQUEST_RECEIVED, REQUEST_ACCEPTED, REQUEST_REMOVED, UNFRIENDED
    private UUID friendshipId;
    private UUID actorId;
    private String actorName;
    private String actorAvatarUrl;
}
