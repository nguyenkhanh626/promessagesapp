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
public class UserLookupDto {

    private UUID userId;
    private String displayName;
    private String email;
    private String avatarUrl;
    private String inviteCode;
    private RelationStatus relationStatus;
    private UUID pendingRequestId;
}
