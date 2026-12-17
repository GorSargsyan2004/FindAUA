# FindAUA v7.7 QA report | 2026-10-26

## Automated suites
- `node --test tests/*.test.mjs`: **70/70 passed**.
- Coverage includes account authorization, student names, strict new signup format, existing-account sign-in/recovery, admin TOTP and admin role separation, open/approval event joining, leaving, automatic waitlists, chat/message access, saving, reminders, cancellations, blocking, anonymous ratings, reports on events/students/messages/comments/photos, admin warnings/removal/restrictions, photo consent and visibility, and quota/rate limits.
- New `tests/monthly-retention-notifications.test.mjs`: verifies old-month photo records and physical JPEG removal; dependent comments, likes, and photo reports removed; old image endpoints return 404; previous-day top-liked winner still selected; owner gets photo likes/comments and anonymous rating notifications; participants get photo-post notifications; hosts get join and leave notifications; admin receives photo report alert and ordinary users cannot view admin reports.
- **Note:** tests exercise representative workflows and cannot prove the absence of vulnerabilities or every possible user interaction.

## Capacity benchmark
- `node tests/load-50.mjs` on isolated local disposable SQLite and JPEG fixtures: **PASS**, 200 successful registrations, 50 concurrent logins, 49 joining an event, 50 messages, 50 simultaneous photo uploads, 100 authenticated reads, 100 notification/gallery reads, 150 concurrent guest requests; zero HTTP failures in that scenario.
- This is not a VPS endurance benchmark, a penetration test, an ISP/DDoS simulation or production deliverability proof.

## Visual/UI validation
- `python tests/browser-isolated.py`: five widths 320/390/768/1024/1440, no horizontal overflow and no JavaScript errors, 115 events through pagination, guests prompted to sign in before joining.
- `python tests/browser-v77.py`: all five widths, Create Event/Quick Meetup matching hover durations, registration HTML pattern requires an underscore, no Verified/Unverified labels or email-verification button, gallery monthly reset message visible, no overflow or JS errors.

## Important behavior and limitations
- Gallery retention uses an **Armenia calendar-month boundary**, not a rolling 30-day lifetime. At 00:00 on the first of the next month, photo records, JPEG images, likes/comments, and relevant reports are permanently deleted from the active server; daily winner is calculated across the previous day's surviving photos. The first day of a new month intentionally has no winner because photos from the old month are gone.
- Old backups can retain deleted images until backup retention expires (up to 30 days offsite if configured). Backups must be tested and protected. No external cloud backup configuration is bundled.
- Email syntax alone is **not** email ownership verification. Users may impersonate addresses they cannot access. Password-reset emails require a real sending account and a domain-verified mail provider.
- Real public launch still requires DNS/Cloudflare/HTTPS configuration, origin IP isolation, mail delivery for password recovery, admin TOTP, offsite backups/restore exercise, monitoring, and a VPS load/security test.
- Upgrades: back up existing `data/` or the named Docker `findaua_data` volume. Starting v7.7 will automatically purge any older-month Campus Moments photos from that database. No database is included in the release ZIP.
