package com.team17.chatapp.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.dto.MessageDto;
import com.team17.chatapp.chat.dto.SendMessageRequest;
import com.team17.chatapp.chat.entity.MessageType;
import com.team17.chatapp.chat.repository.ConversationMemberRepository;
import com.team17.chatapp.chat.service.ChatService;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.security.JwtTokenProvider;
import com.team17.chatapp.websocket.service.UserSessionRegistry;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.converter.AbstractMessageConverter;
import org.springframework.messaging.converter.MessageConverter;
import org.springframework.util.MimeTypeUtils;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import javax.sql.DataSource;
import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

/**
 * Kiểm thử tải (Load / Stress Test) đồng thời 60 kết nối WebSocket STOMP
 * cùng xác thực JWT, subscribe vào /topic/chat/{conversationId} và phát 30 tin nhắn liên tiếp
 * (60 clients x 30 messages = 1.800 bản tin STOMP phân phối thời gian thực).
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.jpa.hibernate.ddl-auto=none",
                "logging.level.com.team17.chatapp.websocket=WARN",
                "logging.level.com.team17.chatapp.chat=WARN"
        }
)
class WebSocketChatLoadTest {

    private static final int CONCURRENT_CLIENTS = 60;
    private static final int MESSAGES_PUBLISHED = 30;
    private static final int EXPECTED_TOTAL_DELIVERIES = CONCURRENT_CLIENTS * MESSAGES_PUBLISHED;

    @LocalServerPort
    private int port;

    @MockitoBean
    private DataSource dataSource;

    @MockitoBean
    private PresenceService presenceService;

    @MockitoBean
    private UserRepository userRepository;

    @MockitoBean
    private ChatService chatService;

    @MockitoBean
    private ConversationMemberRepository conversationMemberRepository;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private UserSessionRegistry userSessionRegistry;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("Load Test: 60 kết nối WebSocket STOMP đồng thời nhận đủ 100% tin nhắn (1.800 deliveries) với độ trễ thấp")
    void concurrent60StompClients_Broadcast100PercentDelivery() throws Exception {
        UUID conversationId = UUID.randomUUID();

        // Mock tra cứu người dùng theo email khi xử lý @MessageMapping("/chat.sendMessage")
        when(userRepository.findByEmail(anyString())).thenAnswer(invocation -> {
            String email = invocation.getArgument(0);
            User u = User.builder()
                    .email(email)
                    .displayName("LoadUser-" + email.split("@")[0])
                    .role(Role.ROLE_USER)
                    .status(UserStatus.ONLINE)
                    .build();
            u.setId(UUID.nameUUIDFromBytes(email.getBytes(StandardCharsets.UTF_8)));
            return Optional.of(u);
        });

        when(conversationMemberRepository.existsByConversationIdAndUserId(eq(conversationId), any(UUID.class)))
                .thenReturn(true);

        when(chatService.saveMessage(eq(conversationId), any(UUID.class), any(SendMessageRequest.class)))
                .thenAnswer(invocation -> {
                    UUID senderId = invocation.getArgument(1);
                    SendMessageRequest req = invocation.getArgument(2);
                    return MessageDto.builder()
                            .id(UUID.randomUUID())
                            .conversationId(conversationId)
                            .senderId(senderId)
                            .senderName("LoadTester")
                            .content(req.getContent())
                            .messageType(MessageType.TEXT)
                            .build();
                });

        String wsUrl = "ws://localhost:" + port + "/ws";
        CountDownLatch deliveryLatch = new CountDownLatch(EXPECTED_TOTAL_DELIVERIES);
        ConcurrentLinkedQueue<Double> latenciesMs = new ConcurrentLinkedQueue<>();

        List<WebSocketStompClient> clients = new ArrayList<>(CONCURRENT_CLIENTS);
        List<StompSession> sessions = new ArrayList<>(CONCURRENT_CLIENTS);

        MessageConverter jsonStringConverter = new AbstractMessageConverter(
                MimeTypeUtils.APPLICATION_JSON,
                MimeTypeUtils.TEXT_PLAIN,
                MimeTypeUtils.ALL
        ) {
            @Override
            protected boolean supports(Class<?> clazz) {
                return String.class == clazz || byte[].class == clazz;
            }

            @Override
            protected Object convertFromInternal(Message<?> message, Class<?> targetClass, Object conversionHint) {
                Object p = message.getPayload();
                if (p instanceof byte[] bytes) {
                    return targetClass == byte[].class ? bytes : new String(bytes, StandardCharsets.UTF_8);
                }
                return p.toString();
            }

            @Override
            protected Object convertToInternal(Object payload, MessageHeaders headers, Object conversionHint) {
                if (payload instanceof byte[] bytes) {
                    return bytes;
                }
                return payload.toString().getBytes(StandardCharsets.UTF_8);
            }
        };

        try {
            // 1. Mở đồng thời 60 kết nối WebSocket STOMP kèm xác thực JWT Bearer Token
            List<CompletableFuture<StompSession>> connectFutures = new ArrayList<>(CONCURRENT_CLIENTS);
            for (int i = 0; i < CONCURRENT_CLIENTS; i++) {
                String email = "loadclient" + i + "@promessages.vn";
                String jwt = jwtTokenProvider.generateToken(email);

                WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
                stompClient.setMessageConverter(jsonStringConverter);
                clients.add(stompClient);

                StompHeaders connectHeaders = new StompHeaders();
                connectHeaders.add("Authorization", "Bearer " + jwt);

                CompletableFuture<StompSession> future = stompClient.connectAsync(
                        wsUrl,
                        new WebSocketHttpHeaders(),
                        connectHeaders,
                        new StompSessionHandlerAdapter() {}
                );
                connectFutures.add(future);
            }

            for (CompletableFuture<StompSession> future : connectFutures) {
                StompSession session = future.get(15, TimeUnit.SECONDS);
                assertTrue(session.isConnected(), "Mỗi phiên STOMP phải ở trạng thái connected");
                sessions.add(session);
            }

            assertTrue(
                    userSessionRegistry.getTotalActiveSessions() >= CONCURRENT_CLIENTS,
                    "UserSessionRegistry phải ghi nhận đủ tối thiểu 60 phiên kết nối đồng thời"
            );

            // 2. Toàn bộ 60 phiên cùng subscribe vào /topic/chat/{conversationId}
            String topicDestination = "/topic/chat/" + conversationId;
            for (StompSession session : sessions) {
                session.subscribe(topicDestination, new StompFrameHandler() {
                    @Override
                    public Type getPayloadType(StompHeaders headers) {
                        return String.class;
                    }

                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        long receivedNano = System.nanoTime();
                        try {
                            String rawJson = (String) payload;
                            JsonNode node = objectMapper.readTree(rawJson);
                            String content = node.path("content").asText("");
                            if (content.startsWith("BENCH_NS:")) {
                                String[] parts = content.split(":", 3);
                                long sentNano = Long.parseLong(parts[1]);
                                double elapsedMs = (receivedNano - sentNano) / 1_000_000.0;
                                latenciesMs.add(elapsedMs);
                            }
                        } catch (Exception ignored) {
                        } finally {
                            deliveryLatch.countDown();
                        }
                    }
                });
            }

            // Chờ ngắn để toàn bộ 60 lệnh SUBSCRIBE đăng ký hoàn tất vào SimpleBroker
            Thread.sleep(250);

            // 3. Phát liên tiếp 30 tin nhắn từ các client khác nhau qua /app/chat.sendMessage
            long benchmarkStartNano = System.nanoTime();
            for (int m = 0; m < MESSAGES_PUBLISHED; m++) {
                StompSession senderSession = sessions.get(m % sessions.size());
                long sentNano = System.nanoTime();
                String payloadJson = String.format(
                        "{\"conversationId\":\"%s\",\"content\":\"BENCH_NS:%d:Tin nhan tai thu #%d\",\"messageType\":\"TEXT\"}",
                        conversationId, sentNano, m + 1
                );

                StompHeaders sendHeaders = new StompHeaders();
                sendHeaders.setDestination("/app/chat.sendMessage");
                sendHeaders.set("content-type", "application/json");
                senderSession.send(sendHeaders, payloadJson);
            }

            // 4. Đợi toàn bộ 1.800 bản tin đến đích đầy đủ 100%
            boolean completed = deliveryLatch.await(15, TimeUnit.SECONDS);
            long totalDurationMs = (System.nanoTime() - benchmarkStartNano) / 1_000_000;

            long deliveredCount = EXPECTED_TOTAL_DELIVERIES - deliveryLatch.getCount();
            assertTrue(completed, "Phải phân phối đủ 100% tin nhắn trước thời gian timeout. Đã nhận: " + deliveredCount);
            assertEquals(EXPECTED_TOTAL_DELIVERIES, deliveredCount);

            // 5. Tính toán phân vị độ trễ p50, p95, p99 và bộ nhớ Heap của JVM
            List<Double> sortedLatencies = new ArrayList<>(latenciesMs);
            Collections.sort(sortedLatencies);

            double p50 = percentile(sortedLatencies, 50);
            double p95 = percentile(sortedLatencies, 95);
            double p99 = percentile(sortedLatencies, 99);
            double maxLatency = sortedLatencies.isEmpty() ? 0.0 : sortedLatencies.get(sortedLatencies.size() - 1);

            Runtime runtime = Runtime.getRuntime();
            long usedMemoryMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024);

            System.out.printf(
                    "%n================ WEBSOCKET LOAD TEST REPORT ================%n" +
                    "Concurrent STOMP Connections : %d%n" +
                    "Messages Published           : %d%n" +
                    "Total Frame Deliveries       : %d / %d (100.0%%)%n" +
                    "Total Broadcast Wall Time    : %d ms%n" +
                    "Latency p50 (Median)         : %.2f ms%n" +
                    "Latency p95                  : %.2f ms%n" +
                    "Latency p99                  : %.2f ms%n" +
                    "Latency Max                  : %.2f ms%n" +
                    "JVM Used Heap Memory         : %d MB%n" +
                    "============================================================%n",
                    CONCURRENT_CLIENTS,
                    MESSAGES_PUBLISHED,
                    deliveredCount,
                    EXPECTED_TOTAL_DELIVERIES,
                    totalDurationMs,
                    p50,
                    p95,
                    p99,
                    maxLatency,
                    usedMemoryMb
            );

            assertTrue(p95 < 1000.0, "Độ trễ p95 của WebSocket STOMP phải dưới 1000ms (thực tế: " + p95 + "ms)");
        } finally {
            for (StompSession session : sessions) {
                try {
                    if (session.isConnected()) {
                        session.disconnect();
                    }
                } catch (Exception ignored) {
                }
            }
            for (WebSocketStompClient client : clients) {
                try {
                    client.stop();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private static double percentile(List<Double> sortedValues, int percentile) {
        if (sortedValues.isEmpty()) {
            return 0.0;
        }
        int index = (int) Math.ceil((percentile / 100.0) * sortedValues.size()) - 1;
        index = Math.max(0, Math.min(index, sortedValues.size() - 1));
        return sortedValues.get(index);
    }
}
