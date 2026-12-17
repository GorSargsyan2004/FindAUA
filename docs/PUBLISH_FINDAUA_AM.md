# Publish findaua.am

This release supersedes the older publishing guide. Read **LAUNCH_RUNBOOK.md** for the actual end-to-end domain, Cloudflare, provider firewall, TLS, verified email, admin 2FA, backups, monitoring and launch tests.

Production signup is **closed by default**. Configure verified email delivery, change to `FINDAUA_SIGNUP_MODE=verified`, and run `docker compose exec -T findaua node preflight.mjs` before inviting students. Do not use `format-only` for verified public enrollment.
