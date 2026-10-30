package com.team17.chatapp.whiteboard.controller;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.whiteboard.dto.WhiteboardEvent;
import com.team17.chatapp.whiteboard.dto.WhiteboardCursorDto;
import com.team17.chatapp.whiteboard.entity.WhiteboardData;
import com.team17.chatapp.whiteboard.dto.WhiteboardShapeDto;
import com.team17.chatapp.whiteboard.service.WhiteboardService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Controller
@RequiredArgsConstructor
public class WhiteboardWebSocketController {

    private static final long MEMBER_CACHE_TTL_MS = 30_000L;

    private record CachedMember(UUID userId, String displayName, long expiresAt) {
        boolean isExpired(long now) {
            return now >= expiresAt;
        }
    }

    private final WhiteboardService whiteboardService;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final Map<String, CachedMember> memberCache = new ConcurrentHashMap<>();

    @MessageMapping("/whiteboard/{sessionId}/draw")
    public void handleDrawing(
            @DestinationVariable UUID sessionId,
            @Payload WhiteboardEvent event,
            Principal principal) {
        if (principal == null || principal.getName() == null) {
            throw new AppException("Cần đăng nhập để vẽ trên bảng", HttpStatus.UNAUTHORIZED);
        }
        User user = userRepository.findByEmail(principal.getName())
                .orElseThrow(() -> new AppException("Người dùng không tồn tại", HttpStatus.UNAUTHORIZED));
        whiteboardService.requireSessionMember(sessionId, user.getId());
        validateEvent(event);

        WhiteboardEvent trustedEvent = event;
        if (event.action() == WhiteboardEvent.Action.DRAW) {
            var shape = event.shape();
            trustedEvent = new WhiteboardEvent(
                    event.action(),
                    new WhiteboardShapeDto(
                            shape.id(), shape.type(), shape.points(), shape.strokeColor(), shape.strokeWidth(),
                            user.getId(), user.getDisplayName(), shape.text(), shape.fontSize(), shape.fillColor()),
                    event.shapes(),
                    event.shapeId(),
                    event.point(),
                    event.eraserSize());
        }
        whiteboardService.applyEvent(sessionId, user.getId(), trustedEvent);
        messagingTemplate.convertAndSend("/topic/whiteboard/" + sessionId, trustedEvent);
    }

    @MessageMapping("/whiteboard/{sessionId}/preview")
    public void handlePreview(
            @DestinationVariable UUID sessionId,
            @Payload WhiteboardEvent event,
            Principal principal) {
        CachedMember member = resolveSessionMemberCached(sessionId, principal);
        if (event == null || event.action() != WhiteboardEvent.Action.DRAW
                || event.shape() == null || !event.shape().isValid()) {
            return;
        }
        var shape = event.shape();
        WhiteboardEvent trustedEvent = new WhiteboardEvent(
                WhiteboardEvent.Action.DRAW,
                new WhiteboardShapeDto(
                        shape.id(), shape.type(), shape.points(), shape.strokeColor(), shape.strokeWidth(),
                        member.userId(), member.displayName(), shape.text(), shape.fontSize(), shape.fillColor()),
                null,
                null,
                null,
                null);
        messagingTemplate.convertAndSend("/topic/whiteboard/" + sessionId, trustedEvent);
    }

    @MessageMapping("/whiteboard/{sessionId}/clear")
    public void handleClear(@DestinationVariable UUID sessionId, Principal principal) {
        User user = getAuthenticatedUser(principal);
        whiteboardService.requireSessionMember(sessionId, user.getId());
        whiteboardService.clearSession(sessionId, user.getId());
        messagingTemplate.convertAndSend(
                "/topic/whiteboard/" + sessionId,
                new WhiteboardEvent(WhiteboardEvent.Action.CLEAR, null, null, null, null, 0.0));
    }

