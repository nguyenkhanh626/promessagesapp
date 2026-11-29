package com.team17.chatapp.ai.dto;

import java.time.LocalDateTime;
import java.util.List;

public record SmartReplyResponse(List<String> suggestions, LocalDateTime generatedAt) {
}
