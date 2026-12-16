package com.team17.chatapp.chat.service;

import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.dto.AddGroupMembersRequest;
import com.team17.chatapp.chat.dto.AddPollOptionRequest;
import com.team17.chatapp.chat.dto.ConversationDto;
import com.team17.chatapp.chat.dto.ConversationMediaDto;
import com.team17.chatapp.chat.dto.ConversationMemberDto;
import com.team17.chatapp.chat.dto.CreateGroupConversationRequest;
import com.team17.chatapp.chat.dto.CreatePollRequest;
import com.team17.chatapp.chat.dto.EditMessageRequest;
import com.team17.chatapp.chat.dto.ForwardMessageRequest;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.dto.MessageReactionDto;
import com.team17.chatapp.chat.dto.MessageUpdateEventDto;
import com.team17.chatapp.chat.dto.PagedMessagesDto;
import com.team17.chatapp.chat.dto.PinMessageEventDto;
import com.team17.chatapp.chat.dto.PollDto;
import com.team17.chatapp.chat.dto.PollOptionDto;
import com.team17.chatapp.chat.dto.PollUpdateEventDto;
import com.team17.chatapp.chat.dto.ReactionEventDto;
import com.team17.chatapp.chat.dto.ReadReceiptEventDto;
import com.team17.chatapp.chat.dto.ReplyPreviewDto;
import com.team17.chatapp.chat.dto.SendMessageRequest;
import com.team17.chatapp.chat.dto.UpdateGroupConversationRequest;
import com.team17.chatapp.chat.entity.Conversation;
import com.team17.chatapp.chat.entity.ConversationMember;
import com.team17.chatapp.chat.entity.ConversationType;
import com.team17.chatapp.chat.entity.MemberRole;
import com.team17.chatapp.chat.entity.Message;
import com.team17.chatapp.chat.entity.MessageReaction;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.entity.PollOption;
import com.team17.chatapp.chat.entity.PollVote;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.chat.repository.ConversationRepository;
import com.team17.chatapp.chat.repository.MessageReactionRepository;
import com.team17.chatapp.chat.repository.MessageRepository;
import com.team17.chatapp.chat.repository.PollOptionRepository;
import com.team17.chatapp.chat.repository.PollVoteRepository;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.service.FriendshipService;
import com.team17.chatapp.notification.entity.NotificationType;
import com.team17.chatapp.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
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
public class ChatServiceImpl implements ChatService {

    private final ConversationRepository conversationRepository;
    private final ConversationMemberRepository conversationMemberRepository;
    private final MessageRepository messageRepository;
    private final MessageReactionRepository messageReactionRepository;
    private final PollOptionRepository pollOptionRepository;
    private final PollVoteRepository pollVoteRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private PresenceService presenceService;

    @Autowired(required = false)
    private FriendshipService friendshipService;

    @Autowired(required = false)
    private NotificationService notificationService;

    private UserDto toUserDtoWithPresence(User u) {
        if (u == null) return null;
        UserDto dto = UserDto.from(u);
        if (presenceService != null && u.getId() != null) {
            dto.setStatus(presenceService.getUserStatus(u.getId(), u.getStatus()));
        }
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConversationDto> getUserConversations(UUID currentUserId) {
        List<Conversation> conversations = conversationRepository.findConversationsByUserId(currentUserId);
        List<ConversationDto> results = new ArrayList<>();

        for (Conversation conversation : conversations) {
            List<ConversationMember> members = conversationMemberRepository.findByConversationId(conversation.getId());
            UserDto otherUserDto = null;
            ConversationMember currentMember = members.stream()
                    .filter(m -> m.getUserId().equals(currentUserId))
                    .findFirst()
                    .orElse(null);
            MemberRole currentUserRole = currentMember != null ? currentMember.getRole() : MemberRole.MEMBER;

            if (conversation.getType() == ConversationType.DIRECT) {
                Optional<ConversationMember> otherMemberOpt = members.stream()
                        .filter(m -> !m.getUserId().equals(currentUserId))
                        .findFirst();

                if (otherMemberOpt.isPresent()) {
                    otherUserDto = userRepository.findById(otherMemberOpt.get().getUserId())
                            .map(this::toUserDtoWithPresence)
                            .orElse(null);
                }
            }

            List<ConversationMemberDto> memberDtos = buildMemberDtos(members);
            long unreadCount = calculateUnreadCount(conversation.getId(), currentMember);
            results.add(ConversationDto.from(conversation, otherUserDto, members.size(), currentUserRole, memberDtos, unreadCount));
        }

        return results;
    }

    @Override
    @Transactional
    public ConversationDto getOrCreateDirectConversation(UUID currentUserId, UUID targetUserId) {
        if (currentUserId.equals(targetUserId)) {
            throw new AppException("Không thể tạo cuộc trò chuyện với chính mình", HttpStatus.BAD_REQUEST);
        }

        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new AppException("Không tìm thấy người dùng đối phương", HttpStatus.NOT_FOUND));

        Optional<Conversation> existingConversation = conversationRepository
                .findDirectConversationBetweenUsers(ConversationType.DIRECT, currentUserId, targetUserId);

        if (existingConversation.isEmpty()) {
            existingConversation = conversationRepository
                    .findDirectConversationBetweenUsers(ConversationType.DIRECT, targetUserId, currentUserId);
        }

        Conversation conversation;
        if (existingConversation.isPresent()) {
            conversation = existingConversation.get();
        } else {
            if (friendshipService != null && !friendshipService.areFriends(currentUserId, targetUserId)) {
                throw new AppException(
                        "Hai bạn chưa kết bạn. Vui lòng kết bạn qua mã giới thiệu hoặc mã QR trước khi nhắn tin!",
                        HttpStatus.FORBIDDEN
                );
            }
            conversation = Conversation.builder()
                    .type(ConversationType.DIRECT)
                    .lastMessageAt(LocalDateTime.now())
                    .build();
            conversation = conversationRepository.save(conversation);

            LocalDateTime now = LocalDateTime.now();
            ConversationMember member1 = ConversationMember.builder()
                    .conversationId(conversation.getId())
                    .userId(currentUserId)
                    .role(MemberRole.MEMBER)
                    .joinedAt(now)
                    .lastReadAt(now)
                    .build();

            ConversationMember member2 = ConversationMember.builder()
                    .conversationId(conversation.getId())
                    .userId(targetUserId)
                    .role(MemberRole.MEMBER)
                    .joinedAt(now)
                    .lastReadAt(now)
                    .build();

            conversationMemberRepository.save(member1);
            conversationMemberRepository.save(member2);
            log.info("Khởi tạo cuộc hội thoại 1-1 mới: {} giữa {} và {}",
                    conversation.getId(), currentUserId, targetUserId);
        }

        return ConversationDto.from(conversation, toUserDtoWithPresence(targetUser), 2);
    }

