package com.team17.chatapp.controller;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.calling.dto.CallHistoryDto;
import com.team17.chatapp.calling.dto.PagedCallHistoryDto;
import com.team17.chatapp.calling.dto.CallStatsDto;
import com.team17.chatapp.calling.dto.IceServerDto;
import com.team17.chatapp.calling.entity.CallSession;
import com.team17.chatapp.calling.entity.CallType;
import com.team17.chatapp.calling.service.CallService;
import com.team17.chatapp.calling.service.GroupCallLifecycleService;
import com.team17.chatapp.chat.entity.Conversation;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.chat.repository.ConversationRepository;
import com.team17.chatapp.common.ApiResponse;
import com.team17.chatapp.config.IceServerConfigProperties;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.websocket.dto.SignalMessage;
import com.team17.chatapp.websocket.dto.SignalType;
import com.team17.chatapp.websocket.service.UserSessionRegistry;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import java.security.Principal;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Controller điều phối toàn bộ tín hiệu Signaling WebRTC qua WebSocket STOMP
 * Hỗ trợ cuộc gọi 1-1 và phòng họp đa người dùng (Mesh Call).
 */
@Slf4j
@Controller
@RequiredArgsConstructor
@Tag(name = "Calling", description = "Trạng thái và thông tin cuộc gọi qua REST; signaling WebRTC realtime chạy qua STOMP/WebSocket.")
public class SignalingController {

    private final SimpMessagingTemplate messagingTemplate;
    private final UserSessionRegistry sessionRegistry;
    private final CallService callService;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private GroupCallLifecycleService groupCallLifecycleService;

    @Autowired(required = false)
    private IceServerConfigProperties iceServerConfigProperties;

    @Autowired(required = false)
    private ConversationRepository conversationRepository;

    @Autowired(required = false)
    private ConversationMemberRepository conversationMemberRepository;

    /**
     * Endpoint kiểm tra kết nối hai chiều (Heartbeat Ping-Pong)
     * Client gửi lên: /app/ping
     * Client nhận lại: /user/queue/signals
     */
    @MessageMapping("/ping")
    @SendToUser("/queue/signals")
    public SignalMessage handlePing(Principal principal, SimpMessageHeaderAccessor headerAccessor) {
        String username = (principal != null) ? principal.getName() : "Anonymous";
        String sessionId = headerAccessor.getSessionId();

        log.info("💓 [WebSocket Ping] Nhận PING từ user='{}', session='{}'", username, sessionId);

        return SignalMessage.builder()
                .type(SignalType.PONG)
                .senderId("SERVER")
                .receiverId(username)
                .payload(Map.of(
                        "message", "PONG from Spring Boot Signaling Server",
                        "activeSessions", sessionRegistry.getTotalActiveSessions(),
                        "serverTime", Instant.now().toString()
                ))
                .timestamp(Instant.now())
                .build();
    }

    /**
     * Chuyển tiếp tín hiệu WebRTC 1-1 (Offer, Answer, ICE Candidate, Call Invite/Reject/Cancel/Timeout/End)
     * Tự động lưu và cập nhật trạng thái cuộc gọi vào Database.
     * Client gửi lên: /app/call/signal
     */
    @MessageMapping("/call/signal")
    public void handleP2PSignal(@Payload SignalMessage message, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            log.warn("⚠️ Từ chối tín hiệu P2P do chưa xác thực Principal!");
            return;
        }
        String sender = resolveToUserId(principal.getName());
        message.setSenderId(sender);

        log.info("📞 [WebRTC Signal 1-1] Loại '{}' từ '{}' -> '{}' (Room: '{}')",
                message.getType(), sender, message.getReceiverId(), message.getRoomId());

        if (message.getReceiverId() == null || message.getReceiverId().isBlank()) {
            log.warn("⚠️ Không thể chuyển tiếp tín hiệu do thiếu receiverId!");
            return;
        }

        String senderDbId = resolveToUserId(sender);
        String receiverDbId = resolveToUserId(message.getReceiverId());

