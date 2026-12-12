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

public interface AuthService {

    AuthResponse register(RegisterRequest request);

    OtpDispatchResponse sendRegistrationOtp(RegisterRequest request);

    AuthResponse verifyRegistrationOtp(VerifyRegisterOtpRequest request);

    OtpDispatchResponse sendForgotPasswordOtp(ForgotPasswordRequest request);

    void resetPasswordWithOtp(ResetPasswordRequest request);

    void changePassword(String email, ChangePasswordRequest request);

    UserDto updateProfile(String email, UpdateProfileRequest request);

    AuthResponse login(LoginRequest request);

    UserDto getCurrentUser(String email);

    void logout(String email);
}
