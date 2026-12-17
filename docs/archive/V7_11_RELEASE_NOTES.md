# FindAUA v7.11 — Flexible selected-day scheduling

Based on the complete v7.10 release; retains all v7.9 and v7.10 updates.

## Changes

- Removed **Type of social activity** from standard event creation/editing, including the old conditional validation, mandatory-choice rule and display chips. Existing legacy metadata fields remain in the SQLite schema for compatibility; no existing data is deleted.
- Improved the standard event creation layout: one coherent **Date & time** panel with a single day selector and side-by-side **From** / **To** fields, including narrow-screen styling.
- Changed **Repeat on multiple days** from the continuous “repeat every day through” date picker to a month-by-month **multi-select calendar**. Students select any future combination of dates in the current year, then press **Okay**. Example: November 3, 4, and 8 with the same hours. Gaps are not sessions.
- New multi-day activities remain **one event** with one shared participant list, join policy, capacity, messages and ratings. Students can join before the next upcoming selected session; photos and ratings open after the final selected session ends.
- Removed the note about “One event with the same hours on each day” and the visible “Times use Armenia's local clock” notes. Internally, time handling continues to use **Asia/Yerevan**, unaffected by local browser timezone.
- Updated Discover Today/Tomorrow/Next 3 days filters and the backend to respect actual selected session dates. Quick Meetups retain their v7.10 start-within-12-hours / fixed-one-hour scheduling.

## Data and backward compatibility

- Additive migration introduces `event_session_days(event_id,day)` with index. No existing table is replaced or truncated. v7.10 `daily_until` rows stay readable and preserve their old daily schedule until changed by the organizer.
- New selected-day events write the exact session dates to the new table; `start_at` is first session, `end_at` is final session end. The API includes the `scheduleDates` array. Legacy v7.10 payloads still work on existing API clients.
- New events can only use dates from the current Armenian calendar date through December 31 of that year, and the end time must be after the start time. Existing event editing policy remains the same (rescheduling before the first session).

## Quality checks

- `npm test`: **88/88 pass** (Node 22), including new server-side selected-date validation, nonconsecutive scheduling, social events without activity types, and cross-version compatibility.
- Desktop UI interaction smoke test of modal and multi-select calendar passed in headless Chromium with no JavaScript exceptions. Production VPS has not yet been updated.
