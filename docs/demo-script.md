# ProMessages - Demo Recording Script

Target length: 3-5 minutes. Record against a clean, local or staging deployment with test accounts only. Do not show credentials, API keys, personal information, or browser developer tools.

## Before recording

1. Start the release candidate and verify the basic login, chat, whiteboard, call, and AI paths.
2. Prepare three test accounts in isolated browser profiles. Seed only non-sensitive sample conversation messages that are appropriate to show.
3. Use a trusted HTTPS certificate for camera/microphone access; test screen sharing and audio before recording.
4. Configure Gemini only if the AI segment will be demonstrated. If the provider is unavailable, skip that segment and state why; do not stage a fake response.
5. Close notifications and unrelated windows, select the light or dark theme, and set the browser to Full HD.

## Chapters

| Time | Chapter | On-screen actions and narration |
| --- | --- | --- |
| 0:00-0:20 | Product overview | Introduce ProMessages as a chat and collaboration application; briefly show the main navigation. |
| 0:20-1:15 | Realtime chat | Show a group conversation, send a message from another test account, and demonstrate reply, reaction, pin/important, and a file preview. |
| 1:15-2:15 | Video collaboration | Join a group call with test participants, show camera/microphone controls and screen sharing, then stop sharing. |
| 2:15-2:55 | Shared whiteboard | Show two participants drawing, then export the board as PNG or PDF. |
| 2:55-3:40 | AI Copilot | Request smart replies, ask `@AI-Assistant`, and show a conversation summary/meeting minutes if the API is available. |
| 3:40-4:10 | Deployment and API | Briefly show the Docker Compose architecture and Swagger UI; do not expose secrets or environment files. |
| 4:10-4:30 | Close | Recap the three product pillars and point to the README/UAT checklist. |

After recording, review the entire video for accidental secret or personal-data exposure, clipped captions, failed actions, and unintelligible audio before sharing it.
