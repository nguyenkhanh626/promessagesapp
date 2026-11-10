package com.team17.chatapp.websocket;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.security.JwtTokenProvider;
import com.team17.chatapp.websocket.interceptor.AuthChannelInterceptor;
import com.team17.chatapp.websocket.interceptor.StompSubscriptionAuthorizationInterceptor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.util.Collections;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WebSocketSecurityTest {

    @Mock
    private JwtTokenProvider jwtTokenProvider;

    @Mock
    private UserRepository userRepository;

    @Mock
    private ConversationMemberRepository conversationMemberRepository;

    @Mock
    private MessageChannel messageChannel;

    @InjectMocks
    private AuthChannelInterceptor authChannelInterceptor;

    @InjectMocks
    private StompSubscriptionAuthorizationInterceptor subscriptionInterceptor;

    @Test
    @DisplayName("CONNECT với dev header 'user' không có Bearer JWT -> Bị từ chối AccessDeniedException")
    void connect_DevUserHeaderWithoutJwt_ThrowsAccessDenied() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("user", "victim@example.com");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        assertThrows(AccessDeniedException.class, () -> authChannelInterceptor.preSend(msg, messageChannel));
    }

    @Test
    @DisplayName("CONNECT với JWT không hợp lệ -> Bị từ chối AccessDeniedException")
    void connect_InvalidJwt_ThrowsAccessDenied() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("Authorization", "Bearer invalid.jwt.token");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        when(jwtTokenProvider.validateToken("invalid.jwt.token")).thenReturn(false);

        assertThrows(AccessDeniedException.class, () -> authChannelInterceptor.preSend(msg, messageChannel));
    }

    @Test
    @DisplayName("CONNECT với JWT hợp lệ -> Cho phép và gắn Principal")
    void connect_ValidJwt_SetsPrincipal() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
        accessor.setNativeHeader("Authorization", "Bearer valid.jwt.token");
        accessor.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        when(jwtTokenProvider.validateToken("valid.jwt.token")).thenReturn(true);
        when(jwtTokenProvider.getUsernameFromToken("valid.jwt.token")).thenReturn("user@example.com");

        Message<?> result = authChannelInterceptor.preSend(msg, messageChannel);
        assertNotNull(result);
        assertNotNull(accessor.getUser());
        assertEquals("user@example.com", accessor.getUser().getName());
    }

    @Test
    @DisplayName("SUBSCRIBE không có Principal -> Bị từ chối AccessDeniedException")
    void subscribe_WithoutPrincipal_ThrowsAccessDenied() {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        accessor.setDestination("/topic/chat/" + UUID.randomUUID());
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

        assertThrows(AccessDeniedException.class, () -> subscriptionInterceptor.preSend(msg, messageChannel));
    }

    @Test
    @DisplayName("SUBSCRIBE vào /topic/chat/{id} và /topic/call/room/{id} khi không phải thành viên -> Bị từ chối")
    void subscribe_NonMember_ThrowsAccessDenied() {
        UUID userId = UUID.randomUUID();
        UUID conversationId = UUID.randomUUID();
        User user = User.builder().email("user@example.com").build();
        user.setId(userId);

        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(false);

        StompHeaderAccessor chatAccessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        chatAccessor.setDestination("/topic/chat/" + conversationId);
        chatAccessor.setUser(new UsernamePasswordAuthenticationToken("user@example.com", null, Collections.emptyList()));
        Message<byte[]> chatMsg = MessageBuilder.createMessage(new byte[0], chatAccessor.getMessageHeaders());

        assertThrows(AccessDeniedException.class, () -> subscriptionInterceptor.preSend(chatMsg, messageChannel));

        StompHeaderAccessor callAccessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        callAccessor.setDestination("/topic/call/room/" + conversationId);
        callAccessor.setUser(new UsernamePasswordAuthenticationToken("user@example.com", null, Collections.emptyList()));
        Message<byte[]> callMsg = MessageBuilder.createMessage(new byte[0], callAccessor.getMessageHeaders());

        assertThrows(AccessDeniedException.class, () -> subscriptionInterceptor.preSend(callMsg, messageChannel));
    }

    @Test
    @DisplayName("SUBSCRIBE vào /topic/chat/{id}, /typing và /topic/call/room/{id} khi là thành viên -> Cho phép")
    void subscribe_Member_AllowsSubscription() {
        UUID userId = UUID.randomUUID();
        UUID conversationId = UUID.randomUUID();
        User user = User.builder().email("user@example.com").build();
        user.setId(userId);

        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);

        for (String dest : new String[]{
                "/topic/chat/" + conversationId,
                "/topic/chat/" + conversationId + "/typing",
                "/topic/call/room/" + conversationId
        }) {
            StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
            accessor.setDestination(dest);
            accessor.setUser(new UsernamePasswordAuthenticationToken("user@example.com", null, Collections.emptyList()));
            Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());

            Message<?> result = subscriptionInterceptor.preSend(msg, messageChannel);
            assertNotNull(result);
        }
    }
}
