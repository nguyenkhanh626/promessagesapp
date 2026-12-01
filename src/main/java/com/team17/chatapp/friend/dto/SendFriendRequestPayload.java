package com.team17.chatapp.friend.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SendFriendRequestPayload {

    private String inviteCode;

    private UUID targetUserId;

    @Size(max = 255, message = "Lời nhắn kết bạn không vượt quá 255 ký tự")
    private String note;
}
