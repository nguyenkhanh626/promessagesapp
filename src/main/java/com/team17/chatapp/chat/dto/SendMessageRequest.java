package com.team17.chatapp.chat.dto;

import com.team17.chatapp.chat.entity.MessageType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SendMessageRequest {

    private String content;

    @Builder.Default
    private MessageType messageType = MessageType.TEXT;

    private String fileUrl;

    private String fileName;

    private Long fileSize;

    private Long durationMs;

    @Builder.Default
    private Boolean important = false;

    private UUID replyToId;

    @Builder.Default
    private Boolean forwarded = false;

    private UUID forwardedFromMessageId;

    public MessageType getMessageType() {
        return messageType != null ? messageType : MessageType.TEXT;
    }

    public boolean isImportant() {
        return Boolean.TRUE.equals(important);
    }

    public boolean isForwarded() {
        return Boolean.TRUE.equals(forwarded);
    }
}
