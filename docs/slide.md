---
marp: true
paginate: true
---

# ProMessages – Slide (10 phút) + Demo (5 phút cuối)

> Tổng 15 phút: **10 phút slide (18 slide)** rồi **5 phút demo trực tiếp**. Mỗi slide ≤ 4 ý; mỗi module 3 slide (~35 giây/slide). Phần **Nói** là lời thoại gợi ý.

---

## Slide 1 – Mở đầu (0:00–0:25)

# ProMessages
**Chat + Gọi video + Bảng vẽ chung + AI trong một ứng dụng**

- Nhóm 17 – IT4409
- TV1 (Auth & Chat), TV2 (Calling), TV3 (Whiteboard & AI)

**Nói:** Em chào thầy/cô, nhóm em làm ProMessages – ứng dụng cộng tác kiểu Microsoft Teams.

---

## Slide 2 – Vấn đề & mục tiêu (0:25–0:55)

- Làm việc nhóm phải nhảy giữa nhiều app: chat, họp, vẽ, hỏi AI
- Mục tiêu: một giao diện web, mọi thứ realtime
- 3 trụ cột: **Chat · Call · Whiteboard** (+ AI hỗ trợ)

---

## Slide 3 – Kiến trúc tổng quan (0:55–1:35)

*(sơ đồ lấy từ `plan.md` mục 1.2)*

```
[ Frontend: React / Vite + TypeScript + Tailwind CSS ]
       │                      │                      │
       │ HTTP REST API        │ WebSocket STOMP      │ WebRTC P2P / Mesh
       ▼                      ▼                      ▼
┌─────────────────────────────────────────────────────────────┐
│              BACKEND: Spring Boot (promessagesapp)          │
│  ├── Module 1: Auth & User & Realtime Chat Service          │
│  ├── Module 2: WebRTC Signaling & Call Management Service   │
│  └── Module 3: Whiteboard Synchronization & AI Service      │
└─────────────────────────────────────────────────────────────┘
       │                      │                      │
       ▼                      ▼                      ▼
[ PostgreSQL ]            [ Redis Presence ]    [ AI API / Coturn ]
```

- Frontend: React 19, TypeScript, Tailwind
- Backend: Spring Boot, JWT, REST + WebSocket (STOMP)
- Gọi video: WebRTC, server chỉ làm **signaling**

**Nói:** REST cho thao tác thường, STOMP cho realtime. Video đi thẳng giữa hai trình duyệt; TURN chỉ trung chuyển khi mạng chặn.

---

## Slide 3b – Frontend, 3 module và dữ liệu (1:35–2:15)

*(sơ đồ lấy từ `docs/architecture.md`; AI hiện mặc định Groq, fallback Gemini)*

```mermaid
flowchart TB
    User([Người dùng - trình duyệt])

    subgraph FE["FRONTEND - React + Vite + TypeScript + Tailwind"]
        P1["pages/ChatPage, LoginPage, RegisterPage<br/>components/chat"]
        P2["pages/CallsPage<br/>components/calling"]
        P3["pages/WhiteboardPage, AiAssistantPage<br/>components/whiteboard"]
    end

    subgraph BE["BACKEND - Spring Boot (com.team17.chatapp)"]
        M1["MODULE 1 - TV1<br/>auth, chat, friend, security<br/>Đăng nhập JWT, nhắn tin, file, presence"]
        M2["MODULE 2 - TV2<br/>calling, websocket<br/>Signaling WebRTC, lịch sử cuộc gọi"]
        M3["MODULE 3 - TV3<br/>whiteboard, ai<br/>Bảng vẽ chung, AI"]
    end

    DB[(PostgreSQL)]
    Files[(Thư mục uploads)]
    AI[Groq / Gemini API]
    TURN[STUN / TURN server]

    User --> FE
    P1 -- "REST /api + STOMP /ws" --> M1
    P2 -- "STOMP /ws (tín hiệu)" --> M2
    P3 -- "STOMP /ws + REST + SSE" --> M3
    P2 <-. "WebRTC audio/video P2P" .-> P2
    P2 -. "vượt NAT" .-> TURN
    M1 --> DB
    M1 --> Files
    M2 --> DB
    M3 --> DB
    M3 --> AI
```

