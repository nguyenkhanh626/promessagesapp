package com.team17.chatapp.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PollOptionDto {

    private UUID id;
    private String text;
    private int voteCount;
    @Builder.Default
    private List<UUID> voterIds = List.of();
    @Builder.Default
    private List<String> voterNames = List.of();
    private UUID createdBy;
}
