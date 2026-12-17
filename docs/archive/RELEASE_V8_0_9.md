# FindAUA v8.0.9 — Event access, messaging, moderation and Campus Moments

Base release: v8.0.8. Production installation has NOT been performed by these files.

## Updates

- Discover: event and Quick Meetup cards display In Progress but remain openable during a session. Guests and nonparticipants can read details, descriptions and participant lists, not join. Ended/past events are not openable in Discover. Already joined participants can still open ended sessions via My Activities to review chats and rate participants.
- Discussions: joined users have access to ALL previously posted messages, including posts before they joined. History is fetched in bounded 200-message pages. Unjoined users never receive chat messages. Chat writes are allowed while upcoming or in progress, but not after completion. Every member and host receives one grouped unread chat notification per event until that chat is read. Reading the chat clears its grouped unread notices. Reopening or polling a chat also detects deleted older messages.
- Admin moderation: optional text reason on removing a photo, message, comment or event. With a blank reason, the affected user is notified that their content was deleted because it violates FindAUA policies. Custom reasons are delivered in the user notification and recorded in the admin audit log.
- Campus Moments: photos can be liked or unliked throughout the Armenia calendar month. Moment of the Day votes are counted only on the photo's posting day. A new immutable per-day vote ledger freezes the historical contest result after midnight, including if a user later removes a social like. Existing eligible votes are backfilled when the ledger is first added.
- Quick Meetup: available start slots extend to the next 24 hours in 15-minute increments. Every meetup has a standard 1-hour duration enforced server-side; it is not advertised in the form or details.
- Admin Campus Moments: admins have no per-day, per-account-count or per-event photo posting limits. Upload validation, moderation, server capacity and global disk-safety limits still apply.
- The regular event time picker, previous v8.0.8 Quick Meetup dropdown UI, site theme, saved events, email verification and other features remain.

## Database changes

Creates one additive SQLite table, `moment_day_votes`, with foreign keys to existing photos and users. All older database tables, accounts, uploaded images, messages and likes are preserved. Existing vote entries are backfilled without replacing other data. Back up the existing database and upload directory BEFORE deploying this version.

## Test coverage

- `npm test`: 103/103 passing.
- `npm run test:load`: 200 account registrations, 50 active concurrent users, 50 message writes, 50 photo uploads and 150 guest reads, no failures (isolated environment).
- `npm run test:launch-burst`: 200 simultaneous uploads from 200 test accounts, no failures.
- End-to-end tests: in-progress and ended details, unauthorized chat protection, 230 prior chat messages, grouped notifications, read-then-new notification, admin reason handling, more than three admin uploads, repeat admin event photos, 23h vs 25h Quick Meetup, past-day likes and immutable voting.
- Chromium simulated UI at widths 320, 360, 390, 430, 768, 1024 and 1440: in-progress cards and guest details, ended cards locked, chat messages, 24h dropdown, no horizontal overflow or JS errors.
- v8.0.8-to-v8.0.9 upgrade rehearsal with an existing SQLite account, photo and like; vote ledger and foreign keys verified.
- Native Android/iOS and your actual production infrastructure were not tested.

## Deployment checklist for Ubuntu Docker Compose

1. Create and VERIFY a fresh data backup, and retain an encrypted off-VPS copy.
2. Preserve the existing v8.0.8 code in a separate source archive.
3. Overlay only the changed files inside this ZIP's `FindAUA/` directory on `~/FindAUA/`. Do not replace the `data/` directory or `.env`.
4. Rebuild `findaua` using `sudo docker compose build findaua`, then `sudo docker compose up -d --no-build --no-deps findaua`.
5. Verify healthy status, `package.json` version 8.0.9, the `/api/health` endpoint, the new `8.0.9-events-chat-moments` frontend cache marker and application logs.
6. Smoke-test in-progress public details, participant chat, grouped notifications, moderation reason, 24h Quick Meetup and gallery likes.

If any production verification fails, keep the backup and source archive available for controlled rollback. Do not remove persistent Docker volumes.
