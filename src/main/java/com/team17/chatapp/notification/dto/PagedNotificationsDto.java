package com.team17.chatapp.notification.dto;

import lombok.Builder;
import lombok.Value;

import java.util.List;

@Value
@Builder
public class PagedNotificationsDto {
    List<NotificationDto> content;
    int page;
    int size;
    long totalElements;
    int totalPages;
}
