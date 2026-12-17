# FindAUA V4.5 — current-time scheduling

## Interface

- Quick Meetup creation does not use date calendars: select an Armenia-local start slot during the next 24 hours and a duration of 15 minutes to 24 hours.
- Planned Study/Social event calendar restricts dates to today–December 31 of the current year; schedules can span multiple days.
- Simplified Quick Meetup heading and guidance, preserving lightning indicator in event discovery.
- Removed the gray wrapper around Course / subject; the input fills the available width and is white.
- No changes to the navigation tabs, branding, or overall visual design.

## Backend and tests

- The prior 72-hour limit for ordinary events was removed; both create and edit routes enforce the current Armenia-calendar-year cutoff.
- Quick events retain their independent 24-hour start horizon and 24-hour maximum duration.
- Existing accounts and data are preserved through the additive database schema.
- 34 tests pass; static Chromium rendering at 320px, 390px, and 1440px revealed no horizontal overflow or JS errors.
