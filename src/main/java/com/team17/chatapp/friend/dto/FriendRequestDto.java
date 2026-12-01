package com.team17.chatapp.friend.dto;

import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.friend.entity.FriendshipStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FriendRequestDto {

    private UUID id;
    private UserDto requester;
    private UserDto addressee;
    private FriendshipStatus status;
    private String note;
    private LocalDateTime createdAt;
}
