package com.team17.chatapp.websocket.listener;

import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.calling.entity.CallSession;
import com.team17.chatapp.calling.service.CallService;
import com.team17.chatapp.calling.service.GroupCallLifecycleService;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.websocket.dto.SignalMessage;
import com.team17.chatapp.websocket.dto.SignalType;
import com.team17.chatapp.websocket.service.UserSessionRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;

import java.security.Principal;
import java.time.Instant;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Lắng nghe và xử lý các sự kiện vòng đời kết nối WebSocket STOMP
 * (Connect, Disconnect, Subscribe) và đồng bộ trạng thái Presence
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketEventListener {

    private final UserSessionRegistry sessionRegistry;
    private final PresenceService presenceService;
    private final SimpMessagingTemplate messagingTemplate;

    @Autowired(required = false)
    private GroupCallLifecycleService groupCallLifecycleService;

    @Autowired(required = false)
    private CallService callService;

    @Autowired(required = false)
    private UserRepository userRepository;

    /**
     * Sự kiện khi Client thiết lập kết nối STOMP thành công
     */
    @EventListener
    public void handleWebSocketConnectListener(SessionConnectedEvent event) {
        StompHeaderAccessor headerAccessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = headerAccessor.getSessionId();
        Principal user = headerAccessor.getUser();

        String username = (user != null) ? user.getName() : "Anonymous-" + sessionId;

        sessionRegistry.registerSession(sessionId, username);
        presenceService.handleUserConnected(username);

        log.info("🟢 [WebSocket CONNECT] Phiên mới kết nối thành công: sessionId='{}', user='{}' | Tổng sessions: {}",
                sessionId, username, sessionRegistry.getTotalActiveSessions());
    }

    /**
     * Sự kiện khi Client ngắt kết nối WebSocket (Đóng tab, mất mạng, logout)
     */
    @EventListener
    public void handleWebSocketDisconnectListener(SessionDisconnectEvent event) {
        StompHeaderAccessor headerAccessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = headerAccessor.getSessionId();

        String mappedUserId = sessionRegistry.getUserId(sessionId);
        Set<String> activeRooms = (mappedUserId != null)
                ? sessionRegistry.getRoomsByUser(mappedUserId)
                : Collections.emptySet();

        String userId = sessionRegistry.unregisterSession(sessionId);
        if (userId != null && !sessionRegistry.isUserOnline(userId)) {
            presenceService.handleUserDisconnected(userId);
            for (String roomId : activeRooms) {
                SignalMessage userLeftBroadcast = SignalMessage.builder()
                        .type(SignalType.USER_LEFT)
                        .senderId(userId)
                        .roomId(roomId)
                        .payload(Map.of("leftUserId", userId))
                        .timestamp(Instant.now())
                        .build();
                messagingTemplate.convertAndSend("/topic/call/room/" + roomId, userLeftBroadcast);
                log.info("📡 [WebSocket DISCONNECT] Đã thông báo USER_LEFT cho phòng '{}' khi '{}' mất kết nối.", roomId, userId);

                if (sessionRegistry.getRoomParticipantCount(roomId) == 0 && groupCallLifecycleService != null) {
                    groupCallLifecycleService.notifyGroupCallEnded(roomId, userId);
                }
            }

            if (callService != null) {
                String resolvedUserId = resolveToUserId(userId);
                List<CallSession> endedCalls = callService.endActiveCallsForUser(resolvedUserId);
                for (CallSession endedCall : endedCalls) {
                    String peerId = resolvedUserId.equals(endedCall.getInitiatorId())
                            ? endedCall.getReceiverId()
                            : endedCall.getInitiatorId();
                    if (peerId != null && !peerId.isBlank()) {
                        SignalMessage endMsg = SignalMessage.builder()
                                .type(SignalType.CALL_END)
                                .senderId(resolvedUserId)
                                .receiverId(peerId)
                                .roomId(endedCall.getRoomId())
                                .timestamp(Instant.now())
                                .build();
                        sendSignalToPeer(peerId, endMsg);
                    }
                }
            }
        }

        log.info("🔴 [WebSocket DISCONNECT] Phiên đã ngắt kết nối: sessionId='{}', user='{}' | Còn lại: {} sessions",
                sessionId, (userId != null ? userId : "Unknown"), sessionRegistry.getTotalActiveSessions());
    }

    /**
     * Sự kiện khi Client đăng ký (subscribe) vào một kênh
     */
    @EventListener
    public void handleSessionSubscribeEvent(SessionSubscribeEvent event) {
        StompHeaderAccessor headerAccessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = headerAccessor.getSessionId();
        String destination = headerAccessor.getDestination();
        Principal user = headerAccessor.getUser();

        String username = (user != null) ? user.getName() : "Anonymous";
        log.debug("📡 [WebSocket SUBSCRIBE] User '{}' (session: '{}') đã subscribe vào kênh: '{}'",
                username, sessionId, destination);

        // Ngay khi client hoàn tất SUBSCRIBE /topic/presence, đồng bộ và broadcast lại trạng thái hiện tại
        // để tránh race-condition lỡ mất bản tin ONLINE lúc mới bắt tay CONNECT.
        if ("/topic/presence".equals(destination) && user != null && user.getName() != null) {
            presenceService.handleUserConnected(user.getName());
        }
    }

    private String resolveToUserId(String identifier) {
        if (identifier == null || identifier.isBlank()) return identifier;
        try {
            return UUID.fromString(identifier).toString();
        } catch (IllegalArgumentException e) {
            if (userRepository != null) {
                return userRepository.findByEmail(identifier.trim().toLowerCase())
                        .map(u -> u.getId().toString())
                        .orElse(identifier);
            }
            return identifier;
        }
    }

    private void sendSignalToPeer(String peerId, SignalMessage message) {
        Set<String> destinations = new HashSet<>();
        destinations.add(peerId);
        if (userRepository != null) {
            try {
                UUID uuid = UUID.fromString(peerId);
                userRepository.findById(uuid).ifPresent(u -> {
                    if (u.getEmail() != null) destinations.add(u.getEmail());
                });
            } catch (IllegalArgumentException ignored) {
                // peerId không phải UUID, giữ nguyên định danh gốc
            }
        }
        for (String dest : destinations) {
            messagingTemplate.convertAndSendToUser(dest, "/queue/signals", message);
        }
    }
}
