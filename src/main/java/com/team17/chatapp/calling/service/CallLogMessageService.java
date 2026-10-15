package com.team17.chatapp.calling.service;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.calling.entity.CallSession;
import com.team17.chatapp.calling.entity.CallStatus;
import com.team17.chatapp.calling.entity.CallType;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.entity.Conversation;
import com.team17.chatapp.chat.entity.ConversationType;
import com.team17.chatapp.chat.entity.Message;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.repository.ConversationRepository;
import com.team17.chatapp.chat.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CallLogMessageService {

    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional
    public void publishCallLog(CallSession session) {
        if (session == null) {
            return;
        }
        try {
            Optional<Conversation> conversationOpt = resolveConversation(session);
            if (conversationOpt.isEmpty()) {
                return;
            }
            Conversation conversation = conversationOpt.get();

            UUID senderUuid = resolveInitiatorUuid(session, conversation.getId());
            CallType callType = session.getCallType() != null ? session.getCallType() : CallType.AUDIO;
            CallStatus status = session.getStatus() != null ? session.getStatus() : CallStatus.ENDED;
            long durationSeconds = session.getDurationSeconds() != null ? Math.max(0L, session.getDurationSeconds()) : 0L;

            String structuredContent = "CALL_LOG|" + callType.name() + "|" + status.name() + "|" + durationSeconds;
            String friendlyPreview = buildFriendlyPreview(callType, status, durationSeconds, Boolean.TRUE.equals(session.getIsGroup()));

            Message sysMsg = Message.builder()
                    .conversationId(conversation.getId())
                    .senderId(senderUuid)
                    .content(structuredContent)
                    .messageType(MessageType.SYSTEM)
                    .build();
            sysMsg = messageRepository.save(sysMsg);

            conversation.setLastMessageContent(friendlyPreview);
            conversation.setLastMessageAt(sysMsg.getCreatedAt() != null ? sysMsg.getCreatedAt() : LocalDateTime.now());
            conversationRepository.save(conversation);

            User sender = userRepository.findById(senderUuid).orElse(null);
            String senderName = sender != null ? sender.getDisplayName() : "Hệ thống";
            String senderAvatar = sender != null ? sender.getAvatarUrl() : null;

            MessageDto dto = MessageDto.from(sysMsg, senderName, senderAvatar);
            messagingTemplate.convertAndSend("/topic/chat/" + conversation.getId(), dto);
            log.info("📞 [CallLogMessageService] Đã gửi thẻ cuộc gọi '{}' vào hội thoại {}", structuredContent, conversation.getId());
        } catch (Exception e) {
            log.warn("⚠️ [CallLogMessageService] Không thể ghi thẻ cuộc gọi vào box chat: {}", e.getMessage());
        }
    }

    private Optional<Conversation> resolveConversation(CallSession session) {
        if (session.getConversationId() != null) {
            return conversationRepository.findById(session.getConversationId());
        }
        if (Boolean.TRUE.equals(session.getIsGroup()) && session.getRoomId() != null) {
            try {
                return conversationRepository.findById(UUID.fromString(session.getRoomId()));
            } catch (IllegalArgumentException ignored) {
                return Optional.empty();
            }
        }
        if (session.getInitiatorId() == null || session.getReceiverId() == null) {
            return Optional.empty();
        }
        try {
            UUID user1 = UUID.fromString(session.getInitiatorId());
            UUID user2 = UUID.fromString(session.getReceiverId());
            Optional<Conversation> conv = conversationRepository
                    .findDirectConversationBetweenUsers(ConversationType.DIRECT, user1, user2);
            if (conv.isEmpty()) {
                conv = conversationRepository
                        .findDirectConversationBetweenUsers(ConversationType.DIRECT, user2, user1);
            }
            return conv;
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private UUID resolveInitiatorUuid(CallSession session, UUID fallbackConversationId) {
        if (session.getInitiatorId() != null) {
            try {
                return UUID.fromString(session.getInitiatorId());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return fallbackConversationId;
    }

    private String buildFriendlyPreview(CallType type, CallStatus status, long durationSeconds, boolean isGroup) {
        String prefix = type == CallType.VIDEO
                ? (isGroup ? "Cuộc gọi video nhóm" : "Cuộc gọi video")
                : (isGroup ? "Cuộc gọi thoại nhóm" : "Cuộc gọi thoại");

        return switch (status) {
            case MISSED -> prefix + " nhỡ";
            case REJECTED -> prefix + " bị từ chối";
            case CANCELLED -> prefix + " đã hủy";
            case BUSY -> prefix + " (đang bận)";
            default -> {
                if (durationSeconds > 0) {
                    long mins = durationSeconds / 60;
                    long secs = durationSeconds % 60;
                    yield String.format("%s • %02d:%02d", prefix, mins, secs);
                }
                yield prefix + " đã kết thúc";
            }
        };
    }
}
