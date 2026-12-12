package com.team17.chatapp.auth.controller;

import com.team17.chatapp.auth.dto.AuthResponse;
import com.team17.chatapp.auth.dto.ChangePasswordRequest;
import com.team17.chatapp.auth.dto.ForgotPasswordRequest;
import com.team17.chatapp.auth.dto.LoginRequest;
import com.team17.chatapp.auth.dto.OtpDispatchResponse;
import com.team17.chatapp.auth.dto.RegisterRequest;
import com.team17.chatapp.auth.dto.ResetPasswordRequest;
import com.team17.chatapp.auth.dto.UpdateProfileRequest;
import com.team17.chatapp.auth.dto.UserDto;
import com.team17.chatapp.auth.dto.VerifyRegisterOtpRequest;
import com.team17.chatapp.auth.service.AuthService;
import com.team17.chatapp.common.ApiResponse;
import com.team17.chatapp.exception.AppException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Auth", description = "Đăng ký xác thực OTP email, đăng nhập, quên/đổi mật khẩu và hồ sơ tài khoản.")
public class AuthController {

    private final AuthService authService;

    @Value("${app.auth.require-email-otp:true}")
    private boolean requireEmailOtp = false;

    @PostMapping("/register")
    @Operation(summary = "Đăng ký tài khoản trực tiếp (bị khóa khi bật yêu cầu xác thực OTP Email)")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        if (requireEmailOtp) {
            throw new AppException(
                    "Hệ thống yêu cầu xác thực mã OTP qua email khi đăng ký. Vui lòng sử dụng bước gửi mã xác thực OTP.",
                    HttpStatus.FORBIDDEN
            );
        }
        AuthResponse response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đăng ký tài khoản thành công", response));
    }

    @PostMapping("/register/send-otp")
    @Operation(summary = "Bước 1 Đăng ký: Kiểm tra thông tin và gửi mã OTP 6 chữ số tới email")
    public ResponseEntity<ApiResponse<OtpDispatchResponse>> sendRegistrationOtp(
            @Valid @RequestBody RegisterRequest request
    ) {
        OtpDispatchResponse dispatch = authService.sendRegistrationOtp(request);
        String msg = "CONSOLE_FALLBACK".equals(dispatch.getDeliveryMode())
                ? "Chế độ Dev: Mã OTP 6 số đã được in trong log Backend (chưa cấu hình BREVO_API_KEY)"
                : "Đã gửi mã xác thực 6 chữ số tới " + dispatch.getEmail();
        return ResponseEntity.ok(ApiResponse.success(msg, dispatch));
    }

    @PostMapping("/register/verify-otp")
    @Operation(summary = "Bước 2 Đăng ký: Xác thực mã OTP 6 chữ số và kích hoạt tài khoản")
    public ResponseEntity<ApiResponse<AuthResponse>> verifyRegistrationOtp(
            @Valid @RequestBody VerifyRegisterOtpRequest request
    ) {
        AuthResponse response = authService.verifyRegistrationOtp(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Xác thực email và đăng ký tài khoản thành công", response));
    }

    @PostMapping("/password/forgot")
    @Operation(summary = "Bước 1 Quên mật khẩu: Gửi mã OTP 6 chữ số khôi phục mật khẩu tới email")
    public ResponseEntity<ApiResponse<OtpDispatchResponse>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {
        OtpDispatchResponse dispatch = authService.sendForgotPasswordOtp(request);
        String msg = "CONSOLE_FALLBACK".equals(dispatch.getDeliveryMode())
                ? "Chế độ Dev: Mã OTP khôi phục mật khẩu đã được in trong log Backend"
                : "Đã gửi mã khôi phục mật khẩu tới " + dispatch.getEmail();
        return ResponseEntity.ok(ApiResponse.success(msg, dispatch));
    }

    @PostMapping("/password/reset")
    @Operation(summary = "Bước 2 Quên mật khẩu: Xác thực mã OTP và đặt mật khẩu mới")
    public ResponseEntity<ApiResponse<Void>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request
    ) {
        authService.resetPasswordWithOtp(request);
        return ResponseEntity.ok(ApiResponse.success("Đặt lại mật khẩu thành công! Vui lòng đăng nhập với mật khẩu mới.", null));
    }

    @PostMapping("/password/change")
    @Operation(summary = "Thay đổi mật khẩu của tài khoản đang đăng nhập")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<Void>> changePassword(
            Authentication authentication,
            @Valid @RequestBody ChangePasswordRequest request
    ) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Người dùng chưa được xác thực"));
        }
        authService.changePassword(authentication.getName(), request);
        return ResponseEntity.ok(ApiResponse.success("Thay đổi mật khẩu thành công!", null));
    }

    @PutMapping("/profile")
    @Operation(summary = "Cập nhật thông tin hồ sơ cá nhân")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<UserDto>> updateProfile(
            Authentication authentication,
            @Valid @RequestBody UpdateProfileRequest request
    ) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Người dùng chưa được xác thực"));
        }
        UserDto updated = authService.updateProfile(authentication.getName(), request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật thông tin cá nhân thành công!", updated));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(ApiResponse.success("Đăng nhập thành công", response));
    }

    @GetMapping("/me")
    @Operation(summary = "Lấy thông tin tài khoản đang đăng nhập")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<UserDto>> getCurrentUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("Người dùng chưa được xác thực"));
        }
        UserDto userDto = authService.getCurrentUser(authentication.getName());
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin người dùng thành công", userDto));
    }

    @PostMapping("/logout")
    @Operation(summary = "Đăng xuất tài khoản hiện tại")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<Void>> logout(Authentication authentication) {
        if (authentication != null && authentication.getName() != null) {
            authService.logout(authentication.getName());
        }
        return ResponseEntity.ok(ApiResponse.success("Đăng xuất thành công", null));
    }
}
