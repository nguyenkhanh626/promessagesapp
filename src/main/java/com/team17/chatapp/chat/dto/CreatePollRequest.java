package com.team17.chatapp.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePollRequest {

    @NotBlank(message = "Câu hỏi khảo sát không được để trống")
    @Size(max = 300, message = "Câu hỏi khảo sát tối đa 300 ký tự")
    private String question;

    @NotEmpty(message = "Khảo sát cần ít nhất 2 lựa chọn")
    @Size(min = 2, max = 10, message = "Khảo sát cần từ 2 đến 10 lựa chọn")
    private List<@NotBlank @Size(max = 200) String> options;
}
