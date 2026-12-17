# FindAUA v8.0.7 — Unified Quick Meetup time picker

Base: **v8.0.6**. Code-only frontend update, no database migration.

## Changes

- Quick Meetup starts now use the same large hour/minute scroll picker as Create Event, replacing the native device dropdown.
- Preserved the stable scrolling behavior from v8.0.6: prebuilt number rows, no animated scroll, and optimized repaints.
- Quick Meetups still restrict valid starts to 15-minute increments in the next 12 hours in Armenia time. Invalid hours/minutes are visibly disabled. A Today/Tomorrow selector appears when that range crosses midnight.
- The existing submit-time checks continue validating start-time range and increments.
- Event picker, calendar, photos, Telegram-card removal, user accounts, and all database code are otherwise unchanged.

## Checks

- 101/101 Node.js automated tests passed.
- Chromium checks at 320, 375, 390, 768 and 1200px passed, including a simulated range that crosses midnight and a near-midnight case.
- JavaScript syntax check and package integrity passed.

## Deployment

1. Back up the live site and verify the database backup.
2. Extract the deployment patch. It includes a top-level `FindAUA/` directory.
3. From `~/FindAUA`, apply only these files: `package.json`, `public/app.js`, `public/index.html`, `public/styles.css`, and changed tests; keep the existing `data/`, `.env`, Docker volumes, uploads, and server code.
4. `sudo docker compose build findaua && sudo docker compose up -d --no-build --no-deps findaua`
5. Verify Docker is healthy, package version is 8.0.7, the website serves `8.0.7-unified-quick-clock`, and both Event and Quick Meetup pickers work.

The change has not been deployed to the live VPS.
