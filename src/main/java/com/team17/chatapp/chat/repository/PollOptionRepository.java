package com.team17.chatapp.chat.repository;

import com.team17.chatapp.chat.entity.PollOption;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface PollOptionRepository extends JpaRepository<PollOption, UUID> {

    List<PollOption> findByMessageIdOrderByPositionAsc(UUID messageId);

    List<PollOption> findByMessageIdInOrderByPositionAsc(Collection<UUID> messageIds);

    boolean existsByMessageIdAndTextIgnoreCase(UUID messageId, String text);

    long countByMessageId(UUID messageId);
}