**Nói:** Mỗi module có một cụm trang ở frontend, một cụm package ở backend, cùng dùng chung PostgreSQL. Chỉ module 3 gọi AI bên ngoài.

---

## Slide 3c – Cơ sở dữ liệu cốt lõi (2:15–2:55)

*(sơ đồ ER lấy từ `plan.md` mục 5; thực tế code đã có thêm bảng bạn bè, thông báo, v.v.)*

```mermaid
erDiagram
    USERS ||--o{ CONVERSATION_MEMBERS : joins
    USERS ||--o{ MESSAGES : sends
    USERS ||--o{ MESSAGE_REACTIONS : reacts
    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : has
    CONVERSATIONS ||--o{ MESSAGES : contains
    CONVERSATIONS ||--o{ WHITEBOARDS : owns
    CONVERSATIONS ||--o{ CALL_SESSIONS : hosts
    CALL_SESSIONS ||--o{ CALL_PARTICIPANTS : includes
    MESSAGES ||--o{ MESSAGE_REACTIONS : has

    USERS {
        uuid id PK
        string email UK
        string display_name
        string status "ONLINE | OFFLINE | BUSY | AWAY"
    }
    CONVERSATIONS {
        uuid id PK
        string name
        string type "DIRECT | GROUP"
    }
    CONVERSATION_MEMBERS {
        uuid conversation_id FK
        uuid user_id FK
        string role "ADMIN | MEMBER"
    }
    MESSAGES {
        uuid id PK
        uuid conversation_id FK
        uuid sender_id FK
        uuid reply_to_id FK
        string message_type "TEXT | IMAGE | FILE | SYSTEM | AI"
        boolean is_pinned
    }
    MESSAGE_REACTIONS {
        uuid message_id FK
        uuid user_id FK
        string emoji
    }
    CALL_SESSIONS {
        uuid id PK
        uuid conversation_id FK
        string call_type "AUDIO | VIDEO"
        string status "ACTIVE | ENDED"
    }
    CALL_PARTICIPANTS {
        uuid call_session_id FK
        uuid user_id FK
    }
    WHITEBOARDS {
        uuid id PK
        uuid conversation_id FK
        jsonb canvas_data
    }
```

**Nói:** Mọi thứ xoay quanh `CONVERSATIONS`: tin nhắn, cuộc gọi và bảng vẽ đều gắn vào một hội thoại. (Rút gọn cột so với `plan.md` cho vừa slide.)

---

## Slide 4 – Phân công & quy trình (2:55–3:20)

| Module | Nội dung |
|---|---|
| TV1 | JWT, chat 1-1/nhóm, bạn bè, file, thông báo |
| TV2 | Gọi video/âm thanh, chia sẻ màn hình, lịch sử cuộc gọi |
| TV3 | Bảng vẽ đồng bộ, trợ lý AI |

- Làm theo tuần (week1 → week7), commit đều trên GitHub
- Deploy: Railway (backend + DB), Docker Compose khi chạy local

---

## Slide 5a – Module 1 (1/3): Xác thực & Trạng thái hoạt động (3:20–3:55)

- Đăng ký / đăng nhập bằng **JWT** (Spring Security), bảo vệ cả REST `/api` và WebSocket `/ws`
- Xác thực **OTP qua email** (Brevo), hỗ trợ quên/đổi mật khẩu, cập nhật hồ sơ & avatar
- Quản lý trạng thái **`ONLINE / OFFLINE / BUSY / AWAY`** đồng bộ realtime
- Danh bạ người dùng & tự động cập nhật khi kết nối/ngắt WebSocket

**Nói:** Phần nền tảng bảo mật và trạng thái online của TV1, đảm bảo mọi kênh REST và STOMP đều kiểm tra token.

