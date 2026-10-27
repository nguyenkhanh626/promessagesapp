package com.team17.chatapp.notification;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.notification.dto.NotificationDto;
import com.team17.chatapp.notification.entity.Notification;
import com.team17.chatapp.notification.entity.NotificationType;
import com.team17.chatapp.notification.repository.NotificationRepository;
import com.team17.chatapp.notification.service.NotificationService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private NotificationService notificationService;

    @Test
    void skipsSelfNotification() {
        UUID userId = UUID.randomUUID();
        User actor = new User();
        actor.setId(userId);
        actor.setDisplayName("Tester");

        NotificationDto result = notificationService.createAndPush(
                userId, actor, NotificationType.MENTION, "Title", "Body", UUID.randomUUID(), null);

        assertNull(result);
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void savesNotificationAndMarksAsRead() {
        UUID recipientId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();

        User actor = new User();
        actor.setId(actorId);
        actor.setDisplayName("Minh");

        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(notifId);
            return n;
        });

        NotificationDto created = notificationService.createAndPush(
                recipientId,
                actor,
                NotificationType.FRIEND_REQUEST,
                "Minh đã gửi lời mời kết bạn",
                "Kết bạn nhé",
                UUID.randomUUID(),
                null);

        assertNotNull(created);
        assertEquals(notifId, created.getId());
        assertEquals(NotificationType.FRIEND_REQUEST, created.getType());

        Notification stored = Notification.builder()
                .recipientId(recipientId)
                .type(NotificationType.FRIEND_REQUEST)
                .title("Minh đã gửi lời mời kết bạn")
                .read(false)
                .build();
        stored.setId(notifId);

        when(notificationRepository.findByIdAndRecipientId(notifId, recipientId)).thenReturn(Optional.of(stored));
        when(notificationRepository.save(stored)).thenReturn(stored);

        NotificationDto updated = notificationService.markAsRead(notifId, recipientId);
        assertTrue(updated.isRead());
    }

    @Test
    void marksFriendRequestNotificationAsHandledAndRead() {
        UUID friendshipId = UUID.randomUUID();
        Notification notif = Notification.builder()
                .recipientId(UUID.randomUUID())
                .type(NotificationType.FRIEND_REQUEST)
                .title("Lời mời kết bạn")
                .referenceId(friendshipId)
                .read(false)
                .build();

        when(notificationRepository.findByTypeAndReferenceId(NotificationType.FRIEND_REQUEST, friendshipId))
                .thenReturn(List.of(notif));

        notificationService.markFriendRequestHandled(friendshipId, "ACCEPTED");

        assertEquals("ACCEPTED", notif.getActionStatus());
        assertTrue(notif.isRead());
        verify(notificationRepository).saveAll(List.of(notif));
    }
}