        String roomId = (message.getRoomId() != null && !message.getRoomId().isBlank())
                ? message.getRoomId()
                : (sender.compareTo(message.getReceiverId()) < 0 
                    ? sender + "_" + message.getReceiverId() 
                    : message.getReceiverId() + "_" + sender);
        message.setRoomId(roomId);

        CallType resolvedCallType = (message.getCallType() != null) ? message.getCallType() : CallType.AUDIO;

        // Xử lý kiểm tra người nhận có đang bận nghe máy không khi nhận lời mời CALL_INVITE
        if (message.getType() == SignalType.CALL_INVITE) {
            log.info("📞 [WebRTC Invite] Khởi tạo cuộc gọi ({}) từ '{}' tới '{}' (Room: '{}')",
                    resolvedCallType, sender, message.getReceiverId(), roomId);

            if (callService.isUserInCall(receiverDbId)) {
                log.warn("📴 [WebRTC Signal 1-1] Người nhận '{}' đang bận trong cuộc gọi khác!", message.getReceiverId());
                
                // Ghi nhận cuộc gọi bận vào CSDL
                callService.initiateCall(senderDbId, receiverDbId, roomId, resolvedCallType);
                callService.markCallBusy(roomId);

                // Gửi thông báo CALL_BUSY ngược lại cho người gọi
                SignalMessage busyMessage = SignalMessage.builder()
                        .type(SignalType.CALL_BUSY)
                        .senderId("SERVER")
                        .senderName("Hệ thống")
                        .receiverId(sender)
                        .roomId(roomId)
                        .callType(resolvedCallType)
                        .payload(Map.of(
                                "reason", "Người nhận hiện đang trong cuộc gọi khác",
                                "busyUser", message.getReceiverId()
                        ))
                        .timestamp(Instant.now())
                        .build();

                sendSignalToUser(sender, busyMessage);
                return;
            }
        }

        // Tự động ghi nhận và đồng bộ vòng đời cuộc gọi vào Database
        if (message.getType() != null) {
            switch (message.getType()) {
                case CALL_INVITE -> callService.initiateCall(
                        senderDbId,
                        receiverDbId,
                        roomId,
                        resolvedCallType
                );
                case CALL_ACCEPT -> callService.acceptCall(roomId, senderDbId);
                case CALL_REJECT -> callService.rejectCall(roomId);
                case CALL_CANCEL -> callService.cancelCall(roomId);
                case CALL_TIMEOUT -> callService.timeoutCall(roomId);
                case CALL_END -> callService.endCall(roomId);
                case CAMERA_TOGGLE, MIC_TOGGLE, DEVICE_CHANGE, SCREEN_SHARE_START, SCREEN_SHARE_STOP, ICE_RESTART -> {
                    log.info("🎛️ [WebRTC Control] User '{}' gửi tín hiệu {} (Payload: {}, Room: '{}')",
                            sender, message.getType(), message.getPayload(), roomId);
                }
                default -> { /* Offer, Answer, ICE Candidate chỉ chuyển tiếp qua lại */ }
            }
        }

