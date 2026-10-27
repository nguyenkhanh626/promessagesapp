package com.team17.chatapp.notification.dto;

import com.team17.chatapp.notification.entity.Notification;
import com.team17.chatapp.notification.entity.NotificationType;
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
public class NotificationDto {

    private UUID id;
    private UUID recipientId;
    private UUID actorId;
    private String actorName;
    private String actorAvatarUrl;
    private NotificationType type;
    private String title;
    private String content;
    private UUID referenceId;
    private UUID messageId;
    private boolean read;
    private String actionStatus;
    private LocalDateTime createdAt;

    public static NotificationDto from(Notification entity) {
        return NotificationDto.builder()
                .id(entity.getId())
                .recipientId(entity.getRecipientId())
                .actorId(entity.getActorId())
                .actorName(entity.getActorName())
                .actorAvatarUrl(entity.getActorAvatarUrl())
                .type(entity.getType())
                .title(entity.getTitle())
                .content(entity.getContent())
                .referenceId(entity.getReferenceId())
                .messageId(entity.getMessageId())
                .read(entity.isRead())
                .actionStatus(entity.getActionStatus())
                .createdAt(entity.getCreatedAt() != null ? entity.getCreatedAt() : LocalDateTime.now())
                .build();
    }
}
