# FindAUA v7.12 · Calendar-style Date & Time

Based on exact v7.11 ZIP (v7.11 already included v7.9 and v7.10 changes).

Changes:
- The standard event **Day** selection uses the existing custom calendar instead of the native phone date input. Single-day selection is confirmed with **Okay**.
- **Repeat on multiple days** retains its same multi-date calendar and allows selecting nonconsecutive days.
- **From** and **To** use mobile-friendly hour and minute picker dialogs, supporting every minute such as 16:53; no keyboard or colon is needed. Each picker confirms with **Okay**.
- Campus Moments note “Sign in to like or post after an event.” displays for guests only. It is hidden for authenticated users.
- Quick Meetup 12-hour slot picker was already touch-friendly and is unchanged.
- Existing server scheduling validation, saved events, event permissions, galleries and moderation preserved. No database migration needed.

QA:
- All 90 automated tests pass using Node 22.16.0.
- Headless Chromium desktop (1100px) and mobile (390px) interaction checks passed for day selection, 16:53 hour/minute selection, end time, multi-date selection, and browser errors.

This archive excludes all live accounts, database, image uploads, backups, and secrets.
