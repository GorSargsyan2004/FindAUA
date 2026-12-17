# FindAUA v8.0.18 — new server migration

**Start here.** This package contains the full v8.0.18 application, not an incremental patch. The application files and database schema are unchanged from the recovered v8.0.18 release. The deployment configuration is adapted for a new hostname. Older deployment notes in this folder are historical; use this guide instead.

## 1. Choose the new server and domain

Use a fresh Ubuntu 24.04 LTS VPS (2 vCPU, 4 GB RAM and 40+ GB disk are a reasonable starting point, not a guaranteed capacity). Obtain a public IPv4 address, SSH access and ownership of the desired .am domain. `findaua.am` is an example, not a claim that it is available or registered. Replace `NEW_IP`, `NEW_USER`, and `findaua.am` with your actual values everywhere. Do not point DNS at the old VPS.

For a simple direct HTTPS deployment, create an A record for the root hostname pointing to NEW_IP. Add an AAAA record only if IPv6 is correctly configured on the new VPS. If you use Cloudflare DNS, set the record to **DNS only** (gray cloud). This package's default Caddyfile uses direct client connections; do not use it behind a CDN/proxy without adapting trusted IP configuration. Open TCP 80 and 443 in the hosting provider firewall, keep SSH accessible (preferably restricted to your IP), optionally UDP 443 for HTTP/3. Do not expose port 5173 or Docker. Caddy will obtain and renew HTTPS certificates automatically once DNS and ports are ready. The old Cloudflare-only Caddyfile is saved as `Caddyfile.cloudflare` for a later controlled setup; it is not the active configuration. Direct mode does not provide Cloudflare WAF/DDoS protection.

References: https://docs.docker.com/engine/install/ubuntu/ and https://caddyserver.com/docs/automatic-https

## 2. Install software on the fresh Ubuntu VPS

SSH from Windows PowerShell: `ssh NEW_USER@NEW_IP`.

On a fresh Ubuntu host with no conflicting Docker packages, install Docker from its official apt repository:

```bash
sudo apt update
sudo apt install -y ca-certificates curl unzip gnupg
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: %s\nComponents: stable\nArchitectures: %s\nSigned-By: /etc/apt/keyrings/docker.asc\n' "${UBUNTU_CODENAME:-$VERSION_CODENAME}" "$(dpkg --print-architecture)" | sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker compose version
```

If Docker is already installed, check `sudo docker compose version` instead of reinstalling. Use the official docs for a different OS or conflicting packages. Node.js does not need to be installed on the VPS host.

## 3. Upload and configure the website

In Windows PowerShell, download the migration ZIP to Downloads and run (replace NEW_USER and NEW_IP):

```powershell
scp "$env:USERPROFILE\Downloads\FindAUA_v8_0_18_AM_Migration.zip" NEW_USER@NEW_IP:~/
ssh NEW_USER@NEW_IP
```

On Ubuntu, extract into a **new** directory (stop if ~/FindAUA already exists):

```bash
cd ~
unzip -t FindAUA_v8_0_18_AM_Migration.zip
unzip -q FindAUA_v8_0_18_AM_Migration.zip
cd ~/FindAUA
umask 077
cp .env.example .env
chmod 600 .env
nano .env
```

Set FINDAUA_DOMAIN to your actual new hostname. Leave FINDAUA_SIGNUP_MODE=closed until validation. Put your Resend API key and verified sender address in .env privately. The original sender may still work if you control it and it remains verified; otherwise verify the new sending domain with Resend and configure its required DNS records. Never send the .env contents or private keys in chat. Save with Ctrl+O, Enter, Ctrl+X. Build: `sudo docker compose build findaua`.

## 4. Restore data BEFORE the first startup (recommended)

**The source ZIP contains no real student database, photo uploads, credentials, or old server backups.** Starting it alone creates a new empty database. The latest documented old-server backup was 24 Nov 2026 and had 44 referenced photos; we do not have its bytes or confirmation that it was copied off-server. Look on your PC, encrypted backup storage (rclone), or ask the old provider to recover the disk/snapshot. The latest backup you actually possess determines the recovered accounts, events, chats, likes, ratings, giveaway entries, admin accounts, and photos. Data created after that backup is not recovered.

If you have an encrypted `FindAUA_Pre_v817_Data.tar.gz.gpg` or another newer backup, upload it to the new VPS from Windows (substitute the actual filename):

```powershell
scp "$env:USERPROFILE\Downloads\YOUR_BACKUP.tar.gz.gpg" NEW_USER@NEW_IP:~/
```

On Ubuntu, decrypt **only a trusted backup you own** into a private recovery folder. Do not extract an untrusted archive. The password is entered locally; it is never sent to ChatGPT.

