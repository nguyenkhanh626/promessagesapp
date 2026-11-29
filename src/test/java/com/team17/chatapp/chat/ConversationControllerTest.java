package com.team17.chatapp.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.controller.ConversationController;
import com.team17.chatapp.chat.dto.AddGroupMembersRequest;
import com.team17.chatapp.chat.dto.ConversationDto;
import com.team17.chatapp.chat.dto.ConversationMediaDto;
import com.team17.chatapp.chat.dto.ConversationMemberDto;
import com.team17.chatapp.chat.dto.CreateGroupConversationRequest;
import com.team17.chatapp.chat.dto.DirectConversationRequest;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.dto.MessageReactionDto;
import com.team17.chatapp.chat.dto.PagedMessagesDto;
import com.team17.chatapp.chat.dto.PinMessageEventDto;
import com.team17.chatapp.chat.dto.PresenceEventDto;
import com.team17.chatapp.chat.dto.ReactionEventDto;
import com.team17.chatapp.chat.dto.ReactionRequest;
import com.team17.chatapp.chat.dto.SendMessageRequest;
import com.team17.chatapp.chat.dto.UpdateStatusRequest;
import com.team17.chatapp.chat.entity.ConversationType;
import com.team17.chatapp.chat.entity.MemberRole;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.service.ChatService;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ConversationControllerTest {

    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Mock
    private ChatService chatService;

    @Mock
    private PresenceService presenceService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @InjectMocks
    private ConversationController conversationController;

    private User currentUser;
    private UsernamePasswordAuthenticationToken authPrincipal;
    private UUID conversationId;
    private UUID targetUserId;
    private UUID messageId;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(conversationController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        currentUser = User.builder()
                .email("member1@promessages.vn")
                .displayName("Thanh Vien 1")
                .role(Role.ROLE_USER)
                .status(UserStatus.ONLINE)
                .build();
        currentUser.setId(UUID.randomUUID());

        authPrincipal = new UsernamePasswordAuthenticationToken(
                currentUser.getEmail(), null, Collections.emptyList()
        );

        conversationId = UUID.randomUUID();
        targetUserId = UUID.randomUUID();
        messageId = UUID.randomUUID();
    }

    private void mockAuthenticatedUser() {
        when(userRepository.findByEmail(currentUser.getEmail())).thenReturn(Optional.of(currentUser));
    }

    @Test
    @DisplayName("GET /api/conversations - Khi chưa đăng nhập (thiếu JWT Principal) trả về 401 Unauthorized")
    void getMyConversations_Unauthenticated_Returns401() throws Exception {
        mockMvc.perform(get("/api/conversations"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Chưa đăng nhập"));
    }

    @Test
    @DisplayName("GET /api/conversations - Lấy danh sách hội thoại của người dùng thành công (200 OK)")
    void getMyConversations_Success() throws Exception {
        mockAuthenticatedUser();
        ConversationDto sampleConv = ConversationDto.builder()
                .id(conversationId)
                .name("Nhóm Đồ Án Tuần 7")
                .type(ConversationType.GROUP)
                .memberCount(3)
                .build();

        when(chatService.getUserConversations(currentUser.getId())).thenReturn(List.of(sampleConv));

        mockMvc.perform(get("/api/conversations").principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].id").value(conversationId.toString()))
                .andExpect(jsonPath("$.data[0].name").value("Nhóm Đồ Án Tuần 7"));
    }

    @Test
    @DisplayName("POST /api/conversations/direct - Mở hoặc tạo hội thoại 1-1 thành công (200 OK)")
    void getOrCreateDirectConversation_Success() throws Exception {
        mockAuthenticatedUser();
        DirectConversationRequest request = DirectConversationRequest.builder()
                .targetUserId(targetUserId)
                .build();

        ConversationDto directDto = ConversationDto.builder()
                .id(conversationId)
                .name("Nguyen Van B")
                .type(ConversationType.DIRECT)
                .memberCount(2)
                .build();

        when(chatService.getOrCreateDirectConversation(currentUser.getId(), targetUserId))
                .thenReturn(directDto);

        mockMvc.perform(post("/api/conversations/direct")
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.type").value("DIRECT"))
                .andExpect(jsonPath("$.data.name").value("Nguyen Van B"));
    }

    @Test
    @DisplayName("POST /api/conversations/group - Tạo nhóm chat thành công trả về 201 Created & bắn thông báo STOMP")
    void createGroupConversation_Success() throws Exception {
        mockAuthenticatedUser();
        CreateGroupConversationRequest request = CreateGroupConversationRequest.builder()
                .name("Team Release v1.0")
                .memberIds(List.of(targetUserId))
                .build();

        ConversationMemberDto memberDto = ConversationMemberDto.builder()
                .userId(targetUserId)
                .email("member2@promessages.vn")
                .displayName("Thanh Vien 2")
                .role(MemberRole.MEMBER)
                .build();

        ConversationDto groupDto = ConversationDto.builder()
                .id(conversationId)
                .name("Team Release v1.0")
                .type(ConversationType.GROUP)
                .memberCount(2)
                .currentUserRole(MemberRole.ADMIN)
                .members(List.of(memberDto))
                .build();

        when(chatService.createGroupConversation(eq(currentUser.getId()), any(CreateGroupConversationRequest.class)))
                .thenReturn(groupDto);

        mockMvc.perform(post("/api/conversations/group")
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.name").value("Team Release v1.0"))
                .andExpect(jsonPath("$.data.memberCount").value(2));

        verify(messagingTemplate).convertAndSendToUser(
                eq("member2@promessages.vn"),
                eq("/queue/conversations"),
                eq(groupDto)
        );
    }

    @Test
    @DisplayName("POST /api/conversations/group - Validate đầu vào sai (tên nhóm rỗng) trả về 400 Bad Request")
    void createGroupConversation_ValidationError_Returns400() throws Exception {
        CreateGroupConversationRequest invalidReq = CreateGroupConversationRequest.builder()
                .name("")
                .memberIds(List.of())
                .build();

        mockMvc.perform(post("/api/conversations/group")
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Validation error"));
    }

    @Test
    @DisplayName("POST & DELETE /api/conversations/{id}/members - Thêm và xóa thành viên nhóm thành công")
    void addAndRemoveGroupMembers_Success() throws Exception {
        mockAuthenticatedUser();
        AddGroupMembersRequest addReq = AddGroupMembersRequest.builder()
                .userIds(List.of(targetUserId))
                .build();

        ConversationDto updatedGroup = ConversationDto.builder()
                .id(conversationId)
                .name("Team Release v1.0")
                .type(ConversationType.GROUP)
                .memberCount(3)
                .build();

        when(chatService.addMembersToGroup(eq(conversationId), eq(currentUser.getId()), any(AddGroupMembersRequest.class)))
                .thenReturn(updatedGroup);
        doNothing().when(chatService).removeMemberFromGroup(conversationId, currentUser.getId(), targetUserId);

        mockMvc.perform(post("/api/conversations/{id}/members", conversationId)
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(addReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.memberCount").value(3));

        mockMvc.perform(delete("/api/conversations/{id}/members/{userId}", conversationId, targetUserId)
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    @DisplayName("GET /api/conversations/{id}/messages - Chặn thành viên ngoài phòng truy cập trả về 403 Forbidden")
    void getMessages_NonMember_Returns403() throws Exception {
        mockAuthenticatedUser();
        when(chatService.getAllMessagesAsc(conversationId, currentUser.getId()))
                .thenThrow(new AppException("Bạn không phải là thành viên của cuộc trò chuyện này", HttpStatus.FORBIDDEN));

        mockMvc.perform(get("/api/conversations/{id}/messages", conversationId)
                        .principal(authPrincipal))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Bạn không phải là thành viên của cuộc trò chuyện này"));
    }

    @Test
    @DisplayName("POST /api/conversations/{id}/messages - Gửi tin nhắn thành công (201) & phát STOMP /topic/chat/{id}")
    void sendMessage_Success_BroadcastsStomp() throws Exception {
        mockAuthenticatedUser();
        SendMessageRequest request = SendMessageRequest.builder()
                .content("Xin chào cả nhóm!")
                .messageType(MessageType.TEXT)
                .important(true)
                .build();

        MessageDto savedMsg = MessageDto.builder()
                .id(messageId)
                .conversationId(conversationId)
                .senderId(currentUser.getId())
                .senderName(currentUser.getDisplayName())
                .content("Xin chào cả nhóm!")
                .messageType(MessageType.TEXT)
                .important(true)
                .build();

        when(chatService.saveMessage(eq(conversationId), eq(currentUser.getId()), any(SendMessageRequest.class)))
                .thenReturn(savedMsg);

        mockMvc.perform(post("/api/conversations/{id}/messages", conversationId)
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.content").value("Xin chào cả nhóm!"))
                .andExpect(jsonPath("$.data.important").value(true));

        verify(messagingTemplate).convertAndSend(eq("/topic/chat/" + conversationId), eq(savedMsg));
    }

    @Test
    @DisplayName("GET /api/conversations/{id}/messages/paged - Phân trang tin nhắn hoạt động chính xác")
    void getPagedMessages_Success() throws Exception {
        mockAuthenticatedUser();
        MessageDto msg = MessageDto.builder()
                .id(messageId)
                .conversationId(conversationId)
                .content("Tin nhắn trang 0")
                .messageType(MessageType.TEXT)
                .build();

        PagedMessagesDto pagedDto = PagedMessagesDto.builder()
                .content(List.of(msg))
                .page(0)
                .size(20)
                .totalElements(45)
                .totalPages(3)
                .hasMore(true)
                .build();

        when(chatService.getPagedMessages(conversationId, currentUser.getId(), 0, 20)).thenReturn(pagedDto);

        mockMvc.perform(get("/api/conversations/{id}/messages/paged", conversationId)
                        .param("page", "0")
                        .param("size", "20")
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasMore").value(true))
                .andExpect(jsonPath("$.data.totalElements").value(45))
                .andExpect(jsonPath("$.data.content[0].content").value("Tin nhắn trang 0"));
    }

    @Test
    @DisplayName("POST & DELETE .../pin - Ghim và bỏ ghim tin nhắn thành công & phát sự kiện STOMP")
    void pinAndUnpinMessage_Success() throws Exception {
        mockAuthenticatedUser();
        PinMessageEventDto pinEvent = PinMessageEventDto.builder()
                .conversationId(conversationId)
                .messageId(messageId)
                .pinned(true)
                .pinnedById(currentUser.getId())
                .pinnedByName(currentUser.getDisplayName())
                .build();

        PinMessageEventDto unpinEvent = PinMessageEventDto.builder()
                .conversationId(conversationId)
                .messageId(messageId)
                .pinned(false)
                .build();

        when(chatService.togglePinMessage(conversationId, messageId, currentUser.getId(), true))
                .thenReturn(pinEvent);
        when(chatService.togglePinMessage(conversationId, messageId, currentUser.getId(), false))
                .thenReturn(unpinEvent);

        mockMvc.perform(post("/api/conversations/{id}/messages/{messageId}/pin", conversationId, messageId)
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pinned").value(true));

        mockMvc.perform(delete("/api/conversations/{id}/messages/{messageId}/pin", conversationId, messageId)
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pinned").value(false));

        verify(messagingTemplate).convertAndSend(eq("/topic/chat/" + conversationId + "/pin"), eq(pinEvent));
        verify(messagingTemplate).convertAndSend(eq("/topic/chat/" + conversationId + "/pin"), eq(unpinEvent));
    }

    @Test
    @DisplayName("POST .../reactions - Thả cảm xúc Emoji thành công & phát sự kiện STOMP")
    void toggleReaction_Success() throws Exception {
        mockAuthenticatedUser();
        ReactionRequest req = ReactionRequest.builder().emoji("❤️").build();
        ReactionEventDto eventDto = ReactionEventDto.builder()
                .conversationId(conversationId)
                .messageId(messageId)
                .reactions(List.of(MessageReactionDto.builder()
                        .emoji("❤️")
                        .count(1)
                        .userIds(List.of(currentUser.getId()))
                        .build()))
                .build();

        when(chatService.toggleMessageReaction(conversationId, messageId, currentUser.getId(), "❤️"))
                .thenReturn(eventDto);

        mockMvc.perform(post("/api/conversations/{id}/messages/{messageId}/reactions", conversationId, messageId)
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reactions[0].emoji").value("❤️"))
                .andExpect(jsonPath("$.data.reactions[0].count").value(1));

        verify(messagingTemplate).convertAndSend(eq("/topic/chat/" + conversationId + "/reaction"), eq(eventDto));
    }

    @Test
    @DisplayName("GET /media & /messages/search - Lấy kho media chia sẻ và tìm kiếm tin nhắn thành công")
    void getMediaAndSearchMessages_Success() throws Exception {
        mockAuthenticatedUser();
        ConversationMediaDto mediaItem = ConversationMediaDto.builder()
                .messageId(messageId)
                .conversationId(conversationId)
                .messageType(MessageType.IMAGE)
                .fileName("architecture.png")
                .fileUrl("http://localhost:8080/api/files/architecture.png")
                .build();

        MessageDto searchHit = MessageDto.builder()
                .id(messageId)
                .conversationId(conversationId)
                .content("Báo cáo tiến độ tuần 7")
                .messageType(MessageType.TEXT)
                .build();

        when(chatService.getConversationMedia(conversationId, currentUser.getId(), MessageType.IMAGE))
                .thenReturn(List.of(mediaItem));
        when(chatService.searchMessagesInConversation(conversationId, currentUser.getId(), "tuần 7"))
                .thenReturn(List.of(searchHit));

        mockMvc.perform(get("/api/conversations/{id}/media", conversationId)
                        .param("type", "IMAGE")
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].fileName").value("architecture.png"));

        mockMvc.perform(get("/api/conversations/{id}/messages/search", conversationId)
                        .param("q", "tuần 7")
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].content").value("Báo cáo tiến độ tuần 7"));
    }

    @Test
    @DisplayName("PUT /api/users/me/status & GET /api/users/directory - Cập nhật trạng thái và tra cứu danh bạ")
    void updateStatusAndGetDirectory_Success() throws Exception {
        mockAuthenticatedUser();
        UpdateStatusRequest statusReq = UpdateStatusRequest.builder()
                .status(UserStatus.BUSY)
                .build();

        PresenceEventDto presenceEvent = PresenceEventDto.builder()
                .userId(currentUser.getId())
                .status(UserStatus.BUSY)
                .updatedAt(LocalDateTime.now())
                .build();

        UserDto directoryEntry = UserDto.builder()
                .id(targetUserId)
                .email("member2@promessages.vn")
                .displayName("Thanh Vien 2")
                .status(UserStatus.ONLINE)
                .build();

        when(presenceService.updateUserStatus(currentUser.getId(), UserStatus.BUSY)).thenReturn(presenceEvent);
        when(presenceService.getUserDirectory(currentUser.getId(), "Thanh", UserStatus.ONLINE))
                .thenReturn(List.of(directoryEntry));

        mockMvc.perform(put("/api/users/me/status")
                        .principal(authPrincipal)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(statusReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("BUSY"));

        mockMvc.perform(get("/api/users/directory")
                        .param("q", "Thanh")
                        .param("status", "ONLINE")
                        .principal(authPrincipal))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].displayName").value("Thanh Vien 2"));
    }
}
