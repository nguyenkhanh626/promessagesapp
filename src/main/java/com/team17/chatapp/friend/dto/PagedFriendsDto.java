package com.team17.chatapp.friend.dto;

import com.team17.chatapp.auth.dto.UserDto;
import lombok.Builder;
import lombok.Value;

import java.util.List;

@Value
@Builder
public class PagedFriendsDto {
    List<UserDto> content;
    int page;
    int size;
    long totalElements;
    int totalPages;
}
