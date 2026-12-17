# FindAUA production launch checklist (owner actions required)

**Status of this ZIP:** app source and container configuration ready for deployment. Not yet registered, hosted, DNS-connected, verified by live email, or certified penetration-tested.

## 1. Domain and VPS

Obtain `findaua.com` if available; a suggested domain is not proof of purchase. Choose one Ubuntu 24.04 VPS (start around 2 dedicated vCPU / 4 GB RAM / 60+ GB SSD for application, rolling backups and photos) with provider firewall and enough disk space for photo growth. Install Docker Engine and Docker Compose from official documentation and patch the OS. Lock down SSH to your address, prefer SSH keys over passwords, disable root/password logins where practical, keep package updates applied.

## 2. Cloudflare, HTTPS and origin protection

- Add your domain to Cloudflare, switch the domain's authoritative nameservers at its registrar, then add an **orange-cloud proxied A record** (`@` → VPS IPv4). Don't expose a DNS-only subdomain pointing to the same origin.
- Set SSL/TLS mode to **Full (strict)**. Caddy obtains a trusted certificate for the origin. Allow initial certificate issuance, check HTTPS from external mobile data.
- At the **VPS provider firewall**, allow TCP 80/443 **only** from the currently documented Cloudflare IPv4/IPv6 ranges; allow SSH only from your management IP. Caddy also rejects non-Cloudflare source IPs as a second layer. Update the CIDR list when Cloudflare changes it: https://www.cloudflare.com/ips/ . Merely enabling the orange cloud without firewall restrictions is NOT sufficient to prevent direct-origin attacks.
- The Docker app has only an internal `expose: 5173`, never a public `ports` mapping. Its private Caddy upstream overwrites `X-Real-IP` with Cloudflare-validated visitor IP; don't expose the backend TCP port or enable trust proxy when running it directly on an untrusted network.
- In Cloudflare enable WAF managed rules and appropriate bot checks. Add targeted rate limits/challenges on authentication and expensive API requests, not a blanket block on campus shared IPs. Test campus Wi-Fi. Cloudflare controls and quotas are plan-dependent and **must be configured in your Cloudflare account**.

## 3. Student signup format and password recovery (v7.7)

The site supports `name_surname@edu.aua.am` registrations without email ownership verification or verification badges. This increases impersonation risk; consider invitation controls or ownership verification before a wider public launch.

- Confirm you own `findaua.com` and configure the sender domain with your transactional email provider. Add SPF/DKIM records required by that provider.
- Keep `FINDAUA_SIGNUP_MODE=closed` during staging. When the real-server checks pass, explicitly switch to `FINDAUA_SIGNUP_MODE=format-only`.
- Configure `FINDAUA_EMAIL_API_KEY` and `FINDAUA_EMAIL_FROM`; **these are required for forgot-password recovery**, not registration.
- Test a real eight-digit password-reset email, and verify that the old login cookie is invalidated after a reset.
- Existing account emails from older releases continue to work for sign-in and password recovery; the stricter `name_surname` syntax is enforced only for NEW registrations.

## 4. Deploy

Upload the ZIP to the VPS and extract, retaining exactly one `FindAUA/` directory. From that directory:

```bash
cp .env.example .env
nano .env
chmod 600 .env
sudo docker compose config
sudo docker compose up -d --build
sudo docker compose ps
sudo docker compose logs --tail=80 findaua
sudo docker compose logs --tail=80 caddy
curl -fsS https://findaua.com/api/health
```

Expected `/api/health`: `{"ok":true,"service":"FindAUA"}`. Database files and uploaded photos persist in the named Docker volume `findaua_data`. Never delete named volumes during routine upgrades. Back up before deployments or migration; do not point load tests at live student accounts.

Create the unique admin and authenticator as in `ADMIN_SETUP.md`:

```bash
sudo docker compose exec -it findaua node create-admin.mjs yourname@edu.aua.am
sudo docker compose exec -T findaua node preflight.mjs
```

A passing preflight validates application settings and the local DB; it does **not** prove real internet routing, Cloudflare WAF effectiveness, live email delivery or offsite backups.

## 5. Scheduled backups and notifications

- Install **rclone** on the host and configure a remote of type `crypt`, backed by a separate cloud bucket or storage account. Set `FINDAUA_RCLONE_REMOTE=YOUR_CRYPT_REMOTE:findaua` in a private root-only environment for the scheduled job. Run `scripts/backup-offsite.sh` manually once and ensure it exits 0; verify an encrypted remote object exists and recover the archive to a *temporary* location.
- Schedule the script on the VPS each day, e.g. at 03:00 local server time via root cron or a systemd timer. The script exports a consistent SQLite snapshot and referenced photos, verifies its integrity, sends an encrypted archive offsite, keeps 30 days offsite and one day of local backup history. Do not configure the cron job until the crypt remote and credentials work.
- Run `node check-backup.mjs /path/to/extracted/backup-folder` on a restored *copy* monthly. Make sure the copied database opens and its referenced photos exist. Check backup job logs.
- Schedule `scripts/health-check.sh` and `scripts/host-check.sh` periodically (5 minutes is a reasonable interval), set `FINDAUA_HEALTH_URL=https://findaua.com/api/health` and optionally a private `FINDAUA_ALERT_WEBHOOK` for outage alerts. Monitor disk space, CPU, memory, login abuse, upload errors and Docker logs. A paid/third-party uptime monitor is optional.

## 6. Manual launch acceptance

With real test accounts and two devices/networks, verify guest feed and public names, format-only signup without verification badges, password recovery, normal admin login with second-step authenticator, approved and open events, caps and waitlists, Quick Meetups, discussion refresh, saving events, photo public/private behavior, likes/comments, reports/admin notifications, warning/restriction, rating deletion/reset, blocked accounts, admin removal of photos/group messages/comments with an audit trail, and admin TOTP. Confirm normal students cannot access `/api/admin/*`. Check mobile layouts at 320/390/768px and desktop at 1440px. Check TLS certificate, security headers, HTTPS cookie, and that direct-origin access is blocked externally.

FindAUA v7.2 has no third-party runtime npm dependencies. Keep the Node.js 22 runtime and Caddy Docker image patched; periodically review security advisories. Repeat **50-user staging load testing** on a non-production copy on this VPS. Measure p95 responses, memory, CPU, disk and image uploads. Functional tests and a fast developer machine are not guarantees of sustained live capacity.

## 7. Operations and incident procedure

For a breach or suspected admin compromise: disable registration if necessary, revoke admin sessions by re-running admin setup, rotate passwords/authenticator keys and email API secrets, review admin logs and reports, and restore a known-good backup if required. For reported photos or bullying, use the Admin Center and respond through `findauahelp@gmail.com`. Public launch is the owner's decision after completing these steps; none can be remotely performed merely by including code in the ZIP.
