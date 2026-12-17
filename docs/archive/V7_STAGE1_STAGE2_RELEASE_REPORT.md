> **HISTORICAL REPORT FOR OLDER VERSIONS.** Sharp and npm-install references below do **not** apply to FindAUA v7.2. See `V7_2_STARTUP_AND_SECURITY.md` for current release facts.

# FindAUA v7.0 — completed Stage 1 and Stage 2

Date: 25 October 2026 (Armenia time)

## Release decision

**APPROVED AS A STAGING-DEPLOYMENT CANDIDATE.** The ZIP contains a clean website, Docker and Cloudflare/Caddy configuration, scripts and tests. The code/functional QA is completed to the extent the current offline environment permits. **NOT YET APPROVED TO OPEN PUBLIC REGISTRATION** until the real VPS, TLS, Cloudflare, sending domain, admin authenticator and encrypted backups are configured and validated. `preflight.mjs` intentionally blocks incomplete production configuration.

## Stage 1: implemented changes

1. **Pinned/repeatable dependencies.** Includes `package-lock.json` (Sharp **0.34.1**) and `npm ci` in `Dockerfile` and the Windows starter. Linux dependency metadata and checksum values come from an existing package lockfile in the build/test environment. Windows optional native package entries are included for x64/ia32, but **their fresh downloads remain unverified** in this environment. CI runs a clean install on Ubuntu and Windows.
2. **Event pagination and search.** Both public and authenticated feeds now accept bounded `limit`/`offset` and return `nextOffset`. Search, Study/Social/Quick filters, dates, places and availability are applied in SQL before pagination. The UI has unobtrusive Load More buttons, and search is debounced to query the entire database rather than only the first page.
3. **Photo pagination.** Guest and member photo galleries support bounded paging and Load More, without altering photo privacy. The winner is calculated from all eligible photos in the previous **Asia/Yerevan** calendar day, rather than from the newest 100 photos.
4. **Admin searches.** Student/event searches now search the full database first, then paginate; reports, warnings, posting restrictions, rating deletion/reset and account deletion remain available only to the designated administrator.
5. **Anti-abuse/storage.** Photo uploads: 8 per rolling day, 100 total and 100 MiB per student, 4 GiB shared default cap, and 2 GiB minimum free disk reserve. Storage is checked again transactionally at insertion to prevent concurrent bypass. Messages: 30 per user per minute; comments: 15 per user per minute. The existing 8-at-once photo decoding/upload queue and per-account request limits remain.
6. **Migration and recovery.** Additive photo size column (`file_bytes`) with backfill for existing images; existing consent visibility is unchanged. Includes `storage-audit.mjs` and `restore-backup.mjs` that verifies database integrity, foreign keys and referenced images. Restore refuses to overwrite any non-empty directory.
7. **Production Docker healthcheck.** The backend rejects requests with an unexpected Host in production. Docker now explicitly passes the domain using `node:http`; the original plain internal health request incorrectly got HTTP 421. This was reproduced and corrected.
8. **Storage-safe backup retention.** The encrypted offsite script retains 30 days remotely, reduces local retention to one day and verifies snapshots before export. Host cron and rclone credentials still need provisioning.
9. **Continuous integration.** `.github/workflows/ci.yml` runs clean Linux install, 58 automated tests, 50-user load test, npm security audit, Docker build, Caddy configuration validation, and Windows Sharp installation smoke test, once the project is pushed to GitHub.

## Stage 2: test results

| Check | Result |
|---|---|
| Existing website, profiles, standard events, Quick Meetups, open/approval joins, waitlists, reports, messages, Campus Moments, ratings, single-admin actions | PASS (existing regression suite) |
| Email-code registration, password recovery/session invalidation, admin TOTP, host header defense | PASS |
| Public/member pagination past old 150 events, SQL search/filters, admin searches beyond 500 records | PASS |
| Daily photo winner outside newest gallery page, guest/private visibility | PASS |
| Per-member upload and messaging/comment flood limits | PASS |
| Backup validation and non-destructive restore to a fresh directory | PASS |
| Legacy photo-column migration preserving users, photos and consent | PASS |
| Host-aware production healthcheck | PASS |
| **Total automated tests** | **58/58 PASS** |
| 200 registered accounts and 50 simultaneous students: logins, event joins, chats, gallery reads, 50 JPEG uploads | **PASS on local test host** |
| 150 simultaneous public feed reads from one IP | PASS |
| Isolated Chromium rendering at 320, 390, 768, 1024, 1440 px, Load More, guest joining opens login | PASS, no horizontal overflow or JS exceptions |
| JavaScript syntax check | PASS |
| `npm ci --dry-run --offline` lockfile verification | PASS |
| Actual `npm ci` from external npm registry | NOT EXECUTED: DNS/network unavailable in current environment |
| Actual `docker build` / `caddy validate` | NOT EXECUTED: Docker/Caddy unavailable in current environment |
| Browser navigation directly to localhost | BLOCKED by automated browser environment; isolated injected-page browser tests passed |
| Real Cloudflare DDoS/WAF, live HTTPS, ISP/VPS firewall, campus Wi-Fi, mail to AUA inbox, phone hardware, offsite backup schedule | PENDING STAGE 3 |
| Independent penetration test / prolonged production-host soak | NOT PERFORMED: recommended for higher-assurance public deployment |

**Local load performance measurements are not guarantees for a chosen VPS.** The project remains a single-instance SQLite service. Do not scale it to multiple writable Node containers without redesigning database and session coordination. Photos and student data need encrypted offsite backup, access controls, and real-world privacy enforcement.

## Stage 3 entry instructions

1. Get a VPS (recommended 2 vCPU, 4 GiB RAM, **60+ GiB SSD** initially) and control of `findaua.am`. Read `LAUNCH_RUNBOOK.md` fully.
2. Create Cloudflare proxied DNS and restrict the provider's origin firewall to Cloudflare's currently published IP ranges. Enable HTTPS Full (strict), WAF and relevant challenge/rate rules.
3. Set up a verified sending domain and working transaction-email API. Leave `FINDAUA_SIGNUP_MODE=closed` until live verification works, then switch to `verified`.
4. Upload this ZIP, unzip, install Docker Engine/Compose, create `.env` from `.env.example`, and `docker compose up -d --build`. Confirm `docker compose ps` shows the backend as **healthy** and the Caddy proxy is running.
5. Create the single admin with its authenticator and run `docker compose exec -T findaua node preflight.mjs` until all blockers clear.
6. Configure encrypted daily rclone backups and monitoring; execute and **restore** a test backup. Test 50 users on **staging data**, not real student accounts. Confirm email verification, photo privacy, reports/admin controls and mobile login on physical devices.
7. Only then invite students. No default admin password, student accounts, API credentials, private `.env`, or live database is included in this ZIP.

## Known limits and operational risks

- Quotas and app rate buckets are local to one Node process; Cloudflare handles edge abuse, but distributed bot protection requires real WAF rules.
- SQLite synchronous transactions are tested at the requested scale, not for many thousands of concurrent active students.
- Search uses case-insensitive substring matching server-side; advanced fuzzy ranking on the browser is not guaranteed across all pages.
- Admin audit currently retains the entire append-only log in SQLite, but the interface shows recent items. Message discussions return the newest 150 messages; older messages remain stored but there is no historical-chat pagination in the current interface.
- The public page lists organizer and attendee names. This is deliberately disclosed at verified registration, but the owner must set up an actual privacy-policy workflow for complaints, media consent and deletion requests.
- No website is 100% secure. This is a tested student-project release, not a security certification.