    @Override
    @Transactional
    public ConversationDto createGroupConversation(UUID creatorId, CreateGroupConversationRequest request) {
        if (request.getName() == null || request.getName().isBlank()) {
            throw new AppException("Tên nhóm không được để trống", HttpStatus.BAD_REQUEST);
        }

        User creator = userRepository.findById(creatorId)
                .orElseThrow(() -> new AppException("Không tìm thấy người tạo nhóm", HttpStatus.NOT_FOUND));

        String groupName = request.getName().trim();

        // Chuẩn bị danh sách thành viên được mời (loại bỏ trùng lặp & chính người tạo)
        Set<UUID> uniqueMemberIds = new LinkedHashSet<>();
        if (request.getMemberIds() != null) {
            uniqueMemberIds.addAll(request.getMemberIds());
        }
        uniqueMemberIds.remove(creatorId);

        // Chống tạo trùng nhóm khi người dùng bấm đúp / mạng chậm gửi lặp request trong vòng 15 giây
        Set<UUID> expectedMemberIds = new LinkedHashSet<>();
        expectedMemberIds.add(creatorId);
        expectedMemberIds.addAll(uniqueMemberIds);
        LocalDateTime dedupCutoff = LocalDateTime.now().minusSeconds(15);
        List<Conversation> recentConversations = conversationRepository.findConversationsByUserId(creatorId);
        if (recentConversations != null) {
            for (Conversation existing : recentConversations) {
                if (existing == null || existing.getType() != ConversationType.GROUP) continue;
                if (existing.getName() == null || !existing.getName().trim().equalsIgnoreCase(groupName)) continue;
                LocalDateTime existingTime = existing.getCreatedAt() != null
                        ? existing.getCreatedAt()
                        : existing.getLastMessageAt();
                if (existingTime == null || existingTime.isBefore(dedupCutoff)) continue;

                List<ConversationMember> existingMembers = conversationMemberRepository.findByConversationId(existing.getId());
                if (existingMembers == null || existingMembers.size() != expectedMemberIds.size()) continue;

                boolean creatorIsAdmin = existingMembers.stream()
                        .anyMatch(m -> creatorId.equals(m.getUserId()) && m.getRole() == MemberRole.ADMIN);
                Set<UUID> existingUserIds = existingMembers.stream()
                        .map(ConversationMember::getUserId)
                        .collect(Collectors.toSet());
                if (creatorIsAdmin && existingUserIds.equals(expectedMemberIds)) {
                    log.warn("Phát hiện yêu cầu tạo trùng nhóm '{}' trong vòng 15 giây bởi {} -> trả về nhóm đã tạo {}",
                            groupName, creatorId, existing.getId());
                    return ConversationDto.from(existing, null, existingMembers.size(), MemberRole.ADMIN, buildMemberDtos(existingMembers));
                }
            }
        }

        String avatarUrl = request.getAvatarUrl();
        if (avatarUrl == null || avatarUrl.isBlank()) {
            avatarUrl = "https://ui-avatars.com/api/?name=" +
                    groupName.replace(" ", "+") +
                    "&background=5B5FC7&color=fff&bold=true";
        }

        String systemText = creator.getDisplayName() + " đã tạo nhóm \"" + groupName + "\"";

        Conversation conversation = Conversation.builder()
                .name(groupName)
                .type(ConversationType.GROUP)
                .avatarUrl(avatarUrl)
                .lastMessageContent(systemText)
                .lastMessageAt(LocalDateTime.now())
                .build();
        conversation = conversationRepository.save(conversation);

        List<ConversationMember> savedMembers = new ArrayList<>();

        // Thêm người tạo làm ADMIN
        LocalDateTime groupCreatedTime = LocalDateTime.now();
        ConversationMember adminMember = ConversationMember.builder()
                .conversationId(conversation.getId())
                .userId(creatorId)
                .role(MemberRole.ADMIN)
                .joinedAt(groupCreatedTime)
                .lastReadAt(groupCreatedTime)
                .build();
        savedMembers.add(conversationMemberRepository.save(adminMember));

        // Thêm các thành viên được mời
        for (UUID memberId : uniqueMemberIds) {
            if (friendshipService != null && !friendshipService.areFriends(creatorId, memberId)) {
                throw new AppException("Chỉ có thể mời bạn bè đã kết nối vào nhóm trò chuyện", HttpStatus.FORBIDDEN);
            }
            if (userRepository.existsById(memberId)) {
                ConversationMember member = ConversationMember.builder()
                        .conversationId(conversation.getId())
                        .userId(memberId)
                        .role(MemberRole.MEMBER)
                        .joinedAt(groupCreatedTime)
                        .lastReadAt(groupCreatedTime)
                        .build();
                savedMembers.add(conversationMemberRepository.save(member));
            }
        }

        // Lưu tin nhắn hệ thống khởi tạo nhóm
        Message systemMessage = Message.builder()
                .conversationId(conversation.getId())
                .senderId(creatorId)
                .content(systemText)
                .messageType(MessageType.SYSTEM)
                .build();
        messageRepository.save(systemMessage);

        log.info("Đã tạo nhóm chat mới '{}' ({}) bởi {} với {} thành viên",
                groupName, conversation.getId(), creatorId, savedMembers.size());

        List<ConversationMemberDto> memberDtos = buildMemberDtos(savedMembers);
        return ConversationDto.from(conversation, null, savedMembers.size(), MemberRole.ADMIN, memberDtos);
    }

    @Override
    @Transactional
    public ConversationDto updateGroupConversation(UUID conversationId, UUID requesterId, UpdateGroupConversationRequest request) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Cuộc trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        if (conversation.getType() != ConversationType.GROUP) {
            throw new AppException("Chỉ có thể cập nhật thông tin cho cuộc trò chuyện nhóm", HttpStatus.BAD_REQUEST);
        }

        ConversationMember requesterMember = conversationMemberRepository
                .findByConversationIdAndUserId(conversationId, requesterId)
                .orElseThrow(() -> new AppException("Bạn không phải thành viên của nhóm này", HttpStatus.FORBIDDEN));

        if (request.getName() != null && !request.getName().isBlank()) {
            conversation.setName(request.getName().trim());
        }
        if (request.getAvatarUrl() != null && !request.getAvatarUrl().isBlank()) {
            conversation.setAvatarUrl(request.getAvatarUrl().trim());
        }

