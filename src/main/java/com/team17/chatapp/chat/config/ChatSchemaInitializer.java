package com.team17.chatapp.chat.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class ChatSchemaInitializer {

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;

    /**
     * Hibernate ddl-auto=update does not drop or widen PostgreSQL enum CHECK constraints
     * when new MessageType values (like VOICE) are added to the enum.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void dropStaleMessageTypeConstraint() {
        if (jdbcTemplate == null) {
            return;
        }
        try {
            jdbcTemplate.execute("ALTER TABLE IF EXISTS messages DROP CONSTRAINT IF EXISTS messages_message_type_check");
        } catch (Exception e) {
            log.debug("Skipped dropping messages_message_type_check: {}", e.getMessage());
        }
    }
}
