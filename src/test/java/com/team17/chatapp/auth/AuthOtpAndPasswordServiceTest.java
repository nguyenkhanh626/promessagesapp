package com.team17.chatapp.auth;

import com.team17.chatapp.auth.dto.AuthResponse;
import com.team17.chatapp.auth.dto.ChangePasswordRequest;
import com.team17.chatapp.auth.dto.ForgotPasswordRequest;
import com.team17.chatapp.auth.dto.OtpDispatchResponse;
import com.team17.chatapp.auth.dto.RegisterRequest;
import com.team17.chatapp.auth.dto.ResetPasswordRequest;
import com.team17.chatapp.auth.dto.VerifyRegisterOtpRequest;
import com.team17.chatapp.auth.entity.EmailOtpToken;
import com.team17.chatapp.auth.entity.OtpPurpose;
import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.EmailOtpTokenRepository;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.auth.service.AuthServiceImpl;
import com.team17.chatapp.auth.service.EmailDeliveryService;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthOtpAndPasswordServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtTokenProvider jwtTokenProvider;

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private EmailOtpTokenRepository emailOtpTokenRepository;

    @Mock
    private EmailDeliveryService emailDeliveryService;

    @InjectMocks
    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        authService.setEmailOtpDependencies(emailOtpTokenRepository, emailDeliveryService);
    }

    @Test
    @DisplayName("Đăng ký OTP 2 bước: Gửi mã OTP qua Brevo và xác thực kích hoạt tài khoản thành công")
    void testRegisterOtpTwoStepFlow_Success() {
        RegisterRequest regReq = RegisterRequest.builder()
                .email("NewUser@gmail.com")
                .displayName("Nguyen Khanh")
                .password("Secret123!")
                .build();

        when(userRepository.existsByEmail("newuser@gmail.com")).thenReturn(false);
        when(emailOtpTokenRepository.findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
                "newuser@gmail.com", OtpPurpose.REGISTER)).thenReturn(Optional.empty());
        when(emailOtpTokenRepository.findByEmailAndPurposeAndConsumedFalse(
                "newuser@gmail.com", OtpPurpose.REGISTER)).thenReturn(List.of());
        when(emailDeliveryService.sendOtpEmail(
                eq("newuser@gmail.com"), eq("Nguyen Khanh"), anyString(), eq(OtpPurpose.REGISTER), anyInt()
        )).thenReturn("BREVO");
        when(passwordEncoder.encode(anyString())).thenAnswer(inv -> "hashed:" + inv.getArgument(0));

        OtpDispatchResponse dispatch = authService.sendRegistrationOtp(regReq);

        assertNotNull(dispatch);
        assertEquals("newuser@gmail.com", dispatch.getEmail());
        assertEquals("BREVO", dispatch.getDeliveryMode());

        ArgumentCaptor<String> otpCaptor = ArgumentCaptor.forClass(String.class);
        verify(emailDeliveryService).sendOtpEmail(
                eq("newuser@gmail.com"), eq("Nguyen Khanh"), otpCaptor.capture(), eq(OtpPurpose.REGISTER), eq(5)
        );
        String generatedOtp = otpCaptor.getValue();
        assertEquals(6, generatedOtp.length());

        ArgumentCaptor<EmailOtpToken> savedTokenCaptor = ArgumentCaptor.forClass(EmailOtpToken.class);
        verify(emailOtpTokenRepository).save(savedTokenCaptor.capture());
        EmailOtpToken storedToken = savedTokenCaptor.getValue();

        // Bước 2: Xác thực đúng mã OTP
        when(emailOtpTokenRepository.findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
                "newuser@gmail.com", OtpPurpose.REGISTER)).thenReturn(Optional.of(storedToken));
        when(passwordEncoder.matches(generatedOtp, storedToken.getOtpHash())).thenReturn(true);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });
        when(jwtTokenProvider.generateToken(any(User.class))).thenReturn("jwt.verified.token");
        when(jwtTokenProvider.getExpirationMs()).thenReturn(86400000L);

        AuthResponse authRes = authService.verifyRegistrationOtp(
                VerifyRegisterOtpRequest.builder()
                        .email("newuser@gmail.com")
                        .otp(generatedOtp)
                        .build()
        );

        assertNotNull(authRes);
        assertEquals("jwt.verified.token", authRes.getToken());
        assertEquals("newuser@gmail.com", authRes.getUser().getEmail());
        assertTrue(authRes.getUser().isEmailVerified());
        assertTrue(storedToken.isConsumed());
    }

    @Test
    @DisplayName("Chặn spam gửi lại OTP khi chưa hết 60 giây cooldown")
    void testSendRegistrationOtp_CooldownTooManyRequests() {
        RegisterRequest regReq = RegisterRequest.builder()
                .email("user@gmail.com")
                .displayName("User")
                .password("Secret123!")
                .build();

        EmailOtpToken recentToken = EmailOtpToken.builder()
                .email("user@gmail.com")
                .purpose(OtpPurpose.REGISTER)
                .otpHash("hash")
                .expiresAt(LocalDateTime.now().plusMinutes(4))
                .resendAvailableAt(LocalDateTime.now().plusSeconds(45))
                .consumed(false)
                .build();

        when(userRepository.existsByEmail("user@gmail.com")).thenReturn(false);
        when(emailOtpTokenRepository.findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
                "user@gmail.com", OtpPurpose.REGISTER)).thenReturn(Optional.of(recentToken));

        AppException ex = assertThrows(AppException.class, () -> authService.sendRegistrationOtp(regReq));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
    }

    @Test
    @DisplayName("Nhập sai OTP lần thứ 5 sẽ tự động khóa mã (consumed = true) chống brute-force")
    void testVerifyRegistrationOtp_LocksOnFifthFailedAttempt() {
        EmailOtpToken token = EmailOtpToken.builder()
                .email("user@gmail.com")
                .purpose(OtpPurpose.REGISTER)
                .otpHash("hashed:123456")
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .resendAvailableAt(LocalDateTime.now().minusSeconds(10))
                .attemptCount(4)
                .consumed(false)
                .build();

        when(userRepository.existsByEmail("user@gmail.com")).thenReturn(false);
        when(emailOtpTokenRepository.findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
                "user@gmail.com", OtpPurpose.REGISTER)).thenReturn(Optional.of(token));
        when(passwordEncoder.matches("000000", "hashed:123456")).thenReturn(false);

        AppException ex = assertThrows(AppException.class, () ->
                authService.verifyRegistrationOtp(new VerifyRegisterOtpRequest("user@gmail.com", "000000")));

        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatus());
        assertEquals(5, token.getAttemptCount());
        assertTrue(token.isConsumed());
    }

    @Test
    @DisplayName("Quên mật khẩu & Đặt lại mật khẩu mới bằng OTP thành công")
    void testForgotAndResetPassword_Success() {
        User existingUser = User.builder()
                .email("member@gmail.com")
                .displayName("Member")
                .passwordHash("oldHash")
                .status(UserStatus.ONLINE)
                .role(Role.ROLE_USER)
                .build();

        EmailOtpToken resetToken = EmailOtpToken.builder()
                .email("member@gmail.com")
                .purpose(OtpPurpose.RESET_PASSWORD)
                .otpHash("hashed:654321")
                .expiresAt(LocalDateTime.now().plusMinutes(5))
                .resendAvailableAt(LocalDateTime.now())
                .attemptCount(0)
                .consumed(false)
                .build();

        when(userRepository.findByEmail("member@gmail.com")).thenReturn(Optional.of(existingUser));
        when(emailOtpTokenRepository.findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
                "member@gmail.com", OtpPurpose.RESET_PASSWORD)).thenReturn(Optional.of(resetToken));
        when(passwordEncoder.matches("654321", "hashed:654321")).thenReturn(true);
        when(passwordEncoder.encode("NewPass789!")).thenReturn("newEncodedHash");

        authService.resetPasswordWithOtp(ResetPasswordRequest.builder()
                .email("member@gmail.com")
                .otp("654321")
                .newPassword("NewPass789!")
                .build());

        assertEquals("newEncodedHash", existingUser.getPasswordHash());
        assertTrue(resetToken.isConsumed());
        verify(userRepository).save(existingUser);

        // Kiểm tra email lạ khi bấm Quên mật khẩu -> 404
        when(userRepository.findByEmail("unknown@gmail.com")).thenReturn(Optional.empty());
        AppException notFoundEx = assertThrows(AppException.class, () ->
                authService.sendForgotPasswordOtp(new ForgotPasswordRequest("unknown@gmail.com")));
        assertEquals(HttpStatus.NOT_FOUND, notFoundEx.getStatus());
    }

    @Test
    @DisplayName("Thay đổi mật khẩu: kiểm tra đúng mật khẩu cũ và không trùng mật khẩu cũ")
    void testChangePassword_ValidationsAndSuccess() {
        User user = User.builder()
                .email("user1@gmail.com")
                .displayName("User 1")
                .passwordHash("encodedOldPass")
                .role(Role.ROLE_USER)
                .build();

        when(userRepository.findByEmail("user1@gmail.com")).thenReturn(Optional.of(user));

        // 1. Sai mật khẩu hiện tại
        when(passwordEncoder.matches("WrongOld", "encodedOldPass")).thenReturn(false);
        AppException wrongOldEx = assertThrows(AppException.class, () ->
                authService.changePassword("user1@gmail.com", new ChangePasswordRequest("WrongOld", "NewPass123")));
        assertEquals(HttpStatus.BAD_REQUEST, wrongOldEx.getStatus());

        // 2. Mật khẩu mới trùng mật khẩu cũ
        when(passwordEncoder.matches("RightOld", "encodedOldPass")).thenReturn(true);
        AppException samePassEx = assertThrows(AppException.class, () ->
                authService.changePassword("user1@gmail.com", new ChangePasswordRequest("RightOld", "RightOld")));
        assertEquals(HttpStatus.BAD_REQUEST, samePassEx.getStatus());

        // 3. Đổi mật khẩu hợp lệ
        when(passwordEncoder.matches("BrandNew123", "encodedOldPass")).thenReturn(false);
        when(passwordEncoder.encode("BrandNew123")).thenReturn("encodedBrandNew123");

        authService.changePassword("user1@gmail.com", new ChangePasswordRequest("RightOld", "BrandNew123"));
        assertEquals("encodedBrandNew123", user.getPasswordHash());
        verify(userRepository).save(user);
    }
}
