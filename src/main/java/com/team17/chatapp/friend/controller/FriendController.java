package com.team17.chatapp.friend.controller;

import com.team17.chatapp.auth.entity.User;
import com.team17.chatapp.auth.entity.UserStatus;
import com.team17.chatapp.auth.repository.UserRepository;
import com.team17.chatapp.common.ApiResponse;
import com.team17.chatapp.exception.AppException;
import com.team17.chatapp.friend.dto.FriendRequestDto;
import com.team17.chatapp.friend.dto.PagedFriendsDto;
import com.team17.chatapp.friend.dto.SendFriendRequestPayload;
import com.team17.chatapp.friend.dto.UserLookupDto;
import com.team17.chatapp.friend.service.FriendshipService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/friends")
@RequiredArgsConstructor
@Tag(name = "Friends", description = "Kết bạn qua mã giới thiệu, mã QR và quản lý danh bạ bạn bè.")
@SecurityRequirement(name = "bearerAuth")
public class FriendController {

    private final FriendshipService friendshipService;
    private final UserRepository userRepository;

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new AppException("Chưa đăng nhập", HttpStatus.UNAUTHORIZED);
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new AppException("Người dùng không tồn tại", HttpStatus.NOT_FOUND));
        friendshipService.ensureUserHasInviteCode(user);
        return user;
    }

    @GetMapping
    @Operation(summary = "Lấy danh sách bạn bè đã kết nối")
    public ResponseEntity<ApiResponse<PagedFriendsDto>> getMyFriends(
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) UserStatus status,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        PagedFriendsDto friends = friendshipService.getFriends(
                currentUser.getId(), query, status, Math.max(0, page), Math.max(1, Math.min(size, 100))
        );
        return ResponseEntity.ok(ApiResponse.success(friends));
    }

    @GetMapping("/lookup")
    @Operation(summary = "Tra cứu người dùng bằng mã giới thiệu hoặc nội dung mã QR")
    public ResponseEntity<ApiResponse<UserLookupDto>> lookupByInviteCode(
            @RequestParam("code") String code,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        UserLookupDto result = friendshipService.lookupUserByInviteInput(currentUser.getId(), code);
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @GetMapping("/requests/incoming")
    @Operation(summary = "Danh sách lời mời kết bạn đang chờ mình xác nhận")
    public ResponseEntity<ApiResponse<List<FriendRequestDto>>> getIncomingRequests(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        return ResponseEntity.ok(ApiResponse.success(friendshipService.getIncomingRequests(currentUser.getId())));
    }

    @GetMapping("/requests/outgoing")
    @Operation(summary = "Danh sách lời mời kết bạn đã gửi đi")
    public ResponseEntity<ApiResponse<List<FriendRequestDto>>> getOutgoingRequests(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        return ResponseEntity.ok(ApiResponse.success(friendshipService.getOutgoingRequests(currentUser.getId())));
    }

    @PostMapping("/requests")
    @Operation(summary = "Gửi lời mời kết bạn bằng mã giới thiệu / mã QR")
    public ResponseEntity<ApiResponse<FriendRequestDto>> sendFriendRequest(
            @Valid @RequestBody SendFriendRequestPayload payload,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        FriendRequestDto dto = friendshipService.sendFriendRequest(currentUser.getId(), payload);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đã gửi lời mời kết bạn", dto));
    }

    @PostMapping("/requests/{id}/accept")
    @Operation(summary = "Chấp nhận lời mời kết bạn")
    public ResponseEntity<ApiResponse<FriendRequestDto>> acceptRequest(
            @PathVariable("id") UUID requestId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        FriendRequestDto dto = friendshipService.acceptFriendRequest(currentUser.getId(), requestId);
        return ResponseEntity.ok(ApiResponse.success("Đã trở thành bạn bè", dto));
    }

    @DeleteMapping("/requests/{id}")
    @Operation(summary = "Từ chối hoặc thu hồi lời mời kết bạn")
    public ResponseEntity<ApiResponse<Void>> declineOrCancelRequest(
            @PathVariable("id") UUID requestId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        friendshipService.declineOrCancelRequest(currentUser.getId(), requestId);
        return ResponseEntity.ok(ApiResponse.success("Đã hủy lời mời kết bạn", null));
    }

    @DeleteMapping("/{friendUserId}")
    @Operation(summary = "Hủy kết bạn")
    public ResponseEntity<ApiResponse<Void>> removeFriend(
            @PathVariable("friendUserId") UUID friendUserId,
            Authentication authentication
    ) {
        User currentUser = getAuthenticatedUser(authentication);
        friendshipService.removeFriend(currentUser.getId(), friendUserId);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa khỏi danh sách bạn bè", null));
    }

    @PostMapping("/invite-code/regenerate")
    @Operation(summary = "Làm mới mã giới thiệu cá nhân")
    public ResponseEntity<ApiResponse<Map<String, String>>> regenerateInviteCode(Authentication authentication) {
        User currentUser = getAuthenticatedUser(authentication);
        String newCode = friendshipService.regenerateInviteCode(currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success("Đã tạo mã giới thiệu mới", Map.of("inviteCode", newCode)));
    }
}
