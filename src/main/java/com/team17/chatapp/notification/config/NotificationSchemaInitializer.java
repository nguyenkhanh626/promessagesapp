package com.team17.chatapp.notification.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class NotificationSchemaInitializer {

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;

    /**
     * Hibernate ddl-auto=update does not drop or widen PostgreSQL enum CHECK constraints
     * when new NotificationType values (like FRIEND_REMOVED) are added.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void dropStaleNotificationTypeConstraint() {
        if (jdbcTemplate == null) {
            return;
        }
        try {
            jdbcTemplate.execute("ALTER TABLE IF EXISTS notifications DROP CONSTRAINT IF EXISTS notifications_type_check");
        } catch (Exception e) {
            log.debug("Skipped dropping notifications_type_check: {}", e.getMessage());
        }
    }
}
