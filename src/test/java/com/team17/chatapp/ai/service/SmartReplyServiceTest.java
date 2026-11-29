package com.team17.chatapp.ai.service;

import com.team17.chatapp.ai.dto.AiPromptResponse;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.service.ChatService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SmartReplyServiceTest {

    @Mock
    private ChatService chatService;
    @Mock
    private AiClientService aiClientService;

    private SmartReplyService service;
    private UUID conversationId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        service = new SmartReplyService(chatService, aiClientService, new ObjectMapper());
        conversationId = UUID.randomUUID();
        userId = UUID.randomUUID();
        MessageDto message = MessageDto.builder()
                .senderName("Mai")
                .content("Bạn có thể gửi bản thiết kế trước thứ Sáu không?")
                .messageType(MessageType.TEXT)
                .createdAt(LocalDateTime.now())
                .build();
        when(chatService.getConversationMessages(conversationId, userId, 0, 10))
                .thenReturn(new PageImpl<>(List.of(message)));
    }

    @Test
    void returnsExactlyThreeSuggestionsFromGemini() {
        when(aiClientService.isConfigured()).thenReturn(true);
        when(aiClientService.sendPrompt(any())).thenReturn(new AiPromptResponse("""
                {"suggestions":["Được, mình sẽ gửi trước thứ Sáu.","Bạn cần bản nào trước?","Mình sẽ kiểm tra và báo bạn nhé."]}
                """, "OK", null));

        var response = service.suggest(conversationId, userId);

        assertEquals(3, response.suggestions().size());
        assertEquals("Được, mình sẽ gửi trước thứ Sáu.", response.suggestions().get(0));
    }

    @Test
    void returnsSafeFallbackWhenGeminiIsUnavailable() {
        when(aiClientService.isConfigured()).thenReturn(false);

        var response = service.suggest(conversationId, userId);

        assertEquals(3, response.suggestions().size());
        verify(aiClientService, never()).sendPrompt(any());
    }
}
