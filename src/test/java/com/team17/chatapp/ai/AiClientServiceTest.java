package com.team17.chatapp.ai;

import com.team17.chatapp.ai.dto.AiPromptRequest;
import com.team17.chatapp.ai.service.AiClientService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import static org.springframework.http.HttpMethod.POST;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AiClientServiceTest {

    @Test
    void reportsGeminiAsNotConfiguredWhenApiKeyIsMissing() {
        AiClientService service = new AiClientService(
                RestClient.create(), "", "gemini-3.5-flash-lite", new ObjectMapper());

        assertFalse(service.testConnection().healthy());
        assertEquals("NOT_CONFIGURED", service.testConnection().status());
        assertEquals(
                "UNAVAILABLE",
                service.sendPrompt(new AiPromptRequest("Hello", null)).status());
    }

    @Test
    void parsesGeminiPromptResponse() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://gemini.test/v1beta");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://gemini.test/v1beta/models/test-model:generateContent?key=test-key"))
                .andExpect(method(POST))
                .andRespond(withSuccess("""
                        {
                          "candidates": [{
                            "content": {"parts": [{"text": "Hello from Gemini"}]}
                          }],
                          "usageMetadata": {"totalTokenCount": 7}
                        }
                        """, MediaType.APPLICATION_JSON));
        AiClientService service = new AiClientService(builder.build(), "test-key", "test-model", new ObjectMapper());

        var response = service.sendPrompt(new AiPromptRequest("Hello", null));

        assertEquals("OK", response.status());
        assertEquals("Hello from Gemini", response.reply());
        assertEquals(7, response.tokensUsed());
        server.verify();
    }

    @Test
    void streamsGeminiTextChunks() {
        RestClient.Builder builder = RestClient.builder().baseUrl("https://gemini.test/v1beta");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(
                        "https://gemini.test/v1beta/models/test-model:streamGenerateContent?alt=sse&key=test-key"))
                .andExpect(method(POST))
                .andRespond(withSuccess("""
                        data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}

                        data: {"candidates":[{"content":{"parts":[{"text":"from Gemini"}]}}]}

                        """, MediaType.TEXT_EVENT_STREAM));
        AiClientService service = new AiClientService(builder.build(), "test-key", "test-model", new ObjectMapper());
        List<String> chunks = new ArrayList<>();

        service.streamChat("Say hello", "Member: Hi", chunks::add);

        assertEquals(List.of("Hello ", "from Gemini"), chunks);
        server.verify();
    }

    @Test
    void prioritizesGroqAndParsesChatCompletionsResponse() {
        RestClient.Builder groqBuilder = RestClient.builder().baseUrl("https://groq.test/openai/v1");
        MockRestServiceServer groqServer = MockRestServiceServer.bindTo(groqBuilder).build();
        groqServer.expect(requestTo("https://groq.test/openai/v1/chat/completions"))
                .andExpect(method(POST))
                .andRespond(withSuccess("""
                        {
                          "choices": [{
                            "message": {"content": "Hello from Groq"}
                          }],
                          "usage": {"total_tokens": 12}
                        }
                        """, MediaType.APPLICATION_JSON));

        AiClientService service = new AiClientService(
                RestClient.create(),
                groqBuilder.build(),
                "gemini-key",
                "gemini-3.5-flash-lite",
                "groq-key",
                "llama-3.3-70b-versatile",
                new ObjectMapper());

        var response = service.sendPrompt(new AiPromptRequest("Hello", null));

        assertEquals("OK", response.status());
        assertEquals("Hello from Groq", response.reply());
        assertEquals(12, response.tokensUsed());
        groqServer.verify();
    }

    @Test
    void streamsGroqTextChunksAndIgnoresDoneMarker() {
        RestClient.Builder groqBuilder = RestClient.builder().baseUrl("https://groq.test/openai/v1");
        MockRestServiceServer groqServer = MockRestServiceServer.bindTo(groqBuilder).build();
        groqServer.expect(requestTo("https://groq.test/openai/v1/chat/completions"))
                .andExpect(method(POST))
                .andRespond(withSuccess("""
                        data: {"choices":[{"delta":{"content":"Xin "}}]}

                        data: {"choices":[{"delta":{"content":"chào"}}]}

                        data: [DONE]

                        """, MediaType.TEXT_EVENT_STREAM));

        AiClientService service = new AiClientService(
                RestClient.create(),
                groqBuilder.build(),
                "",
                "gemini-3.5-flash-lite",
                "groq-key",
                "llama-3.3-70b-versatile",
                new ObjectMapper());
        List<String> chunks = new ArrayList<>();

        service.streamChat("Chào", null, chunks::add);

        assertEquals(List.of("Xin ", "chào"), chunks);
        groqServer.verify();
    }
}
