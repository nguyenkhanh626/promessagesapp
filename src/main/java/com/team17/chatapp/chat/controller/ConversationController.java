package com.team17.chatapp.chat.controller;

import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.dto.AddGroupMembersRequest;
import com.team17.chatapp.chat.dto.AddPollOptionRequest;
import com.team17.chatapp.chat.dto.ConversationDto;
import com.team17.chatapp.chat.dto.ConversationMediaDto;
import com.team17.chatapp.chat.dto.ConversationMemberDto;
import com.team17.chatapp.chat.dto.CreateGroupConversationRequest;
import com.team17.chatapp.chat.dto.CreatePollRequest;
import com.team17.chatapp.chat.dto.DirectConversationRequest;
import com.team17.chatapp.chat.dto.EditMessageRequest;
import com.team17.chatapp.chat.dto.ForwardMessageRequest;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.dto.MessageUpdateEventDto;
import com.team17.chatapp.chat.dto.PagedMessagesDto;
import com.team17.chatapp.chat.dto.PinMessageEventDto;
import com.team17.chatapp.chat.dto.PollUpdateEventDto;
import com.team17.chatapp.chat.dto.PresenceEventDto;
import com.team17.chatapp.chat.dto.PollVoteRequest;
import com.team17.chatapp.chat.dto.ReactionEventDto;
import com.team17.chatapp.chat.dto.ReactionRequest;
import com.team17.chatapp.chat.dto.ReadReceiptEventDto;
import com.team17.chatapp.chat.dto.SendMessageRequest;
import com.team17.chatapp.chat.dto.TypingEventPayload;
import com.team17.chatapp.chat.dto.UpdateGroupConversationRequest;
import com.team17.chatapp.chat.dto.UpdateStatusRequest;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.service.ChatService;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.common.ApiResponse;
import com.team17.chatapp.exception.AppException;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Tag(name = "Chat & Users", description = "Quản lý hội thoại, thành viên, tin nhắn, reaction, trạng thái và danh bạ.")
@SecurityRequirement(name = "bearerAuth")
public class ConversationController {

