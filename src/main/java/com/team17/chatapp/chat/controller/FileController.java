package com.team17.chatapp.chat.controller;

import com.team17.chatapp.chat.dto.FileUploadResponse;
import com.team17.chatapp.chat.service.FileStorageService;
import com.team17.chatapp.common.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
@Tag(name = "Files", description = "Tải tệp lên và xem hoặc tải tệp đính kèm.")
public class FileController {

    private final FileStorageService fileStorageService;

    @PostMapping("/upload")
    @Operation(summary = "Tải tệp đính kèm lên")
    @SecurityRequirement(name = "bearerAuth")
    public ResponseEntity<ApiResponse<FileUploadResponse>> uploadFile(
            @RequestParam("file") MultipartFile file
    ) {
        // Trả về đường dẫn tương đối /api/files/{storedFileName} để hoạt động đồng nhất
        // trên mọi cổng, giao thức (HTTP/HTTPS) và địa chỉ IP mạng LAN.
        FileUploadResponse response = fileStorageService.storeFile(file, "");
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Tải tệp lên thành công", response));
    }

    @GetMapping("/{fileName:.+}")
    public ResponseEntity<Resource> serveFile(
            @PathVariable("fileName") String fileName,
            @RequestParam(value = "download", defaultValue = "false") boolean download,
            @RequestParam(value = "name", required = false) String requestedDisplayName
    ) {
        Resource resource = fileStorageService.loadFileAsResource(fileName);
        String contentType = fileStorageService.determineContentType(fileName);

        // Chặn mở inline trực tiếp đối với image/svg+xml để phòng chống XSS nhúng script trong SVG
        boolean isSafeInlineImage = contentType.startsWith("image/") && !contentType.equalsIgnoreCase("image/svg+xml");
        boolean isInlineAudio = contentType.toLowerCase().startsWith("audio/");
        boolean inlinePreviewable = isSafeInlineImage || isInlineAudio || contentType.equalsIgnoreCase("application/pdf");

        String displayFileName = resolveCleanDisplayName(requestedDisplayName, resource.getFilename());
        String dispositionType = (download || !inlinePreviewable) ? "attachment" : "inline";
        String disposition = ContentDisposition.builder(dispositionType)
                .filename(displayFileName, StandardCharsets.UTF_8)
                .build()
                .toString();

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .body(resource);
    }

    private String resolveCleanDisplayName(String requestedDisplayName, String storedFileName) {
        if (requestedDisplayName != null && !requestedDisplayName.isBlank()
                && !requestedDisplayName.contains("..")
                && !requestedDisplayName.contains("/")
                && !requestedDisplayName.contains("\\")) {
            return requestedDisplayName.trim();
        }
        if (storedFileName == null) {
            return "attachment";
        }
        // Gỡ tiền tố UUID 36 ký tự (vd: 985fa238-8e55-47c7-980a-37aca177f8dd_tenfile.pdf -> tenfile.pdf)
        if (storedFileName.length() > 37 && storedFileName.charAt(36) == '_') {
            return storedFileName.substring(37);
        }
        return storedFileName;
    }
}