        // Chuyển tiếp tới đúng hàng đợi riêng của người nhận (cả Email lẫn UUID nếu có)
        sendSignalToUser(message.getReceiverId(), message);
    }

    /**
     * Chuyển tiếp bản tin signaling tới tất cả các định danh của user (UUID và Email)
     * Đảm bảo dù WebSocket session đăng ký theo định dạng nào cũng nhận được 100%.
     */
    private void sendSignalToUser(String targetIdentifier, SignalMessage message) {
        if (targetIdentifier == null || targetIdentifier.isBlank()) {
            return;
        }

        Set<String> destinations = new HashSet<>();
        destinations.add(targetIdentifier);

        try {
            UUID uuid = UUID.fromString(targetIdentifier);
            if (userRepository != null) {
                userRepository.findById(uuid).ifPresent(u -> {
                    if (u.getEmail() != null) destinations.add(u.getEmail());
                    destinations.add(u.getId().toString());
                });
            }
        } catch (IllegalArgumentException ignored) {
            if (userRepository != null) {
                userRepository.findByEmail(targetIdentifier.trim().toLowerCase()).ifPresent(u -> {
                    if (u.getEmail() != null) destinations.add(u.getEmail());
                    destinations.add(u.getId().toString());
                });
            }
        }

        for (String dest : destinations) {
            log.info("📡 [WebRTC Forward] Chuyển tiếp signal '{}' tới user='{}' (Room: '{}')",
                    message.getType(), dest, message.getRoomId());
            messagingTemplate.convertAndSendToUser(dest, "/queue/signals", message);
        }
    }

    /**
     * Chuẩn hóa định danh người dùng về UUID nếu là email
     */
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

    /**
     * Người dùng tham gia vào phòng họp nhóm (Mesh Video Call, tối đa 5 người)
     * Client gửi lên: /app/call/join
     */
    @MessageMapping("/call/join")
    public void handleJoinRoom(@Payload SignalMessage message, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            log.warn("⚠️ Từ chối tham gia phòng gọi do chưa xác thực Principal!");
            return;
        }
        String userId = resolveToUserId(principal.getName());
        String roomId = message.getRoomId();

        if (roomId == null || roomId.isBlank() || userId == null || userId.isBlank()) {
            log.warn("⚠️ Bỏ qua yêu cầu join do thiếu roomId hoặc userId!");
            return;
        }

        if (!isAuthorizedForRoom(roomId, userId)) {
            log.warn("🚫 User '{}' không có quyền tham gia phòng gọi '{}'", userId, roomId);
            return;
        }

        Set<String> currentInRoom = sessionRegistry.getRoomParticipants(roomId);
        if (!currentInRoom.contains(userId) && sessionRegistry.isRoomFull(roomId)) {
            log.warn("🚫 [Mesh Call] Phòng '{}' đã đầy ({}/{} người). Từ chối user '{}'.",
                    roomId, currentInRoom.size(), UserSessionRegistry.MAX_ROOM_PARTICIPANTS, userId);

            SignalMessage roomFullMsg = SignalMessage.builder()
                    .type(SignalType.ROOM_FULL)
                    .senderId("SERVER")
                    .receiverId(userId)
                    .roomId(roomId)
                    .payload(Map.of(
                            "reason", "Phòng họp đã đạt giới hạn tối đa " + UserSessionRegistry.MAX_ROOM_PARTICIPANTS + " thành viên",
                            "maxParticipants", UserSessionRegistry.MAX_ROOM_PARTICIPANTS
                    ))
                    .timestamp(Instant.now())
                    .build();

            sendSignalToUser(userId, roomFullMsg);
            return;
        }

        // Lấy danh sách thành viên đang có mặt trước khi thêm người mới
        Set<String> existingMemberIds = new HashSet<>(currentInRoom);
        existingMemberIds.remove(userId);

        sessionRegistry.joinRoom(roomId, userId);

        String groupName = resolveGroupName(roomId);
        CallType groupCallType = message.getCallType() != null ? message.getCallType() : CallType.VIDEO;
        if (callService != null) {
            callService.recordGroupCallJoin(roomId, userId, groupName, groupCallType);
        }

        List<Map<String, String>> existingProfiles = existingMemberIds.stream()
                .map(this::buildParticipantProfile)
                .collect(Collectors.toList());

        Map<String, String> joinedProfile = buildParticipantProfile(userId);
        if (message.getSenderName() != null && !message.getSenderName().isBlank()) {
            joinedProfile.put("displayName", message.getSenderName());
        }

        // 1. Phản hồi cho người vừa vào danh sách những người ĐANG CÓ MẶT trong phòng
        String activeScreenSharer = sessionRegistry.getRoomScreenSharer(roomId);
        Map<String, Object> joinPayload = new HashMap<>();
        joinPayload.put("participants", existingProfiles);
        joinPayload.put("maxParticipants", UserSessionRegistry.MAX_ROOM_PARTICIPANTS);
        joinPayload.put("activeScreenSharerId", activeScreenSharer != null ? activeScreenSharer : "");

        SignalMessage existingUsersMsg = SignalMessage.builder()
                .type(SignalType.JOIN_ROOM)
                .senderId("SERVER")
                .roomId(roomId)
                .receiverId(userId)
                .payload(joinPayload)
                .timestamp(Instant.now())
                .build();

        sendSignalToUser(userId, existingUsersMsg);

        // 2. Broadcast thông báo cho CÁC THÀNH VIÊN KHÁC trong phòng biết có người mới vào
        SignalMessage userJoinedBroadcast = SignalMessage.builder()
                .type(SignalType.USER_JOINED)
                .senderId(userId)
                .senderName(joinedProfile.get("displayName"))
                .roomId(roomId)
                .payload(Map.of(
                        "joinedUserId", userId,
                        "participant", joinedProfile
                ))
                .timestamp(Instant.now())
                .build();

        messagingTemplate.convertAndSend("/topic/call/room/" + roomId, userJoinedBroadcast);

        // Nếu là người đầu tiên mở cuộc gọi nhóm, gửi thông báo cuộc gọi đến tới các thành viên khác
        if (existingMemberIds.isEmpty() && conversationMemberRepository != null) {
            try {
                UUID roomUuid = UUID.fromString(roomId);
                for (var member : conversationMemberRepository.findByConversationId(roomUuid)) {
                    if (member.getUserId() == null) continue;
                    String memberId = member.getUserId().toString();
                    if (memberId.equals(userId)) continue;
                    if (callService != null && callService.isUserInCall(memberId)) continue;

                    Map<String, Object> invitePayload = new HashMap<>();
                    invitePayload.put("isGroup", true);
                    invitePayload.put("groupName", groupName);
                    invitePayload.put("avatarUrl", joinedProfile.getOrDefault("avatarUrl", ""));

                    SignalMessage groupInviteMsg = SignalMessage.builder()
                            .type(SignalType.CALL_INVITE)
                            .senderId(userId)
                            .senderName(joinedProfile.get("displayName"))
                            .receiverId(memberId)
                            .roomId(roomId)
                            .callType(groupCallType)
                            .payload(invitePayload)
                            .timestamp(Instant.now())
                            .build();

                    sendSignalToUser(memberId, groupInviteMsg);
                }
            } catch (IllegalArgumentException ignored) {
                // roomId không phải UUID hợp lệ
            }
        }
    }

    /**
     * Người dùng rời khỏi phòng họp nhóm
     * Client gửi lên: /app/call/leave
     */
    @MessageMapping("/call/leave")
    public void handleLeaveRoom(@Payload SignalMessage message, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return;
        }
        String userId = resolveToUserId(principal.getName());
        String roomId = message.getRoomId();

        if (roomId == null || roomId.isBlank() || userId == null || !isAuthorizedForRoom(roomId, userId)) {
            return;
        }

        sessionRegistry.clearRoomScreenSharer(roomId, userId);
        sessionRegistry.leaveRoom(roomId, userId);

        boolean roomEmpty = sessionRegistry.getRoomParticipantCount(roomId) == 0;
        if (callService != null) {
            callService.recordGroupCallLeave(roomId, userId, roomEmpty);
        }

        // Broadcast thông báo cho phòng họp người dùng đã rời đi
        SignalMessage userLeftBroadcast = SignalMessage.builder()
                .type(SignalType.USER_LEFT)
                .senderId(userId)
                .roomId(roomId)
                .payload(Map.of("leftUserId", userId))
                .timestamp(Instant.now())
                .build();

        messagingTemplate.convertAndSend("/topic/call/room/" + roomId, userLeftBroadcast);

        // Nếu phòng họp nhóm trống hoàn toàn, tự động tắt chuông thông báo ở các thành viên chưa bắt máy
        if (roomEmpty && conversationMemberRepository != null) {
            try {
                UUID roomUuid = UUID.fromString(roomId);
                for (var member : conversationMemberRepository.findByConversationId(roomUuid)) {
                    if (member.getUserId() == null) continue;
                    String memberId = member.getUserId().toString();
                    if (memberId.equals(userId)) continue;

                    SignalMessage cancelMsg = SignalMessage.builder()
                            .type(SignalType.CALL_CANCEL)
                            .senderId(userId)
                            .receiverId(memberId)
                            .roomId(roomId)
                            .payload(Map.of("isGroup", true))
                            .timestamp(Instant.now())
                            .build();

                    sendSignalToUser(memberId, cancelMsg);
                }
            } catch (IllegalArgumentException ignored) {
                // roomId không phải UUID hợp lệ
            }
        }

        if (roomEmpty && groupCallLifecycleService != null) {
            groupCallLifecycleService.notifyGroupCallEnded(roomId, userId);
        }
    }

    /**
     * Chuyển tiếp trạng thái Media (Bật/Tắt Mic, Camera, Chia sẻ màn hình) trong phòng họp nhóm
     * Client gửi lên: /app/call/room-signal
     */
    @MessageMapping("/call/room-signal")
    public void handleRoomMediaSignal(@Payload SignalMessage message, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return;
        }
        String userId = resolveToUserId(principal.getName());
        String roomId = message.getRoomId();

        if (roomId == null || roomId.isBlank() || userId == null || !isAuthorizedForRoom(roomId, userId)) {
            return;
        }

        if (message.getType() == SignalType.SCREEN_SHARE_START) {
            sessionRegistry.setRoomScreenSharer(roomId, userId);
        } else if (message.getType() == SignalType.SCREEN_SHARE_STOP) {
            sessionRegistry.clearRoomScreenSharer(roomId, userId);
        }

        message.setSenderId(userId);
        if (message.getTimestamp() == null) {
            message.setTimestamp(Instant.now());
        }

        log.debug("🎛️ [Mesh Room Signal] User '{}' gửi '{}' trong phòng '{}'",
                userId, message.getType(), roomId);

        messagingTemplate.convertAndSend("/topic/call/room/" + roomId, message);
    }

    private Map<String, String> buildParticipantProfile(String identifier) {
        Map<String, String> profile = new HashMap<>();
        profile.put("userId", identifier);
        profile.put("displayName", identifier);
        profile.put("avatarUrl", "");

        if (userRepository == null || identifier == null || identifier.isBlank()) {
            return profile;
        }

        Optional<User> userOpt = Optional.empty();
        try {
            userOpt = userRepository.findById(UUID.fromString(identifier));
        } catch (IllegalArgumentException ignored) {
            userOpt = userRepository.findByEmail(identifier.trim().toLowerCase());
        }

        userOpt.ifPresent(u -> {
            profile.put("displayName", u.getDisplayName());
            if (u.getAvatarUrl() != null) {
                profile.put("avatarUrl", u.getAvatarUrl());
            }
        });
        return profile;
    }

    private String resolveGroupName(String roomId) {
        if (conversationRepository == null || roomId == null || roomId.isBlank()) {
            return "Cuộc họp nhóm";
        }
        try {
            return conversationRepository.findById(UUID.fromString(roomId))
                    .map(Conversation::getName)
                    .filter(name -> name != null && !name.isBlank())
                    .orElse("Cuộc họp nhóm");
        } catch (IllegalArgumentException ignored) {
            return "Cuộc họp nhóm";
        }
    }

    /**
     * REST Endpoint cấp phát danh sách STUN/TURN ICE Servers động cho WebRTC Client
     */
    @ResponseBody
    @GetMapping("/api/call/ice-servers")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getIceServers() {
        List<IceServerDto> servers = (iceServerConfigProperties != null)
                ? iceServerConfigProperties.toIceServerDtos()
                : List.of(IceServerDto.builder()
                        .urls(List.of("stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"))
                        .build());
        return ResponseEntity.ok(ApiResponse.success(Map.of("iceServers", servers)));
    }

    /**
     * REST Endpoint kiểm tra sức khỏe và trạng thái Signaling Server
     */
    @ResponseBody
    @GetMapping("/api/call/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getCallServerStatus() {
        Map<String, Object> statusData = Map.of(
                "status", "UP",
                "activeWebsocketSessions", sessionRegistry.getTotalActiveSessions(),
                "serverTime", Instant.now().toString()
        );
        return ResponseEntity.ok(ApiResponse.success(statusData));
    }

    /**
     * REST Endpoint kiểm tra phiên cuộc gọi đang hoạt động của người dùng
     */
    @ResponseBody
    @GetMapping("/api/call/active-session")
    public ResponseEntity<ApiResponse<CallSession>> getActiveSession(
            @RequestParam(required = false) String userId,
            Principal principal) {
        String authName = requireAuthenticatedPrincipalName(principal);
        if (userId != null && !userId.isBlank()) {
            assertSelfAccess(principal, userId);
        }

        String queryUserId = resolveToUserId(authName);
        Optional<CallSession> active = callService.getActiveSession(queryUserId);
        return ResponseEntity.ok(ApiResponse.success(active.orElse(null)));
    }

    /**
     * REST Endpoint kiểm tra xem người dùng có đang bận cuộc gọi không
     */
    @ResponseBody
    @GetMapping("/api/call/is-busy/{userId}")
    public ResponseEntity<ApiResponse<Boolean>> isUserBusy(@PathVariable String userId) {
        boolean busy = callService.isUserInCall(userId);
        return ResponseEntity.ok(ApiResponse.success(busy));
    }

    /**
     * REST Endpoint lấy danh sách thành viên đang ở trong một phòng gọi
     */
    @ResponseBody
    @GetMapping("/api/call/rooms/{roomId}/participants")
    public ResponseEntity<ApiResponse<Set<String>>> getRoomParticipants(
            @PathVariable String roomId,
            Principal principal) {
        String authUserId = resolveToUserId(requireAuthenticatedPrincipalName(principal));
        if (!isAuthorizedForRoom(roomId, authUserId)) {
            throw new AppException("Bạn không có quyền xem thành viên phòng gọi này", HttpStatus.FORBIDDEN);
        }
        Set<String> participants = sessionRegistry.getRoomParticipants(roomId);
        return ResponseEntity.ok(ApiResponse.success(participants));
    }

    /**
     * REST Endpoint thống kê lịch sử cuộc gọi tổng hợp của người dùng
     */
    @ResponseBody
    @GetMapping("/api/call/stats/{userId}")
    public ResponseEntity<ApiResponse<CallStatsDto>> getCallStats(
            @PathVariable String userId,
            Principal principal) {
        assertSelfAccess(principal, userId);
        String normalizedUserId = resolveToUserId(principal.getName());
        CallStatsDto stats = callService.getCallStats(normalizedUserId);
        return ResponseEntity.ok(ApiResponse.success(stats));
    }

    /**
     * REST Endpoint lấy lịch sử cuộc gọi của người dùng (Call Logs) kèm bộ lọc & thống kê nhóm
     */
    @ResponseBody
    @GetMapping("/api/call/history/{userId}")
    public ResponseEntity<ApiResponse<PagedCallHistoryDto>> getCallHistory(
            @PathVariable String userId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Principal principal) {
        assertSelfAccess(principal, userId);
        String currentUserIdStr = resolveToUserId(principal.getName());
        Page<CallSession> historyPage = callService.getCallHistoryPage(
                currentUserIdStr, type, status, q, page, size
        );
        List<CallSession> history = historyPage.getContent();

        Set<UUID> userUuids = new HashSet<>();
        Set<String> emails = new HashSet<>();
        for (CallSession session : history) {
            collectIdentifier(session.getInitiatorId(), userUuids, emails);
            collectIdentifier(session.getReceiverId(), userUuids, emails);
        }

        Map<String, User> userMap = new HashMap<>();
        if (userRepository != null) {
            if (!userUuids.isEmpty()) {
                userRepository.findAllById(userUuids).forEach(u -> {
                    userMap.put(u.getId().toString(), u);
                    if (u.getEmail() != null) userMap.put(u.getEmail().toLowerCase(), u);
                });
            }
            for (String email : emails) {
                if (!userMap.containsKey(email)) {
                    userRepository.findByEmail(email).ifPresent(u -> {
                        userMap.put(u.getId().toString(), u);
                        userMap.put(email, u);
                    });
                }
            }
        }

        List<CallHistoryDto> dtoList = history.stream().map(session -> {
            User initiator = session.getInitiatorId() != null ? userMap.get(session.getInitiatorId()) : null;
            User receiver = session.getReceiverId() != null ? userMap.get(session.getReceiverId()) : null;
            boolean isGroup = Boolean.TRUE.equals(session.getIsGroup());

            boolean isCaller = session.getInitiatorId() != null && (
                    session.getInitiatorId().equalsIgnoreCase(userId)
                            || session.getInitiatorId().equalsIgnoreCase(currentUserIdStr));

            User otherUser = isCaller ? receiver : initiator;
            String otherId = isGroup
                    ? session.getRoomId()
                    : (isCaller ? session.getReceiverId() : session.getInitiatorId());
            String otherName = isGroup
                    ? (session.getGroupName() != null ? session.getGroupName() : "Cuộc họp nhóm")
                    : (otherUser != null ? otherUser.getDisplayName() : otherId);

            return CallHistoryDto.builder()
                    .id(session.getId())
                    .conversationId(session.getConversationId())
                    .initiatorId(session.getInitiatorId())
                    .initiatorName(initiator != null ? initiator.getDisplayName() : session.getInitiatorId())
                    .initiatorAvatar(initiator != null ? initiator.getAvatarUrl() : null)
                    .receiverId(session.getReceiverId())
                    .receiverName(receiver != null ? receiver.getDisplayName() : session.getReceiverId())
                    .receiverAvatar(receiver != null ? receiver.getAvatarUrl() : null)
                    .otherUserId(otherId)
                    .otherUserName(otherName)
                    .otherUserAvatar(isGroup ? null : (otherUser != null ? otherUser.getAvatarUrl() : null))
                    .roomId(session.getRoomId())
                    .callType(session.getCallType())
                    .status(session.getStatus())
                    .startedAt(session.getStartedAt())
                    .endedAt(session.getEndedAt())
                    .durationSeconds(session.getDurationSeconds())
                    .createdAt(session.getCreatedAt())
                    .isGroup(isGroup)
                    .groupName(session.getGroupName())
                    .participantCount(isGroup ? callService.getParticipantCount(session.getId()) : 2)
                    .build();
        }).collect(Collectors.toList());

        PagedCallHistoryDto response = PagedCallHistoryDto.builder()
                .content(dtoList)
                .page(historyPage.getNumber())
                .size(historyPage.getSize())
                .totalElements(historyPage.getTotalElements())
                .totalPages(historyPage.getTotalPages())
                .build();
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    private String requireAuthenticatedPrincipalName(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new AppException("Chưa đăng nhập", HttpStatus.UNAUTHORIZED);
        }
        return principal.getName();
    }

    private void assertSelfAccess(Principal principal, String requestedUserId) {
        String authName = requireAuthenticatedPrincipalName(principal);
        if (requestedUserId == null || requestedUserId.isBlank()) {
            return;
        }
        String authUserId = resolveToUserId(authName);
        String targetUserId = resolveToUserId(requestedUserId);
        if (!authName.equalsIgnoreCase(requestedUserId) && !authUserId.equalsIgnoreCase(targetUserId)) {
            throw new AppException("Bạn không có quyền truy cập thông tin cuộc gọi của người dùng khác", HttpStatus.FORBIDDEN);
        }
    }

    private boolean isAuthorizedForRoom(String roomId, String userId) {
        if (conversationMemberRepository == null) {
            return true;
        }
        try {
            UUID roomUuid = UUID.fromString(roomId);
            UUID userUuid = UUID.fromString(userId);
            return conversationMemberRepository.existsByConversationIdAndUserId(roomUuid, userUuid);
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private void collectIdentifier(String id, Set<UUID> uuids, Set<String> emails) {
        if (id == null || id.isBlank()) return;
        try {
            uuids.add(UUID.fromString(id));
        } catch (IllegalArgumentException e) {
            emails.add(id.trim().toLowerCase());
        }
    }
}