---

## Slide 5b – Module 1 (2/3): Nhắn tin Realtime & Tương tác (3:55–4:30)

- Chat **1-1 và nhóm** qua STOMP `/ws`, hiển thị đang nhập (typing) và trạng thái **Đã xem**
- Tương tác: **reply/quote**, **reaction emoji**, **ghim tin nhắn**, đánh dấu quan trọng, sửa/thu hồi
- Gửi **ảnh & file** lên thư mục uploads, xem trước trực tiếp (ảnh/PDF), thư viện media chung
- Tìm kiếm tin nhắn & phân trang lịch sử hội thoại

**Nói:** Toàn bộ thao tác nhắn tin và tương tác cập nhật tức thì giữa các trình duyệt không cần tải lại trang.

---

## Slide 5c – Module 1 (3/3): Bạn bè, Mã QR & Thông báo (4:30–5:05)

- Kết bạn qua **mã giới thiệu (`PM-XXXXXX`)**, quét **ảnh QR** hoặc **camera** (`jsQR`), kèm lời chào
- Hủy kết bạn có hộp thoại xác nhận; đồng bộ lại danh sách bạn bè & cuộc trò chuyện
- Tab **Hoạt động**: thông báo lời mời kết bạn, chấp nhận/từ chối trực tiếp, nhắc tên `@`, hủy kết bạn
- Tự gỡ ràng buộc `CHECK constraint` cũ của PostgreSQL khi thêm loại thông báo mới

**Nói:** Người dùng có thể kết bạn bằng mã hoặc QR và xử lý lời mời ngay trong tab Hoạt động.

---

## Slide 6a – Module 2 (1/3): Signaling & Cuộc gọi 1-1 / Nhóm (5:05–5:40)

- **Signaling Server** qua STOMP (`/app/call/**`): trao đổi `offer`, `answer`, `ICE candidate`
- Hỗ trợ gọi thoại/video **1-1** và gọi **nhóm (Mesh WebRTC)**
- Phát hiện tiếng nói (**VAD** – Voice Activity Detection) làm nổi bật người đang nói
- Lưu `CallSession` / `CallParticipant` và tự động gửi **thẻ log cuộc gọi** vào khung chat

**Nói:** Server chỉ làm trung gian bắt tay tín hiệu; luồng audio/video đi trực tiếp P2P giữa các trình duyệt.

---

## Slide 6b – Module 2 (2/3): Trải nghiệm gọi & Chia sẻ màn hình (5:40–6:15)

- Điều khiển trong cuộc gọi: bật/tắt mic, camera, chọn thiết bị đầu vào/ra
- Đồng bộ trạng thái cuộc gọi khi người dùng mở **nhiều tab** trình duyệt
- **Chia sẻ màn hình** (`getDisplayMedia`) với bố cục **Presentation Layout** cho gọi 1-1 và nhóm
- Xem lại **lịch sử cuộc gọi** & tự điều chỉnh bitrate video (**Adaptive Video Bitrate**)

**Nói:** Giao diện gọi hỗ trợ chia sẻ màn hình và tự co giãn bố cục trình chiếu khi có người share screen.

---

## Slide 6c – Module 2 (3/3): Vượt NAT (STUN/TURN) & Độ ổn định (6:15–6:50)

- **STUN** xác định IP công khai để nối P2P; **TURN (Coturn / Metered)** chuyển tiếp khi mạng/firewall chặn
- Hàng đợi **early ICE candidate** & xử lý race-condition khi tín hiệu đến trước kết nối peer
- Tự động phục hồi kết nối khi rớt mạng (**ICE Restart**)
- Tự động dọn dẹp các phiên gọi bị treo

**Nói:** Đây là phần xử lý các lỗi mạng thực tế để cuộc gọi hoạt động ổn định cả trên mạng LAN lẫn internet.

---

## Slide 7a – Module 3 (1/3): Bảng vẽ tương tác thời gian thực (6:50–7:25)

