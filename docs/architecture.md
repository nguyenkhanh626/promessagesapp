# Sơ đồ tổng quát ProMessages

## 1. Ba module của dự án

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
        M3["MODULE 3 - TV3<br/>whiteboard, ai<br/>Bảng vẽ chung, AI Gemini"]
    end

    DB[(PostgreSQL)]
    Files[(Thư mục uploads)]
    Gemini[Google Gemini API]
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
    M3 --> Gemini
```

| Module | Người làm | Việc chính | Backend (thư mục) | Frontend |
|---|---|---|---|---|
| 1 | Thành viên 1 | Đăng ký/đăng nhập, chat 1-1 và nhóm, file, ghim, reaction, online/offline | `auth`, `chat`, `friend`, `security` | `ChatPage`, `LoginPage`, `RegisterPage`, `components/chat` |
| 2 | Thành viên 2 | Gọi thoại/video, nhóm, chia sẻ màn hình, STUN/TURN | `calling`, `websocket` | `CallsPage`, `components/calling` |
| 3 | Thành viên 3 | Bảng vẽ cùng lúc, AI chat, tóm tắt, gợi ý trả lời | `whiteboard`, `ai` | `WhiteboardPage`, `AiAssistantPage`, `components/whiteboard` |

Ba cách giao tiếp giữa trình duyệt và server:
- **REST (`/api`)**: yêu cầu thông thường như đăng nhập, lấy lịch sử tin nhắn, upload file.
- **WebSocket STOMP (`/ws`)**: dữ liệu realtime như tin nhắn, tín hiệu cuộc gọi, nét vẽ.
- **WebRTC**: hình và tiếng đi thẳng giữa các trình duyệt. Server chỉ giúp bắt tay.

## 2. Sơ đồ deploy trên Railway

```mermaid
flowchart LR
    U([Người dùng]) -- "HTTPS" --> FEs

    subgraph Railway
        FEs["Service FRONTEND<br/>frontend/Dockerfile<br/>Nginx + file React đã build"]
        BEs["Service BACKEND<br/>Dockerfile gốc<br/>Spring Boot :8080"]
        PG[(PostgreSQL của Railway)]
    end

    FEs -- "/ phục vụ web" --> U
    FEs -- "/api, /api/ai, /ws<br/>proxy tới BACKEND_ORIGIN" --> BEs
    BEs --> PG
    BEs -- "AI" --> G[Gemini API]
    U <-. "WebRTC" .-> U
```

Cách hiểu đơn giản:
1. Người dùng chỉ mở **một địa chỉ**, là domain của service frontend.
2. Nginx trong service frontend trả trang web (React). Mọi request `/api` và `/ws` được chuyển sang service backend. Biến `BACKEND_ORIGIN` quyết định địa chỉ backend.
3. Backend đọc và ghi dữ liệu vào PostgreSQL trên Railway.
4. Mỗi service có file `railway.json` riêng, và Railway build mỗi service bằng Dockerfile của nó.

Biến môi trường cần đặt trên Railway:

| Service | Biến | Ý nghĩa |
|---|---|---|
| Frontend | `BACKEND_ORIGIN` | Domain của service backend |
| Backend | thông tin kết nối PostgreSQL | Lấy từ plugin Postgres |
| Backend | `JWT_SECRET` | Khóa ký token đăng nhập |
| Backend | `GEMINI_API_KEY` | Tùy chọn, để dùng AI |
| Backend | `STUN_*` / `TURN_*` | Cho gọi video qua mạng khác. Railway không chạy được Coturn, nên cần TURN bên ngoài |

Tên chính xác của các biến backend nằm trong `src/main/resources/application.yml` và `.env.example`.

## 3. So sánh với chạy Docker Compose trên máy

```mermaid
flowchart LR
    B([Trình duyệt]) -- "https://localhost" --> N["Nginx (frontend)"]
    N -- "/api, /ws" --> API["Spring Boot"]
    API --> PG[(PostgreSQL)]
    API --> R[(Redis - chưa dùng)]
    B <-.-> C["Coturn STUN/TURN"]
```

Cách này chạy mọi thứ cùng lúc bằng `docker compose up -d --build`. Có thêm Coturn và Redis, còn Railway thì không có.
