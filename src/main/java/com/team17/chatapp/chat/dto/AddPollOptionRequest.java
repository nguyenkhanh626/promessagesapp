package com.team17.chatapp.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AddPollOptionRequest(@NotBlank @Size(max = 200) String text) {
}
