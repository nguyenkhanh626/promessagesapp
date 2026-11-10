package com.team17.chatapp.config;

import com.team17.chatapp.websocket.interceptor.AuthChannelInterceptor;
import com.team17.chatapp.websocket.interceptor.StompSubscriptionAuthorizationInterceptor;
import com.team17.chatapp.whiteboard.websocket.WhiteboardSubscriptionInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import java.util.List;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final AuthChannelInterceptor authChannelInterceptor;
    private final StompSubscriptionAuthorizationInterceptor stompSubscriptionAuthorizationInterceptor;
    private final WhiteboardSubscriptionInterceptor whiteboardSubscriptionInterceptor;

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")
    private List<String> allowedOrigins;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        String[] origins = allowedOrigins.toArray(String[]::new);

        // Endpoint WebSocket hỗ trợ SockJS fallback cho trình duyệt
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(origins)
                .withSockJS();

        // Endpoint WebSocket thuần (native WebSocket) cho các client hiện đại
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(origins);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Prefix cho các tin nhắn từ Server broadcast tới Client (/topic/..., /queue/...)
        registry.enableSimpleBroker("/topic", "/queue");

        // Prefix cho các tin nhắn từ Client gửi lên Server (/app/ping, /app/call/...)
        registry.setApplicationDestinationPrefixes("/app");

        // Prefix cho tin nhắn gửi riêng cho từng cá nhân (1-1 notification & WebRTC signal)
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // Gắn Interceptor để chặn và xác thực Token JWT trong frame CONNECT và quyền SUBSCRIBE
        registration.interceptors(
                authChannelInterceptor,
                stompSubscriptionAuthorizationInterceptor,
                whiteboardSubscriptionInterceptor
        );
    }
}