- Mỗi hội thoại có bảng vẽ chung (`WHITEBOARDS`), nhiều người cùng vẽ đồng thời qua STOMP
- Công cụ: bút vẽ, hình chữ nhật, hình tròn, đường thẳng, mũi tên, chữ, tẩy, hoàn tác/làm lại
- Hiển thị **con trỏ chuột** của các thành viên theo thời gian thực, hỗ trợ zoom/pan
- Xuất bảng vẽ ra **PNG / PDF / SVG** và lưu snapshot vào PostgreSQL (`jsonb`)

**Nói:** Nhóm có thể vừa họp vừa phác thảo ý tưởng trực tiếp trên bảng vẽ chung và xuất file lưu lại.

---

## Slide 7b – Module 3 (2/3): Tối ưu hiệu năng Bảng vẽ (7:25–8:00)

- Tách kênh **`/preview` realtime (không ghi DB)** khỏi kênh lưu chính thức → kéo nét mượt, hết giật
- Backend cache danh sách thành viên trong RAM (30s) để không truy vấn DB ở mỗi nét vẽ
- Frontend cache các nét đã xong trên **offscreen canvas** và gộp khung bằng `requestAnimationFrame`
- Bỏ qua các điểm di chuột quá gần (`< 2px`) và chặn echo ngược nét của chính mình

**Nói:** Nhờ tách kênh preview và cache canvas phụ, bảng vẽ không bị nghẽn DB hay vẽ lại toàn bộ khung hình mỗi pixel.

---

## Slide 7c – Module 3 (3/3): Trợ lý AI trong hội thoại (8:00–8:35)

- Trang **`AiAssistantPage`** riêng và gọi nhanh **`@AI`** ngay trong khung chat (streaming SSE)
- Tính năng: hỏi đáp theo ngữ cảnh hội thoại, **3 gợi ý trả lời nhanh (Smart Replies)**
- Tự động **tóm tắt hội thoại / biên bản cuộc họp** và trích xuất việc cần làm
- Mặc định dùng **Groq API**, tự động **fallback sang Gemini** khi thiếu hoặc lỗi key

**Nói:** Trợ lý AI giúp tóm tắt nhanh nội dung thảo luận dài và gợi ý câu trả lời ngay trong lúc chat.

---

## Slide 8 – Chất lượng, giao diện & triển khai (8:35–9:05)

- **UI/UX:** hỗ trợ **Light / Dark theme**, rà soát độ tương phản toàn app, responsive trên mobile
- **Kiểm thử:** unit test, controller integration test, WebSocket load test & checklist UAT
- **Triển khai:** **Docker Compose** một lệnh (kèm Nginx HTTPS/WSS & Coturn) và deploy **Railway**
- Có **Swagger UI** để kiểm tra & tài liệu hóa API

---

## Slide 8b – An ninh, Bảo mật & Tính tin cậy (9:05–9:35)

- **Xác thực & Mật khẩu:** băm mật khẩu **`BCrypt`**, **Stateless JWT** (`JwtAuthenticationFilter`), xác thực **OTP email** khi đăng ký/quên mật khẩu
- **Bảo vệ WebSocket STOMP:** kiểm tra JWT khi `CONNECT` (`AuthChannelInterceptor`) & kiểm tra quyền thành viên phòng khi `SUBSCRIBE` (chống nghe lén)
- **Truyền tải & Chống lạm dụng:** **HTTPS/WSS**, CORS whitelist, `X-Frame-Options: SAMEORIGIN`, tách secret ra `.env`, giới hạn AI (**15 req/phút, 100 req/ngày**)
- **Tính tin cậy & Tự phục hồi:** WebRTC **STUN/TURN + ICE Restart** vượt NAT/rớt mạng; AI tự động **fallback Groq ↔ Gemini**

