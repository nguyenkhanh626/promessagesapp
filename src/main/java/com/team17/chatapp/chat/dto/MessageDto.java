package com.team17.chatapp.chat.dto;

import com.team17.chatapp.chat.entity.Message;
import com.team17.chatapp.chat.entity.MessageType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageDto {

    public static final String RECALLED_PLACEHOLDER = "Tin nhắn đã được thu hồi";

    private UUID id;
    private UUID conversationId;
    private UUID senderId;
    private String senderName;
    private String senderAvatarUrl;
    private String content;
    private MessageType messageType;
    private String fileUrl;
    private String fileName;
    private Long fileSize;
    private Long durationMs;
    private boolean pinned;
    private UUID pinnedBy;
    private String pinnedByName;
    private LocalDateTime pinnedAt;
    private boolean important;
    private boolean edited;
    private LocalDateTime editedAt;
    private boolean recalled;
    private LocalDateTime recalledAt;
    private UUID replyToId;
    private ReplyPreviewDto replyTo;
    private boolean forwarded;
    private UUID forwardedFromMessageId;
    @Builder.Default
    private List<MessageReactionDto> reactions = List.of();
    private PollDto poll;
    private LocalDateTime createdAt;

    public static MessageDto from(Message message, String senderName, String senderAvatarUrl) {
        return from(message, senderName, senderAvatarUrl, null, null, List.of());
    }

    public static MessageDto from(
            Message message,
            String senderName,
            String senderAvatarUrl,
            String pinnedByName
    ) {
        return from(message, senderName, senderAvatarUrl, pinnedByName, null, List.of());
    }

    public static MessageDto from(
            Message message,
            String senderName,
            String senderAvatarUrl,
            String pinnedByName,
            ReplyPreviewDto replyTo,
            List<MessageReactionDto> reactions
    ) {
        return from(message, senderName, senderAvatarUrl, pinnedByName, replyTo, reactions, null);
    }

    public static MessageDto from(
            Message message,
            String senderName,
            String senderAvatarUrl,
            String pinnedByName,
            ReplyPreviewDto replyTo,
            List<MessageReactionDto> reactions,
            PollDto poll
    ) {
        boolean isRecalled = message.isRecalledMessage();
        return MessageDto.builder()
                .id(message.getId())
                .conversationId(message.getConversationId())
                .senderId(message.getSenderId())
                .senderName(senderName)
                .senderAvatarUrl(senderAvatarUrl)
                .content(isRecalled ? RECALLED_PLACEHOLDER : message.getContent())
                .messageType(message.getMessageType())
                .fileUrl(isRecalled ? null : message.getFileUrl())
                .fileName(isRecalled ? null : message.getFileName())
                .fileSize(isRecalled ? null : message.getFileSize())
                .durationMs(isRecalled ? null : message.getDurationMs())
                .pinned(!isRecalled && message.isPinned())
                .pinnedBy(isRecalled ? null : message.getPinnedBy())
                .pinnedByName(isRecalled ? null : pinnedByName)
                .pinnedAt(isRecalled ? null : message.getPinnedAt())
                .important(!isRecalled && message.isImportant())
                .edited(!isRecalled && message.isEditedMessage())
                .editedAt(isRecalled ? null : message.getEditedAt())
                .recalled(isRecalled)
                .recalledAt(message.getRecalledAt())
                .replyToId(message.getReplyToId())
                .replyTo(replyTo)
                .forwarded(!isRecalled && message.isForwarded())
                .forwardedFromMessageId(isRecalled ? null : message.getForwardedFromMessageId())
                .reactions(isRecalled ? List.of() : (reactions != null ? reactions : List.of()))
                .poll(isRecalled ? null : poll)
                .createdAt(message.getCreatedAt())
                .build();
    }
}
