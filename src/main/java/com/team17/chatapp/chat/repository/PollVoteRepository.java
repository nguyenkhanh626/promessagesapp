package com.team17.chatapp.chat.repository;

import com.team17.chatapp.chat.entity.PollVote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PollVoteRepository extends JpaRepository<PollVote, UUID> {

    List<PollVote> findByMessageIdIn(Collection<UUID> messageIds);

    Optional<PollVote> findByMessageIdAndUserId(UUID messageId, UUID userId);

    void deleteByMessageIdAndUserId(UUID messageId, UUID userId);
}
