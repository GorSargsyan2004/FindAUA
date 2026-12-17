# FindAUA v8.0.16 — AUA Hub partnership and Admin Center folding

Base: v8.0.15, deployed version must be verified before applying.

## Changes

- Discover sidebar: unobtrusive AUA Hub partner card with a compact monogram, title, description “Everything for AUA in one place.”, and an outbound `https://auahub.am/` link. Opens in a new tab with `noopener noreferrer`.
- Event creation: remove the repetitive participant-list privacy explanation from the form. Public-participant-list policy itself is unchanged.
- Campus Moments upload modal: remove the redundant subtitle “Share your AUA life, even if you did not join an event.” and remove the administrative-exemption helper copy. Admin bypass policy remains unchanged in the backend; ordinary student upload instructions remain.
- Admin Center: use accessible native disclosure panels for reports, events, all photos, discussions, students, action history, bans and administrator access. Each expands and collapses independently. The primary administrator’s Launch overview is placed first and expanded by default; other sections are initially closed. Non-owner administrators see their permitted sections only.
- Restore disclosure state after frontend rerenders. Retain existing IDs and API endpoints.
- Cache-bust assets and bump package to 8.0.16.

## Safety

No server, database, authentication, privacy, giveaway, or upload-limit logic changes. No database migration. No fake data inserted. Existing persistent Docker volume and `.env` must not be changed during deployment.

## QA

- Automated Node tests: 129/129 passing.
- Chromium synthetic browser UI: 7 widths (320, 360, 390, 550, 768, 1024, 1440), Discover partner, admin folding/persistence, no horizontal overflow or uncaught errors.
- Local workload: 200 registrations, 50 logins, 49 joins, 50 chats, 50 uploads, 150 guest discovery requests; zero failures.
- The isolated browser previews include synthetic backend responses and are NOT a live production screenshot.
- Live production not modified or verified by packaging.
