package com.team17.chatapp.chat.dto;

import com.team17.chatapp.chat.entity.Message;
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
public class ReplyPreviewDto {

    private UUID id;
    private UUID senderId;
    private String senderName;
    private String content;
    private MessageType messageType;
    private String fileName;
    private boolean recalled;

    public static ReplyPreviewDto from(Message message, String senderName) {
        if (message == null) return null;
        boolean isRecalled = message.isRecalledMessage();
        return ReplyPreviewDto.builder()
                .id(message.getId())
                .senderId(message.getSenderId())
                .senderName(senderName)
                .content(isRecalled ? MessageDto.RECALLED_PLACEHOLDER : message.getContent())
                .messageType(message.getMessageType())
                .fileName(isRecalled ? null : message.getFileName())
                .recalled(isRecalled)
                .build();
    }
}
