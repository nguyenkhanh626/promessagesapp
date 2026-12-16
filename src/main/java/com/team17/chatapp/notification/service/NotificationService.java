package com.team17.chatapp.notification.service;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.entity.Friendship;
import com.team17.chatapp.friend.entity.FriendshipStatus;
import com.team17.chatapp.friend.repository.FriendshipRepository;
import com.team17.chatapp.notification.dto.NotificationDto;
import com.team17.chatapp.notification.dto.PagedNotificationsDto;
import com.team17.chatapp.notification.entity.Notification;
import com.team17.chatapp.notification.entity.NotificationType;
import com.team17.chatapp.notification.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private SimpMessagingTemplate messagingTemplate;

    @Autowired(required = false)
    private FriendshipRepository friendshipRepository;

    @Transactional
    public NotificationDto createAndPush(
            UUID recipientId,
            User actor,
            NotificationType type,
            String title,
            String content,
            UUID referenceId,
            UUID messageId
    ) {
        if (recipientId == null || (actor != null && recipientId.equals(actor.getId()))) {
            return null;
        }

        Notification notification = Notification.builder()
                .recipientId(recipientId)
                .actorId(actor != null ? actor.getId() : null)
                .actorName(actor != null ? actor.getDisplayName() : "Hệ thống")
                .actorAvatarUrl(actor != null ? actor.getAvatarUrl() : null)
                .type(type)
                .title(title)
                .content(content)
                .referenceId(referenceId)
                .messageId(messageId)
                .read(false)
                .build();

        Notification saved = notificationRepository.save(notification);
        NotificationDto dto = NotificationDto.from(saved);

        if (messagingTemplate != null) {
            userRepository.findById(recipientId).ifPresent(recipient -> {
                if (recipient.getEmail() != null && !recipient.getEmail().isBlank()) {
                    messagingTemplate.convertAndSendToUser(recipient.getEmail(), "/queue/notifications", dto);
                }
            });
        }
        return dto;
    }

    @Transactional(readOnly = true)
    public List<NotificationDto> getNotifications(UUID recipientId) {
        List<NotificationDto> dtos = notificationRepository.findTop50ByRecipientIdOrderByCreatedAtDesc(recipientId)
                .stream()
                .map(NotificationDto::from)
                .toList();

        return enrichNotifications(dtos);
    }

    @Transactional(readOnly = true)
    public PagedNotificationsDto getActivityPage(UUID recipientId, int page, int size, String filter) {
        int safeSize = Math.max(1, Math.min(size, 100));
        Pageable pageable = PageRequest.of(Math.max(0, page), safeSize,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        String normalizedFilter = filter == null ? "ALL" : filter.trim().toUpperCase();
        Page<Notification> notificationPage = switch (normalizedFilter) {
            case "UNREAD" -> notificationRepository.findByRecipientIdAndReadFalse(recipientId, pageable);
            case "FRIEND" -> notificationRepository.findByRecipientIdAndTypeIn(recipientId, List.of(
                    NotificationType.FRIEND_REQUEST,
                    NotificationType.FRIEND_ACCEPTED,
                    NotificationType.FRIEND_REMOVED
            ), pageable);
            case "MENTION" -> notificationRepository.findByRecipientIdAndTypeIn(recipientId,
                    List.of(NotificationType.MENTION), pageable);
            default -> notificationRepository.findByRecipientId(recipientId, pageable);
        };
        if (notificationPage.getTotalPages() == 0 && page > 0) {
            notificationPage = new PageImpl<>(List.of(), PageRequest.of(0, safeSize, pageable.getSort()), 0);
        } else if (notificationPage.getTotalPages() > 0 && notificationPage.getNumber() >= notificationPage.getTotalPages()) {
            pageable = PageRequest.of(notificationPage.getTotalPages() - 1, safeSize, pageable.getSort());
            notificationPage = switch (normalizedFilter) {
                case "UNREAD" -> notificationRepository.findByRecipientIdAndReadFalse(recipientId, pageable);
                case "FRIEND" -> notificationRepository.findByRecipientIdAndTypeIn(recipientId, List.of(
                        NotificationType.FRIEND_REQUEST,
                        NotificationType.FRIEND_ACCEPTED,
                        NotificationType.FRIEND_REMOVED
                ), pageable);
                case "MENTION" -> notificationRepository.findByRecipientIdAndTypeIn(recipientId,
                        List.of(NotificationType.MENTION), pageable);
                default -> notificationRepository.findByRecipientId(recipientId, pageable);
            };
        }
        List<NotificationDto> content = notificationPage.getContent().stream()
                .map(NotificationDto::from)
                .toList();

        return PagedNotificationsDto.builder()
                .content(enrichNotifications(content))
                .page(notificationPage.getNumber())
                .size(notificationPage.getSize())
                .totalElements(notificationPage.getTotalElements())
                .totalPages(notificationPage.getTotalPages())
                .build();
    }

    private List<NotificationDto> enrichNotifications(List<NotificationDto> dtos) {

        if (friendshipRepository != null) {
            Set<UUID> pendingRefIds = dtos.stream()
                    .filter(dto -> dto.getType() == NotificationType.FRIEND_REQUEST
                            && dto.getActionStatus() == null
                            && dto.getReferenceId() != null)
                    .map(NotificationDto::getReferenceId)
                    .collect(Collectors.toSet());

            if (!pendingRefIds.isEmpty()) {
                Map<UUID, Friendship> friendshipMap = friendshipRepository.findAllById(pendingRefIds)
                        .stream()
                        .collect(Collectors.toMap(Friendship::getId, Function.identity()));

                for (NotificationDto dto : dtos) {
                    if (dto.getType() == NotificationType.FRIEND_REQUEST
                            && dto.getActionStatus() == null
                            && dto.getReferenceId() != null) {
                        Friendship friendship = friendshipMap.get(dto.getReferenceId());
                        if (friendship == null) {
                            dto.setActionStatus("EXPIRED");
                        } else if (friendship.getStatus() == FriendshipStatus.ACCEPTED) {
                            dto.setActionStatus("ACCEPTED");
                        }
                    }
                }
            }
        }

        return dtos;
    }

    @Transactional
    public void markFriendRequestHandled(UUID friendshipId, String actionStatus) {
        if (friendshipId == null) {
            return;
        }
        List<Notification> items = notificationRepository.findByTypeAndReferenceId(
                NotificationType.FRIEND_REQUEST,
                friendshipId
        );
        if (items.isEmpty()) {
            return;
        }
        for (Notification item : items) {
            item.setActionStatus(actionStatus);
            item.setRead(true);
        }
        notificationRepository.saveAll(items);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(UUID recipientId) {
        return notificationRepository.countByRecipientIdAndReadFalse(recipientId);
    }

    @Transactional
    public NotificationDto markAsRead(UUID notificationId, UUID recipientId) {
        Notification notification = notificationRepository.findByIdAndRecipientId(notificationId, recipientId)
                .orElseThrow(() -> new AppException("Không tìm thấy thông báo", HttpStatus.NOT_FOUND));
        if (!notification.isRead()) {
            notification.setRead(true);
            notification = notificationRepository.save(notification);
        }
        return NotificationDto.from(notification);
    }

    @Transactional
    public void markAllAsRead(UUID recipientId) {
        notificationRepository.markAllAsReadByRecipientId(recipientId);
    }
}
