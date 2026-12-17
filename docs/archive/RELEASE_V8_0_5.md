# FindAUA v8.0.5

UI refinement release built directly on the verified v8.0.4 baseline. No sample events, user resets, or schema migrations are included.

Changes:
- Partner Telegram card below “Had a fun session?” is more compact. Remove its blue headline, retaining the original description, original partner logo, and URL.
- “Activity (optional)” dropdown offers simply “No event”, without a separate explanatory line.
- Event-free photos have an empty `eventTitle`, not the placeholder “Campus Moment”. Gallery metadata retains the author/time; a caption appears only when the person provided one. An actual event still displays its event title.
- Saturday/Sunday streaks display the reference blue freeze-flame icon with a blue glow in the badge and streak dialog. The existing weekend freeze logic and the three-photo daily quota remain unchanged. The dialog explains that moments may still be uploaded on weekends.

Verification before packaging:
- `npm test`: 98 passed, 0 failed.
- Isolated Chromium layout and no-event moment checks at 320, 360, 390, 428, 768, 1024, and 1440 px: no overflow or JavaScript page errors.
- Built against v8.0.4; includes no database files, real users, credentials, or production settings.

Deployment:
1. Back up and verify your live database; keep an encrypted off-server copy.
2. Back up your existing server.mjs, package.json, `public/`, and `tests/`.
3. Overlay the `FindAUA/` files in this patch onto `~/FindAUA/` (do NOT delete the production folder).
4. `sudo docker compose build findaua && sudo docker compose up -d --no-build --no-deps findaua`
5. Confirm version 8.0.5, Docker `healthy`, HTTP 200 for `/api/health`, and `8.0.5-partner-noevent-freeze` in page HTML. Hard-refresh the website.

Version 8.0.5 has no new schema migration. Rollback should restore the previous source and rebuild the container without overwriting live data.
