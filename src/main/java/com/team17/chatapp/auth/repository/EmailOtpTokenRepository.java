package com.team17.chatapp.auth.repository;

import com.team17.chatapp.auth.entity.EmailOtpToken;
import com.team17.chatapp.auth.entity.OtpPurpose;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EmailOtpTokenRepository extends JpaRepository<EmailOtpToken, UUID> {

    Optional<EmailOtpToken> findTopByEmailAndPurposeAndConsumedFalseOrderByCreatedAtDesc(
            String email,
            OtpPurpose purpose
    );

    List<EmailOtpToken> findByEmailAndPurposeAndConsumedFalse(String email, OtpPurpose purpose);

    void deleteByExpiresAtBefore(LocalDateTime cutoff);
}