    private final ChatService chatService;
    private final PresenceService presenceService;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new AppException("Chưa đăng nhập", HttpStatus.UNAUTHORIZED);
        }
        return userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException("Người dùng không tồn tại", HttpStatus.NOT_FOUND));
    }

    @GetMapping("/conversations")
    public ResponseEntity<ApiResponse<List<ConversationDto>>> getMyConversations(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        List<ConversationDto> conversations = chatService.getUserConversations(currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(conversations));
    }

    @PostMapping("/conversations/direct")
    public ResponseEntity<ApiResponse<ConversationDto>> getOrCreateDirectConversation(
            @Valid @RequestBody DirectConversationRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ConversationDto conversation = chatService.getOrCreateDirectConversation(currentUser.getId(), request.getTargetUserId());
        if (conversation != null && conversation.getId() != null) {
            notifyConversationParticipants(conversation.getId(), currentUser.getId(), null);
        }
        return ResponseEntity.ok(ApiResponse.success("Mở cuộc trò chuyện 1-1 thành công", conversation));
    }

    @PostMapping("/conversations/group")
    public ResponseEntity<ApiResponse<ConversationDto>> createGroupConversation(
            @Valid @RequestBody CreateGroupConversationRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ConversationDto conversation = chatService.createGroupConversation(currentUser.getId(), request);
        notifyGroupMembers(conversation);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Tạo nhóm trò chuyện thành công", conversation));
    }

    @PutMapping("/conversations/{id}/group")
    public ResponseEntity<ApiResponse<ConversationDto>> updateGroupConversation(
            @PathVariable("id") UUID conversationId,
            @Valid @RequestBody UpdateGroupConversationRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ConversationDto updated = chatService.updateGroupConversation(conversationId, currentUser.getId(), request);
        notifyGroupMembers(updated);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật thông tin nhóm thành công", updated));
    }

    @GetMapping("/conversations/{id}")
    public ResponseEntity<ApiResponse<ConversationDto>> getConversationDetail(
            @PathVariable("id") UUID conversationId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ConversationDto conversation = chatService.getConversationById(conversationId, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(conversation));
    }

    @GetMapping("/conversations/{id}/members")
    public ResponseEntity<ApiResponse<List<ConversationMemberDto>>> getConversationMembers(
            @PathVariable("id") UUID conversationId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<ConversationMemberDto> members = chatService.getConversationMembers(conversationId, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(members));
    }

    @PostMapping("/conversations/{id}/members")
    public ResponseEntity<ApiResponse<ConversationDto>> addMembersToGroup(
            @PathVariable("id") UUID conversationId,
            @Valid @RequestBody AddGroupMembersRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ConversationDto updated = chatService.addMembersToGroup(conversationId, currentUser.getId(), request);
        notifyGroupMembers(updated);
        return ResponseEntity.ok(ApiResponse.success("Thêm thành viên vào nhóm thành công", updated));
    }

    @DeleteMapping("/conversations/{id}/members/{userId}")
    public ResponseEntity<ApiResponse<Void>> removeMemberFromGroup(
            @PathVariable("id") UUID conversationId,
            @PathVariable("userId") UUID targetUserId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        chatService.removeMemberFromGroup(conversationId, currentUser.getId(), targetUserId);
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật danh sách thành viên nhóm", null));
    }

    @GetMapping("/conversations/{id}/messages")
    public ResponseEntity<ApiResponse<List<MessageDto>>> getConversationMessages(
            @PathVariable("id") UUID conversationId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<MessageDto> messages = chatService.getAllMessagesAsc(conversationId, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(messages));
    }

    @GetMapping("/conversations/{id}/messages/paged")
    public ResponseEntity<ApiResponse<PagedMessagesDto>> getPagedConversationMessages(
            @PathVariable("id") UUID conversationId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "30") int size,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PagedMessagesDto paged = chatService.getPagedMessages(conversationId, currentUser.getId(), page, size);
        return ResponseEntity.ok(ApiResponse.success(paged));
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/reactions")
    public ResponseEntity<ApiResponse<ReactionEventDto>> toggleReaction(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            @Valid @RequestBody ReactionRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ReactionEventDto event = chatService.toggleMessageReaction(
                conversationId, messageId, currentUser.getId(), request.getEmoji()
        );
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/reaction", event);
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật cảm xúc tin nhắn", event));
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/pin")
    public ResponseEntity<ApiResponse<PinMessageEventDto>> pinMessage(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PinMessageEventDto event = chatService.togglePinMessage(conversationId, messageId, currentUser.getId(), true);
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/pin", event);
        return ResponseEntity.ok(ApiResponse.success("Đã ghim tin nhắn thành công", event));
    }

    @DeleteMapping("/conversations/{id}/messages/{messageId}/pin")
    public ResponseEntity<ApiResponse<PinMessageEventDto>> unpinMessage(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PinMessageEventDto event = chatService.togglePinMessage(conversationId, messageId, currentUser.getId(), false);
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/pin", event);
        return ResponseEntity.ok(ApiResponse.success("Đã bỏ ghim tin nhắn", event));
    }

    @GetMapping("/conversations/{id}/pinned-messages")
    public ResponseEntity<ApiResponse<List<MessageDto>>> getPinnedMessages(
            @PathVariable("id") UUID conversationId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<MessageDto> pinnedMessages = chatService.getPinnedMessages(conversationId, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(pinnedMessages));
    }

    @PutMapping("/conversations/{id}/messages/{messageId}")
    public ResponseEntity<ApiResponse<MessageUpdateEventDto>> editMessage(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            @Valid @RequestBody EditMessageRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        MessageUpdateEventDto event = chatService.editMessage(conversationId, messageId, currentUser.getId(), request);
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/update", event);
        notifyConversationParticipants(conversationId, currentUser.getId(), null);
        return ResponseEntity.ok(ApiResponse.success("Đã chỉnh sửa tin nhắn", event));
    }

    @DeleteMapping("/conversations/{id}/messages/{messageId}")
    public ResponseEntity<ApiResponse<MessageUpdateEventDto>> recallMessage(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        MessageUpdateEventDto event = chatService.recallMessage(conversationId, messageId, currentUser.getId());
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/update", event);
        notifyConversationParticipants(conversationId, currentUser.getId(), null);
        return ResponseEntity.ok(ApiResponse.success("Đã thu hồi tin nhắn", event));
    }

    @PostMapping("/conversations/{id}/read")
    public ResponseEntity<ApiResponse<ReadReceiptEventDto>> markConversationAsRead(
            @PathVariable("id") UUID conversationId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        ReadReceiptEventDto event = chatService.markConversationAsRead(conversationId, currentUser.getId());
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/read", event);
        return ResponseEntity.ok(ApiResponse.success("Đã đánh dấu đã xem tin nhắn", event));
    }

    @GetMapping("/conversations/{id}/media")
    public ResponseEntity<ApiResponse<List<ConversationMediaDto>>> getConversationMedia(
            @PathVariable("id") UUID conversationId,
            @RequestParam(value = "type", required = false) String type,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        MessageType filterType = null;
        if (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type)) {
            try {
                filterType = MessageType.valueOf(type.trim().toUpperCase());
            } catch (IllegalArgumentException ignored) {
                filterType = null;
            }
        }
        List<ConversationMediaDto> mediaList = chatService.getConversationMedia(conversationId, currentUser.getId(), filterType);
        return ResponseEntity.ok(ApiResponse.success(mediaList));
    }

    @GetMapping("/conversations/{id}/messages/search")
    public ResponseEntity<ApiResponse<List<MessageDto>>> searchMessagesInConversation(
            @PathVariable("id") UUID conversationId,
            @RequestParam("q") String keyword,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<MessageDto> results = chatService.searchMessagesInConversation(conversationId, currentUser.getId(), keyword);
        return ResponseEntity.ok(ApiResponse.success(results));
    }

    @GetMapping("/messages/search")
    public ResponseEntity<ApiResponse<List<MessageDto>>> searchAllMessages(
            @RequestParam("q") String keyword,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<MessageDto> results = chatService.searchAllMyMessages(currentUser.getId(), keyword);
        return ResponseEntity.ok(ApiResponse.success(results));
    }

    @PostMapping("/conversations/{id}/messages")
    public ResponseEntity<ApiResponse<MessageDto>> sendMessage(
            @PathVariable("id") UUID conversationId,
            @Valid @RequestBody SendMessageRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        MessageDto messageDto = chatService.saveMessage(conversationId, currentUser.getId(), request);

        // Broadcast thời gian thực qua kênh STOMP WebSocket của phòng chat
        messagingTemplate.convertAndSend("/topic/chat/" + conversationId, messageDto);
        // Đồng thời đẩy cập nhật hội thoại & tin nhắn tới kênh riêng của từng thành viên
        // (giúp người nhận chưa mở cuộc trò chuyện đó hoặc lần đầu nhắn tin thấy ngay lập tức không cần F5)
        notifyConversationParticipants(conversationId, currentUser.getId(), messageDto);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Gửi tin nhắn thành công", messageDto));
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/forward")
    public ResponseEntity<ApiResponse<List<MessageDto>>> forwardMessage(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            @Valid @RequestBody ForwardMessageRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<MessageDto> forwarded = chatService.forwardMessage(conversationId, messageId, currentUser.getId(), request);

        // Phát lại tới từng hội thoại đích để mọi thành viên thấy ngay lập tức
        for (MessageDto messageDto : forwarded) {
            messagingTemplate.convertAndSend("/topic/chat/" + messageDto.getConversationId(), messageDto);
            notifyConversationParticipants(messageDto.getConversationId(), currentUser.getId(), messageDto);
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đã chuyển tiếp tin nhắn", forwarded));
    }

    @PostMapping("/conversations/{id}/polls")
    public ResponseEntity<ApiResponse<MessageDto>> createPoll(
            @PathVariable("id") UUID conversationId,
            @Valid @RequestBody CreatePollRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        MessageDto pollMessage = chatService.createPoll(conversationId, currentUser.getId(), request);

        messagingTemplate.convertAndSend("/topic/chat/" + conversationId, pollMessage);
        notifyConversationParticipants(conversationId, currentUser.getId(), pollMessage);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Tạo khảo sát thành công", pollMessage));
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/poll/vote")
    public ResponseEntity<ApiResponse<PollUpdateEventDto>> votePoll(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            @Valid @RequestBody PollVoteRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PollUpdateEventDto event = chatService.votePoll(conversationId, messageId, currentUser.getId(), request.optionId());

        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/poll", event);
        notifyConversationParticipants(conversationId, currentUser.getId(), event.getMessage());

        return ResponseEntity.ok(ApiResponse.success("Đã ghi nhận bình chọn", event));
    }

    @PostMapping("/conversations/{id}/messages/{messageId}/poll/options")
    public ResponseEntity<ApiResponse<PollUpdateEventDto>> addPollOption(
            @PathVariable("id") UUID conversationId,
            @PathVariable("messageId") UUID messageId,
            @Valid @RequestBody AddPollOptionRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PollUpdateEventDto event = chatService.addPollOption(conversationId, messageId, currentUser.getId(), request.text());

        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/poll", event);
        notifyConversationParticipants(conversationId, currentUser.getId(), event.getMessage());

        return ResponseEntity.ok(ApiResponse.success("Đã thêm lựa chọn", event));
    }

    @PostMapping("/conversations/{id}/typing")
    public ResponseEntity<ApiResponse<Void>> sendTypingIndicator(
            @PathVariable("id") UUID conversationId,
            @RequestBody TypingEventPayload payload,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        TypingEventPayload event = TypingEventPayload.builder()
                .conversationId(conversationId)
                .userId(currentUser.getId())
                .displayName(currentUser.getDisplayName())
                .avatarUrl(currentUser.getAvatarUrl())
                .typing(payload != null && payload.isTyping())
                .build();

        messagingTemplate.convertAndSend("/topic/chat/" + conversationId + "/typing", event);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @PutMapping("/users/me/status")
    public ResponseEntity<ApiResponse<PresenceEventDto>> updateMyStatus(
            @Valid @RequestBody UpdateStatusRequest request,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PresenceEventDto event = presenceService.updateUserStatus(currentUser.getId(), request.getStatus());
        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật trạng thái hoạt động", event));
    }

    @GetMapping("/users/directory")
    public ResponseEntity<ApiResponse<List<UserDto>>> getUserDirectory(
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) UserStatus status,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<UserDto> directory = presenceService.getUserDirectory(currentUser.getId(), query, status);
        return ResponseEntity.ok(ApiResponse.success(directory));
    }

    @GetMapping("/users/search")
    public ResponseEntity<ApiResponse<List<UserDto>>> searchUsers(
            @RequestParam(value = "q", required = false) String query,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        List<UserDto> users = chatService.searchUsers(query, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(users));
    }

    private void notifyConversationParticipants(UUID conversationId, UUID requesterId, MessageDto newMessage) {
        List<ConversationMemberDto> members = chatService.getConversationMembers(conversationId, requesterId);
        if (members == null || members.isEmpty()) {
            return;
        }
        for (ConversationMemberDto member : members) {
            if (member.getEmail() == null || member.getEmail().isBlank()) {
                continue;
            }
            ConversationDto personalizedConv = chatService.getConversationById(conversationId, member.getUserId());
            if (personalizedConv != null) {
                messagingTemplate.convertAndSendToUser(
                        member.getEmail(),
                        "/queue/conversations",
                        personalizedConv
                );
            }
            if (newMessage != null) {
                messagingTemplate.convertAndSendToUser(
                        member.getEmail(),
                        "/queue/messages",
                        newMessage
                );
            }
        }
    }

    private void notifyGroupMembers(ConversationDto conversation) {
        if (conversation == null || conversation.getMembers() == null) {
            return;
        }
        for (ConversationMemberDto member : conversation.getMembers()) {
            ConversationDto payload = conversation;
            if (conversation.getId() != null && member.getUserId() != null) {
                try {
                    ConversationDto personalized = chatService.getConversationById(conversation.getId(), member.getUserId());
                    if (personalized != null) {
                        payload = personalized;
                    }
                } catch (Exception ignored) {
                    payload = conversation;
                }
            }
            if (member.getEmail() != null && !member.getEmail().isBlank()) {
                messagingTemplate.convertAndSendToUser(
                        member.getEmail(),
                        "/queue/conversations",
                        payload
                );
            } else if (member.getUserId() != null) {
                messagingTemplate.convertAndSendToUser(
                        member.getUserId().toString(),
                        "/queue/conversations",
                        payload
                );
            }
        }
    }
}
