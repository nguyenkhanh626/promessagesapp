package com.team17.chatapp.friend.service;

import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.dto.FriendRealtimeEventDto;
import com.team17.chatapp.friend.dto.FriendRequestDto;
import com.team17.chatapp.friend.dto.PagedFriendsDto;
import com.team17.chatapp.friend.dto.RelationStatus;
import com.team17.chatapp.friend.dto.SendFriendRequestPayload;
import com.team17.chatapp.friend.dto.UserLookupDto;
import com.team17.chatapp.friend.entity.Friendship;
import com.team17.chatapp.friend.entity.FriendshipStatus;
import com.team17.chatapp.friend.repository.FriendshipRepository;
import com.team17.chatapp.notification.entity.NotificationType;
import com.team17.chatapp.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class FriendshipServiceImpl implements FriendshipService {

    private final FriendshipRepository friendshipRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private PresenceService presenceService;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Override
    @Transactional
    public String ensureUserHasInviteCode(User user) {
        if (user == null) return null;
        if (user.getInviteCode() != null && !user.getInviteCode().isBlank()) {
            return user.getInviteCode();
        }
        String code = generateUniqueCode();
        user.setInviteCode(code);
        userRepository.save(user);
        return code;
    }

    @Override
    @Transactional
    public String regenerateInviteCode(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException("Không tìm thấy người dùng", HttpStatus.NOT_FOUND));
        String newCode = generateUniqueCode();
        user.setInviteCode(newCode);
        userRepository.save(user);
        log.info("Đã tạo mới mã giới thiệu kết bạn cho {} -> {}", user.getEmail(), newCode);
        return newCode;
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = User.generateRandomInviteCode();
            if (!userRepository.existsByInviteCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "PM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    /**
     * Trích xuất mã giới thiệu từ chuỗi nhập bất kỳ:
     * - Mã trực tiếp: "PM-8K3N9X" hoặc "8K3N9X"
     * - URL từ mã QR: "http://localhost:3000/chat?invite=PM-8K3N9X" hoặc "promessages://friend/PM-8K3N9X"
     */
    public static String extractCleanInviteCode(String rawInput) {
        if (rawInput == null || rawInput.isBlank()) {
            return "";
        }
        String trimmed = rawInput.trim();

        // Trường hợp quét được URL chứa ?invite=...
        int inviteParamIdx = trimmed.toLowerCase(Locale.ROOT).indexOf("invite=");
        if (inviteParamIdx != -1) {
            String after = trimmed.substring(inviteParamIdx + "invite=".length());
            int ampIdx = after.indexOf('&');
            if (ampIdx != -1) {
                after = after.substring(0, ampIdx);
            }
            trimmed = after.trim();
        } else if (trimmed.contains("://")) {
            try {
                URI uri = URI.create(trimmed);
                String path = uri.getPath();
                if (path != null && !path.isBlank()) {
                    String[] segments = path.split("/");
                    trimmed = segments[segments.length - 1];
                }
            } catch (Exception ignored) {
            }
        }

        String upper = trimmed.toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
        if (!upper.startsWith("PM-") && upper.matches("^[A-Z0-9]{6,8}$")) {
            upper = "PM-" + upper;
        }
        return upper;
    }

    @Override
    @Transactional(readOnly = true)
    public UserLookupDto lookupUserByInviteInput(UUID currentUserId, String rawInput) {
        String code = extractCleanInviteCode(rawInput);
        if (code.isBlank()) {
            throw new AppException("Vui lòng nhập mã giới thiệu hoặc quét mã QR hợp lệ", HttpStatus.BAD_REQUEST);
        }

        User target = userRepository.findByInviteCodeIgnoreCase(code)
                .orElseThrow(() -> new AppException("Không tìm thấy người dùng nào với mã giới thiệu: " + code, HttpStatus.NOT_FOUND));

        RelationStatus relation = RelationStatus.NONE;
        UUID pendingRequestId = null;

        if (target.getId().equals(currentUserId)) {
            relation = RelationStatus.SELF;
        } else {
            Optional<Friendship> existingOpt = friendshipRepository.findBetweenUsers(currentUserId, target.getId());
            if (existingOpt.isPresent()) {
                Friendship f = existingOpt.get();
                if (f.getStatus() == FriendshipStatus.ACCEPTED) {
                    relation = RelationStatus.FRIENDS;
                } else if (f.getRequesterId().equals(currentUserId)) {
                    relation = RelationStatus.PENDING_SENT;
                    pendingRequestId = f.getId();
                } else {
                    relation = RelationStatus.PENDING_RECEIVED;
                    pendingRequestId = f.getId();
                }
            }
        }

        return UserLookupDto.builder()
                .userId(target.getId())
                .displayName(target.getDisplayName())
                .email(target.getEmail())
                .avatarUrl(target.getAvatarUrl())
                .inviteCode(target.getInviteCode())
                .relationStatus(relation)
                .pendingRequestId(pendingRequestId)
                .build();
    }

    @Override
    @Transactional
    public FriendRequestDto sendFriendRequest(UUID requesterId, SendFriendRequestPayload payload) {
        User requester = userRepository.findById(requesterId)
                .orElseThrow(() -> new AppException("Không tìm thấy tài khoản người gửi", HttpStatus.NOT_FOUND));

        User target = null;
        if (payload != null && payload.getInviteCode() != null && !payload.getInviteCode().isBlank()) {
            String cleanCode = extractCleanInviteCode(payload.getInviteCode());
            target = userRepository.findByInviteCodeIgnoreCase(cleanCode)
                    .orElseThrow(() -> new AppException("Mã giới thiệu không tồn tại: " + cleanCode, HttpStatus.NOT_FOUND));
        } else if (payload != null && payload.getTargetUserId() != null) {
            target = userRepository.findById(payload.getTargetUserId())
                    .orElseThrow(() -> new AppException("Không tìm thấy người dùng nhận lời mời", HttpStatus.NOT_FOUND));
        }

        if (target == null) {
            throw new AppException("Vui lòng cung cấp mã giới thiệu hoặc mã QR để kết bạn", HttpStatus.BAD_REQUEST);
        }

        if (target.getId().equals(requesterId)) {
            throw new AppException("Bạn không thể tự gửi lời mời kết bạn cho chính mình", HttpStatus.BAD_REQUEST);
        }

        String cleanNote = (payload.getNote() != null && !payload.getNote().isBlank())
                ? payload.getNote().trim()
                : "Xin chào! Mình kết bạn qua mã giới thiệu nhé.";

        Optional<Friendship> existingOpt = friendshipRepository.findBetweenUsers(requesterId, target.getId());
        if (existingOpt.isPresent()) {
            Friendship existing = existingOpt.get();
            if (existing.getStatus() == FriendshipStatus.ACCEPTED) {
                throw new AppException("Hai bạn đã là bạn bè của nhau rồi", HttpStatus.CONFLICT);
            }
            if (existing.getRequesterId().equals(requesterId)) {
                throw new AppException("Bạn đã gửi lời mời kết bạn cho người này rồi, vui lòng chờ phản hồi", HttpStatus.CONFLICT);
            }
            // Nếu đối phương đã gửi lời mời cho mình trước đó -> tự động đồng ý kết bạn luôn!
            existing.setStatus(FriendshipStatus.ACCEPTED);
            Friendship accepted = friendshipRepository.save(existing);
            notifyFriendEvent(target.getEmail(), "REQUEST_ACCEPTED", accepted.getId(), requester);
            notifyFriendEvent(requester.getEmail(), "REQUEST_ACCEPTED", accepted.getId(), target);
            if (notificationService != null) {
                notificationService.markFriendRequestHandled(accepted.getId(), "ACCEPTED");
                notificationService.createAndPush(
                        target.getId(),
                        requester,
                        NotificationType.FRIEND_ACCEPTED,
                        requester.getDisplayName() + " đã trở thành bạn bè của bạn",
                        "Hai bạn đã kết nối với nhau.",
                        accepted.getId(),
                        null
                );
            }
            return toFriendRequestDto(accepted, target, requester);
        }

        Friendship friendship = Friendship.builder()
                .requesterId(requesterId)
                .addresseeId(target.getId())
                .status(FriendshipStatus.PENDING)
                .note(cleanNote)
                .build();
        Friendship saved = friendshipRepository.save(friendship);

        notifyFriendEvent(target.getEmail(), "REQUEST_RECEIVED", saved.getId(), requester);
        if (notificationService != null) {
            notificationService.createAndPush(
                    target.getId(),
                    requester,
                    NotificationType.FRIEND_REQUEST,
                    requester.getDisplayName() + " đã gửi lời mời kết bạn",
                    cleanNote,
                    saved.getId(),
                    null
            );
        }
        log.info("Đã gửi lời mời kết bạn từ {} tới {}", requester.getEmail(), target.getEmail());

        return toFriendRequestDto(saved, requester, target);
    }

    @Override
    @Transactional
    public FriendRequestDto acceptFriendRequest(UUID currentUserId, UUID requestId) {
        Friendship friendship = friendshipRepository.findById(requestId)
                .orElseThrow(() -> new AppException("Lời mời kết bạn không tồn tại hoặc đã bị hủy", HttpStatus.NOT_FOUND));

        if (!friendship.getAddresseeId().equals(currentUserId)) {
            throw new AppException("Bạn không có quyền chấp nhận lời mời này", HttpStatus.FORBIDDEN);
        }

        friendship.setStatus(FriendshipStatus.ACCEPTED);
        Friendship saved = friendshipRepository.save(friendship);

        User requester = userRepository.findById(friendship.getRequesterId()).orElse(null);
        User addressee = userRepository.findById(friendship.getAddresseeId()).orElse(null);

        if (requester != null && addressee != null) {
            notifyFriendEvent(requester.getEmail(), "REQUEST_ACCEPTED", saved.getId(), addressee);
            notifyFriendEvent(addressee.getEmail(), "REQUEST_ACCEPTED", saved.getId(), requester);
            if (notificationService != null) {
                notificationService.markFriendRequestHandled(saved.getId(), "ACCEPTED");
                notificationService.createAndPush(
                        requester.getId(),
                        addressee,
                        NotificationType.FRIEND_ACCEPTED,
                        addressee.getDisplayName() + " đã chấp nhận lời mời kết bạn",
                        "Hai bạn đã có thể nhắn tin và gọi điện với nhau.",
                        saved.getId(),
                        null
                );
            }
        }

        log.info("Người dùng {} đã chấp nhận lời mời kết bạn {}", currentUserId, requestId);
        return toFriendRequestDto(saved, requester, addressee);
    }

    @Override
    @Transactional
    public void declineOrCancelRequest(UUID currentUserId, UUID requestId) {
        Friendship friendship = friendshipRepository.findById(requestId)
                .orElseThrow(() -> new AppException("Lời mời kết bạn không tồn tại", HttpStatus.NOT_FOUND));

        if (!friendship.getAddresseeId().equals(currentUserId) && !friendship.getRequesterId().equals(currentUserId)) {
            throw new AppException("Bạn không có quyền thao tác lời mời này", HttpStatus.FORBIDDEN);
        }

        UUID otherUserId = friendship.getRequesterId().equals(currentUserId)
                ? friendship.getAddresseeId()
                : friendship.getRequesterId();

        friendshipRepository.delete(friendship);

        if (notificationService != null) {
            notificationService.markFriendRequestHandled(requestId, "DECLINED");
        }

        User actor = userRepository.findById(currentUserId).orElse(null);
        userRepository.findById(otherUserId).ifPresent(other ->
                notifyFriendEvent(other.getEmail(), "REQUEST_REMOVED", requestId, actor)
        );
    }

    @Override
    @Transactional
    public void removeFriend(UUID currentUserId, UUID friendUserId) {
        Friendship friendship = friendshipRepository.findBetweenUsers(currentUserId, friendUserId)
                .orElseThrow(() -> new AppException("Hai bạn hiện không có trong danh sách bạn bè", HttpStatus.NOT_FOUND));

        UUID fid = friendship.getId();
        friendshipRepository.delete(friendship);

        User actor = userRepository.findById(currentUserId).orElse(null);
        userRepository.findById(friendUserId).ifPresent(friend ->
                notifyFriendEvent(friend.getEmail(), "UNFRIENDED", fid, actor)
        );
        if (notificationService != null && actor != null) {
            notificationService.createAndPush(
                    friendUserId,
                    actor,
                    NotificationType.FRIEND_REMOVED,
                    actor.getDisplayName() + " đã hủy kết bạn với bạn",
                    "Hai bạn không còn là bạn bè của nhau.",
                    fid,
                    null
            );
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PagedFriendsDto getFriends(UUID currentUserId, String query, UserStatus statusFilter, int page, int size) {
        List<Friendship> accepted = friendshipRepository.findAllByUserIdAndStatus(currentUserId, FriendshipStatus.ACCEPTED);
        if (accepted.isEmpty()) {
            return PagedFriendsDto.builder()
                    .content(List.of())
                    .page(0)
                    .size(size)
                    .totalElements(0)
                    .totalPages(0)
                    .build();
        }

        Set<UUID> friendIds = accepted.stream()
                .map(f -> f.getRequesterId().equals(currentUserId) ? f.getAddresseeId() : f.getRequesterId())
                .collect(Collectors.toSet());

        String normalizedQ = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";

        List<UserDto> filteredFriends = userRepository.findAllById(friendIds).stream()
                .map(this::toUserDtoWithLivePresence)
                .filter(dto -> {
                    if (normalizedQ.isEmpty()) return true;
                    String name = dto.getDisplayName() != null ? dto.getDisplayName().toLowerCase(Locale.ROOT) : "";
                    String email = dto.getEmail() != null ? dto.getEmail().toLowerCase(Locale.ROOT) : "";
                    return name.contains(normalizedQ) || email.contains(normalizedQ);
                })
                .filter(dto -> statusFilter == null || dto.getStatus() == statusFilter)
                .sorted(Comparator.comparing((UserDto dto) -> dto.getStatus() == UserStatus.OFFLINE)
                        .thenComparing(dto -> dto.getDisplayName() != null ? dto.getDisplayName() : ""))
                .toList();

        int totalElements = filteredFriends.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        int safePage = totalPages == 0 ? 0 : Math.min(page, totalPages - 1);
        int fromIndex = Math.min(safePage * size, totalElements);
        int toIndex = Math.min(fromIndex + size, totalElements);

        return PagedFriendsDto.builder()
                .content(filteredFriends.subList(fromIndex, toIndex))
                .page(safePage)
                .size(size)
                .totalElements(totalElements)
                .totalPages(totalPages)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<FriendRequestDto> getIncomingRequests(UUID currentUserId) {
        List<Friendship> list = friendshipRepository.findByAddresseeIdAndStatusOrderByCreatedAtDesc(
                currentUserId, FriendshipStatus.PENDING
        );
        return mapFriendRequests(list);
    }

    @Override
    @Transactional(readOnly = true)
    public List<FriendRequestDto> getOutgoingRequests(UUID currentUserId) {
        List<Friendship> list = friendshipRepository.findByRequesterIdAndStatusOrderByCreatedAtDesc(
                currentUserId, FriendshipStatus.PENDING
        );
        return mapFriendRequests(list);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean areFriends(UUID userA, UUID userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return false;
        }
        return friendshipRepository.findBetweenUsers(userA, userB)
                .map(f -> f.getStatus() == FriendshipStatus.ACCEPTED)
                .orElse(false);
    }

    @Override
    @Transactional
    public void ensureAcceptedFriendship(UUID userA, UUID userB) {
        if (userA == null || userB == null || userA.equals(userB)) {
            return;
        }
        Optional<Friendship> existing = friendshipRepository.findBetweenUsers(userA, userB);
        if (existing.isPresent()) {
            Friendship f = existing.get();
            if (f.getStatus() != FriendshipStatus.ACCEPTED) {
                f.setStatus(FriendshipStatus.ACCEPTED);
                friendshipRepository.save(f);
            }
            return;
        }
        Friendship created = Friendship.builder()
                .requesterId(userA)
                .addresseeId(userB)
                .status(FriendshipStatus.ACCEPTED)
                .note("Kết nối có sẵn")
                .build();
        friendshipRepository.save(created);
    }

    private List<FriendRequestDto> mapFriendRequests(List<Friendship> list) {
        if (list.isEmpty()) return List.of();
        Set<UUID> userIds = list.stream()
                .flatMap(f -> java.util.stream.Stream.of(f.getRequesterId(), f.getAddresseeId()))
                .collect(Collectors.toSet());
        Map<UUID, User> userMap = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        return list.stream()
                .map(f -> toFriendRequestDto(f, userMap.get(f.getRequesterId()), userMap.get(f.getAddresseeId())))
                .collect(Collectors.toList());
    }

    private FriendRequestDto toFriendRequestDto(Friendship f, User requester, User addressee) {
        return FriendRequestDto.builder()
                .id(f.getId())
                .requester(toUserDtoWithLivePresence(requester))
                .addressee(toUserDtoWithLivePresence(addressee))
                .status(f.getStatus())
                .note(f.getNote())
                .createdAt(f.getCreatedAt())
                .build();
    }

    private UserDto toUserDtoWithLivePresence(User u) {
        if (u == null) return null;
        UserDto dto = UserDto.from(u);
        if (presenceService != null && u.getId() != null) {
            dto.setStatus(presenceService.getUserStatus(u.getId(), u.getStatus()));
        }
        return dto;
    }

    private void notifyFriendEvent(String targetEmail, String type, UUID friendshipId, User actor) {
        if (messagingTemplate == null || targetEmail == null || targetEmail.isBlank()) {
            return;
        }
        FriendRealtimeEventDto event = FriendRealtimeEventDto.builder()
                .type(type)
                .friendshipId(friendshipId)
                .actorId(actor != null ? actor.getId() : null)
                .actorName(actor != null ? actor.getDisplayName() : "Người dùng")
                .actorAvatarUrl(actor != null ? actor.getAvatarUrl() : null)
                .build();
        messagingTemplate.convertAndSendToUser(targetEmail, "/queue/friends", event);
    }
}
