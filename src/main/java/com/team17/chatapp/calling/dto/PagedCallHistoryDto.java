package com.team17.chatapp.calling.dto;

import lombok.Builder;
import lombok.Value;

import java.util.List;

@Value
@Builder
public class PagedCallHistoryDto {
    List<CallHistoryDto> content;
    int page;
    int size;
    long totalElements;
    int totalPages;
}