    @MessageMapping("/whiteboard/{sessionId}/cursor")
    public void handleCursor(
            @DestinationVariable UUID sessionId,
            @Payload WhiteboardCursorDto cursor,
            Principal principal) {
        CachedMember member = resolveSessionMemberCached(sessionId, principal);
        if (cursor == null || cursor.point() == null || !cursor.point().isValid()) {
            throw new AppException("Vị trí con trỏ không hợp lệ", HttpStatus.BAD_REQUEST);
        }
        String color = String.format("#%06X", (member.userId().hashCode() & 0xFFFFFF));
        messagingTemplate.convertAndSend(
                "/topic/whiteboard/" + sessionId + "/cursors",
                new WhiteboardCursorDto(member.userId(), cursor.point(), member.displayName(), color));
    }

    private CachedMember resolveSessionMemberCached(UUID sessionId, Principal principal) {
        if (principal == null || principal.getName() == null) {
            throw new AppException("Cần đăng nhập để vẽ trên bảng", HttpStatus.UNAUTHORIZED);
        }
        String cacheKey = principal.getName() + ":" + sessionId;
        long now = System.currentTimeMillis();
        CachedMember cached = memberCache.get(cacheKey);
        if (cached != null && !cached.isExpired(now)) {
            return cached;
        }
        User user = userRepository.findByEmail(principal.getName())
                .orElseThrow(() -> new AppException("Người dùng không tồn tại", HttpStatus.UNAUTHORIZED));
        whiteboardService.requireSessionMember(sessionId, user.getId());
        CachedMember fresh = new CachedMember(user.getId(), user.getDisplayName(), now + MEMBER_CACHE_TTL_MS);
        memberCache.put(cacheKey, fresh);
        return fresh;
    }

    private void validateEvent(WhiteboardEvent event) {
        if (event == null || event.action() == null) {
            throw new AppException("Sự kiện bảng vẽ không hợp lệ", HttpStatus.BAD_REQUEST);
        }
        switch (event.action()) {
            case DRAW -> {
                if (event.shape() == null || !event.shape().isValid()) {
                    throw new AppException("Nét vẽ không hợp lệ", HttpStatus.BAD_REQUEST);
                }
            }
            case ERASE -> {
                if (event.point() == null || !event.point().isValid()
                        || event.eraserSize() == null || !Double.isFinite(event.eraserSize())
                        || event.eraserSize() < 1 || event.eraserSize() > 200) {
                    throw new AppException("Thao tác tẩy không hợp lệ", HttpStatus.BAD_REQUEST);
                }
            }
            case UNDO -> {
                if (event.shapeId() == null) {
                    throw new AppException("Không tìm thấy nét cần hoàn tác", HttpStatus.BAD_REQUEST);
                }
            }
            case REDO -> {
                if (event.shape() == null || !event.shape().isValid()) {
                    throw new AppException("Nét vẽ làm lại không hợp lệ", HttpStatus.BAD_REQUEST);
                }
            }
            case RESTORE -> {
                if (event.shapes() == null || event.shapes().size() > 10000
                        || event.shapes().stream().anyMatch(shape -> shape == null || !shape.isValid())
                        || event.shapes().stream().filter(shape -> shape.points() != null)
                        .mapToLong(shape -> shape.points().size()).sum() > 100000) {
                    throw new AppException("Lịch sử bảng vẽ không hợp lệ", HttpStatus.BAD_REQUEST);
                }
            }
            case MOVE -> {
                if (event.shapeId() == null || event.point() == null || !event.point().isValid()) {
                    throw new AppException("Vị trí văn bản không hợp lệ", HttpStatus.BAD_REQUEST);
                }
            }
            case CLEAR -> {
            }
        }
    }

    private User getAuthenticatedUser(Principal principal) {
        if (principal == null || principal.getName() == null) {
            throw new AppException("Cần đăng nhập để vẽ trên bảng", HttpStatus.UNAUTHORIZED);
        }
        return userRepository.findByEmail(principal.getName())
                .orElseThrow(() -> new AppException("Người dùng không tồn tại", HttpStatus.UNAUTHORIZED));
    }
}
