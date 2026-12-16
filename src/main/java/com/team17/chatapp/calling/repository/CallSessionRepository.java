package com.team17.chatapp.calling.repository;

import com.team17.chatapp.calling.entity.CallSession;
import com.team17.chatapp.calling.entity.CallStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CallSessionRepository extends JpaRepository<CallSession, UUID> {

    Optional<CallSession> findByRoomId(String roomId);

    Optional<CallSession> findFirstByRoomIdAndStatusInOrderByCreatedAtDesc(String roomId, Collection<CallStatus> statuses);

    @Query("SELECT DISTINCT c FROM CallSession c WHERE c.initiatorId = :userId OR c.receiverId = :userId " +
           "OR EXISTS (SELECT 1 FROM CallParticipant cp WHERE cp.callSessionId = c.id AND cp.userId = :userId) " +
           "ORDER BY c.createdAt DESC")
    List<CallSession> findCallHistoryByUserId(@Param("userId") String userId);

    @Query(value = """
            SELECT c.*
            FROM call_sessions c
            LEFT JOIN users initiator_user ON CAST(initiator_user.id AS varchar) = c.initiator_id
            LEFT JOIN users receiver_user ON CAST(receiver_user.id AS varchar) = c.receiver_id
            WHERE (c.initiator_id = :userId OR c.receiver_id = :userId
                   OR EXISTS (SELECT 1 FROM call_participants cp
                              WHERE cp.call_session_id = c.id AND cp.user_id = :userId))
              AND (:typeFilter = 'ALL'
                   OR (:typeFilter = 'GROUP' AND c.is_group IS TRUE)
                   OR (:typeFilter = 'AUDIO' AND COALESCE(c.is_group, FALSE) = FALSE AND c.call_type = 'AUDIO')
                   OR (:typeFilter = 'VIDEO' AND COALESCE(c.is_group, FALSE) = FALSE AND c.call_type = 'VIDEO'))
              AND (:statusFilter = 'ALL'
                   OR (:statusFilter = 'COMPLETED' AND c.status IN ('ENDED', 'CONNECTED'))
                   OR (:statusFilter = 'MISSED' AND c.status = 'MISSED')
                   OR (:statusFilter = 'REJECTED' AND c.status IN ('REJECTED', 'CANCELLED', 'BUSY')))
              AND (:query = '' OR
                   LOWER(CASE
                       WHEN c.is_group IS TRUE THEN COALESCE(c.group_name, 'Cuộc họp nhóm')
                       WHEN c.initiator_id = :userId THEN COALESCE(receiver_user.display_name, c.receiver_id, '')
                       ELSE COALESCE(initiator_user.display_name, c.initiator_id, '')
                   END) LIKE CONCAT('%', LOWER(:query), '%')
                   OR LOWER(CASE
                       WHEN c.is_group IS TRUE THEN COALESCE(c.room_id, '')
                       WHEN c.initiator_id = :userId THEN COALESCE(c.receiver_id, '')
                       ELSE COALESCE(c.initiator_id, '')
                   END) LIKE CONCAT('%', LOWER(:query), '%'))
            ORDER BY c.created_at DESC, c.id DESC
            """,
            countQuery = """
            SELECT COUNT(*)
            FROM call_sessions c
            LEFT JOIN users initiator_user ON CAST(initiator_user.id AS varchar) = c.initiator_id
            LEFT JOIN users receiver_user ON CAST(receiver_user.id AS varchar) = c.receiver_id
            WHERE (c.initiator_id = :userId OR c.receiver_id = :userId
                   OR EXISTS (SELECT 1 FROM call_participants cp
                              WHERE cp.call_session_id = c.id AND cp.user_id = :userId))
              AND (:typeFilter = 'ALL'
                   OR (:typeFilter = 'GROUP' AND c.is_group IS TRUE)
                   OR (:typeFilter = 'AUDIO' AND COALESCE(c.is_group, FALSE) = FALSE AND c.call_type = 'AUDIO')
                   OR (:typeFilter = 'VIDEO' AND COALESCE(c.is_group, FALSE) = FALSE AND c.call_type = 'VIDEO'))
              AND (:statusFilter = 'ALL'
                   OR (:statusFilter = 'COMPLETED' AND c.status IN ('ENDED', 'CONNECTED'))
                   OR (:statusFilter = 'MISSED' AND c.status = 'MISSED')
                   OR (:statusFilter = 'REJECTED' AND c.status IN ('REJECTED', 'CANCELLED', 'BUSY')))
              AND (:query = '' OR
                   LOWER(CASE
                       WHEN c.is_group IS TRUE THEN COALESCE(c.group_name, 'Cuộc họp nhóm')
                       WHEN c.initiator_id = :userId THEN COALESCE(receiver_user.display_name, c.receiver_id, '')
                       ELSE COALESCE(initiator_user.display_name, c.initiator_id, '')
                   END) LIKE CONCAT('%', LOWER(:query), '%')
                   OR LOWER(CASE
                       WHEN c.is_group IS TRUE THEN COALESCE(c.room_id, '')
                       WHEN c.initiator_id = :userId THEN COALESCE(c.receiver_id, '')
                       ELSE COALESCE(c.initiator_id, '')
                   END) LIKE CONCAT('%', LOWER(:query), '%'))
            """,
            nativeQuery = true)
    Page<CallSession> findCallHistoryPageByUserId(
            @Param("userId") String userId,
            @Param("typeFilter") String typeFilter,
            @Param("statusFilter") String statusFilter,
            @Param("query") String query,
            Pageable pageable
    );

    @Query(value = """
            SELECT COUNT(*) AS "totalCalls",
                   COUNT(*) FILTER (WHERE c.status IN ('ENDED', 'CONNECTED')) AS "completedCalls",
                   COUNT(*) FILTER (WHERE c.status = 'MISSED') AS "missedCalls",
                   COUNT(*) FILTER (WHERE c.status IN ('REJECTED', 'CANCELLED', 'BUSY')) AS "rejectedCalls",
                   COUNT(*) FILTER (WHERE c.is_group IS TRUE) AS "groupCalls",
                   COALESCE(SUM(CASE WHEN c.duration_seconds > 0 THEN c.duration_seconds ELSE 0 END), 0)::bigint
                       AS "totalDurationSeconds"
            FROM call_sessions c
            WHERE c.initiator_id = :userId OR c.receiver_id = :userId
               OR EXISTS (SELECT 1 FROM call_participants cp
                          WHERE cp.call_session_id = c.id AND cp.user_id = :userId)
            """, nativeQuery = true)
    CallStatsProjection getCallStatsByUserId(@Param("userId") String userId);

    List<CallSession> findByStatus(CallStatus status);

    @Query("SELECT COUNT(c) > 0 FROM CallSession c WHERE (c.initiatorId = :userId OR c.receiverId = :userId) AND c.status IN :statuses")
    boolean existsByUserIdAndStatusIn(@Param("userId") String userId, @Param("statuses") Collection<CallStatus> statuses);

    @Query("SELECT c FROM CallSession c WHERE (c.initiatorId = :userId OR c.receiverId = :userId) AND c.status IN :statuses ORDER BY c.createdAt DESC")
    List<CallSession> findActiveSessionsByUserId(@Param("userId") String userId, @Param("statuses") Collection<CallStatus> statuses);
}
