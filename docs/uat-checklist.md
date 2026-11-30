# ProMessages - UAT Checklist

This is a manual end-to-end acceptance checklist for the release candidate. Leave each result unchecked until it has been run in the target environment. Record the build/commit, browser/device, tester, date, and any issue reference with the results.

## Test setup

- [ ] Start the complete stack using the steps in the root [README](../README.md); confirm all required containers are healthy.
- [ ] For device/camera tests, use HTTPS with a trusted certificate on every test device. Confirm `/api/auth/health` responds and `/ws` connects over WSS.
- [ ] Register three unique test accounts using the app. Do not rely on pre-seeded credentials. Keep the accounts and test data isolated from real user data.
- [ ] Use separate browser profiles/devices for the three accounts. Grant camera and microphone permissions only to the test devices.
- [ ] Configure `GEMINI_API_KEY` if running the AI cases. AI results depend on the external provider and are not deterministic.
- [ ] Record the tested commit, Docker image/build, OS, browser versions, device/network details, and tester below.

| Field | Record |
| --- | --- |
| Commit / build | |
| Date and tester(s) | |
| Browser and version(s) | |
| Devices / OS | |
| Network / deployment mode | |

## End-to-end scenarios

### UAT-01 - Registration, authentication, and presence

- [ ] Register three accounts with distinct valid email addresses.
- [ ] Log in from each isolated browser and confirm each user reaches the protected app.
- [ ] In one account, change presence to Online, Busy, and Away; verify the other accounts see the updated status.
- [ ] Log out and confirm protected pages require authentication.

**Expected:** each account is independent, presence changes propagate, and logging out removes access to protected routes.

**Result / issue:** _Not run_

### UAT-02 - Group conversation and realtime chat

- [ ] Create a group with the three test users and confirm it appears for every member.
- [ ] Send messages from two accounts; verify delivery without refresh and confirm message order.
- [ ] Reply to a message, mark a message important, pin/unpin it, and add/remove an emoji reaction.
- [ ] Search for a known message and verify the result belongs to the correct conversation.
- [ ] Remove a member and confirm the membership change is reflected.

**Expected:** group membership and message actions stay consistent for authorized participants; a user outside the group cannot read or modify its content.

**Result / issue:** _Not run_

### UAT-03 - Attachments and previews

- [ ] Upload an image and a PDF to the group conversation.
- [ ] Open each attachment in the conversation and verify image/PDF preview.
- [ ] Download the PDF and confirm the downloaded file opens.
- [ ] Try a disallowed or oversized file and confirm the app shows a useful error.

**Expected:** supported files are stored and previewed/downloaded; rejected uploads do not appear as successful messages.

**Result / issue:** _Not run_

### UAT-04 - Group video call and screen sharing

- [ ] Start a group call from the test conversation and join from all three devices.
- [ ] Verify each participant can see/hear the others, mute/unmute, and leave/rejoin.
- [ ] Share a screen from one participant and confirm the other participants receive it; stop sharing.
- [ ] On the LAN deployment, briefly interrupt connectivity on a test client and verify the call recovers or reports a clear reconnect state.
- [ ] Confirm the call ends for all participants and appears correctly in call history.

**Expected:** camera/microphone permissions work on HTTPS, call signaling uses WSS, and participant state remains consistent through join/leave.

**Result / issue:** _Not run_

### UAT-05 - Shared whiteboard

- [ ] Open a whiteboard for the group and join the same session from another account.
- [ ] Draw shapes from both clients; verify each change and cursor update appears on the other client.
- [ ] Reload/reopen the session and verify its saved snapshot is restored.
- [ ] Export the whiteboard as PNG and PDF, then open both files.

**Expected:** participants collaborate on the same session, saved content survives reopening, and both exports are readable.

**Result / issue:** _Not run_

### UAT-06 - AI assistant and meeting summary

- [ ] With a valid Gemini key configured, request smart replies and verify suggestions are displayed and can be inserted into the composer.
- [ ] Send a message prefixed with `@AI-Assistant` and confirm the assistant response appears in the conversation.
- [ ] Open the AI conversation summary and switch to meeting minutes; verify topics, participants, and action items are shown when present.
- [ ] Download the summary and meeting minutes as Markdown.
- [ ] Repeat without a configured key (or with provider access unavailable) and confirm the UI shows an explicit error rather than a success-shaped response.

**Expected:** AI actions are tied to the selected conversation; provider failures are visible and do not silently produce fabricated output.

**Result / issue:** _Not run_

### UAT-07 - Theme, responsive layout, and cross-browser smoke test

- [ ] Switch between light and dark themes; navigate chat, calls, whiteboard, and AI pages.
- [ ] Check the interface at tablet and small-laptop widths; open and close the conversation sidebar and right-side panels.
- [ ] Repeat the basic login/chat/call smoke test in the supported browsers used by the team.
- [ ] Check browser console and server logs for uncaught errors during the run.

**Expected:** theme choice is retained, content remains usable at target widths, and no release-blocking console/server errors occur.

**Result / issue:** _Not run_

### UAT-08 - API documentation and release checks

- [ ] Open Swagger UI and load the OpenAPI document.
- [ ] Use a test account JWT with **Authorize**; call an authenticated endpoint and confirm an unauthenticated request is rejected.
- [ ] Verify the Auth, Chat & Users, Files, Calling, Whiteboard, and AI Copilot groups are present.
- [ ] Run backend tests and frontend production build using the README commands.

**Expected:** REST routes and their groups are discoverable; JWT authorization is usable for protected operations; automated checks pass.

**Result / issue:** _Not run_

## Defect log

| ID | Scenario | Steps / observed result | Expected result | Severity | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Tester | | Pending | |
| Release owner | | Pending | |
