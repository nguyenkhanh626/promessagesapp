package com.team17.chatapp.chat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.team17.chatapp.chat.controller.FileController;
import com.team17.chatapp.chat.service.FileStorageServiceImpl;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class FileControllerTest {

    @TempDir
    Path tempUploadDir;

    private MockMvc mockMvc;
    private FileStorageServiceImpl fileStorageService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        fileStorageService = new FileStorageServiceImpl(tempUploadDir.toString());
        fileStorageService.init();

        FileController fileController = new FileController(fileStorageService);
        mockMvc = MockMvcBuilders.standaloneSetup(fileController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/files/upload & GET /api/files/{name} - Upload ảnh PNG và phục vụ inline thành công")
    void uploadAndServeImageInline_Success() throws Exception {
        byte[] fakePng = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        MockMultipartFile imageFile = new MockMultipartFile(
                "file",
                "team-avatar.png",
                MediaType.IMAGE_PNG_VALUE,
                fakePng
        );

        MvcResult uploadResult = mockMvc.perform(multipart("/api/files/upload").file(imageFile))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.originalFileName").value("team-avatar.png"))
                .andExpect(jsonPath("$.data.messageType").value("IMAGE"))
                .andReturn();

        JsonNode root = objectMapper.readTree(uploadResult.getResponse().getContentAsString());
        String storedFileName = root.path("data").path("fileName").asText();

        // Xem trực tiếp ảnh (mặc định download=false -> inline)
        mockMvc.perform(get("/api/files/{fileName}", storedFileName))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, MediaType.IMAGE_PNG_VALUE))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("inline; filename=")))
                .andExpect(content().bytes(fakePng));
    }

    @Test
    @DisplayName("POST /api/files/upload & GET /api/files/{name} - Upload PDF phục vụ inline & hỗ trợ ?download=true (attachment)")
    void uploadPdf_ServeInlineAndAttachmentDownload_Success() throws Exception {
        byte[] pdfBytes = "%PDF-1.4 Fake sprint 7 report".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file",
                "sprint7-report.pdf",
                MediaType.APPLICATION_PDF_VALUE,
                pdfBytes
        );

        MvcResult uploadResult = mockMvc.perform(multipart("/api/files/upload").file(pdfFile))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.messageType").value("FILE"))
                .andExpect(jsonPath("$.data.contentType").value(MediaType.APPLICATION_PDF_VALUE))
                .andReturn();

        JsonNode root = objectMapper.readTree(uploadResult.getResponse().getContentAsString());
        String storedFileName = root.path("data").path("fileName").asText();

        // Mặc định: PDF cho phép xem trước trực tiếp (inline)
        mockMvc.perform(get("/api/files/{fileName}", storedFileName))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_PDF_VALUE))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("inline; filename=")));

        // Khi truyền ?download=true kèm ?name=... tiếng Việt: trả về attachment và mã hóa UTF-8 chuẩn RFC 5987
        mockMvc.perform(get("/api/files/{fileName}", storedFileName)
                        .param("download", "true")
                        .param("name", "Báo cáo tuần 7.pdf"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("attachment;")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("UTF-8''B%C3%A1o%20c%C3%A1o")));
    }

    @Test
    @DisplayName("GET /api/files/{name} - Tệp .svg ép trả về attachment khi mở trực tiếp để chống Stored XSS")
    void uploadSvg_ServedAsAttachmentToPreventXss() throws Exception {
        byte[] svgBytes = "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile svgFile = new MockMultipartFile(
                "file",
                "diagram.svg",
                "image/svg+xml",
                svgBytes
        );

        MvcResult uploadResult = mockMvc.perform(multipart("/api/files/upload").file(svgFile))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.messageType").value("IMAGE"))
                .andReturn();

        String storedFileName = objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                .path("data").path("fileName").asText();

        mockMvc.perform(get("/api/files/{fileName}", storedFileName))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("attachment;")));
    }

    @Test
    @DisplayName("GET /api/files/{name} - Tệp nén .zip mặc định trả về header attachment để bảo mật")
    void uploadZip_ServedAsAttachmentByDefault() throws Exception {
        byte[] zipBytes = "PK\u0003\u0004dummyzip".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile zipFile = new MockMultipartFile(
                "file",
                "release-bundle.zip",
                "application/zip",
                zipBytes
        );

        MvcResult uploadResult = mockMvc.perform(multipart("/api/files/upload").file(zipFile))
                .andExpect(status().isCreated())
                .andReturn();

        String storedFileName = objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                .path("data").path("fileName").asText();

        mockMvc.perform(get("/api/files/{fileName}", storedFileName))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("attachment; filename=")));
    }

    @Test
    @DisplayName("Bảo mật Path Traversal (..) - Chặn tên tệp độc hại chứa '..' khi upload & khi đọc file (400 Bad Request)")
    void pathTraversalAttack_IsBlockedWith400() throws Exception {
        MockMultipartFile maliciousUpload = new MockMultipartFile(
                "file",
                "../../etc/passwd",
                MediaType.TEXT_PLAIN_VALUE,
                "malicious".getBytes(StandardCharsets.UTF_8)
        );

        mockMvc.perform(multipart("/api/files/upload").file(maliciousUpload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        AppException traversalEx = assertThrows(
                AppException.class,
                () -> fileStorageService.loadFileAsResource("..\\secret.properties")
        );
        assertEquals(HttpStatus.BAD_REQUEST, traversalEx.getStatus());

        mockMvc.perform(get("/api/files/{fileName}", "non-existent-file.png"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));
    }
}
