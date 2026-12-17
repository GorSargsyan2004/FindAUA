<div align="center">

# FindAUA

**Campus Events, Study Groups, Quick Meetups & Campus Moments for the American University of Armenia (`findaua.com`)**

[![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![SQLite WAL](https://img.shields.io/badge/SQLite-WAL%20Built--in-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20npm%20packages-2EA043)](#project-structure)
[![Cloudflare Tunnel](https://img.shields.io/badge/Cloudflare-Tunnel-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![License: Proprietary](https://img.shields.io/badge/License-All%20Rights%20Reserved-D92D20)](#license--copyright)

An independent, student-built campus platform (`v8.0.18`) for AUA students — featuring a public guest Discover feed, Study and Social events, Quick Meetups, join approvals/caps/waitlists, event discussion chat, saved events, private notifications, anonymous 1–10 participant ratings, Campus Moments with consent-controlled visibility and daily Moment of the Day ranking, account blocking/reporting, and a TOTP-protected Admin Center.

[Project Structure](#project-structure) • [Quick Start](#quick-start-self-hosted-with-cloudflare-tunnel) • [Makefile Commands](#makefile-commands) • [Backups & Recovery](#automated-hourly-backups--recovery) • [Security](#security-architecture) • [License](#license--copyright)

</div>

---

> **Disclaimer:** FindAUA is an independent student project and is not official AUA authentication or enrollment verification. Built with **zero external npm dependencies** on Node.js 22 (`node:sqlite` WAL) and deployed with **zero exposed host ports** via Docker Compose + Cloudflare Tunnel (`cloudflared`).

---

## Project Structure

```text
FindAUA/
├── server.mjs               # HTTP API, SQLite WAL schema/migrations, static file server
├── security.mjs             # Trusted proxy IP resolution, TOTP 2FA, JPEG sanitizer, email delivery
├── compose.yaml             # Hardened Docker Compose stack (findaua + cloudflared tunnel)
├── Dockerfile               # Minimal Node 22-bookworm-slim production image
├── Makefile                 # Server lifecycle, backups, testing, and ops shortcuts
├── package.json             # Zero-dependency manifest & Node scripts
├── .env.example             # Environment configuration template
├── backup.mjs               # Consistent online SQLite + referenced photo snapshot
├── check-backup.mjs         # Offline SQLite integrity & photo reference verifier
├── restore-backup.mjs       # Validated offline restore to a fresh data directory
├── prune-backups.mjs        # Internal container snapshot pruner
├── storage-audit.mjs        # Read-only photo reference & byte-size audit
├── preflight.mjs            # Production configuration & database readiness check
├── create-admin.mjs         # Interactive primary administrator + TOTP 2FA bootstrap
├── email-delivery-check.mjs # Manual opt-in Resend email delivery test
├── public/                  # Frontend SPA (index.html, app.js, styles.css, privacy.html, assets/)
├── scripts/
│   ├── backup-hourly.sh     # Hourly verified backup to ./backup/ (max 50 files rotation)
│   ├── restore-from-archive.sh # Restores a compressed backup archive cleanly into findaua_data
│   ├── restore-new-server.sh   # Restores an extracted backup folder into a fresh volume
│   ├── backup-offsite.sh    # Optional encrypted rclone off-server backup helper
│   ├── health-check.sh      # HTTPS /api/health probe with optional webhook alert
│   ├── host-check.sh        # Disk / RAM / CPU load monitor with optional webhook alert
│   └── windows/             # Local Windows Node 22 launcher scripts
├── backup/                  # Local compressed hourly backups (gitignored, max 50 files)
├── tests/                   # 130+ functional, security, markup, and load tests
└── docs/                    # Active operational runbooks (+ docs/archive/ historical notes)
```

---

## Quick Start (Self-Hosted with Cloudflare Tunnel)

No router port-forwarding or public inbound ports (`80`/`443`/`5173`) are required.

1. **Create your `.env` file:**
   ```bash
   make init
   ```
   Edit `.env` and fill in:
   - `FINDAUA_DOMAIN` — your domain (e.g. `findaua.com`, without `https://`)
   - `CLOUDFLARE_TUNNEL_TOKEN` — token from **Cloudflare Zero Trust → Networks → Tunnels**
   - `FINDAUA_EMAIL_API_KEY` & `FINDAUA_EMAIL_FROM` — verified Resend credentials for password reset / profile verification
   - `FINDAUA_SIGNUP_MODE` — `closed` while validating, `format-only` when open for student registration

2. **Route your Cloudflare Tunnel:**
   In Cloudflare Zero Trust → your tunnel → **Routes → Published application**, point your domain (and optionally `www.<domain>`, which automatically 301-redirects to the root domain) to:
   - **Service URL:** `http://findaua:5173`

3. **Start the stack & enable hourly backups:**
   ```bash
   make run
   make cron-install
   make health
   ```

4. **Check production readiness:**
   ```bash
   make preflight
   make audit
   ```

---

## `Makefile` Commands

Run `make` or `make help` at any time to see all available commands:

| Command | Description |
| :--- | :--- |
| `make run` (`up` / `start`) | Build if needed and start `findaua_app` and `findaua_cloudflare_tunnel` |
| `make stop` (`down`) | Gracefully stop containers (checkpoints SQLite WAL cleanly on `SIGTERM`) |
| `make restart` | Restart running containers |
| `make rebuild` | Force clean Docker image rebuild (`--no-cache`) and recreate containers |
| `make status` (`ps`) | Show container status and Docker health state |
| `make health` | Probe both local (`127.0.0.1:5173`) and public (`https://$FINDAUA_DOMAIN`) `/api/health` |
| `make logs` / `logs-app` / `logs-tunnel` | Stream live container logs |
| `make backup` | Take a verified snapshot into `./backup/` and enforce the 50-file cap |
| `make backup-list` | Show all compressed backups in `./backup/` and current count (`X / 50`) |
| `make restore FILE=backup/...tar.gz` | Stop app, recreate empty volume, verify & restore archive, and restart |
| `make cron-install` / `cron-status` / `cron-remove` | Manage the hourly host cron job for `./backup/` |
| `make preflight` | Run production configuration and database checks |
| `make audit` | Run read-only photo storage integrity check |
| `make create-admin EMAIL=...` | Interactively configure/rotate primary admin credentials and TOTP 2FA |
| `make test` | Run full syntax checks and all functional + security tests in Node 22 Docker |
| `make test-security` | Run the security test suite (`tests/security.test.mjs`) in Node 22 Docker |
| `make test-load` | Run the 200-account / 50-active-user load benchmark in Node 22 Docker |
| `make clean` | Prune dangling Docker images and build caches |

---

## Automated Hourly Backups & Recovery

- **Location:** `./backup/` (automatically excluded in `.gitignore` and `.dockerignore`).
- **Schedule:** `make cron-install` registers an hourly cron job (`0 * * * *`) that runs `scripts/backup-hourly.sh`.
- **Consistency & Integrity:** Every hourly run takes an online SQLite backup (`node backup.mjs`) plus all referenced photos, validates SQLite integrity and every photo file (`node check-backup.mjs`), writes the `.tar.gz` atomically, and prunes old snapshots inside the Docker volume.
- **Rotation Limit:** Strictly retains at most **50** compressed `.tar.gz` archives (`FINDAUA_MAX_BACKUPS=50`); once exceeded, the oldest archives are automatically deleted.
- **One-Command Restore:**
  ```bash
  make restore FILE=backup/findaua-YYYY-MM-DDTHH-MM-SS-MMMZ.tar.gz
  ```

---

## Security Architecture

- **Zero Exposed Public Ports:** `findaua_app` binds only to `127.0.0.1:5173` on the host; all public HTTPS traffic enters exclusively via the outbound-only `cloudflared` tunnel.
- **Container Hardening:** Runs as non-root `node` user with a `read_only: true` root filesystem, `no-new-privileges:true`, and a bounded `/tmp` `tmpfs` (only `/app/data` is writable).
- **Accurate Per-Visitor Rate Limiting:** When `FINDAUA_TRUST_PROXY=true`, `security.mjs` extracts real client IPs from `CF-Connecting-IP` (falling back to `X-Real-IP`) and rejects spoofed headers when `FINDAUA_TRUST_PROXY` is disabled.
- **Strict Host & Security Headers:** Enforces exact `FINDAUA_DOMAIN` host matching (with safe `301` redirect from `www.<domain>` and `421` rejection for unknown hosts), `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `SameSite=Lax; HttpOnly; Secure` session cookies, and JSON `Origin` checks on writes.
- **Authentication & Media Safety:** Salted `scrypt` password hashes, 8-digit emailed recovery codes that revoke all existing sessions on reset, TOTP 2FA for administrators, and dependency-free structural JPEG validation + EXIF/GPS/XMP metadata stripping (`sanitizeJpeg`).

---

## Documentation

- [docs/ADMIN_SETUP.md](docs/ADMIN_SETUP.md) — Administrator setup and TOTP 2FA enrollment
- [docs/START_NEW_SERVER.md](docs/START_NEW_SERVER.md) — Server migration and encrypted restore procedure
- [docs/LAUNCH_RUNBOOK.md](docs/LAUNCH_RUNBOOK.md) — Launch checklist and external verification steps
- [docs/SCALE_AND_CAPACITY.md](docs/SCALE_AND_CAPACITY.md) — Capacity notes and load benchmark reference
- [docs/archive/](docs/archive/) — Historical release notes, changelogs, and QA reports

Contact: **findauahelp@gmail.com**

---

## License & Copyright

**PROPRIETARY LICENSE — ALL RIGHTS RESERVED**

**Copyright © 2026 Gor Sargsyan. All Rights Reserved.**

See [`LICENSE`](LICENSE) for the full legal terms. Viewing the source code in this repository grants **no license, title, or permission** of any kind. Without the prior, express, written permission signed by **Gor Sargsyan**, you may **NOT**:

- Copy, clone for reuse/deployment, mirror, or reproduce this project or any file within it;
- Modify, adapt, rebrand, restyle, translate, refactor, or create **derivative works** — **even with minor, cosmetic, or substantial modifications**;
- Host, distribute, sublicense, publish, or operate any replica or modified instance for personal, academic, or commercial use.

All unauthorized copying, modified ("copy-paste with changes") redistribution, or deployment is strictly prohibited.
