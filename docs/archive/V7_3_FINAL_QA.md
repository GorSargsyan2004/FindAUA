# FindAUA v7.3 — Final code and validation report

Baseline: FindAUA v7.2, no-install Node.js 22.13+ startup. Version 7.3 preserves existing page layout, Study/Social/Quick events, approvals, waitlists, chats, photo consent, ratings and original protected admin controls.

## Changed in v7.3
- Immediate signup for `@edu.aua.am`, email remains marked Unverified until confirmed with a time-limited eight-digit code sent through the configured transaction-email provider. All student activities remain enabled for unverified accounts. Verification is **email ownership**, not university enrollment or trustworthiness. Prior accounts migrate as Unverified by default to avoid falsely asserting past verification.
- Code-based forgot-password flow retained, including session invalidation after resetting password. It REQUIRES configured real outbound email credentials in production.
- No visible separate Administrator sign-in. The owner uses the normal login, receives a second authenticator-code step only after a valid password, and is required to use TOTP in production.
- Removed the large public-name acknowledgement on registration; the Privacy policy remains published. Individual photo consent remains mandatory.
- Admin Center now searches/inspects all uploaded photos, event discussion messages and photo comments. It can permanently remove individual items with a reason, notify the author and write audit logs, as well as handle reports of those items. The existing owner-only controls (warnings, posting restrictions, rating reset/removal, event/account removal) remain.
- Added independent content-posting suspension for abuse of photos, comments or group chat, while preserving existing event-creation restriction.
- No-store headers on photo responses so removed content is not freshly served from ordinary caches. No npm installation or Sharp library.
- Extended reporting to individual group messages and photo comments with member-access checks.
- Existing migrations remain additive; no database resets.

## What was tested locally
- `node --test tests/*.test.mjs`: **63/63 automated tests passed**, including old functionality, new verification, login 2FA, admin permissions, message/comment/photo removal, reporting, privacy and legacy migration, database backup and restore.
- `node tests/load-50.mjs`: PASS with 200 registrations, 50 concurrent logins, 49 event joins, 50 messages, 50 JPEG uploads, 50 gallery/notification readers and 150 guest feed requests on one IP.
- `python tests/browser-isolated.py`: isolated guest responsive/interaction checks at 320,390,768,1024,1440px, no page errors or horizontal overflow.
- `python tests/browser-verification-admin.py`: isolated signup/standard sign-in/TOTP/profile-status/moderation UI checks at 320,390,768,1440px, no page errors or overflow.
- Server direct startup, health and static page smoke checked.

## Before real students access production
- This is a validated CODE RELEASE, not a live deployment or certification. Confirm real email delivery to AUA addresses, email sender DNS SPF/DKIM, owner TOTP enrollment, working password recovery, correct DNS/TLS, Cloudflare origin filtering, offserver backups, monitoring and real VPS load/penetration checks. Signups stay closed by default until configured.
- Unverified accounts are vulnerable to impersonation using someone else's AUA-looking email. The mark is meant to disclose the limitation, **not** prevent it; admin moderation and password reset cannot entirely eliminate malicious registration.
- Without full server-side JPEG pixel decoding, JPEG structural checks and metadata stripping are less strong than a mature decoding library. Admin removal/reporting/quotas help but cannot guarantee safety.
- Moderator access to group messages/photo comments is disclosed in the Privacy policy. Only the operator should have admin access.
- Tests run locally are neither an independent security audit nor proof of capacity on the future VPS.

Keep all `.env` keys, admin secrets, and database content out of the public ZIP. See `LAUNCH_RUNBOOK.md` for Stage 3 deployment.
