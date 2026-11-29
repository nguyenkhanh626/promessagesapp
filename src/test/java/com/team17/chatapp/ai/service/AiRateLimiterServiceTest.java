package com.team17.chatapp.ai.service;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AiRateLimiterServiceTest {

    @Test
    void enforcesMinuteLimitPerUserAndAllowsRequestsAfterWindowExpires() {
        AiRateLimiterService limiter = new AiRateLimiterService();
        UUID userId = UUID.randomUUID();

        for (int request = 0; request < 15; request++) {
            assertEquals(0, limiter.tryAcquire(userId, 1_000L + request));
        }
        assertEquals(60, limiter.tryAcquire(userId, 1_015L));
        assertEquals(0, limiter.tryAcquire(UUID.randomUUID(), 1_015L));
        assertEquals(0, limiter.tryAcquire(userId, 61_001L));
    }

    @Test
    void enforcesDailyLimitAfterTheShortWindowHasPassed() {
        AiRateLimiterService limiter = new AiRateLimiterService();
        UUID userId = UUID.randomUUID();

        for (int request = 0; request < 100; request++) {
            assertEquals(0, limiter.tryAcquire(userId, 1_000L + request * 61_000L));
        }
        assertEquals(80_361, limiter.tryAcquire(userId, 6_040_000L));
    }
}
