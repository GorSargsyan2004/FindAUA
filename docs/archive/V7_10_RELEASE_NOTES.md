# FindAUA 7.10 — Simpler Scheduling and Three-Day Discovery

Release based directly on v7.9, keeping all previous v7.9 fixes (Campus Moments, event privacy, admin gallery, locations, favorites, and newest-first feed).

## Changes

1. **Location preset:** Student Union is available in both Create Event/Quick Meetup and Discover Where filters, alongside the previous eight locations and Type yours.
2. **Discover date filter:** Next 7 days becomes **Next 3 days**. The authenticated and public backend `date=week` queries both enforce a rolling 72-hour range; filters also include multi-day events with a session in the selected window. Unfiltered Any date is unchanged.
3. **Study event form:** The redundant Course / subject input is removed. Existing historical course data remains in the database; newly created/edited events do not populate that field.
4. **Quick Meetup:** 15-minute start slots are restricted to the next **12 hours**, replacing 24 hours. The How long? selector is removed. Each new or edited Quick Meetup lasts **a fixed 60 minutes**. The note now says only "Times use Armenia's local clock." Server-side validation enforces the same start window, quarter-hour alignment, fixed duration, and no repetitions.
5. **Standard event scheduling:** The default form now requests one **Starting day**, **Start time**, and **End time**, without a separate end-day picker. The selected date may be any future date through December 31 of the current Armenian calendar year. Times must be in chronological order within the day.
6. **Optional multi-day repeating event:** A "Repeat on multiple days" checkbox reveals a last-day picker. Choosing October 27 through October 29, 15:00–16:00 creates **one event** with three daily sessions at the same hours, not three separate listings. The user joins one shared participant roster and uses one event discussion. The event remains joinable before future sessions, even if its first day has passed. Notifications work for each occurrence; rating and photo eligibility begin once the **final** session has ended. Editing the schedule is disabled after the first session starts to protect participant expectations.
7. **Database safety:** One additive nullable `events.daily_until` field. No live tables are dropped, and existing events remain readable. Old multi-day events created under the prior continuous-date system remain as legacy records (without being silently converted to daily sessions).
8. **Other rules untouched:** Student-to-student rating eligibility remains seven days after a completed event. The **three-day change refers only to the Discover filter.** The admin setup, moderation, photo retention, authentication, saved events, and privacy checks from v7.9 remain unchanged.

## QA

- `npm test`: 82/82 passing using Node 22.16.0.
- Additional v7.10 integration tests validate a single event across several days, repeat-day filtering, future sessions after the first day, location preset filtering, one-day validation, and quick-meetup cutoff/duration.
- The app archive excludes `.env`, accounts, SQLite database files, and uploaded photos. Persistent Compose volumes must remain attached.

## Deployment

Read `DEPLOY_V7_10.md` before replacing live files. Back up the database and photos first. Rebuild only the existing `findaua` Compose service; do not delete Docker volumes.
