# ProMessages

ProMessages is a real-time collaboration app combining chat, group video calls, a shared whiteboard, and an AI assistant. The React interface is built with a Teams-inspired layout; the backend is Spring Boot with REST and STOMP/WebSocket endpoints.

## Features

- JWT registration and login, user directory, and online/away/busy presence.
- Direct and group conversations with realtime messages, replies, reactions, important and pinned messages, search, and file previews.
- WebRTC audio/video calls, group rooms, screen sharing, STUN/TURN configuration, and call history.
- Shared whiteboard sessions with realtime collaboration and PNG/PDF export.
- AI chat, smart replies, and conversation summaries/meeting minutes (requires a Gemini API key).
- Dark/light theme, responsive layout, and Docker deployment with an Nginx HTTPS/WSS entry point.

## Architecture

```mermaid
flowchart LR
    Browser[React browser app]
    Nginx[Nginx frontend and TLS reverse proxy]
    API[Spring Boot API and STOMP broker]
    DB[(PostgreSQL)]
    Files[(Upload volume)]
    Gemini[Google Gemini API]
    Peers[WebRTC peers]
    Coturn[Coturn STUN/TURN]

    Browser -->|HTTPS / REST /api| Nginx
    Browser -->|WSS /ws| Nginx
    Nginx -->|REST and WebSocket proxy| API
    API --> DB
    API --> Files
    API -->|AI features| Gemini
    Browser <-->|WebRTC media| Peers
    Browser <-->|ICE relay| Coturn
```

In the Docker Compose setup, Redis is provisioned as an infrastructure service but is not currently used by the application code.

## Requirements

- Docker Engine/Desktop with the Docker Compose plugin.
- For local development: JDK 25, Node.js 22.12+ and npm.
- Optional: a Gemini API key to use AI features.

## Run the full stack with Docker

1. Copy the sample environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. For LAN access, set `LAN_IP` in `.env` to the host's LAN IPv4 address. Set `STUN_LOCAL_URL` and `TURN_URL` to use that address as well. Add `GEMINI_API_KEY` only if you want to enable AI features. Change the sample passwords and JWT secret before exposing the service beyond a trusted development network.

3. Generate a local TLS certificate:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\generate-ssl.ps1
   ```

   On Linux/macOS:

   ```bash
   chmod +x scripts/generate-ssl.sh
   ./scripts/generate-ssl.sh
   ```

4. Build and start the services:

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

5. Open `https://localhost` on the host. For LAN testing, open `https://<LAN-IP>` from a device on the same network and trust the local certificate on that device. The browser requires a secure context for camera and microphone access.

The Compose stack contains PostgreSQL, Redis, Coturn, the Spring Boot backend, and the Nginx frontend. Uploaded files are stored in a named volume. PgAdmin is optional:

```bash
docker compose --profile tools up -d
```

The generated development certificate is self-signed; do not use it as a public production certificate. Configure a trusted certificate and production-grade secrets for a public deployment. Ensure the host firewall allows the HTTPS/HTTP ports and the Coturn ports documented in `docker-compose.yml`.

## Run services locally

Start the backend dependencies:

```bash
docker compose up -d postgres redis coturn
```

Run the backend from the repository root:

```powershell
.\mvnw.cmd spring-boot:run
```

Set `GEMINI_API_KEY` in the same shell before starting the backend if AI features are needed. The backend defaults to `http://localhost:8080`; PostgreSQL defaults are defined in `src/main/resources/application.yml`.

Run the frontend in a second terminal:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Create accounts through the registration page; the repository does not seed demo accounts.

## API documentation

When the backend is running:

- Swagger UI: `http://localhost:8080/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

Use the **Authorize** control to provide a JWT returned by `POST /api/auth/login`. The OpenAPI document describes REST APIs; chat, WebRTC signaling, and whiteboard realtime events use STOMP over `/ws`.

## Tests and checks

From the repository root:

```powershell
.\mvnw.cmd test
```

From `frontend`:

```powershell
npm run build
npm run lint
```

See [the UAT checklist](docs/uat-checklist.md) for the manual cross-feature acceptance scenarios and [the presentation deck](docs/presentation.html) for the project report slides.

## Environment variables

`.env.example` lists the Docker Compose variables, including PostgreSQL, JWT, Gemini, CORS, ports, and STUN/TURN settings. Docker Compose reads `.env` automatically. Local Spring Boot runs do not automatically load `.env`; export needed values in the shell that starts Maven. Never commit `.env`, private keys, or real API credentials.

## Repository layout

```text
src/main/java/com/team17/chatapp/  Spring Boot API and WebSocket backend
src/test/java/                     Backend unit and integration tests
frontend/src/                      React, TypeScript, and Vite application
docker/                            Coturn and Nginx TLS assets
scripts/                           TLS certificate and WebSocket load-test scripts
docs/                              Sprint notes, UAT checklist, and presentation
```
