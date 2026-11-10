package com.team17.chatapp.websocket.interceptor;

import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class StompSubscriptionAuthorizationInterceptor implements ChannelInterceptor {

    private static final String CHAT_TOPIC_PREFIX = "/topic/chat/";
    private static final String CALL_ROOM_TOPIC_PREFIX = "/topic/call/room/";

    private final UserRepository userRepository;
    private final ConversationMemberRepository conversationMemberRepository;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || !StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            return message;
        }

        String username = accessor.getUser() == null ? null : accessor.getUser().getName();
        if (username == null || username.isBlank()) {
            throw new AccessDeniedException("Cần đăng nhập để đăng ký kênh WebSocket");
        }

        String destination = accessor.getDestination();
        if (destination == null) {
            return message;
        }

        if (destination.startsWith(CHAT_TOPIC_PREFIX)) {
            String conversationIdRaw = destination.substring(CHAT_TOPIC_PREFIX.length()).split("/", 2)[0];
            UUID conversationId;
            try {
                conversationId = UUID.fromString(conversationIdRaw);
            } catch (IllegalArgumentException ex) {
                throw new AccessDeniedException("ID cuộc trò chuyện không hợp lệ");
            }
            boolean authorized = userRepository.findByEmail(username)
                    .filter(user -> conversationMemberRepository.existsByConversationIdAndUserId(
                            conversationId, user.getId()))
                    .isPresent();
            if (!authorized) {
                throw new AccessDeniedException("Không có quyền theo dõi cuộc trò chuyện này");
            }
        } else if (destination.startsWith(CALL_ROOM_TOPIC_PREFIX)) {
            String roomIdRaw = destination.substring(CALL_ROOM_TOPIC_PREFIX.length()).split("/", 2)[0];
            UUID roomId;
            try {
                roomId = UUID.fromString(roomIdRaw);
            } catch (IllegalArgumentException ex) {
                throw new AccessDeniedException("ID phòng gọi không hợp lệ");
            }
            boolean authorized = userRepository.findByEmail(username)
                    .filter(user -> conversationMemberRepository.existsByConversationIdAndUserId(
                            roomId, user.getId()))
                    .isPresent();
            if (!authorized) {
                throw new AccessDeniedException("Không có quyền theo dõi phòng gọi này");
            }
        }

        return message;
    }
}
