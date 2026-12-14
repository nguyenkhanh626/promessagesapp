package com.team17.chatapp.chat.repository;

import com.team17.chatapp.chat.entity.Message;
import com.team17.chatapp.chat.entity.MessageType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface MessageRepository extends JpaRepository<Message, UUID> {

    @Query("SELECT m FROM Message m WHERE m.conversationId = :conversationId " +
           "ORDER BY COALESCE(m.bumpedAt, m.createdAt) DESC")
    Page<Message> findByConversationIdOrderByCreatedAtDesc(
            @Param("conversationId") UUID conversationId,
            Pageable pageable
    );

    @Query("SELECT m FROM Message m WHERE m.conversationId = :conversationId " +
           "ORDER BY COALESCE(m.bumpedAt, m.createdAt) ASC")
    List<Message> findByConversationIdOrderByCreatedAtAsc(@Param("conversationId") UUID conversationId);

    Optional<Message> findTopByConversationIdOrderByCreatedAtDesc(UUID conversationId);

    List<Message> findByConversationIdAndPinnedTrueOrderByPinnedAtDesc(UUID conversationId);

    List<Message> findByConversationIdAndMessageTypeInAndFileUrlIsNotNullOrderByCreatedAtDesc(
            UUID conversationId,
            List<MessageType> messageTypes
    );

    @Query("SELECT m FROM Message m WHERE m.conversationId = :conversationId " +
           "AND m.messageType <> com.team17.chatapp.chat.entity.MessageType.SYSTEM " +
           "AND (m.recalled IS NULL OR m.recalled = false) " +
           "AND LOWER(m.content) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
           "ORDER BY m.createdAt DESC")
    List<Message> searchMessagesInConversation(
            @Param("conversationId") UUID conversationId,
            @Param("keyword") String keyword
    );

    @Query("SELECT m FROM Message m WHERE m.conversationId IN (" +
           "SELECT cm.conversationId FROM ConversationMember cm WHERE cm.userId = :userId" +
           ") AND m.messageType <> com.team17.chatapp.chat.entity.MessageType.SYSTEM " +
           "AND (m.recalled IS NULL OR m.recalled = false) " +
           "AND LOWER(m.content) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
           "ORDER BY m.createdAt DESC")
    List<Message> searchMessagesForUser(
            @Param("userId") UUID userId,
            @Param("keyword") String keyword
    );

    @Query("SELECT COUNT(m) FROM Message m WHERE m.conversationId = :conversationId " +
           "AND m.senderId <> :userId " +
           "AND m.messageType <> com.team17.chatapp.chat.entity.MessageType.SYSTEM " +
           "AND (m.recalled IS NULL OR m.recalled = false) " +
           "AND m.createdAt > :lastReadAt")
    long countUnreadMessagesAfter(
            @Param("conversationId") UUID conversationId,
            @Param("userId") UUID userId,
            @Param("lastReadAt") LocalDateTime lastReadAt
    );
}
