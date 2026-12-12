package com.team17.chatapp.auth.service;

import com.team17.chatapp.auth.entity.OtpPurpose;
import com.team17.chatapp.exception.AppException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

@Slf4j
@Service
public class EmailDeliveryService {

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String brevoApiKey;
    private final String configuredSenderEmail;
    private final String senderName;

    private volatile String discoveredSenderEmail;

    public EmailDeliveryService(
            @Value("${brevo.base-url:https://api.brevo.com/v3}") String baseUrl,
            @Value("${brevo.api-key:}") String brevoApiKey,
            @Value("${brevo.sender-email:}") String senderEmail,
            @Value("${brevo.sender-name:ProMessages Security}") String senderName,
            ObjectMapper objectMapper
    ) {
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl != null && !baseUrl.isBlank() ? baseUrl.trim() : "https://api.brevo.com/v3")
                .build();
        this.brevoApiKey = brevoApiKey != null ? brevoApiKey.trim() : "";
        this.configuredSenderEmail = senderEmail != null ? senderEmail.trim() : "";
        this.senderName = (senderName != null && !senderName.isBlank()) ? senderName.trim() : "ProMessages Security";
        this.objectMapper = objectMapper;
    }

    public boolean isBrevoConfigured() {
        return !brevoApiKey.isBlank();
    }

    /**
     * Gửi mã xác thực OTP qua Brevo HTTPS API (cổng 443, tương thích Railway & Cloud).
     * Khi môi trường Dev Local chưa cấu hình BREVO_API_KEY, tự động in mã ra log Backend để test.
     *
     * @return "BREVO" nếu gửi qua Brevo thành công, hoặc "CONSOLE_FALLBACK" ở chế độ Dev Local.
     */
    public String sendOtpEmail(String recipientEmail, String recipientName, String otpCode, OtpPurpose purpose, int expiryMinutes) {
        String safeName = (recipientName != null && !recipientName.isBlank()) ? recipientName.trim() : recipientEmail;
        String subject = purpose == OtpPurpose.REGISTER
                ? "[ProMessages] Mã xác thực đăng ký tài khoản: " + otpCode
                : "[ProMessages] Mã xác thực đặt lại mật khẩu: " + otpCode;

        if (!isBrevoConfigured()) {
            log.warn("=================================================================");
            log.warn("📧 [CHẾ ĐỘ DEV - CHƯA CẤU HÌNH BREVO_API_KEY]");
            log.warn("   Người nhận : {} ({})", safeName, recipientEmail);
            log.warn("   Mục đích   : {}", purpose);
            log.warn("   MÃ OTP     : {} (hiệu lực {} phút)", otpCode, expiryMinutes);
            log.warn("=================================================================");
            return "CONSOLE_FALLBACK";
        }

        String fromEmail = resolveSenderEmail();
        String htmlContent = buildHtmlTemplate(safeName, otpCode, purpose, expiryMinutes);

        Map<String, Object> payload = Map.of(
                "sender", Map.of(
                        "name", senderName,
                        "email", fromEmail
                ),
                "to", List.of(
                        Map.of(
                                "email", recipientEmail,
                                "name", safeName
                        )
                ),
                "subject", subject,
                "htmlContent", htmlContent
        );

        try {
            restClient.post()
                    .uri("/smtp/email")
                    .header("api-key", brevoApiKey)
                    .accept(MediaType.APPLICATION_JSON)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();

            log.info("✅ Đã gửi email OTP ({}) qua Brevo API tới {}", purpose, recipientEmail);
            return "BREVO";
        } catch (RestClientResponseException ex) {
            log.error("❌ Brevo API trả lỗi HTTP {} khi gửi tới {}: {}",
                    ex.getStatusCode(), recipientEmail, ex.getResponseBodyAsString());
            throw new AppException(
                    "Không thể gửi email xác thực lúc này. Vui lòng kiểm tra cấu hình BREVO_API_KEY / BREVO_SENDER_EMAIL hoặc thử lại sau.",
                    HttpStatus.BAD_GATEWAY
            );
        } catch (Exception ex) {
            log.error("❌ Lỗi kết nối Brevo API khi gửi OTP tới {}: {}", recipientEmail, ex.getMessage());
            throw new AppException(
                    "Hệ thống gửi email đang bận hoặc mất kết nối. Vui lòng thử lại sau ít phút.",
                    HttpStatus.BAD_GATEWAY
            );
        }
    }

    private String resolveSenderEmail() {
        if (!configuredSenderEmail.isBlank()) {
            return configuredSenderEmail;
        }
        if (discoveredSenderEmail != null && !discoveredSenderEmail.isBlank()) {
            return discoveredSenderEmail;
        }

        // Thử tự động lấy địa chỉ Sender đã xác minh trong tài khoản Brevo nếu biến BREVO_SENDER_EMAIL bị bỏ trống
        try {
            String rawJson = restClient.get()
                    .uri("/senders")
                    .header("api-key", brevoApiKey)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(String.class);

            if (rawJson != null && !rawJson.isBlank()) {
                JsonNode root = objectMapper.readTree(rawJson);
                JsonNode senders = root.path("senders");
                if (senders.isArray()) {
                    for (JsonNode sender : senders) {
                        boolean active = sender.path("active").asBoolean(false);
                        String email = sender.path("email").asText("");
                        if (active && !email.isBlank()) {
                            discoveredSenderEmail = email;
                            log.info("📧 Đã tự động nhận diện Brevo Sender Email: {}", discoveredSenderEmail);
                            return discoveredSenderEmail;
                        }
                    }
                    if (!senders.isEmpty()) {
                        String fallback = senders.get(0).path("email").asText("");
                        if (!fallback.isBlank()) {
                            discoveredSenderEmail = fallback;
                            return discoveredSenderEmail;
                        }
                    }
                }
            }
        } catch (Exception ex) {
            log.warn("Không thể tự động đọc danh sách Senders từ Brevo (hãy đặt biến BREVO_SENDER_EMAIL): {}", ex.getMessage());
        }

        throw new AppException(
                "Chưa cấu hình địa chỉ email người gửi (BREVO_SENDER_EMAIL). Vui lòng thêm biến BREVO_SENDER_EMAIL trên server.",
                HttpStatus.INTERNAL_SERVER_ERROR
        );
    }

    private String buildHtmlTemplate(String recipientName, String otpCode, OtpPurpose purpose, int expiryMinutes) {
        String title = purpose == OtpPurpose.REGISTER
                ? "Xác thực đăng ký tài khoản ProMessages"
                : "Yêu cầu đặt lại mật khẩu ProMessages";
        String subtitle = purpose == OtpPurpose.REGISTER
                ? "Cảm ơn bạn đã đăng ký sử dụng nền tảng nhắn tin & cộng tác trực tuyến <strong>ProMessages</strong>. Vui lòng nhập mã xác thực gồm 6 chữ số bên dưới để kích hoạt tài khoản:"
                : "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>ProMessages</strong> của bạn. Vui lòng sử dụng mã xác thực gồm 6 chữ số bên dưới để tạo mật khẩu mới:";

        return """
                <div style="font-family: 'Segoe UI', Roboto, Arial, sans-serif; background-color: #f3f2f1; padding: 32px 16px;">
                  <div style="max-width: 520px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 6px 24px rgba(0,0,0,0.08); border: 1px solid #e5e7eb;">
                    <div style="background: linear-gradient(135deg, #5B5FC7 0%%, #43479b 100%%); padding: 24px 28px; color: #ffffff;">
                      <h1 style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.3px;">ProMessages</h1>
                      <p style="margin: 6px 0 0 0; font-size: 13px; opacity: 0.9;">%s</p>
                    </div>
                    <div style="padding: 28px;">
                      <p style="margin: 0 0 12px 0; font-size: 15px; color: #1f2937;">Xin chào <strong>%s</strong>,</p>
                      <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #4b5563;">%s</p>
                      <div style="background-color: #f5f5ff; border: 2px dashed #5B5FC7; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px;">
                        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px; color: #5B5FC7; font-weight: 700; margin-bottom: 8px;">Mã xác thực OTP</div>
                        <div style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #1e1b4b; font-family: 'Courier New', monospace;">%s</div>
                      </div>
                      <p style="margin: 0 0 8px 0; font-size: 13px; color: #6b7280;">⏱ Mã xác thực này có hiệu lực trong vòng <strong>%d phút</strong>.</p>
                      <p style="margin: 0; font-size: 13px; color: #6b7280;">🔒 Tuyệt đối không chia sẻ mã này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>
                    </div>
                    <div style="background-color: #f9fafb; padding: 14px 28px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; text-align: center;">
                      © ProMessages Collaboration Platform • Hệ thống bảo mật tự động
                    </div>
                  </div>
                </div>
                """.formatted(escapeHtml(title), escapeHtml(recipientName), subtitle, otpCode, expiryMinutes);
    }

    private String escapeHtml(String input) {
        if (input == null) return "";
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
