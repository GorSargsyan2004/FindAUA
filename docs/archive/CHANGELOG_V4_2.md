# FindAUA V4.2 — changes and verification

## Changes
- Replaced the profile badge text with **AUA Email**.
- Rounded, navy-themed native select controls for year, AUA degree program, Social activity, and Discover's When/Where filters.
- Profile program dropdown: all 9 officially listed AUA undergraduate degree programs and all 13 official graduate degree programs, including MA in Education. Existing custom major values remain visible until edited.
- Removed Create Event's optional Topic/exam and study-format fields. Course / subject label is now clean.
- Social activity is mandatory. **Other** requires a nonblank Description (frontend and backend enforce this). Social title example is “Let's walk in Triangle Park.”
- Clicking outside a Create/Edit event modal, or pressing Escape, no longer closes it and destroys the draft. Use X to close.
- Removed the specified homepage/profile text; repositioned People you can rate this week into a full-width aligned card below the profile grid.
- Added a health endpoint and deploy configuration for one Node/SQLite application instance behind Caddy HTTPS, including persistent Docker volume.

## Verification
- 30/30 automated tests passed (API + markup), including new required Social fields and profile updates. The existing suite covers signup/login, open/approval-required joins, waitlists, organizer removal, blocking/reporting, notifications, anonymous 1–10 ratings within seven days, photo uploads/likes/comments/reports, and more.
- Rendered client checks passed in Chromium with mocked API data: profile dropdown and placement, Create Event tiles, selecting Social and Other, description required, backdrop click preserving form, and X closing the modal.
- `curl http://127.0.0.1:5348/api/health` succeeded against a locally started server. A complete live-server browser walkthrough could not run because the browser prevents navigating to localhost in this environment.
- `Dockerfile`, `compose.yaml`, `Caddyfile` created and reviewed but cannot be tested against Docker here (Docker unavailable). Hosting is **not** already active.

## Important safety/operations distinction
Account registration **still checks only `@edu.aua.am` email syntax**, not ownership or enrollment. Public deployment therefore requires email ownership validation before marketing this as a verified student community. Photo-sharing, user reports and rating permissions have built-in backend checks; they still need live pilot tests and human moderation.
