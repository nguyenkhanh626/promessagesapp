package com.team17.chatapp.whiteboard.service;

import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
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
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WhiteboardService {

    private static final TypeReference<List<WhiteboardData>> SHAPES_TYPE = new TypeReference<>() {};

    private final WhiteboardSessionRepository sessionRepository;
    private final WhiteboardSnapshotRepository snapshotRepository;
    private final ConversationMemberRepository memberRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public WhiteboardSessionDto getOrCreate(UUID conversationId, UUID userId, String title) {
        requireConversationMember(conversationId, userId);
        WhiteboardSession session = sessionRepository.findByConversationId(conversationId)
                .orElseGet(() -> sessionRepository.save(WhiteboardSession.builder()
                        .conversationId(conversationId)
                        .createdBy(userId)
                        .title(title == null || title.isBlank() ? "Bảng vẽ nhóm" : title.trim())
                        .build()));
        return toDto(session);
    }

    @Transactional(readOnly = true)
    public WhiteboardSessionDto get(UUID sessionId, UUID userId) {
        WhiteboardSession session = findAuthorizedSession(sessionId, userId);
        return toDto(session);
    }

    @Transactional
    public WhiteboardSnapshotResponse saveSnapshot(UUID sessionId, UUID userId, List<WhiteboardData> shapes) {
        WhiteboardSession session = findAuthorizedSessionForUpdate(sessionId, userId);
        validateShapes(shapes);
        List<WhiteboardData> persistedShapes = deserializeShapes(session.getCanvasDataJson());
        String snapshotData = serializeShapes(persistedShapes);
        session.setCanvasDataJson(snapshotData);
        sessionRepository.save(session);
        long version = snapshotRepository.countByWhiteboardSessionId(sessionId) + 1;
        WhiteboardSnapshot snapshot = snapshotRepository.save(WhiteboardSnapshot.builder()
                .whiteboardSessionId(sessionId)
                .snapshotData(snapshotData)
                .version(version)
                .build());
        return new WhiteboardSnapshotResponse(sessionId, persistedShapes, version, snapshot.getCreatedAt());
    }

    @Transactional
    public WhiteboardSnapshotResponse clearSession(UUID sessionId, UUID userId) {
        applyEvent(sessionId, userId, new WhiteboardEvent(
                WhiteboardEvent.Action.CLEAR, null, null, null, null, null));
        return createSnapshot(sessionId, userId);
    }

    @Transactional
    public void applyEvent(UUID sessionId, UUID userId, WhiteboardEvent event) {
        WhiteboardSession session = findAuthorizedSessionForUpdate(sessionId, userId);
        List<WhiteboardData> shapes = deserializeShapes(session.getCanvasDataJson());
        List<WhiteboardData> nextShapes = applyEvent(shapes, event);
        session.setCanvasDataJson(serializeShapes(nextShapes));
        sessionRepository.save(session);
    }

    @Transactional(readOnly = true)
    public WhiteboardSnapshotResponse getLatestSnapshot(UUID sessionId, UUID userId) {
        WhiteboardSession session = findAuthorizedSession(sessionId, userId);
        return new WhiteboardSnapshotResponse(
                sessionId, deserializeShapes(session.getCanvasDataJson()), 0, session.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public void requireSessionMember(UUID sessionId, UUID userId) {
        findAuthorizedSession(sessionId, userId);
    }

    private WhiteboardSession findAuthorizedSession(UUID sessionId, UUID userId) {
        WhiteboardSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new AppException("Không tìm thấy bảng vẽ", HttpStatus.NOT_FOUND));
        requireConversationMember(session.getConversationId(), userId);
        return session;
    }

    private WhiteboardSession findAuthorizedSessionForUpdate(UUID sessionId, UUID userId) {
        WhiteboardSession session = sessionRepository.findWithLockById(sessionId)
                .orElseThrow(() -> new AppException("Không tìm thấy bảng vẽ", HttpStatus.NOT_FOUND));
        requireConversationMember(session.getConversationId(), userId);
        return session;
    }

    private WhiteboardSnapshotResponse createSnapshot(UUID sessionId, UUID userId) {
        WhiteboardSession session = findAuthorizedSession(sessionId, userId);
        List<WhiteboardData> shapes = deserializeShapes(session.getCanvasDataJson());
        long version = snapshotRepository.countByWhiteboardSessionId(sessionId) + 1;
        WhiteboardSnapshot snapshot = snapshotRepository.save(WhiteboardSnapshot.builder()
                .whiteboardSessionId(sessionId)
                .snapshotData(serializeShapes(shapes))
                .version(version)
                .build());
        return new WhiteboardSnapshotResponse(sessionId, shapes, version, snapshot.getCreatedAt());
    }

    private List<WhiteboardData> applyEvent(List<WhiteboardData> shapes, WhiteboardEvent event) {
        return switch (event.action()) {
            case DRAW -> {
                WhiteboardData shape = event.shape().toData();
                boolean exists = shapes.stream().anyMatch(item -> item.id().equals(shape.id()));
                yield exists
                        ? shapes.stream().map(item -> item.id().equals(shape.id()) ? shape : item).toList()
                        : append(shapes, shape);
            }
            case ERASE -> shapes.stream()
                    .filter(shape -> !intersects(shape, event.point(), event.eraserSize() / 2))
                    .toList();
            case CLEAR -> List.of();
            case UNDO -> shapes.stream()
                    .filter(shape -> !shape.id().equals(event.shapeId()))
                    .toList();
            case REDO -> {
                WhiteboardData shape = event.shape().toData();
                yield shapes.stream().anyMatch(item -> item.id().equals(shape.id()))
                        ? shapes
                        : append(shapes, shape);
            }
            case RESTORE -> event.shapes().stream().map(WhiteboardShapeDto::toData).toList();
            case MOVE -> shapes.stream()
                    .map(shape -> shape.id().equals(event.shapeId()) && shape.type() == WhiteboardShapeType.TEXT
                            ? new WhiteboardData(
                                    shape.id(), shape.type(), prepend(event.point(), shape.points()),
                                    shape.strokeColor(), shape.strokeWidth(), shape.authorId(), shape.authorName(),
                                    shape.text(), shape.fontSize(), shape.fillColor())
                            : shape)
                    .toList();
        };
    }

    private List<WhiteboardData> append(List<WhiteboardData> shapes, WhiteboardData shape) {
        return java.util.stream.Stream.concat(shapes.stream(), java.util.stream.Stream.of(shape)).toList();
    }

    private List<WhiteboardData.Point> prepend(
            WhiteboardData.Point point, List<WhiteboardData.Point> points) {
        return java.util.stream.Stream.concat(
                java.util.stream.Stream.of(point),
                points.size() > 1 ? points.subList(1, points.size()).stream() : java.util.stream.Stream.empty()
        ).toList();
    }

    private boolean intersects(WhiteboardData shape, WhiteboardData.Point point, double radius) {
        if (shape.points().isEmpty()) return false;
        if (shape.type() == WhiteboardShapeType.TEXT && shape.text() != null && !shape.text().isEmpty()) {
            double fontSize = shape.fontSize() > 0 ? shape.fontSize() : 20.0;
            String[] lines = shape.text().split("\n", -1);
            double maxLineWidth = 0.0;
            for (String line : lines) {
                maxLineWidth = Math.max(maxLineWidth, line.length() * fontSize * 0.65);
            }
            WhiteboardData.Point origin = shape.points().get(0);
            double left = origin.x() - radius;
            double right = origin.x() + maxLineWidth + radius;
            double top = origin.y() - radius;
            double bottom = origin.y() + lines.length * fontSize * 1.25 + radius;
            return point.x() >= left && point.x() <= right && point.y() >= top && point.y() <= bottom;
        }
        double left = shape.points().stream().mapToDouble(item -> item.x()).min().orElse(point.x()) - radius;
        double right = shape.points().stream().mapToDouble(item -> item.x()).max().orElse(point.x()) + radius;
        double top = shape.points().stream().mapToDouble(item -> item.y()).min().orElse(point.y()) - radius;
        double bottom = shape.points().stream().mapToDouble(item -> item.y()).max().orElse(point.y()) + radius;
        return point.x() >= left && point.x() <= right && point.y() >= top && point.y() <= bottom;
    }

    private void requireConversationMember(UUID conversationId, UUID userId) {
        if (!memberRepository.existsByConversationIdAndUserId(conversationId, userId)) {
            throw new AppException("Bạn không có quyền truy cập bảng vẽ này", HttpStatus.FORBIDDEN);
        }
    }

    private void validateShapes(List<WhiteboardData> shapes) {
        if (shapes == null) {
            throw new AppException("Dữ liệu bảng vẽ không hợp lệ", HttpStatus.BAD_REQUEST);
        }
        long pointCount = shapes.stream().filter(shape -> shape != null && shape.points() != null)
                .mapToLong(shape -> shape.points().size()).sum();
        if (pointCount > 100000 || shapes.size() > 10000
                || shapes.stream().anyMatch(shape -> shape == null || !shape.isValid())) {
            throw new AppException("Dữ liệu bảng vẽ không hợp lệ", HttpStatus.BAD_REQUEST);
        }
    }

    private String serializeShapes(List<WhiteboardData> shapes) {
        try {
            return objectMapper.writeValueAsString(shapes);
        } catch (JacksonException exception) {
            throw new AppException("Không thể lưu dữ liệu bảng vẽ", HttpStatus.BAD_REQUEST);
        }
    }

    private List<WhiteboardData> deserializeShapes(String json) {
        try {
            return objectMapper.readValue(json, SHAPES_TYPE);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Dữ liệu snapshot của bảng vẽ bị lỗi", exception);
        }
    }

    private WhiteboardSessionDto toDto(WhiteboardSession session) {
        return WhiteboardSessionDto.from(session, deserializeShapes(session.getCanvasDataJson()));
    }
}
