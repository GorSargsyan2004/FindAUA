# FindAUA v8.0.11 Performance Patch

**Required starting version: v8.0.10.** This release contains client-side performance changes only, plus regression tests. No changes to the Node backend, SQLite schema, Docker Compose, Caddy, authentication, event rules, or photo retention.

- Featured Moment and giveaway live updates now render only their specific cards, rather than recreating the full Discover event listing.
- When the gallery's only changes are like counts or liked states, update existing DOM counters without rebuilding all photo cards or discarding decoded images. New/removed photos and other meaningful changes still trigger the normal full refresh.
- Photo and avatar JPEG compression uses asynchronous canvas Blob encoding when available, with a synchronous conversion fallback for older browsers. The existing image validation, dimensions and byte caps remain unchanged.
- Offscreen cards use `content-visibility:auto` where supported. On mobile, popup overlays disable expensive backdrop blur.
- No change to Quick Meetup controls, calendar semantics, site layout, chat or SSE permissions.

## QA

- Full Node regression suite: 110/110 passed.
- Existing local load test: 200 registrations, 50 concurrent logins, 49 joins, 50 messages, 50 uploads, 150 public reads; zero failed operations (separate disposable database).
- Chromium responsive test at 320, 390, 768, 1024, 1440px: no horizontal overflow, no JavaScript exceptions, 115 event cards through pagination.
- Chromium JPEG encoding, avatar conversion, fallback encoding: passed.
- Microbenchmark, isolated headless Chromium (20 simulated event cards, 30 simulated gallery photos, median of 18 repetitions): featured photo update baseline 21.7ms (390px) and 24.9ms (1440px) vs 0.1ms new; gallery like update baseline 13.1ms and 19.1ms vs 0.2ms and 0.1ms new. These measure synchronous update operations **not website FPS**, and are not guaranteed on real phones.

## Limitations and deployment

Real-user 60/120 FPS, Core Web Vitals, slow-network performance, Android/iPhone devices, production VPS load and Cloudflare delivery have not been measured. Browser frame-rate results in headless containers are not comparable to native device FPS. Before deployment, make a verified fresh backup of live SQLite/photos and retain an off-server encrypted copy, plus a source rollback archive. Verify source version 8.0.10 before applying. After installation check `/api/health`, 8.0.11 asset markers, live event updates, photo likes, Quick Meetup time selection and photo uploads. Do not delete volumes or `.env`.
