package com.team17.chatapp;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.jpa.hibernate.ddl-auto=none"
})
@AutoConfigureMockMvc
class ChatappApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private DataSource dataSource;

    @Test
    void contextLoads() {
    }

    @Test
    void openApiDocumentIncludesApiGroupsAndJwtScheme() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("ProMessages API"))
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.paths['/api/auth/login'].post.tags[0]").value("Auth"))
                .andExpect(jsonPath("$.paths['/api/conversations'].get.tags[0]").value("Chat & Users"))
                .andExpect(jsonPath("$.paths['/api/files/upload'].post.tags[0]").value("Files"))
                .andExpect(jsonPath("$.paths['/api/call/status'].get.tags[0]").value("Calling"))
                .andExpect(jsonPath("$.paths['/api/whiteboard'].post.tags[0]").value("Whiteboard"))
                .andExpect(jsonPath("$.paths['/api/whiteboard'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/ai/health'].get.tags[0]").value("AI Copilot"));
    }
}