        conversation = conversationRepository.save(conversation);
        List<ConversationMember> members = conversationMemberRepository.findByConversationId(conversationId);
        return ConversationDto.from(conversation, null, members.size(), requesterMember.getRole(), buildMemberDtos(members));
    }

    @Override
    @Transactional(readOnly = true)
    public ConversationDto getConversationById(UUID conversationId, UUID currentUserId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền truy cập cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Cuộc trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        List<ConversationMember> members = conversationMemberRepository.findByConversationId(conversationId);
        UserDto otherUserDto = null;
        ConversationMember currentMember = members.stream()
                .filter(m -> m.getUserId().equals(currentUserId))
                .findFirst()
                .orElse(null);
        MemberRole currentUserRole = currentMember != null ? currentMember.getRole() : MemberRole.MEMBER;

        if (conversation.getType() == ConversationType.DIRECT) {
            Optional<ConversationMember> otherMemberOpt = members.stream()
                    .filter(m -> !m.getUserId().equals(currentUserId))
                    .findFirst();

            if (otherMemberOpt.isPresent()) {
                otherUserDto = userRepository.findById(otherMemberOpt.get().getUserId())
                        .map(this::toUserDtoWithPresence)
                        .orElse(null);
            }
        }

        List<ConversationMemberDto> memberDtos = buildMemberDtos(members);
        long unreadCount = calculateUnreadCount(conversationId, currentMember);
        return ConversationDto.from(conversation, otherUserDto, members.size(), currentUserRole, memberDtos, unreadCount);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConversationMemberDto> getConversationMembers(UUID conversationId, UUID currentUserId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem danh sách thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        List<ConversationMember> members = conversationMemberRepository.findByConversationId(conversationId);
        return buildMemberDtos(members);
    }

    @Override
    @Transactional
    public ConversationDto addMembersToGroup(UUID conversationId, UUID requesterId, AddGroupMembersRequest request) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Nhóm trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        if (conversation.getType() != ConversationType.GROUP) {
            throw new AppException("Không thể thêm thành viên vào cuộc trò chuyện 1-1", HttpStatus.BAD_REQUEST);
        }

        ConversationMember requesterMember = conversationMemberRepository
                .findByConversationIdAndUserId(conversationId, requesterId)
                .orElseThrow(() -> new AppException("Bạn không phải thành viên của nhóm này", HttpStatus.FORBIDDEN));

        User requester = userRepository.findById(requesterId).orElse(null);
        String requesterName = requester != null ? requester.getDisplayName() : "Quản trị viên";

        List<String> addedNames = new ArrayList<>();
        if (request.getUserIds() != null) {
            for (UUID userId : new LinkedHashSet<>(request.getUserIds())) {
                if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)) {
                    Optional<User> userOpt = userRepository.findById(userId);
                    if (userOpt.isPresent()) {
                        ConversationMember newMember = ConversationMember.builder()
                                .conversationId(conversationId)
                                .userId(userId)
                                .role(MemberRole.MEMBER)
                                .joinedAt(LocalDateTime.now())
                                .build();
                        conversationMemberRepository.save(newMember);
                        addedNames.add(userOpt.get().getDisplayName());
                    }
                }
            }
        }

        if (!addedNames.isEmpty()) {
            String systemText = requesterName + " đã thêm " + String.join(", ", addedNames) + " vào nhóm";
            Message systemMessage = Message.builder()
                    .conversationId(conversationId)
                    .senderId(requesterId)
                    .content(systemText)
                    .messageType(MessageType.SYSTEM)
                    .build();
            messageRepository.save(systemMessage);

            conversation.setLastMessageContent(systemText);
            conversation.setLastMessageAt(LocalDateTime.now());
            conversation = conversationRepository.save(conversation);
        }

        List<ConversationMember> allMembers = conversationMemberRepository.findByConversationId(conversationId);
        return ConversationDto.from(conversation, null, allMembers.size(), requesterMember.getRole(), buildMemberDtos(allMembers));
    }

    @Override
    @Transactional
    public void removeMemberFromGroup(UUID conversationId, UUID requesterId, UUID targetUserId) {
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Nhóm trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        if (conversation.getType() != ConversationType.GROUP) {
            throw new AppException("Không thể xóa thành viên khỏi cuộc trò chuyện 1-1", HttpStatus.BAD_REQUEST);
        }

        ConversationMember requesterMember = conversationMemberRepository
                .findByConversationIdAndUserId(conversationId, requesterId)
                .orElseThrow(() -> new AppException("Bạn không phải thành viên của nhóm này", HttpStatus.FORBIDDEN));

        ConversationMember targetMember = conversationMemberRepository
                .findByConversationIdAndUserId(conversationId, targetUserId)
                .orElseThrow(() -> new AppException("Người dùng này không có trong nhóm", HttpStatus.NOT_FOUND));

        boolean isSelfLeave = requesterId.equals(targetUserId);
        if (!isSelfLeave && requesterMember.getRole() != MemberRole.ADMIN) {
            throw new AppException("Chỉ quản trị viên nhóm mới có quyền xóa thành viên khác", HttpStatus.FORBIDDEN);
        }

        conversationMemberRepository.delete(targetMember);

        User requester = userRepository.findById(requesterId).orElse(null);
        User targetUser = userRepository.findById(targetUserId).orElse(null);
        String requesterName = requester != null ? requester.getDisplayName() : "Quản trị viên";
        String targetName = targetUser != null ? targetUser.getDisplayName() : "Thành viên";

        String systemText = isSelfLeave
                ? targetName + " đã rời khỏi nhóm"
                : requesterName + " đã mời " + targetName + " ra khỏi nhóm";

        Message systemMessage = Message.builder()
                .conversationId(conversationId)
                .senderId(requesterId)
                .content(systemText)
                .messageType(MessageType.SYSTEM)
                .build();
        messageRepository.save(systemMessage);

        conversation.setLastMessageContent(systemText);
        conversation.setLastMessageAt(LocalDateTime.now());
        conversationRepository.save(conversation);

        log.info("Thành viên {} đã bị xóa/rời khỏi nhóm {} (bởi {})", targetUserId, conversationId, requesterId);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<MessageDto> getConversationMessages(UUID conversationId, UUID currentUserId, int page, int size) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem tin nhắn của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Pageable pageable = PageRequest.of(page, size);
        Page<Message> messagePage = messageRepository.findByConversationIdOrderByCreatedAtDesc(conversationId, pageable);

        List<UUID> senderIds = messagePage.getContent().stream()
                .map(Message::getSenderId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, User> userMap = userRepository.findAllById(senderIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        return messagePage.map(msg -> {
            User sender = userMap.get(msg.getSenderId());
            String senderName = sender != null ? sender.getDisplayName() : "Thành viên";
            String senderAvatar = sender != null ? sender.getAvatarUrl() : null;
            return MessageDto.from(msg, senderName, senderAvatar);
        });
    }

    @Override
    @Transactional(readOnly = true)
    public PagedMessagesDto getPagedMessages(UUID conversationId, UUID currentUserId, int page, int size) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem tin nhắn của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize);
        Page<Message> messagePage = messageRepository.findByConversationIdOrderByCreatedAtDesc(conversationId, pageable);

        List<Message> chronological = new ArrayList<>(messagePage.getContent());
        Collections.reverse(chronological);

        List<MessageDto> dtos = mapMessagesToDtos(chronological);

        return PagedMessagesDto.builder()
                .content(dtos)
                .page(messagePage.getNumber())
                .size(messagePage.getSize())
                .totalElements(messagePage.getTotalElements())
                .totalPages(messagePage.getTotalPages())
                .hasMore(messagePage.hasNext())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MessageDto> getAllMessagesAsc(UUID conversationId, UUID currentUserId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem tin nhắn của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        List<Message> messages = messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
        return mapMessagesToDtos(messages);
    }

    @Override
    @Transactional(readOnly = true)
    public List<MessageDto> searchMessagesInConversation(UUID conversationId, UUID currentUserId, String keyword) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền tìm kiếm trong cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }

        List<Message> matches = messageRepository.searchMessagesInConversation(conversationId, keyword.trim());
        return mapMessagesToDtos(matches);
    }

    @Override
    @Transactional(readOnly = true)
    public List<MessageDto> searchAllMyMessages(UUID currentUserId, String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }

        List<Message> matches = messageRepository.searchMessagesForUser(currentUserId, keyword.trim());
        return mapMessagesToDtos(matches);
    }

    @Override
    @Transactional
    public PinMessageEventDto togglePinMessage(UUID conversationId, UUID messageId, UUID requesterId, boolean pin) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, requesterId)) {
            throw new AppException("Bạn không có quyền ghim tin nhắn trong cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy tin nhắn cần ghim", HttpStatus.NOT_FOUND));

        if (!message.getConversationId().equals(conversationId)) {
            throw new AppException("Tin nhắn không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }

        if (message.getMessageType() == MessageType.SYSTEM || message.isRecalledMessage()) {
            throw new AppException("Không thể ghim tin nhắn hệ thống hoặc tin nhắn đã thu hồi", HttpStatus.BAD_REQUEST);
        }

        LocalDateTime pinnedAt = pin ? LocalDateTime.now() : null;
        message.setPinned(pin);
        message.setPinnedBy(pin ? requesterId : null);
        message.setPinnedAt(pinnedAt);
        Message savedMessage = messageRepository.save(message);

        User requester = userRepository.findById(requesterId).orElse(null);
        String requesterName = requester != null ? requester.getDisplayName() : "Thành viên";

        User sender = userRepository.findById(savedMessage.getSenderId()).orElse(null);
        String senderName = sender != null ? sender.getDisplayName() : "Thành viên";
        String senderAvatar = sender != null ? sender.getAvatarUrl() : null;

        MessageDto messageDto = MessageDto.from(
                savedMessage,
                senderName,
                senderAvatar,
                pin ? requesterName : null
        );

        log.info("Cập nhật trạng thái ghim tin nhắn {} trong hội thoại {}: pinned={} bởi {}",
                messageId, conversationId, pin, requesterId);

        return PinMessageEventDto.builder()
                .conversationId(conversationId)
                .messageId(messageId)
                .pinned(pin)
                .pinnedById(pin ? requesterId : null)
                .pinnedByName(pin ? requesterName : null)
                .pinnedAt(pinnedAt)
                .message(messageDto)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MessageDto> getPinnedMessages(UUID conversationId, UUID currentUserId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem tin nhắn ghim của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        List<Message> pinnedMessages = messageRepository.findByConversationIdAndPinnedTrueOrderByPinnedAtDesc(conversationId);
        return mapMessagesToDtos(pinnedMessages);
    }

    @Override
    @Transactional
    public ReactionEventDto toggleMessageReaction(UUID conversationId, UUID messageId, UUID userId, String emoji) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)) {
            throw new AppException("Bạn không có quyền thả cảm xúc trong cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        if (emoji == null || emoji.isBlank()) {
            throw new AppException("Emoji không được để trống", HttpStatus.BAD_REQUEST);
        }
        String normalizedEmoji = emoji.trim();

        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy tin nhắn", HttpStatus.NOT_FOUND));

        if (!message.getConversationId().equals(conversationId)) {
            throw new AppException("Tin nhắn không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }

        if (message.getMessageType() == MessageType.SYSTEM || message.isRecalledMessage()) {
            throw new AppException("Không thể thả cảm xúc cho tin nhắn hệ thống hoặc tin nhắn đã thu hồi", HttpStatus.BAD_REQUEST);
        }

        Optional<MessageReaction> existingOpt = messageReactionRepository
                .findByMessageIdAndUserIdAndEmoji(messageId, userId, normalizedEmoji);

        if (existingOpt.isPresent()) {
            messageReactionRepository.delete(existingOpt.get());
        } else {
            MessageReaction newReaction = MessageReaction.builder()
                    .messageId(messageId)
                    .userId(userId)
                    .emoji(normalizedEmoji)
                    .build();
            messageReactionRepository.save(newReaction);
        }

        List<MessageReaction> currentReactions = messageReactionRepository.findByMessageId(messageId);
        Set<UUID> reactorIds = currentReactions.stream()
                .map(MessageReaction::getUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<UUID, User> userMap = reactorIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(reactorIds).stream()
                        .collect(Collectors.toMap(User::getId, u -> u));

        List<MessageReactionDto> grouped = buildReactionDtos(currentReactions, userMap);

        log.info("Cập nhật reaction '{}' trên tin nhắn {} trong hội thoại {} bởi {}",
                normalizedEmoji, messageId, conversationId, userId);

        return ReactionEventDto.builder()
                .conversationId(conversationId)
                .messageId(messageId)
                .reactions(grouped)
                .build();
    }

    @Override
    @Transactional
    public MessageUpdateEventDto editMessage(
            UUID conversationId,
            UUID messageId,
            UUID requesterId,
            EditMessageRequest request
    ) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, requesterId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy tin nhắn cần chỉnh sửa", HttpStatus.NOT_FOUND));

        if (!message.getConversationId().equals(conversationId)) {
            throw new AppException("Tin nhắn không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }

        if (!message.getSenderId().equals(requesterId)) {
            throw new AppException("Bạn chỉ có thể chỉnh sửa tin nhắn của chính mình", HttpStatus.FORBIDDEN);
        }

        if (message.isRecalledMessage()) {
            throw new AppException("Không thể chỉnh sửa tin nhắn đã thu hồi", HttpStatus.BAD_REQUEST);
        }

        if (message.getMessageType() == MessageType.SYSTEM
                || message.getMessageType() == MessageType.POLL
                || (message.getContent() != null && message.getContent().startsWith("GROUP_CALL_INVITE:"))) {
            throw new AppException("Không thể chỉnh sửa tin nhắn này", HttpStatus.BAD_REQUEST);
        }

        String updatedContent = request != null && request.getContent() != null ? request.getContent().trim() : "";
        if (updatedContent.isEmpty()) {
            throw new AppException("Nội dung tin nhắn chỉnh sửa không được để trống", HttpStatus.BAD_REQUEST);
        }

        message.setContent(updatedContent);
        message.setEdited(true);
        message.setEditedAt(LocalDateTime.now());
        Message savedMessage = messageRepository.save(message);

        refreshConversationLastMessagePreviewIfLatest(conversationId, savedMessage);

        List<MessageDto> mapped = mapMessagesToDtos(List.of(savedMessage));
        MessageDto dto = mapped.isEmpty() ? MessageDto.from(savedMessage, "Tôi", null) : mapped.get(0);

        log.info("Đã chỉnh sửa tin nhắn {} trong hội thoại {} bởi {}", messageId, conversationId, requesterId);
        return MessageUpdateEventDto.builder()
                .eventType("EDITED")
                .conversationId(conversationId)
                .messageId(messageId)
                .message(dto)
                .build();
    }

    @Override
    @Transactional
    public MessageUpdateEventDto recallMessage(UUID conversationId, UUID messageId, UUID requesterId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, requesterId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy tin nhắn cần thu hồi", HttpStatus.NOT_FOUND));

        if (!message.getConversationId().equals(conversationId)) {
            throw new AppException("Tin nhắn không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }

        if (!message.getSenderId().equals(requesterId)) {
            throw new AppException("Bạn chỉ có thể thu hồi tin nhắn của chính mình", HttpStatus.FORBIDDEN);
        }

        if (message.getMessageType() == MessageType.POLL) {
            throw new AppException("Không thể thu hồi tin nhắn khảo sát", HttpStatus.BAD_REQUEST);
        }

        if (message.getMessageType() == MessageType.SYSTEM
                || (message.getContent() != null && message.getContent().startsWith("GROUP_CALL_INVITE:"))) {
            throw new AppException("Không thể thu hồi tin nhắn hệ thống", HttpStatus.BAD_REQUEST);
        }

        if (message.isRecalledMessage()) {
            throw new AppException("Tin nhắn này đã được thu hồi trước đó", HttpStatus.BAD_REQUEST);
        }

        message.setRecalled(true);
        message.setRecalledAt(LocalDateTime.now());
        message.setContent(MessageDto.RECALLED_PLACEHOLDER);
        message.setFileUrl(null);
        message.setFileName(null);
        message.setFileSize(null);
        message.setPinned(false);
        message.setPinnedBy(null);
        message.setPinnedAt(null);
        message.setImportant(false);

        messageReactionRepository.deleteByMessageId(messageId);
        Message savedMessage = messageRepository.save(message);

        refreshConversationLastMessagePreviewIfLatest(conversationId, savedMessage);

        List<MessageDto> mapped = mapMessagesToDtos(List.of(savedMessage));
        MessageDto dto = mapped.isEmpty() ? MessageDto.from(savedMessage, "Tôi", null) : mapped.get(0);

        log.info("Đã thu hồi tin nhắn {} trong hội thoại {} bởi {}", messageId, conversationId, requesterId);
        return MessageUpdateEventDto.builder()
                .eventType("RECALLED")
                .conversationId(conversationId)
                .messageId(messageId)
                .message(dto)
                .build();
    }

    @Override
    @Transactional
    public ReadReceiptEventDto markConversationAsRead(UUID conversationId, UUID userId) {
        ConversationMember member = conversationMemberRepository
                .findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN));

        LocalDateTime targetReadAt = LocalDateTime.now();
        UUID latestMessageId = member.getLastReadMessageId();

        Optional<Message> latestMsgOpt = messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conversationId);
        if (latestMsgOpt.isPresent()) {
            Message latest = latestMsgOpt.get();
            if (latest.getId() != null) {
                latestMessageId = latest.getId();
            }
            if (latest.getCreatedAt() != null && latest.getCreatedAt().isAfter(targetReadAt)) {
                targetReadAt = latest.getCreatedAt();
            }
        }

        member.setLastReadAt(targetReadAt);
        member.setLastReadMessageId(latestMessageId);
        conversationMemberRepository.save(member);

        User reader = userRepository.findById(userId).orElse(null);
        return ReadReceiptEventDto.builder()
                .conversationId(conversationId)
                .userId(userId)
                .displayName(reader != null ? reader.getDisplayName() : "Thành viên")
                .avatarUrl(reader != null ? reader.getAvatarUrl() : null)
                .lastReadAt(targetReadAt)
                .lastReadMessageId(latestMessageId)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ConversationMediaDto> getConversationMedia(UUID conversationId, UUID currentUserId, MessageType filterType) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, currentUserId)) {
            throw new AppException("Bạn không có quyền xem tệp đã chia sẻ của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        List<MessageType> types;
        if (filterType == MessageType.IMAGE) {
            types = List.of(MessageType.IMAGE);
        } else if (filterType == MessageType.FILE) {
            types = List.of(MessageType.FILE);
        } else {
            types = List.of(MessageType.IMAGE, MessageType.FILE);
        }

        List<Message> mediaMessages = messageRepository
                .findByConversationIdAndMessageTypeInAndFileUrlIsNotNullOrderByCreatedAtDesc(conversationId, types)
                .stream()
                .filter(m -> !m.isRecalledMessage())
                .collect(Collectors.toList());

        if (mediaMessages.isEmpty()) {
            return List.of();
        }

        List<UUID> senderIds = mediaMessages.stream()
                .map(Message::getSenderId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, User> userMap = userRepository.findAllById(senderIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        return mediaMessages.stream().map(msg -> {
            User sender = userMap.get(msg.getSenderId());
            String senderName = sender != null ? sender.getDisplayName() : "Thành viên";
            String senderAvatar = sender != null ? sender.getAvatarUrl() : null;
            return ConversationMediaDto.from(msg, senderName, senderAvatar);
        }).collect(Collectors.toList());
    }

    private List<MessageDto> mapMessagesToDtos(List<Message> messages) {
        if (messages == null || messages.isEmpty()) {
            return List.of();
        }

        List<UUID> messageIds = messages.stream()
                .map(Message::getId)
                .filter(id -> id != null)
                .collect(Collectors.toList());

        Set<UUID> replyToIds = messages.stream()
                .map(Message::getReplyToId)
                .filter(id -> id != null)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        Map<UUID, Message> replyMessageMap = replyToIds.isEmpty()
                ? Map.of()
                : messageRepository.findAllById(replyToIds).stream()
                        .collect(Collectors.toMap(Message::getId, m -> m));

        List<MessageReaction> allReactions = messageIds.isEmpty()
                ? List.of()
                : messageReactionRepository.findByMessageIdIn(messageIds);

        Map<UUID, List<MessageReaction>> reactionsByMessageId = allReactions.stream()
                .collect(Collectors.groupingBy(MessageReaction::getMessageId));

        Set<UUID> pollMessageIds = messages.stream()
                .filter(m -> m.getMessageType() == MessageType.POLL && !m.isRecalledMessage())
                .map(Message::getId)
                .filter(id -> id != null)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        List<PollOption> allPollOptions = pollMessageIds.isEmpty()
                ? List.of()
                : pollOptionRepository.findByMessageIdInOrderByPositionAsc(pollMessageIds);
        List<PollVote> allPollVotes = pollMessageIds.isEmpty()
                ? List.of()
                : pollVoteRepository.findByMessageIdIn(pollMessageIds);

        Map<UUID, List<PollOption>> pollOptionsByMessage = allPollOptions.stream()
                .collect(Collectors.groupingBy(PollOption::getMessageId));
        Map<UUID, List<PollVote>> pollVotesByMessage = allPollVotes.stream()
                .collect(Collectors.groupingBy(PollVote::getMessageId));

        Set<UUID> userIds = new LinkedHashSet<>();
        for (Message msg : messages) {
            if (msg.getSenderId() != null) userIds.add(msg.getSenderId());
            if (msg.getPinnedBy() != null) userIds.add(msg.getPinnedBy());
        }
        for (Message replyMsg : replyMessageMap.values()) {
            if (replyMsg.getSenderId() != null) userIds.add(replyMsg.getSenderId());
        }
        for (MessageReaction r : allReactions) {
            if (r.getUserId() != null) userIds.add(r.getUserId());
        }
        for (PollVote v : allPollVotes) {
            if (v.getUserId() != null) userIds.add(v.getUserId());
        }

        Map<UUID, User> userMap = userIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(userIds).stream()
                        .collect(Collectors.toMap(User::getId, u -> u));

        Map<UUID, PollDto> pollByMessageId = new HashMap<>();
        for (UUID pollId : pollMessageIds) {
            List<PollOption> options = pollOptionsByMessage.getOrDefault(pollId, List.of());
            List<PollVote> votes = pollVotesByMessage.getOrDefault(pollId, List.of());
            Set<UUID> voters = votes.stream()
                    .map(PollVote::getUserId)
                    .collect(Collectors.toCollection(LinkedHashSet::new));

            List<PollOptionDto> optionDtos = options.stream().map(option -> {
                List<UUID> voterIds = votes.stream()
                        .filter(vote -> vote.getOptionId().equals(option.getId()))
                        .map(PollVote::getUserId)
                        .distinct()
                        .collect(Collectors.toList());
                List<String> voterNames = voterIds.stream()
                        .map(uid -> {
                            User voter = userMap.get(uid);
                            return voter != null ? voter.getDisplayName() : "Thành viên";
                        })
                        .collect(Collectors.toList());
                return PollOptionDto.builder()
                        .id(option.getId())
                        .text(option.getText())
                        .voteCount(voterIds.size())
                        .voterIds(voterIds)
                        .voterNames(voterNames)
                        .createdBy(option.getCreatedBy())
                        .build();
            }).collect(Collectors.toList());

            pollByMessageId.put(pollId, PollDto.builder()
                    .totalVoters(voters.size())
                    .options(optionDtos)
                    .build());
        }

        return messages.stream().map(msg -> {
            User sender = userMap.get(msg.getSenderId());
            String senderName = sender != null ? sender.getDisplayName() : "Thành viên";
            String senderAvatar = sender != null ? sender.getAvatarUrl() : null;
            User pinner = msg.getPinnedBy() != null ? userMap.get(msg.getPinnedBy()) : null;
            String pinnedByName = pinner != null ? pinner.getDisplayName() : null;

            ReplyPreviewDto replyPreview = null;
            if (msg.getReplyToId() != null) {
                Message parentMsg = replyMessageMap.get(msg.getReplyToId());
                if (parentMsg != null) {
                    User parentSender = userMap.get(parentMsg.getSenderId());
                    String parentSenderName = parentSender != null ? parentSender.getDisplayName() : "Thành viên";
                    replyPreview = ReplyPreviewDto.from(parentMsg, parentSenderName);
                }
            }

            List<MessageReactionDto> reactionDtos = buildReactionDtos(
                    reactionsByMessageId.getOrDefault(msg.getId(), List.of()),
                    userMap
            );

            return MessageDto.from(msg, senderName, senderAvatar, pinnedByName, replyPreview, reactionDtos,
                    pollByMessageId.get(msg.getId()));
        }).collect(Collectors.toList());
    }

    private List<MessageReactionDto> buildReactionDtos(List<MessageReaction> reactions, Map<UUID, User> userMap) {
        if (reactions == null || reactions.isEmpty()) {
            return List.of();
        }

        Map<String, List<MessageReaction>> byEmoji = new LinkedHashMap<>();
        for (MessageReaction r : reactions) {
            byEmoji.computeIfAbsent(r.getEmoji(), k -> new ArrayList<>()).add(r);
        }

        return byEmoji.entrySet().stream()
                .map(entry -> {
                    List<UUID> ids = entry.getValue().stream()
                            .map(MessageReaction::getUserId)
                            .distinct()
                            .collect(Collectors.toList());
                    List<String> names = ids.stream()
                            .map(uid -> {
                                User u = userMap.get(uid);
                                return u != null ? u.getDisplayName() : "Thành viên";
                            })
                            .collect(Collectors.toList());
                    return MessageReactionDto.builder()
                            .emoji(entry.getKey())
                            .count(ids.size())
                            .userIds(ids)
                            .userNames(names)
                            .build();
                })
                .sorted(Comparator.comparingInt(MessageReactionDto::getCount).reversed()
                        .thenComparing(MessageReactionDto::getEmoji))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public MessageDto saveMessage(UUID conversationId, UUID senderId, SendMessageRequest request) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, senderId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Cuộc trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        MessageType type = request.getMessageType() != null ? request.getMessageType() : MessageType.TEXT;
        String rawContent = request.getContent() != null ? request.getContent().trim() : "";

        if (rawContent.isEmpty() && (request.getFileUrl() == null || request.getFileUrl().isBlank())) {
            throw new AppException("Nội dung tin nhắn hoặc tệp đính kèm không được để trống", HttpStatus.BAD_REQUEST);
        }

        if (rawContent.isEmpty()) {
            if (type == MessageType.IMAGE) {
                rawContent = request.getFileName() != null ? request.getFileName() : "Đã gửi một hình ảnh";
            } else if (type == MessageType.FILE) {
                rawContent = request.getFileName() != null ? request.getFileName() : "Đã gửi một tệp đính kèm";
            } else if (type == MessageType.VOICE) {
                rawContent = "Tin nhắn thoại";
            }
        }

        ReplyPreviewDto replyPreview = null;
        UUID validatedReplyToId = null;
        if (request.getReplyToId() != null) {
            Message parentMsg = messageRepository.findById(request.getReplyToId())
                    .orElseThrow(() -> new AppException("Tin nhắn được trích dẫn không tồn tại", HttpStatus.NOT_FOUND));
            if (!parentMsg.getConversationId().equals(conversationId)) {
                throw new AppException("Không thể trích dẫn tin nhắn từ cuộc trò chuyện khác", HttpStatus.BAD_REQUEST);
            }
            validatedReplyToId = parentMsg.getId();
            User parentSender = userRepository.findById(parentMsg.getSenderId()).orElse(null);
            String parentSenderName = parentSender != null ? parentSender.getDisplayName() : "Thành viên";
            replyPreview = ReplyPreviewDto.from(parentMsg, parentSenderName);
        }

        Message message = Message.builder()
                .conversationId(conversationId)
                .senderId(senderId)
                .content(rawContent)
                .messageType(type)
                .fileUrl(request.getFileUrl())
                .fileName(request.getFileName())
                .fileSize(request.getFileSize())
                .durationMs(request.getDurationMs())
                .important(request.isImportant())
                .replyToId(validatedReplyToId)
                .forwarded(request.isForwarded())
                .forwardedFromMessageId(request.getForwardedFromMessageId())
                .build();

        Message savedMessage = messageRepository.save(message);

        String previewContent = computeConversationPreview(savedMessage);
        LocalDateTime savedTime = savedMessage.getCreatedAt() != null ? savedMessage.getCreatedAt() : LocalDateTime.now();
        if (savedMessage.getCreatedAt() == null) {
            savedMessage.setCreatedAt(savedTime);
        }

        conversation.setLastMessageContent(previewContent);
        conversation.setLastMessageAt(savedTime);
        conversationRepository.save(conversation);

        conversationMemberRepository.findByConversationIdAndUserId(conversationId, senderId)
                .ifPresent(senderMember -> {
                    senderMember.setLastReadAt(savedTime);
                    senderMember.setLastReadMessageId(savedMessage.getId());
                    conversationMemberRepository.save(senderMember);
                });

        User sender = userRepository.findById(senderId).orElse(null);
        String senderName = sender != null ? sender.getDisplayName() : "Tôi";
        String senderAvatar = sender != null ? sender.getAvatarUrl() : null;

        notifyMentionedMembers(conversation, savedMessage, sender);

        log.info("Lưu tin nhắn mới trong hội thoại {}: sender={}, type={}", conversationId, senderId, type);

        return MessageDto.from(savedMessage, senderName, senderAvatar, null, replyPreview, List.of());
    }

    @Override
    @Transactional
    public List<MessageDto> forwardMessage(UUID sourceConversationId, UUID messageId, UUID requesterId, ForwardMessageRequest request) {
        if (request == null || request.conversationIds() == null || request.conversationIds().isEmpty()) {
            throw new AppException("Danh sách hội thoại nhận chuyển tiếp không được để trống", HttpStatus.BAD_REQUEST);
        }
        if (!conversationMemberRepository.existsByConversationIdAndUserId(sourceConversationId, requesterId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }

        Message source = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy tin nhắn cần chuyển tiếp", HttpStatus.NOT_FOUND));
        if (!source.getConversationId().equals(sourceConversationId)) {
            throw new AppException("Tin nhắn không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }
        if (source.isRecalledMessage()) {
            throw new AppException("Không thể chuyển tiếp tin nhắn đã được thu hồi", HttpStatus.BAD_REQUEST);
        }
        if (source.getMessageType() == MessageType.POLL) {
            throw new AppException("Không thể chuyển tiếp tin nhắn khảo sát", HttpStatus.BAD_REQUEST);
        }
        if (source.getMessageType() == MessageType.SYSTEM
                || (source.getContent() != null && (source.getContent().startsWith("GROUP_CALL_INVITE:")
                        || source.getContent().startsWith("CALL_LOG|")))) {
            throw new AppException("Không thể chuyển tiếp tin nhắn hệ thống", HttpStatus.BAD_REQUEST);
        }

        LinkedHashSet<UUID> targetConversationIds = request.conversationIds().stream()
                .filter(id -> id != null)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (targetConversationIds.isEmpty()) {
            throw new AppException("Danh sách hội thoại nhận chuyển tiếp không hợp lệ", HttpStatus.BAD_REQUEST);
        }

        List<MessageDto> results = new ArrayList<>();
        for (UUID targetId : targetConversationIds) {
            if (!conversationMemberRepository.existsByConversationIdAndUserId(targetId, requesterId)) {
                throw new AppException("Bạn không phải thành viên của một trong các cuộc trò chuyện nhận chuyển tiếp", HttpStatus.FORBIDDEN);
            }
            SendMessageRequest forwardRequest = SendMessageRequest.builder()
                    .content(source.getContent())
                    .messageType(source.getMessageType())
                    .fileUrl(source.getFileUrl())
                    .fileName(source.getFileName())
                    .fileSize(source.getFileSize())
                    .important(false)
                    .forwarded(true)
                    .forwardedFromMessageId(source.getId())
                    .build();
            results.add(saveMessage(targetId, requesterId, forwardRequest));
        }

        log.info("Chuyển tiếp tin nhắn {} từ hội thoại {} tới {} hội thoại bởi {}",
                messageId, sourceConversationId, results.size(), requesterId);
        return results;
    }

    @Override
    @Transactional
    public MessageDto createPoll(UUID conversationId, UUID creatorId, CreatePollRequest request) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, creatorId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }
        Conversation conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new AppException("Cuộc trò chuyện không tồn tại", HttpStatus.NOT_FOUND));

        String question = request != null && request.getQuestion() != null ? request.getQuestion().trim() : "";
        if (question.isEmpty()) {
            throw new AppException("Câu hỏi khảo sát không được để trống", HttpStatus.BAD_REQUEST);
        }
        if (question.length() > 300) {
            question = question.substring(0, 300);
        }

        List<String> options = normalizePollOptions(request != null ? request.getOptions() : null);
        if (options.size() < 2) {
            throw new AppException("Khảo sát cần ít nhất 2 lựa chọn", HttpStatus.BAD_REQUEST);
        }

        Message message = Message.builder()
                .conversationId(conversationId)
                .senderId(creatorId)
                .content(question)
                .messageType(MessageType.POLL)
                .build();
        Message savedMessage = messageRepository.save(message);

        int position = 1;
        for (String optionText : options) {
            pollOptionRepository.save(PollOption.builder()
                    .messageId(savedMessage.getId())
                    .text(optionText)
                    .position(position++)
                    .createdBy(creatorId)
                    .build());
        }

        LocalDateTime savedTime = savedMessage.getCreatedAt() != null ? savedMessage.getCreatedAt() : LocalDateTime.now();
        if (savedMessage.getCreatedAt() == null) {
            savedMessage.setCreatedAt(savedTime);
        }
        conversation.setLastMessageContent(computeConversationPreview(savedMessage));
        conversation.setLastMessageAt(savedTime);
        conversationRepository.save(conversation);

        conversationMemberRepository.findByConversationIdAndUserId(conversationId, creatorId)
                .ifPresent(member -> {
                    member.setLastReadAt(savedTime);
                    member.setLastReadMessageId(savedMessage.getId());
                    conversationMemberRepository.save(member);
                });

        log.info("Tạo khảo sát trong hội thoại {} bởi {} với {} lựa chọn", conversationId, creatorId, options.size());
        List<MessageDto> mapped = mapMessagesToDtos(List.of(savedMessage));
        return mapped.isEmpty() ? MessageDto.from(savedMessage, "Tôi", null) : mapped.get(0);
    }

    @Override
    @Transactional
    public PollUpdateEventDto votePoll(UUID conversationId, UUID messageId, UUID userId, UUID optionId) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }
        Message message = requirePollMessage(conversationId, messageId);

        if (optionId == null) {
            throw new AppException("Lựa chọn không hợp lệ", HttpStatus.BAD_REQUEST);
        }
        PollOption option = pollOptionRepository.findById(optionId)
                .orElseThrow(() -> new AppException("Lựa chọn không tồn tại", HttpStatus.NOT_FOUND));
        if (!option.getMessageId().equals(messageId)) {
            throw new AppException("Lựa chọn không thuộc khảo sát này", HttpStatus.BAD_REQUEST);
        }

        Optional<PollVote> existingVote = pollVoteRepository.findByMessageIdAndUserId(messageId, userId);
        if (existingVote.isPresent() && existingVote.get().getOptionId().equals(optionId)) {
            // Bấm lại đúng lựa chọn đã chọn → hủy phiếu
            pollVoteRepository.delete(existingVote.get());
        } else if (existingVote.isPresent()) {
            // Đổi sang lựa chọn khác → cập nhật phiếu hiện tại
            PollVote vote = existingVote.get();
            vote.setOptionId(optionId);
            pollVoteRepository.save(vote);
        } else {
            pollVoteRepository.save(PollVote.builder()
                    .messageId(messageId)
                    .optionId(optionId)
                    .userId(userId)
                    .build());
        }

        bumpPollMessage(conversationId, message);
        log.info("Người dùng {} bình chọn khảo sát {} trong hội thoại {}", userId, messageId, conversationId);
        return buildPollUpdateEvent(conversationId, message);
    }

    @Override
    @Transactional
    public PollUpdateEventDto addPollOption(UUID conversationId, UUID messageId, UUID userId, String text) {
        if (!conversationMemberRepository.existsByConversationIdAndUserId(conversationId, userId)) {
            throw new AppException("Bạn không phải thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN);
        }
        Message message = requirePollMessage(conversationId, messageId);

        String optionText = text != null ? text.trim() : "";
        if (optionText.isEmpty()) {
            throw new AppException("Nội dung lựa chọn không được để trống", HttpStatus.BAD_REQUEST);
        }
        if (optionText.length() > 200) {
            throw new AppException("Lựa chọn tối đa 200 ký tự", HttpStatus.BAD_REQUEST);
        }
        long existingCount = pollOptionRepository.countByMessageId(messageId);
        if (existingCount >= 10) {
            throw new AppException("Khảo sát tối đa 10 lựa chọn", HttpStatus.BAD_REQUEST);
        }
        if (pollOptionRepository.existsByMessageIdAndTextIgnoreCase(messageId, optionText)) {
            throw new AppException("Lựa chọn này đã tồn tại", HttpStatus.BAD_REQUEST);
        }

        pollOptionRepository.save(PollOption.builder()
                .messageId(messageId)
                .text(optionText)
                .position((int) existingCount + 1)
                .createdBy(userId)
                .build());

        bumpPollMessage(conversationId, message);
        log.info("Người dùng {} thêm lựa chọn vào khảo sát {} trong hội thoại {}", userId, messageId, conversationId);
        return buildPollUpdateEvent(conversationId, message);
    }

    private Message requirePollMessage(UUID conversationId, UUID messageId) {
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new AppException("Không tìm thấy khảo sát", HttpStatus.NOT_FOUND));
        if (!message.getConversationId().equals(conversationId)) {
            throw new AppException("Khảo sát không thuộc cuộc trò chuyện này", HttpStatus.BAD_REQUEST);
        }
        if (message.getMessageType() != MessageType.POLL) {
            throw new AppException("Tin nhắn không phải là khảo sát", HttpStatus.BAD_REQUEST);
        }
        if (message.isRecalledMessage()) {
            throw new AppException("Khảo sát đã bị thu hồi", HttpStatus.BAD_REQUEST);
        }
        return message;
    }

    private List<String> normalizePollOptions(List<String> rawOptions) {
        if (rawOptions == null) {
            return List.of();
        }
        LinkedHashMap<String, String> uniqueOptions = new LinkedHashMap<>();
        for (String raw : rawOptions) {
            if (raw == null) {
                continue;
            }
            String trimmed = raw.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            if (trimmed.length() > 200) {
                trimmed = trimmed.substring(0, 200);
            }
            uniqueOptions.putIfAbsent(trimmed.toLowerCase(Locale.ROOT), trimmed);
        }
        List<String> result = new ArrayList<>(uniqueOptions.values());
        if (result.size() > 10) {
            result = result.subList(0, 10);
        }
        return result;
    }

    private void bumpPollMessage(UUID conversationId, Message message) {
        LocalDateTime now = LocalDateTime.now();
        message.setBumpedAt(now);
        messageRepository.save(message);
        conversationRepository.findById(conversationId).ifPresent(conversation -> {
            conversation.setLastMessageContent(computeConversationPreview(message));
            conversation.setLastMessageAt(now);
            conversationRepository.save(conversation);
        });
    }

    private PollUpdateEventDto buildPollUpdateEvent(UUID conversationId, Message message) {
        List<MessageDto> mapped = mapMessagesToDtos(List.of(message));
        MessageDto dto = mapped.isEmpty() ? MessageDto.from(message, "Thành viên", null) : mapped.get(0);
        return PollUpdateEventDto.builder()
                .conversationId(conversationId)
                .messageId(message.getId())
                .message(dto)
                .bumped(true)
                .build();
    }

    private void notifyMentionedMembers(Conversation conversation, Message savedMessage, User sender) {
        if (notificationService == null || savedMessage == null || sender == null) {
            return;
        }
        if (savedMessage.getMessageType() != MessageType.TEXT) {
            return;
        }
        String content = savedMessage.getContent();
        if (content == null || !content.contains("@")
                || content.startsWith("GROUP_CALL_INVITE:")
                || content.startsWith("CALL_LOG|")) {
            return;
        }

        String lowerContent = content.toLowerCase(Locale.ROOT);
        boolean mentionAll = conversation.getType() == ConversationType.GROUP
                && (lowerContent.contains("@everyone") || lowerContent.contains("@all"));

        List<ConversationMember> members = conversationMemberRepository.findByConversationId(conversation.getId());
        if (members == null || members.isEmpty()) {
            return;
        }

        List<UUID> otherUserIds = members.stream()
                .map(ConversationMember::getUserId)
                .filter(id -> !id.equals(sender.getId()))
                .distinct()
                .collect(Collectors.toList());
        if (otherUserIds.isEmpty()) {
            return;
        }

        String convTitle = conversation.getType() == ConversationType.GROUP && conversation.getName() != null
                ? "trong nhóm " + conversation.getName()
                : "trong cuộc trò chuyện";
        String snippet = content.length() > 160 ? content.substring(0, 157) + "..." : content;

        for (User target : userRepository.findAllById(otherUserIds)) {
            boolean isMentioned = mentionAll;
            if (!isMentioned && target.getDisplayName() != null && !target.getDisplayName().isBlank()) {
                String tagByName = "@" + target.getDisplayName().trim().toLowerCase(Locale.ROOT);
                if (lowerContent.contains(tagByName)) {
                    isMentioned = true;
                }
            }
            if (!isMentioned && target.getUsername() != null && !target.getUsername().isBlank()) {
                String tagByUsername = "@" + target.getUsername().trim().toLowerCase(Locale.ROOT);
                if (lowerContent.contains(tagByUsername)) {
                    isMentioned = true;
                }
            }
            if (isMentioned) {
                notificationService.createAndPush(
                        target.getId(),
                        sender,
                        NotificationType.MENTION,
                        sender.getDisplayName() + " đã nhắc đến bạn " + convTitle,
                        snippet,
                        conversation.getId(),
                        savedMessage.getId()
                );
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<UserDto> searchUsers(String query, UUID currentUserId) {
        if (friendshipService != null) {
            return friendshipService.getFriends(currentUserId, query, null, 0, 100).getContent();
        }
        List<User> users;
        if (query == null || query.isBlank()) {
            users = userRepository.findTop20ByIdNotOrderByDisplayNameAsc(currentUserId);
        } else {
            users = userRepository.searchUsers(query.trim(), currentUserId);
        }
        return users.stream().map(this::toUserDtoWithPresence).collect(Collectors.toList());
    }

    private List<ConversationMemberDto> buildMemberDtos(List<ConversationMember> members) {
        if (members == null || members.isEmpty()) {
            return List.of();
        }
        List<UUID> userIds = members.stream()
                .map(ConversationMember::getUserId)
                .distinct()
                .collect(Collectors.toList());

        Map<UUID, User> userMap = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, u -> u));

        return members.stream()
                .map(m -> {
                    User u = userMap.get(m.getUserId());
                    ConversationMemberDto dto = ConversationMemberDto.from(m, u);
                    if (presenceService != null && u != null && u.getId() != null) {
                        dto.setStatus(presenceService.getUserStatus(u.getId(), u.getStatus()));
                    }
                    return dto;
                })
                .sorted(Comparator.comparing((ConversationMemberDto dto) -> dto.getRole() != MemberRole.ADMIN)
                        .thenComparing(dto -> dto.getDisplayName() != null ? dto.getDisplayName() : ""))
                .collect(Collectors.toList());
    }

    private long calculateUnreadCount(UUID conversationId, ConversationMember currentMember) {
        if (currentMember == null || currentMember.getUserId() == null) {
            return 0L;
        }
        LocalDateTime baseline = currentMember.getLastReadAt() != null
                ? currentMember.getLastReadAt()
                : currentMember.getJoinedAt();
        if (baseline == null) {
            return 0L;
        }
        return messageRepository.countUnreadMessagesAfter(conversationId, currentMember.getUserId(), baseline);
    }

    private String computeConversationPreview(Message msg) {
        if (msg == null) {
            return "";
        }
        if (msg.isRecalledMessage()) {
            return MessageDto.RECALLED_PLACEHOLDER;
        }
        MessageType type = msg.getMessageType() != null ? msg.getMessageType() : MessageType.TEXT;
        String basePreview = switch (type) {
            case IMAGE -> "📷 [Hình ảnh] " + msg.getContent();
            case FILE -> "📎 [Tệp] " + (msg.getFileName() != null ? msg.getFileName() : msg.getContent());
            case VOICE -> "🎤 [Tin nhắn thoại]";
            case POLL -> "📊 " + msg.getContent();
            default -> msg.getContent();
        };
        return msg.isImportant() ? "❗ " + basePreview : basePreview;
    }

    private void refreshConversationLastMessagePreviewIfLatest(UUID conversationId, Message updatedMessage) {
        if (updatedMessage == null || updatedMessage.getId() == null) {
            return;
        }
        Optional<Message> latestOpt = messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conversationId);
        if (latestOpt.isPresent() && updatedMessage.getId().equals(latestOpt.get().getId())) {
            conversationRepository.findById(conversationId).ifPresent(conv -> {
                conv.setLastMessageContent(computeConversationPreview(updatedMessage));
                conversationRepository.save(conv);
            });
        }
    }
}
