package com.team17.chatapp.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI proMessagesOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("ProMessages API")
                        .version("1.0.0")
                        .description("""
                                REST API cho ProMessages: xác thực, hội thoại, tệp đính kèm,
                                cuộc gọi, bảng vẽ cộng tác và AI Copilot.

                                Các luồng chat, signaling WebRTC và đồng bộ bảng vẽ realtime
                                sử dụng STOMP qua WebSocket tại `/ws`; chúng không phải REST endpoints
                                và không được liệt kê trong tài liệu OpenAPI này.
                                """))
                .components(new Components()
                        .addSecuritySchemes("bearerAuth", new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                                .description("Nhập JWT nhận được từ API đăng nhập; không thêm tiền tố `Bearer `.")));
    }
}
