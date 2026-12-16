package com.team17.chatapp.calling.repository;

public interface CallStatsProjection {
    Long getTotalCalls();
    Long getCompletedCalls();
    Long getMissedCalls();
    Long getRejectedCalls();
    Long getGroupCalls();
    Long getTotalDurationSeconds();
}
