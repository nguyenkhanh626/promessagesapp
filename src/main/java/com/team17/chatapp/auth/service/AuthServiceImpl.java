package com.team17.chatapp.auth.service;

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
import com.team17.chatapp.auth.entity.EmailOtpToken;
import com.team17.chatapp.auth.entity.OtpPurpose;
import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.EmailOtpTokenRepository;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.chat.service.PresenceService;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.service.FriendshipService;
import com.team17.chatapp.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private static final SecureRandom OTP_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final AuthenticationManager authenticationManager;

    @Autowired(required = false)
    private PresenceService presenceService;

    @Autowired(required = false)
    private FriendshipService friendshipService;

    @Autowired(required = false)
    private EmailOtpTokenRepository emailOtpTokenRepository;

    @Autowired(required = false)
    private EmailDeliveryService emailDeliveryService;

    @Value("${app.auth.otp-expiration-minutes:5}")
    private int otpExpirationMinutes = 5;

    @Value("${app.auth.otp-resend-cooldown-seconds:60}")
    private int otpResendCooldownSeconds = 60;

    @Value("${app.auth.otp-max-attempts:5}")
    private int otpMaxAttempts = 5;

    public void setEmailOtpDependencies(
            EmailOtpTokenRepository emailOtpTokenRepository,
            EmailDeliveryService emailDeliveryService
    ) {
        this.emailOtpTokenRepository = emailOtpTokenRepository;
        this.emailDeliveryService = emailDeliveryService;
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new AppException("Email này đã được sử dụng. Vui lòng chọn email khác.", HttpStatus.CONFLICT);
        }

        String avatarUrl = buildDefaultAvatarUrl(request.getAvatarUrl(), request.getDisplayName());

        User user = User.builder()
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .displayName(request.getDisplayName().trim())
                .avatarUrl(avatarUrl)
                .status(UserStatus.ONLINE)
                .preferredStatus(UserStatus.ONLINE)
                .inviteCode(User.generateRandomInviteCode())
                .emailVerified(true)
                .role(Role.ROLE_USER)
                .build();

        return finalizeNewUserRegistration(user);
    }

    @Override
    @Transactional
    public OtpDispatchResponse sendRegistrationOtp(RegisterRequest request) {
        requireOtpInfrastructure();
        String normalizedEmail = normalizeEmail(request.getEmail());

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new AppException("Email này đã được sử dụng. Vui lòng đăng nhập hoặc chọn Quên mật khẩu.", HttpStatus.CONFLICT);
        }

        LocalDateTime now = LocalDateTime.now();
        enforceResendCooldown(normalizedEmail, OtpPurpose.REGISTER, now);
        invalidatePreviousActiveOtps(normalizedEmail, OtpPurpose.REGISTER);

        String otpCode = generateSixDigitOtp();
        String displayName = request.getDisplayName().trim();
        String avatarUrl = buildDefaultAvatarUrl(request.getAvatarUrl(), displayName);

        String deliveryMode = emailDeliveryService.sendOtpEmail(
                normalizedEmail,
                displayName,
                otpCode,
                OtpPurpose.REGISTER,
                otpExpirationMinutes
        );

        EmailOtpToken token = EmailOtpToken.builder()
                .email(normalizedEmail)
                .purpose(OtpPurpose.REGISTER)
                .otpHash(passwordEncoder.encode(otpCode))
                .pendingDisplayName(displayName)
                .pendingPasswordHash(passwordEncoder.encode(request.getPassword()))
                .pendingAvatarUrl(avatarUrl)
                .expiresAt(now.plusMinutes(otpExpirationMinutes))
                .resendAvailableAt(now.plusSeconds(otpResendCooldownSeconds))
                .attemptCount(0)
                .consumed(false)
                .build();

        emailOtpTokenRepository.save(token);
        log.info("Đã tạo mã OTP đăng ký cho email {} (delivery={})", normalizedEmail, deliveryMode);

        return OtpDispatchResponse.builder()
                .email(normalizedEmail)
                .expiresInSeconds(otpExpirationMinutes * 60)
                .resendCooldownSeconds(otpResendCooldownSeconds)
                .deliveryMode(deliveryMode)
                .build();
    }

    @Override
    @Transactional(noRollbackFor = AppException.class)
    public AuthResponse verifyRegistrationOtp(VerifyRegisterOtpRequest request) {
        requireOtpInfrastructure();
        String normalizedEmail = normalizeEmail(request.getEmail());

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new AppException("Tài khoản với email này đã được kích hoạt. Vui lòng đăng nhập.", HttpStatus.CONFLICT);
        }

        EmailOtpToken validToken = validateAndConsumeOtp(normalizedEmail, request.getOtp(), OtpPurpose.REGISTER);

        User user = User.builder()
                .email(normalizedEmail)
                .passwordHash(validToken.getPendingPasswordHash())
                .displayName(validToken.getPendingDisplayName())
                .avatarUrl(validToken.getPendingAvatarUrl())
                .status(UserStatus.ONLINE)
                .preferredStatus(UserStatus.ONLINE)
                .inviteCode(User.generateRandomInviteCode())
                .emailVerified(true)
                .role(Role.ROLE_USER)
                .build();

        return finalizeNewUserRegistration(user);
    }

    @Override
    @Transactional
    public OtpDispatchResponse sendForgotPasswordOtp(ForgotPasswordRequest request) {
        requireOtpInfrastructure();
        String normalizedEmail = normalizeEmail(request.getEmail());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new AppException(
                        "Không tìm thấy tài khoản nào được đăng ký với email này.",
                        HttpStatus.NOT_FOUND
                ));

        LocalDateTime now = LocalDateTime.now();
        enforceResendCooldown(normalizedEmail, OtpPurpose.RESET_PASSWORD, now);
        invalidatePreviousActiveOtps(normalizedEmail, OtpPurpose.RESET_PASSWORD);

        String otpCode = generateSixDigitOtp();
        String deliveryMode = emailDeliveryService.sendOtpEmail(
                normalizedEmail,
                user.getDisplayName(),
                otpCode,
                OtpPurpose.RESET_PASSWORD,
                otpExpirationMinutes
        );

        EmailOtpToken token = EmailOtpToken.builder()
                .email(normalizedEmail)
                .purpose(OtpPurpose.RESET_PASSWORD)
                .otpHash(passwordEncoder.encode(otpCode))
                .expiresAt(now.plusMinutes(otpExpirationMinutes))
                .resendAvailableAt(now.plusSeconds(otpResendCooldownSeconds))
                .attemptCount(0)
                .consumed(false)
                .build();

        emailOtpTokenRepository.save(token);
        log.info("Đã tạo mã OTP khôi phục mật khẩu cho {} (delivery={})", normalizedEmail, deliveryMode);

        return OtpDispatchResponse.builder()
                .email(normalizedEmail)
                .expiresInSeconds(otpExpirationMinutes * 60)
                .resendCooldownSeconds(otpResendCooldownSeconds)
                .deliveryMode(deliveryMode)
                .build();
    }

    @Override
    @Transactional(noRollbackFor = AppException.class)
    public void resetPasswordWithOtp(ResetPasswordRequest request) {
        requireOtpInfrastructure();
        String normalizedEmail = normalizeEmail(request.getEmail());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new AppException("Không tìm thấy tài khoản người dùng", HttpStatus.NOT_FOUND));

        validateAndConsumeOtp(normalizedEmail, request.getOtp(), OtpPurpose.RESET_PASSWORD);

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        user.setEmailVerified(true);
        userRepository.save(user);
        log.info("Đã đặt lại mật khẩu thành công qua OTP cho {}", normalizedEmail);
    }

    @Override
    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException("Không tìm thấy tài khoản người dùng", HttpStatus.NOT_FOUND));

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new AppException("Mật khẩu hiện tại không chính xác.", HttpStatus.BAD_REQUEST);
        }

        if (passwordEncoder.matches(request.getNewPassword(), user.getPasswordHash())) {
            throw new AppException("Mật khẩu mới không được trùng với mật khẩu hiện tại.", HttpStatus.BAD_REQUEST);
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        log.info("Người dùng {} đã thay đổi mật khẩu thành công", user.getEmail());
    }

    @Override
    @Transactional
    public UserDto updateProfile(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException("Không tìm thấy tài khoản người dùng", HttpStatus.NOT_FOUND));

        user.setDisplayName(request.getDisplayName().trim());
        if (request.getAvatarUrl() != null && !request.getAvatarUrl().isBlank()) {
            user.setAvatarUrl(request.getAvatarUrl().trim());
        }
        User saved = userRepository.save(user);
        return UserDto.from(saved);
    }

    @Override
    @Transactional
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(normalizedEmail, request.getPassword())
        );

        User principalUser = (User) authentication.getPrincipal();
        User user = userRepository.findByEmail(normalizedEmail).orElse(principalUser);

        if (friendshipService != null) {
            friendshipService.ensureUserHasInviteCode(user);
        }

        UserStatus restoredStatus = user.getEffectivePreferredStatus();
        user.setStatus(restoredStatus);
        userRepository.save(user);

        if (presenceService != null) {
            presenceService.handleUserConnected(user.getEmail());
        }

        log.info("Người dùng đăng nhập thành công: {} (trạng thái khôi phục: {})", user.getEmail(), restoredStatus);

        String token = jwtTokenProvider.generateToken(user);

        return AuthResponse.builder()
                .token(token)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationMs())
                .user(UserDto.from(user))
                .build();
    }

    @Override
    @Transactional
    public UserDto getCurrentUser(String email) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException("Không tìm thấy thông tin người dùng", HttpStatus.NOT_FOUND));

        if (friendshipService != null) {
            friendshipService.ensureUserHasInviteCode(user);
        }

        UserStatus restoredStatus = user.getEffectivePreferredStatus();
        if (user.getStatus() != restoredStatus) {
            user.setStatus(restoredStatus);
            userRepository.save(user);
        }

        UserDto dto = UserDto.from(user);
        dto.setStatus(restoredStatus);
        return dto;
    }

    @Override
    @Transactional
    public void logout(String email) {
        if (email != null && !email.isBlank()) {
            userRepository.findByEmail(normalizeEmail(email)).ifPresent(user -> {
                user.setStatus(UserStatus.OFFLINE);
                userRepository.save(user);
                if (presenceService != null) {
                    presenceService.handleUserDisconnected(user.getEmail());
                }
                log.info("Người dùng đăng xuất (giữ cài đặt preferredStatus={}): {}",
                        user.getEffectivePreferredStatus(), email);
            });
        }
    }

    private AuthResponse finalizeNewUserRegistration(User user) {
        User savedUser = userRepository.save(user);
        if (friendshipService != null) {
            friendshipService.ensureUserHasInviteCode(savedUser);
        }
        if (presenceService != null && savedUser.getId() != null) {
            presenceService.handleUserConnected(savedUser.getEmail());
        }
        log.info("Đăng ký người dùng mới thành công: {} ({})", savedUser.getEmail(), savedUser.getId());

        String token = jwtTokenProvider.generateToken(savedUser);

        return AuthResponse.builder()
                .token(token)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationMs())
                .user(UserDto.from(savedUser))
                .build();
    }

    private EmailOtpToken validateAndConsumeOtp(String normalizedEmail, String rawOtp, OtpPurpose purpose) {
        LocalDateTime now = LocalDateTime.now();

        EmailOtpToken token = emailOtpTokenRepository
                .findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(normalizedEmail, purpose)
                .orElseThrow(() -> new AppException(
                        "Mã xác thực không tồn tại hoặc đã hết hiệu lực. Vui lòng bấm Gửi lại mã mới.",
                        HttpStatus.BAD_REQUEST
                ));

        if (token.getExpiresAt().isBefore(now)) {
            token.setConsumed(true);
            emailOtpTokenRepository.save(token);
            throw new AppException(
                    "Mã xác thực OTP đã hết hạn (quá " + otpExpirationMinutes + " phút). Vui lòng bấm Gửi lại mã mới.",
                    HttpStatus.BAD_REQUEST
            );
        }

        if (token.getAttemptCount() >= otpMaxAttempts) {
            token.setConsumed(true);
            emailOtpTokenRepository.save(token);
            throw new AppException(
                    "Mã OTP đã bị khóa do nhập sai quá nhiều lần. Vui lòng yêu cầu gửi lại mã mới.",
                    HttpStatus.TOO_MANY_REQUESTS
            );
        }

        if (!passwordEncoder.matches(rawOtp.trim(), token.getOtpHash())) {
            int nextAttempts = token.getAttemptCount() + 1;
            token.setAttemptCount(nextAttempts);
            if (nextAttempts >= otpMaxAttempts) {
                token.setConsumed(true);
                emailOtpTokenRepository.save(token);
                throw new AppException(
                        "Mã OTP không chính xác. Bạn đã nhập sai " + nextAttempts + " lần — mã đã bị khóa, vui lòng gửi lại mã mới.",
                        HttpStatus.TOO_MANY_REQUESTS
                );
            }
            emailOtpTokenRepository.save(token);
            int remaining = otpMaxAttempts - nextAttempts;
            throw new AppException(
                    "Mã xác thực OTP không chính xác (còn " + remaining + " lần thử).",
                    HttpStatus.BAD_REQUEST
            );
        }

        token.setConsumed(true);
        emailOtpTokenRepository.save(token);
        return token;
    }

    private void enforceResendCooldown(String normalizedEmail, OtpPurpose purpose, LocalDateTime now) {
        Optional<EmailOtpToken> latestOpt = emailOtpTokenRepository
                .findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(normalizedEmail, purpose);

        if (latestOpt.isPresent()) {
            EmailOtpToken latest = latestOpt.get();
            if (latest.getResendAvailableAt() != null && latest.getResendAvailableAt().isAfter(now)) {
                long waitSeconds = Math.max(1, Duration.between(now, latest.getResendAvailableAt()).getSeconds());
                throw new AppException(
                        "Vui lòng đợi " + waitSeconds + " giây trước khi yêu cầu gửi lại mã OTP.",
                        HttpStatus.TOO_MANY_REQUESTS
                );
            }
        }
    }

    private void invalidatePreviousActiveOtps(String normalizedEmail, OtpPurpose purpose) {
        List<EmailOtpToken> activeTokens = emailOtpTokenRepository
                .findByEmailAndPurposeAndConsumedFalse(normalizedEmail, purpose);
        if (!activeTokens.isEmpty()) {
            for (EmailOtpToken oldToken : activeTokens) {
                oldToken.setConsumed(true);
            }
            emailOtpTokenRepository.saveAll(activeTokens);
        }
    }

    private void requireOtpInfrastructure() {
        if (emailOtpTokenRepository == null || emailDeliveryService == null) {
            throw new AppException("Dịch vụ xác thực OTP qua email chưa sẵn sàng", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }

    private static String generateSixDigitOtp() {
        int number = OTP_RANDOM.nextInt(1_000_000);
        return String.format("%06d", number);
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private static String buildDefaultAvatarUrl(String avatarUrl, String displayName) {
        if (avatarUrl != null && !avatarUrl.isBlank()) {
            return avatarUrl.trim();
        }
        String safeName = displayName != null ? displayName.trim().replace(" ", "+") : "User";
        return "https://ui-avatars.com/api/?name=" + safeName + "&background=5B5FC7&color=fff&bold=true";
    }
}
