package com.team17.chatapp.auth.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OtpDispatchResponse {

    private String email;
    private int expiresInSeconds;
    private int resendCooldownSeconds;
    private String deliveryMode;
}
