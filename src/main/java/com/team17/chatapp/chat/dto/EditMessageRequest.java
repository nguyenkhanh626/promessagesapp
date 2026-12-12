package com.team17.chatapp.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EditMessageRequest {

    @NotBlank(message = "Nội dung tin nhắn chỉnh sửa không được để trống")
    @Size(max = 10000, message = "Nội dung tin nhắn tối đa 10.000 ký tự")
    private String content;
}
