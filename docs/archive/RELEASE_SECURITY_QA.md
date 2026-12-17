> **HISTORICAL REPORT FOR OLDER VERSIONS.** Sharp and npm-install references below do **not** apply to FindAUA v7.2. See `V7_2_STARTUP_AND_SECURITY.md` for current release facts.

# FindAUA v7.0 Security and Release QA

## Implemented in source

- Exact existing feature set and simplified visual baseline retained.
- Account email ownership challenge (8-digit 10-minute code), password reset with session revocation; 2FA for the single administrator and eight-hour admin sessions.
- Cloudflare-only proxy configuration, trusted client-IP forwarding with Host check, HTTPS-only cookies in production, request limits and basic header hardening.
- Sharp decode/re-encode for JPEG photos, dimension/size limits and per-photo public visibility/consent checks.
- Automated encrypted offsite backup script, backup integrity check, retention and health alert template; privacy/support page.

## Reproducible automated evidence

- `npm test` covers pre-existing event, user, social, photo, rating and admin features plus verification, recovery, TOTP, spoofed IP/Host checks.
- `npm run test:load` simulates 200 accounts and 50 concurrent active users with images and chat.
- `node backup.mjs` and `node check-backup.mjs` verify a consistent database snapshot and file references.

- Isolated, script-injected browser layout checks at 320, 390, 768 and 1440 px passed without overflow or JavaScript errors. Direct localhost Chromium navigation is blocked in this environment.
- `sharp` is pinned in the deployable package to 0.34.1 (locked and tested locally); the available local test image processor is 0.34.1. Test once more after fresh npm installation on the actual VPS.

## Not completed without external accounts / infrastructure

- Live DNS, certificate issuance and Cloudflare WAF rules on your actual domain.
- Provider firewall origin-IP isolation and subsequent verification from outside Cloudflare.
- Resend domain verification, real `@edu.aua.am` inbox delivery, email-sending account approval.
- Offsite storage credentials and actual scheduled backup/monitor job execution on the VPS.
- Physical iOS/Android acceptance testing; an independent pentest and sustained VPS benchmark.

**Security assurance is not absolute.** A release archive is not a hosted or audited system. Complete `LAUNCH_RUNBOOK.md` before calling the platform publicly launch-ready.

## Final local benchmark (October 25, 2026)

Executed again after login/upload hardening. 200 temporary accounts registered; 50 student logins; 49 event joins; 50 messages; 50 simultaneous approximately 590 KiB JPEG uploads; 100 notification/gallery requests and 150 public feed requests all succeeded. Representative developer-host p95 times: login ~768 ms, joining ~79 ms, messages ~90 ms, JPEG uploads ~2939 ms, guest event reads ~61 ms. Test-end RSS ~282 MiB. No failed application requests in this test. The local environment had Sharp 0.34.1, and the lockfile pins 0.34.1. **Reproduce after a clean install on the real VPS.**


## v7 verification addendum

- 58 of 58 automated functional, admin, security, pagination, quota, migration and restore tests passed.
- Local 200-account/50-active workload passed including 50 uploads, 50 messages and 150 guest feed requests.
- Isolated browser tests at 320/390/768/1024/1440 pixels passed with pagination and guest-auth gating; direct navigation from Chromium was blocked by the test environment.
- Production health check tested: raw internal request is correctly rejected by Host validation; domain-aware `node:http` request is accepted.
- A clean `npm ci --dry-run` validated the dependency lockfile structure; actual internet download, Docker build and Caddy validation must run on staging or through CI.
- The locked Sharp version is **0.34.1** matching the image processor available to this local test environment. CI runs a fresh dependency audit; upgrade and relock if a high-severity advisory is reported.
