package com.team17.chatapp.chat.dto;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;
import java.util.UUID;

public record ForwardMessageRequest(@NotEmpty List<UUID> conversationIds) {
}
