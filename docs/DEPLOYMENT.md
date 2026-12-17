# FindAUA v6 deployment

This document replaces obsolete V4.x guidance. Read **`LAUNCH_RUNBOOK.md`** for all actual configuration: Cloudflare-proxied DNS, origin-only firewall, Docker and Caddy, email-code signup, admin 2FA, signed-in sessions, SSL/TLS, backups and monitoring.

Do not use the earlier format-only setup for a verified public launch. The release is designed to **fail closed**: `.env.example` starts with signups disabled, and `node preflight.mjs` identifies missing mail delivery and administrator setup. Live DNS, certificates, email delivery, cloud firewall, automated offsite backup, and actual VPS load must be verified by the owner.


**v7.2:** no npm dependencies or lockfile; Docker runs the Node server directly. Read `V7_2_STARTUP_AND_SECURITY.md` and check Docker's Host-aware health status after launching.