```bash
umask 077
mkdir -m 700 ~/findaua-recovery
cd ~/findaua-recovery
gpg --output snapshot.tar.gz --decrypt ~/YOUR_BACKUP.tar.gz.gpg
tar -tzf snapshot.tar.gz | head -30
tar -xzf snapshot.tar.gz
find "$PWD" -type f -name findaua.sqlite
```

Find the directory containing `findaua.sqlite` and `uploads/`. Use its **actual absolute path**, not the archive path, in the command below. The helper refuses to restore into a nonempty data volume or while the application is running. It validates database integrity, foreign keys and referenced photos, then sets Docker runtime ownership. Do not initialize a blank database first.

```bash
cd ~/FindAUA
sudo bash scripts/restore-new-server.sh /home/NEW_USER/findaua-recovery/findaua-REPLACE_WITH_BACKUP_TIMESTAMP
```

Expected: `Verified SQLite integrity, foreign keys, and ... referenced photos`, `VALID backup`, and `Verified restore complete`. If validation fails, STOP. Do not delete a volume or overwrite a live database to work around it. Keep the encrypted original offline. If the old host is still recoverable, use its existing `backup.mjs` and `check-backup.mjs` to create a final consistent snapshot rather than copying a running SQLite file without its WAL.

If no backup can be recovered, a fresh launch is possible but **all prior accounts and content will be absent**. Proceed to Step 5 only if you accept that outcome. Do not misrepresent an empty launch as a recovered database.

## 5. Start the website and validate HTTPS

```bash
cd ~/FindAUA
sudo docker compose up -d --build
sudo docker compose ps
sudo docker compose logs --tail=50 findaua caddy
```

Replace the example hostname below with the domain you own:

```bash
curl -fsS https://findaua.am/api/health
curl -fsSL https://findaua.am/ | grep '8.0.18-discover-actions'
curl -fsS -o /dev/null -w 'Events: HTTP %{http_code}\n' https://findaua.am/api/public/events
curl -fsS -o /dev/null -w 'Moments: HTTP %{http_code}\n' https://findaua.am/api/public/moments
sudo docker compose exec -T findaua node -p "require('./package.json').version"
```

Expected: health ok, two API HTTP 200 responses, asset token 8.0.18-discover-actions, version 8.0.18, app healthy. If Caddy cannot obtain TLS, check DNS and port 80/443 connectivity. Do not bypass HTTPS certificate validation. The domain name must match FINDAUA_DOMAIN exactly.

## 6. Admin, emails and reopening registration

If you restored the original database, log in with your existing administrator credentials and authenticator. Do not re-run create-admin unnecessarily; it rotates the owner credentials/TOTP and removes ratings involving that account. All users must sign in again because their old-domain cookies do not transfer.

For a deliberately empty launch only, create the first admin after startup:

```bash
sudo docker compose exec -it findaua node create-admin.mjs YOUR_EMAIL@edu.aua.am
```

Enroll the displayed TOTP secret privately. Check actual registration, verification email and password recovery on a real test inbox. When ready, change FINDAUA_SIGNUP_MODE in .env to `format-only` (AUA email-format validation is not proof of ownership; profile verification is separate). Apply changes via `sudo docker compose up -d --force-recreate findaua`, then run `sudo docker compose exec -T findaua node preflight.mjs`. Do not announce launch until blockers are resolved. Verify real account counts, original photos, event history, chat, live updates, notifications, moderation and the partner card. Update partner links, Instagram bio, QR codes and other old URLs. Redirect the old .com only if you still control that domain and can configure its DNS/hosting.

## 7. Backup and ongoing maintenance

```bash
sudo docker compose exec -T findaua node backup.mjs
BACKUP=$(sudo docker compose exec -T findaua sh -c 'ls -dt /app/data/backups/findaua-* | head -n 1' | tr -d '\r')
sudo docker compose exec -T findaua node check-backup.mjs "$BACKUP"
```

Keep encrypted off-server copies and test recovery periodically. The supplied scripts/backup-offsite.sh requires an explicitly configured rclone crypt remote; it is not automatically scheduled on the new server. Never run docker compose down -v or docker volume prune on a production deployment. Clean up decrypted recovery copies securely once the restore has been verified and encrypted copies are available. Restrict backup access to the operator. Monitor disk/CPU/RAM, email delivery, security updates and HTTPS renewal. The old Cloudflare proxy configuration can be reinstated only after validating current Cloudflare CIDRs, origin protection, firewall and Full (strict) TLS; see historical LAUNCH_RUNBOOK.md, but follow current provider documentation.
