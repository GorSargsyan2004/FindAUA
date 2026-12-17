# FindAUA v8.0.6 — Time Picker and Mobile Photo Callout

Based on v8.0.5. Frontend and test-only update. No database schema changes, no new seeded events, no credentials or production data.

## Changes

- Removed the AUA Anonymous Chat Telegram partnership card from Discover. Existing separate Moment of the Day and photo callout remain.
- Shortened the callout to “Had a fun session?” / “Share a campus moment.” and kept “Post photo” beside its message at phone widths, including 320 px.
- Reduced the expensive backdrop blur behind the date and time pickers, isolated clock-list layout/paint, enabled contained native momentum scrolling, and removed scroll animations.
- Clock Hour and Minute columns keep all 24/60 choices mounted and visible; switching between start/end times preserves time selection and positions the list immediately.
- Quick Meetups now use the device's native select widget for the 48 possible 15-minute start slots, avoiding a cloned 48-option custom menu and its slow-scroll rendering on mobile.
- No changes to server, signup, email verification, permissions, event rules, 3-photo daily quota, weekend streak, giveaway or production configuration.

## Verification

- `npm test`: 101/101 passing, twice.
- Isolated Chromium tests at 320, 360, 375, 390, 428, 550, 768, 900, 1200, 1440 px: photo action stays beside the text, no horizontal overflow or JS exceptions, rapid repeated wheel scroll leaves minute numbers visible, 24 hour and 60 minute options remain, saved 23:59 is retained, calendar changes months, and quick time selection works.
- Isolated 50-user load test: 200 registrations, 50 logins, 49 joins, 50 chats, 50 photos, 100 feed/chat reads, 100 notification/gallery reads, 150 public event reads, zero failures. This does not represent live VPS performance.
- Two pre-existing assertions counted or ordered expired events in the public upcoming feed. Both were reproduced unchanged with v8.0.5 and corrected in tests only to reflect that ended events are excluded; app event filtering was not changed.
- No actual physical-device Safari/Android performance guarantee; verify after deployment on a phone if possible.

## Deploy safely from v8.0.5

1. Preserve a fresh, verified live data backup and an off-server copy before updating.
2. Upload this patch ZIP, which contains entries under `FindAUA/`, and extract to an empty temp directory.
3. Back up current `public/`, `package.json`, and `tests/` for source rollback.
4. Copy only these changed files from `FindAUA/` to the matching paths in `~/FindAUA/`. Do not delete production app, database, uploads, or `.env`.
5. `sudo docker compose build findaua && sudo docker compose up -d --no-build --no-deps findaua`
6. Verify container health, package version 8.0.6, frontend query `8.0.6-fast-calendar-picker`, and `/api/health` HTTP 200. Hard refresh the site.

No database migration is needed. Restoring previous v8.0.5 source and rebuilding the container is the recommended code rollback if the updated UI fails after release.
