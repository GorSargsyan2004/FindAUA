# FindAUA v7.2 — no-install startup release (25 October 2026)

## What changed

- Removed **Sharp** and all third-party npm runtime dependencies. Deleted the broken `package-lock.json`.
- The Windows launcher runs **Node.js 22.13+** directly. There is **no npm install** on first launch, no native add-on, and no internet download.
- `Dockerfile` starts the app directly without npm install. CI runs Linux/Windows tests and builds the Docker image.
- Photos, public/private gallery visibility, participant consent, moderation, quotas, backups and rating flows remain.
- Browsers already re-encode selected JPEG/PNG/WebP photos to JPEG with canvas; the backend checks JPEG segments and dimensions, strips EXIF/GPS/XMP, comments and other application metadata. Uploaded images are stored outside the webroot with a fixed `image/jpeg` response and `nosniff` headers.

## Important security tradeoff

**This version does not fully decode JPEG image pixels on the server.** Structural marker checking and metadata removal **are not equivalent to the full decode/re-encode validation** provided by Sharp in v7.0. A deliberately malformed JPEG that has plausible headers/scans might pass structural validation. Do not describe this as equivalent security. The browser normally re-encodes photos before upload, but hostile clients can bypass browser validation. If an untrusted public upload population grows substantially, consider deploying a separate isolated image-processing service on the VPS, without making Windows local startup depend on native libraries.

## How to run

Double-click `START_FINDAUA.bat`, or run `node server.mjs` from inside the extracted `FindAUA` folder. Requires Node.js >=22.13.0. Open http://localhost:5173. There are **zero installable npm dependencies**.

## What was tested in v7.2

- 59 Node functional/security tests, including metadata stripping and malformed JPEG rejection.
- Local 200-account / 50 concurrent active user test: messages, event joins, 50 JPEG uploads, and 150 guest requests, with no request errors.
- Node syntax checks on server, security helpers and UI script.
- Clean package review without node_modules, credentials, real student data, or a database.

Tests were run on Linux; a **Windows double-click smoke test** and a Docker/Caddy deployment still need to be performed on the relevant system. Neither has been independently verified in this environment. Live Cloudflare, verified email delivery, administrator TOTP setup, offsite backups and live HTTPS are still deployment tasks. This is a staging-ready build, not a claim of a production security audit.

## Local startup troubleshooting

See `WINDOWS_START.md`. If the launcher still disappears, open a Command Prompt in the FindAUA folder and type `node server.mjs`. This reports the actual error rather than hiding it.
