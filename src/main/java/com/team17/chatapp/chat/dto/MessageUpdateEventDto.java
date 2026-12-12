package com.team17.chatapp.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageUpdateEventDto {

    /**
     * "EDITED" hoặc "RECALLED"
     */
    private String eventType;
    private UUID conversationId;
    private UUID messageId;
    private MessageDto message;
}
