package com.team17.chatapp.friend;

import com.team17.chatapp.auth.entity.Role;
import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.dto.FriendRequestDto;
import com.team17.chatapp.friend.dto.RelationStatus;
import com.team17.chatapp.friend.dto.SendFriendRequestPayload;
import com.team17.chatapp.friend.dto.UserLookupDto;
import com.team17.chatapp.friend.entity.Friendship;
import com.team17.chatapp.friend.entity.FriendshipStatus;
import com.team17.chatapp.friend.repository.FriendshipRepository;
import com.team17.chatapp.friend.service.FriendshipServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceTest {

    @Mock
    private FriendshipRepository friendshipRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private FriendshipServiceImpl friendshipService;

    private User userA;
    private User userB;

    @BeforeEach
    void setUp() {
        userA = User.builder()
                .email("usera@promessages.vn")
                .displayName("User A")
                .inviteCode("PM-AAA111")
                .status(UserStatus.ONLINE)
                .role(Role.ROLE_USER)
                .build();
        userA.setId(UUID.randomUUID());

        userB = User.builder()
                .email("userb@promessages.vn")
                .displayName("User B")
                .inviteCode("PM-BBB222")
                .status(UserStatus.ONLINE)
                .role(Role.ROLE_USER)
                .build();
        userB.setId(UUID.randomUUID());
    }

    @Test
    @DisplayName("Chuẩn hóa mã giới thiệu từ mã ngắn và từ đường dẫn QR (?invite=...)")
    void extractCleanInviteCode_SupportsRawAndQrUrls() {
        assertEquals("PM-8K3N9X", FriendshipServiceImpl.extractCleanInviteCode("8k3n9x"));
        assertEquals("PM-8K3N9X", FriendshipServiceImpl.extractCleanInviteCode("pm-8k3n9x"));
        assertEquals(
                "PM-BBB222",
                FriendshipServiceImpl.extractCleanInviteCode("http://localhost:3000/chat?invite=PM-BBB222")
        );
    }

    @Test
    @DisplayName("Tra cứu người lạ bằng mã giới thiệu trả về RelationStatus.NONE")
    void lookupStrangerByInviteCode_ReturnsNoneRelation() {
        when(userRepository.findByInviteCodeIgnoreCase("PM-BBB222")).thenReturn(Optional.of(userB));
        when(friendshipRepository.findBetweenUsers(userA.getId(), userB.getId())).thenReturn(Optional.empty());

        UserLookupDto result = friendshipService.lookupUserByInviteInput(
                userA.getId(),
                "http://localhost:3000/chat?invite=PM-BBB222"
        );

        assertNotNull(result);
        assertEquals(userB.getId(), result.getUserId());
        assertEquals("User B", result.getDisplayName());
        assertEquals(RelationStatus.NONE, result.getRelationStatus());
        assertFalse(friendshipService.areFriends(userA.getId(), userB.getId()));
    }

    @Test
    @DisplayName("Gửi lời mời kết bạn bằng mã giới thiệu và chấp nhận trở thành bạn bè (ACCEPTED)")
    void sendAndAcceptFriendRequest_Success() {
        when(userRepository.findById(userA.getId())).thenReturn(Optional.of(userA));
        when(userRepository.findByInviteCodeIgnoreCase("PM-BBB222")).thenReturn(Optional.of(userB));
        when(friendshipRepository.findBetweenUsers(userA.getId(), userB.getId())).thenReturn(Optional.empty());

        UUID requestId = UUID.randomUUID();
        when(friendshipRepository.save(any(Friendship.class))).thenAnswer(inv -> {
            Friendship f = inv.getArgument(0);
            if (f.getId() == null) {
                f.setId(requestId);
            }
            return f;
        });

        FriendRequestDto sent = friendshipService.sendFriendRequest(
                userA.getId(),
                SendFriendRequestPayload.builder().inviteCode("PM-BBB222").note("Kết bạn nhé!").build()
        );

        assertEquals(FriendshipStatus.PENDING, sent.getStatus());

        Friendship savedPending = Friendship.builder()
                .requesterId(userA.getId())
                .addresseeId(userB.getId())
                .status(FriendshipStatus.PENDING)
                .note("Kết bạn nhé!")
                .build();
        savedPending.setId(requestId);

        when(friendshipRepository.findById(requestId)).thenReturn(Optional.of(savedPending));
        when(userRepository.findById(userB.getId())).thenReturn(Optional.of(userB));
        when(friendshipRepository.findBetweenUsers(userA.getId(), userB.getId()))
                .thenReturn(Optional.of(savedPending));

        FriendRequestDto accepted = friendshipService.acceptFriendRequest(userB.getId(), requestId);
        assertEquals(FriendshipStatus.ACCEPTED, accepted.getStatus());
        assertTrue(friendshipService.areFriends(userA.getId(), userB.getId()));
    }

    @Test
    @DisplayName("Chặn tự gửi lời mời kết bạn cho chính mình")
    void sendFriendRequestToSelf_ThrowsBadRequest() {
        when(userRepository.findById(userA.getId())).thenReturn(Optional.of(userA));
        when(userRepository.findByInviteCodeIgnoreCase("PM-AAA111")).thenReturn(Optional.of(userA));

        assertThrows(
                AppException.class,
                () -> friendshipService.sendFriendRequest(
                        userA.getId(),
                        SendFriendRequestPayload.builder().inviteCode("PM-AAA111").build()
                )
        );
    }
}
