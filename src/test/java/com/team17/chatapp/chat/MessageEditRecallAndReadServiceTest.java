package com.team17.chatapp.chat;

import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.dto.EditMessageRequest;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.dto.MessageUpdateEventDto;
import com.team17.chatapp.chat.dto.ReadReceiptEventDto;
import com.team17.chatapp.chat.entity.Conversation;
import com.team17.chatapp.chat.entity.ConversationMember;
import com.team17.chatapp.chat.entity.ConversationType;
import com.team17.chatapp.chat.entity.MemberRole;
import com.team17.chatapp.chat.entity.Message;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.chat.repository.ConversationRepository;
import com.team17.chatapp.chat.repository.MessageReactionRepository;
import com.team17.chatapp.chat.repository.MessageRepository;
import com.team17.chatapp.chat.service.ChatServiceImpl;
import com.team17.chatapp.exception.AppException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MessageEditRecallAndReadServiceTest {

    @Mock
    private ConversationRepository conversationRepository;

    @Mock
    private ConversationMemberRepository conversationMemberRepository;

    @Mock
    private MessageRepository messageRepository;

    @Mock
    private MessageReactionRepository messageReactionRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private ChatServiceImpl chatService;

    private UUID conversationId;
    private UUID senderId;
    private UUID otherUserId;
    private UUID messageId;
    private User sender;
    private User otherUser;
    private Conversation conversation;
    private Message sampleMessage;

    @BeforeEach
    void setUp() {
        conversationId = UUID.randomUUID();
        senderId = UUID.randomUUID();
        otherUserId = UUID.randomUUID();
        messageId = UUID.randomUUID();

        sender = User.builder()
                .email("sender@gmail.com")
                .displayName("Nguyen Khanh")
                .status(UserStatus.ONLINE)
                .role(Role.ROLE_USER)
                .build();
        sender.setId(senderId);

        otherUser = User.builder()
                .email("reader@gmail.com")
                .displayName("Hoang Phuc Hung")
                .status(UserStatus.ONLINE)
                .role(Role.ROLE_USER)
                .build();
        otherUser.setId(otherUserId);

        conversation = Conversation.builder()
                .type(ConversationType.DIRECT)
                .lastMessageContent("Nội dung ban đầu")
                .lastMessageAt(LocalDateTime.now())
                .build();
        conversation.setId(conversationId);

        sampleMessage = Message.builder()
                .conversationId(conversationId)
                .senderId(senderId)
                .content("Nội dung ban đầu")
                .messageType(MessageType.TEXT)
                .pinned(true)
                .important(true)
                .build();
        sampleMessage.setId(messageId);
        sampleMessage.setCreatedAt(LocalDateTime.now().minusMinutes(1));
    }

    @Test
    @DisplayName("Chỉnh sửa tin nhắn của chính mình thành công và cập nhật preview cuộc trò chuyện")
    void testEditMessage_SuccessAndUpdatesConversationPreview() {
        when(conversationMemberRepository.existsByConversationIdAndUserId(conversationId, senderId)).thenReturn(true);
        when(messageRepository.findById(messageId)).thenReturn(Optional.of(sampleMessage));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conversationId))
                .thenReturn(Optional.of(sampleMessage));
        when(conversationRepository.findById(conversationId)).thenReturn(Optional.of(conversation));
        when(messageReactionRepository.findByMessageIdIn(List.of(messageId))).thenReturn(List.of());
        when(userRepository.findAllById(any())).thenReturn(List.of(sender));

        MessageUpdateEventDto event = chatService.editMessage(
                conversationId,
                messageId,
                senderId,
                new EditMessageRequest("Nội dung đã sửa mới")
        );

        assertNotNull(event);
        assertEquals("EDITED", event.getEventType());
        assertEquals("Nội dung đã sửa mới", event.getMessage().getContent());
        assertTrue(event.getMessage().isEdited());
        assertNotNull(event.getMessage().getEditedAt());
        assertEquals("❗ Nội dung đã sửa mới", conversation.getLastMessageContent());
    }

    @Test
    @DisplayName("Chặn người khác chỉnh sửa hoặc thu hồi tin nhắn không phải của mình (403 Forbidden)")
    void testEditAndRecall_ForbiddenForNonSender() {
        when(conversationMemberRepository.existsByConversationIdAndUserId(conversationId, otherUserId)).thenReturn(true);
        when(messageRepository.findById(messageId)).thenReturn(Optional.of(sampleMessage));

        AppException editEx = assertThrows(AppException.class, () ->
                chatService.editMessage(conversationId, messageId, otherUserId, new EditMessageRequest("Hack")));
        assertEquals(HttpStatus.FORBIDDEN, editEx.getStatus());

        AppException recallEx = assertThrows(AppException.class, () ->
                chatService.recallMessage(conversationId, messageId, otherUserId));
        assertEquals(HttpStatus.FORBIDDEN, recallEx.getStatus());
    }

    @Test
    @DisplayName("Thu hồi tin nhắn xóa đính kèm, bỏ ghim, xóa reaction và cập nhật preview")
    void testRecallMessage_ClearsAttachmentsPinsAndReactions() {
        sampleMessage.setMessageType(MessageType.FILE);
        sampleMessage.setFileUrl("/api/files/secret.pdf");
        sampleMessage.setFileName("secret.pdf");
        sampleMessage.setFileSize(2048L);

        when(conversationMemberRepository.existsByConversationIdAndUserId(conversationId, senderId)).thenReturn(true);
        when(messageRepository.findById(messageId)).thenReturn(Optional.of(sampleMessage));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conversationId))
                .thenReturn(Optional.of(sampleMessage));
        when(conversationRepository.findById(conversationId)).thenReturn(Optional.of(conversation));
        when(messageReactionRepository.findByMessageIdIn(List.of(messageId))).thenReturn(List.of());
        when(userRepository.findAllById(any())).thenReturn(List.of(sender));

        MessageUpdateEventDto event = chatService.recallMessage(conversationId, messageId, senderId);

        assertNotNull(event);
        assertEquals("RECALLED", event.getEventType());
        assertTrue(event.getMessage().isRecalled());
        assertEquals(MessageDto.RECALLED_PLACEHOLDER, event.getMessage().getContent());
        assertNull(event.getMessage().getFileUrl());
        assertFalse(event.getMessage().isPinned());
        assertEquals(MessageDto.RECALLED_PLACEHOLDER, conversation.getLastMessageContent());
        verify(messageReactionRepository).deleteByMessageId(messageId);
    }

    @Test
    @DisplayName("Đánh dấu đã xem cuộc trò chuyện cập nhật lastReadAt và lastReadMessageId")
    void testMarkConversationAsRead_UpdatesMemberReadPointer() {
        ConversationMember readerMember = ConversationMember.builder()
                .conversationId(conversationId)
                .userId(otherUserId)
                .role(MemberRole.MEMBER)
                .joinedAt(LocalDateTime.now().minusHours(1))
                .build();

        when(conversationMemberRepository.findByConversationIdAndUserId(conversationId, otherUserId))
                .thenReturn(Optional.of(readerMember));
        when(messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conversationId))
                .thenReturn(Optional.of(sampleMessage));
        when(userRepository.findById(otherUserId)).thenReturn(Optional.of(otherUser));

        ReadReceiptEventDto receipt = chatService.markConversationAsRead(conversationId, otherUserId);

        assertNotNull(receipt);
        assertEquals(conversationId, receipt.getConversationId());
        assertEquals(otherUserId, receipt.getUserId());
        assertEquals(messageId, receipt.getLastReadMessageId());
        assertNotNull(receipt.getLastReadAt());
        assertEquals(messageId, readerMember.getLastReadMessageId());
        verify(conversationMemberRepository).save(readerMember);
    }
}
