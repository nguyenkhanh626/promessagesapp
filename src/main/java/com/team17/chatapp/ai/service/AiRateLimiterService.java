package com.team17.chatapp.ai.service;

import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

@Service
public class AiRateLimiterService {

    private static final int MAX_REQUESTS_PER_MINUTE = 15;
    private static final int MAX_REQUESTS_PER_DAY = 100;
    private static final long MINUTE_WINDOW_MILLIS = 60_000L;
    private static final long DAY_WINDOW_MILLIS = 86_400_000L;

    private final Map<UUID, UserRequests> requestsByUser = new HashMap<>();

    public synchronized long tryAcquire(UUID userId) {
        return tryAcquire(userId, System.currentTimeMillis());
    }

    synchronized long tryAcquire(UUID userId, long nowMillis) {
        pruneInactiveUsers(nowMillis);
        UserRequests requests = requestsByUser.computeIfAbsent(userId, ignored -> new UserRequests());
        requests.minuteRequests.removeIf(timestamp -> timestamp <= nowMillis - MINUTE_WINDOW_MILLIS);
        requests.dayRequests.removeIf(timestamp -> timestamp <= nowMillis - DAY_WINDOW_MILLIS);

        long retryAfterMillis = 0;
        if (requests.minuteRequests.size() >= MAX_REQUESTS_PER_MINUTE) {
            retryAfterMillis = Math.max(retryAfterMillis,
                    requests.minuteRequests.peekFirst() + MINUTE_WINDOW_MILLIS - nowMillis);
        }
        if (requests.dayRequests.size() >= MAX_REQUESTS_PER_DAY) {
            retryAfterMillis = Math.max(retryAfterMillis,
                    requests.dayRequests.peekFirst() + DAY_WINDOW_MILLIS - nowMillis);
        }
        if (retryAfterMillis > 0) {
            return Math.max(1, (retryAfterMillis + 999) / 1000);
        }

        requests.minuteRequests.addLast(nowMillis);
        requests.dayRequests.addLast(nowMillis);
        requests.lastRequestAt = nowMillis;
        return 0;
    }

    private void pruneInactiveUsers(long nowMillis) {
        Iterator<Map.Entry<UUID, UserRequests>> iterator = requestsByUser.entrySet().iterator();
        while (iterator.hasNext()) {
            UserRequests requests = iterator.next().getValue();
            if (requests.lastRequestAt < nowMillis - DAY_WINDOW_MILLIS) {
                iterator.remove();
            }
        }
    }

    private static final class UserRequests {
        private final Deque<Long> minuteRequests = new ArrayDeque<>();
        private final Deque<Long> dayRequests = new ArrayDeque<>();
        private long lastRequestAt;
    }
}
