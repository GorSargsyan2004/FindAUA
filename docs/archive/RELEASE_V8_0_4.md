# FindAUA 8.0.4 | Partner, Weekend Streak Freeze and Open Campus Moments

Built on the latest tested v8.0.3 Event Titles, Public Roster and SAVED patch. All original homepage buttons, existing members, Campus Moments moderation, Saved & Waitlist, FULL badge, and Rapid Actions behavior remain intact.

## Changes

- Adds a compact partner card directly below **Had a fun session?** on Discover, with the user-provided AUA Anonymous Chat logo and an external link to https://t.me/aua_anonymous_bot. Link opens safely in a new tab and uses the real logo asset.
- Saturday and Sunday in **Asia/Yerevan** are streak freeze days, with a frozen-fire icon. Skipping weekend days does not break a weekday photo streak; Friday carries through Monday. Weekend uploads can still count, and earned awards remain unlocked. Mondays are not frozen.
- Signed-in users can share a Campus Moment without joining or completing an event. Optionally link a photo to an attended, completed event.
- Enforces a maximum of **3 Campus Moment uploads per member per Armenia calendar day**. Attempts to exceed the limit return HTTP 429; deleting a photo cannot bypass that day's limit. Existing 100-photo and per-user byte caps remain in place. Daily allowance resets on the next Armenia calendar day.
- Existing event photos, photo likes, reports, monthly gallery retention, streak history, and the moderation gallery are preserved.
- Privacy page now explains event-free photos and the upload limit.

## Database migration

On first startup, v8.0.4 atomically migrates `moments.event_id` from NOT NULL to nullable so event-free photos can be stored without creating fake events. A new `photo_daily_posts` table records durable daily upload claims. Legacy photos are preserved and backfilled for the daily limit. No database reset, account deletion or photo purge is part of this release.

**Back up the existing database and verify the backup before deploying.** Rolling back application source does not reverse the schema migration; if you must roll back the whole release, follow the restoration plan using the verified pre-release database backup, and protect any new production data first.

## Verification

`npm test`: 98 passed, 0 failed (including event-free uploads, fourth-photo rejection, deletion/restart quota persistence, weekend streak boundaries, and legacy-photo/like migration).

Chromium isolated HTML/CSS rendering at 320, 360, 390, 428, 550, 768, 1024, 1440 px: partner visible, logo loads, no horizontal overflow or JavaScript errors. This is not live browser/device certification. The ZIP has not been deployed to production.

## Installation

Use the v8.0.4 PATCH on an existing v8.0.3 Original Buttons + Event Titles/Roster/SAVED server. Copy its files into `~/FindAUA`, preserving existing `/data` and `.env`. The full source ZIP is for fresh installs/reference.