**Nói:** Hệ thống bảo vệ theo 4 lớp: xác thực BCrypt + JWT + OTP, phân quyền chặt từng kênh WebSocket phòng chat/gọi, rate limit AI + tách bí mật ra `.env`, và cơ chế tự phục hồi ICE Restart / AI fallback.

---

## Slide 9 – Kết luận & chuyển sang demo (9:35–10:00)

- Đã hoàn thiện 3 trụ cột: **Chat & Bạn bè · Gọi Video · Bảng vẽ & AI**
- Hướng phát triển: thông báo đẩy (push notification), mở rộng mô hình gọi nhóm lớn, thêm model AI
- **"Giờ em xin phép chuyển sang phần demo trực tiếp (5 phút)."**

---

# DEMO (5 phút, sau slide)

| Phút | Người | Việc làm |
|---|---|---|
| 0:00–1:30 | TV1 | Đăng nhập a và b (2 trình duyệt) → kết bạn bằng mã → nhắn tin, reaction → b thấy "Đã xem" → tab Hoạt động có thông báo |
| 1:30–3:00 | TV2 | a gọi video cho b → chia sẻ màn hình → tắt máy → thẻ log cuộc gọi hiện trong chat |
| 3:00–4:20 | TV3 | Mở bảng vẽ, hai người cùng vẽ, xuất PNG → mở trang AI hỏi một câu |
| 4:20–5:00 | Cả nhóm | Nhắc lại 3 trụ cột, chốt **Các đóng góp nổi bật**, nhận câu hỏi |

---

## Slide cuối (sau Demo / Video) – Các đóng góp nổi bật

1. **Tối ưu Bảng vẽ thời gian thực (Thách thức & Hiệu năng):** Tách kênh `/preview` không ghi DB + cache thành viên 30s ở backend + offscreen canvas & `requestAnimationFrame` ở frontend → nhiều người cùng vẽ mượt, không nghẽn DB.
2. **Gọi Video WebRTC ổn định qua NAT/Firewall (Công nghệ & Thách thức):** Mesh WebRTC + chia sẻ màn hình, STUN/TURN (Coturn/Metered), hàng đợi *early ICE candidate* & *ICE Restart* → vượt tường lửa và tự phục hồi khi rớt mạng.
3. **Trợ lý AI & Trải nghiệm cộng tác liền mạch (Chức năng điểm cộng):** Tích hợp `@AI` streaming SSE, Smart Replies, tóm tắt hội thoại (Groq mặc định + fallback Gemini) cùng kết bạn QR/mã giới thiệu, tab Hoạt động và log cuộc gọi trong chat.

**Nói:** Trước khi kết thúc, nhóm em xin tóm tắt 3 đóng góp kỹ thuật và chức năng nổi bật nhất mà nhóm đã giải quyết hoàn chỉnh trong đồ án này.

## Chuẩn bị trước demo

1. Mở sẵn 2 trình duyệt (hoặc 1 thường + 1 ẩn danh) đã đăng nhập a, b; chạy bản deploy hoặc local (`.\run-backend.ps1` + `npm run dev`).
2. Kiểm tra camera/mic, quyền chia sẻ màn hình; cần HTTPS hoặc `localhost`.
3. Quay trước video dự phòng 3–5 phút (theo `docs/demo-script.md`) phòng mạng yếu.
4. Có sẵn key Groq trong `.env` nhưng **không mở `.env` trên màn hình**.
5. Nếu AI lỗi: nói rõ lý do, bỏ qua, không dàn dựng.

## Mẹo

- Tập đúng giờ 2 lần: slide 10 phút, demo 5 phút (đặt đồng hồ).
- Câu hỏi hay gặp: *WebRTC khác WebSocket? TURN để làm gì? Vì sao không lưu mỗi nét vẽ vào DB ngay?* (xem slide 3 và 7).
- Xuất file: `npx @marp-team/marp-cli docs/slide.md --pptx` (bỏ các phần Demo/Mẹo nếu không muốn đưa vào slide), hoặc copy vào `docs/hust_powerpoint_template_part02.pptx`.

