package com.team17.chatapp.whiteboard;

import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.whiteboard.dto.WhiteboardSessionDto;
import com.team17.chatapp.whiteboard.dto.WhiteboardSnapshotResponse;
import com.team17.chatapp.whiteboard.dto.WhiteboardEvent;
import com.team17.chatapp.whiteboard.dto.WhiteboardShapeDto;
import com.team17.chatapp.whiteboard.entity.WhiteboardData;
import com.team17.chatapp.whiteboard.entity.WhiteboardSession;
import com.team17.chatapp.whiteboard.entity.WhiteboardShapeType;
import com.team17.chatapp.whiteboard.entity.WhiteboardSnapshot;
import com.team17.chatapp.whiteboard.repository.WhiteboardSessionRepository;
import com.team17.chatapp.whiteboard.repository.WhiteboardSnapshotRepository;
import com.team17.chatapp.whiteboard.service.WhiteboardService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WhiteboardServiceTest {

    @Mock
    private WhiteboardSessionRepository sessionRepository;

    @Mock
    private WhiteboardSnapshotRepository snapshotRepository;

    @Mock
    private ConversationMemberRepository memberRepository;

    private WhiteboardService whiteboardService;
    private UUID conversationId;
    private UUID sessionId;
    private UUID userId;

    @BeforeEach
    void setUp() {
        whiteboardService = new WhiteboardService(
                sessionRepository, snapshotRepository, memberRepository, new ObjectMapper());
        conversationId = UUID.randomUUID();
        sessionId = UUID.randomUUID();
        userId = UUID.randomUUID();
    }

    @Test
    void createsSessionForConversationMember() {
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.findByConversationId(conversationId)).thenReturn(Optional.empty());
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> {
            WhiteboardSession session = invocation.getArgument(0);
            session.setId(sessionId);
            return session;
        });

        WhiteboardSessionDto result = whiteboardService.getOrCreate(conversationId, userId, "Sprint room");

        assertEquals(sessionId, result.id());
        assertEquals(conversationId, result.conversationId());
        assertEquals("Sprint room", result.title());
        assertTrue(result.shapes().isEmpty());
    }

    @Test
    void savesSnapshotForAuthorizedMember() {
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson("[]")
                .build();
        session.setId(sessionId);
        WhiteboardData shape = new WhiteboardData(
                UUID.randomUUID(),
                WhiteboardShapeType.FREEHAND,
                List.of(new WhiteboardData.Point(1, 2), new WhiteboardData.Point(3, 4)),
                "#5B5FC7",
                4,
                userId,
                "Member",
                null,
                0,
                "transparent");
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(snapshotRepository.countByWhiteboardSessionId(sessionId)).thenReturn(0L);
        when(snapshotRepository.save(any(WhiteboardSnapshot.class))).thenAnswer(invocation -> invocation.getArgument(0));

        WhiteboardSnapshotResponse result = whiteboardService.saveSnapshot(sessionId, userId, List.of(shape));

        assertTrue(result.shapes().isEmpty());
        assertEquals(1, result.version());
        verify(sessionRepository).save(session);
        verify(snapshotRepository).save(any(WhiteboardSnapshot.class));
    }

    @Test
    void loadsLatestVersionedSnapshotForAuthorizedMember() {
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson("[]")
                .build();
        session.setId(sessionId);
        when(sessionRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        WhiteboardSnapshotResponse result = whiteboardService.getLatestSnapshot(sessionId, userId);

        assertEquals(sessionId, result.sessionId());
        assertTrue(result.shapes().isEmpty());
    }

    @Test
    void persistsDrawingBeforeItCanBeLoadedAgain() {
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson("[]")
                .build();
        session.setId(sessionId);
        WhiteboardData shape = new WhiteboardData(
                UUID.randomUUID(), WhiteboardShapeType.FREEHAND,
                List.of(new WhiteboardData.Point(1, 2), new WhiteboardData.Point(3, 4)),
                "#5B5FC7", 4, userId, "Member", null, 0, "transparent");
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(sessionRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> invocation.getArgument(0));

        whiteboardService.applyEvent(sessionId, userId, new WhiteboardEvent(
                WhiteboardEvent.Action.DRAW,
                new WhiteboardShapeDto(
                        shape.id(), shape.type(), shape.points(), shape.strokeColor(), shape.strokeWidth(),
                        shape.authorId(), shape.authorName(), shape.text(), shape.fontSize(), shape.fillColor()),
                null, null, null, null));

        assertEquals(List.of(shape), deserialize(session.getCanvasDataJson()));
        assertEquals(List.of(shape), whiteboardService.getLatestSnapshot(sessionId, userId).shapes());
    }

    @Test
    void staleManualSnapshotCannotOverwriteCurrentServerState() throws Exception {
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson("[]")
                .build();
        session.setId(sessionId);
        WhiteboardData currentShape = new WhiteboardData(
                UUID.randomUUID(), WhiteboardShapeType.FREEHAND,
                List.of(new WhiteboardData.Point(1, 2)), "#5B5FC7", 4,
                userId, "Member", null, 0, "transparent");
        session.setCanvasDataJson(new ObjectMapper().writeValueAsString(List.of(currentShape)));
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(snapshotRepository.countByWhiteboardSessionId(sessionId)).thenReturn(0L);
        when(snapshotRepository.save(any(WhiteboardSnapshot.class))).thenAnswer(invocation -> invocation.getArgument(0));

        WhiteboardSnapshotResponse result = whiteboardService.saveSnapshot(sessionId, userId, List.of());

        assertEquals(List.of(currentShape), result.shapes());
    }

    @Test
    void clearsPersistedSnapshotForAuthorizedMember() throws Exception {
        WhiteboardData oldShape = new WhiteboardData(
                UUID.randomUUID(), WhiteboardShapeType.FREEHAND,
                List.of(new WhiteboardData.Point(1, 2)), "#5B5FC7", 4,
                userId, "Member", null, 0, "transparent");
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson(new ObjectMapper().writeValueAsString(List.of(oldShape)))
                .build();
        session.setId(sessionId);
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(sessionRepository.findById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(snapshotRepository.countByWhiteboardSessionId(sessionId)).thenReturn(2L);
        when(snapshotRepository.save(any(WhiteboardSnapshot.class))).thenAnswer(invocation -> invocation.getArgument(0));

        WhiteboardSnapshotResponse result = whiteboardService.clearSession(sessionId, userId);

        assertTrue(result.shapes().isEmpty());
        assertEquals(3, result.version());
        assertEquals("[]", session.getCanvasDataJson());
        verify(snapshotRepository).save(any(WhiteboardSnapshot.class));
    }

    @Test
    void deniesNonMemberAccess() {
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(false);

        AppException exception = assertThrows(
                AppException.class,
                () -> whiteboardService.getOrCreate(conversationId, userId, null));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatus());
    }

    @Test
    void rejectsMalformedSnapshotShape() {
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson("[]")
                .build();
        session.setId(sessionId);
        WhiteboardData invalidShape = new WhiteboardData(
                UUID.randomUUID(), WhiteboardShapeType.TEXT, List.of(), "#ffffff", 4,
                userId, "Member", null, 20, "transparent");
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);

        AppException exception = assertThrows(
                AppException.class,
                () -> whiteboardService.saveSnapshot(sessionId, userId, List.of(invalidShape)));

        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
    }

    @Test
    void erasesTextShapeWhenPointHitsTextBody() throws Exception {
        WhiteboardData textShape = new WhiteboardData(
                UUID.randomUUID(), WhiteboardShapeType.TEXT,
                List.of(new WhiteboardData.Point(100, 100)), "#5B5FC7", 4,
                userId, "Member", "tuất", 24, "transparent");
        WhiteboardSession session = WhiteboardSession.builder()
                .conversationId(conversationId)
                .title("Sprint room")
                .canvasDataJson(new ObjectMapper().writeValueAsString(List.of(textShape)))
                .build();
        session.setId(sessionId);
        when(sessionRepository.findWithLockById(sessionId)).thenReturn(Optional.of(session));
        when(memberRepository.existsByConversationIdAndUserId(conversationId, userId)).thenReturn(true);
        when(sessionRepository.save(any(WhiteboardSession.class))).thenAnswer(invocation -> invocation.getArgument(0));

        // Point hits the body of the text (x=140, y=118), away from the top-left origin (100, 100)
        WhiteboardEvent eraseEvent = new WhiteboardEvent(
                WhiteboardEvent.Action.ERASE,
                null,
                null,
                null,
                new WhiteboardData.Point(140, 118),
                12.0);

        whiteboardService.applyEvent(sessionId, userId, eraseEvent);

        assertEquals("[]", session.getCanvasDataJson());
    }

    private List<WhiteboardData> deserialize(String json) {
        try {
            return new ObjectMapper().readValue(json, new tools.jackson.core.type.TypeReference<>() {});
        } catch (tools.jackson.core.JacksonException exception) {
            throw new AssertionError(exception);
        }
    }
}
