# Updating the existing FindAUA VPS from 7.8 to 7.9

Do not create a new Docker Compose project or remove named volumes. Find the **existing** directory that currently contains `compose.yaml` and `.env`, and work inside that directory. The live Compose service is `findaua`, and the existing container was named `findaua-findaua-1`.

1. Copy `FindAUA_v7_9_Events_Moments_Refinement.zip` from your PC to the VPS:

   Windows PowerShell:
   ```powershell
   scp ".\FindAUA_v7_9_Events_Moments_Refinement.zip" ubuntu@54.37.10.5:~/
   ssh ubuntu@54.37.10.5
   ```

2. On the VPS, locate your existing project if needed:

   ```bash
   find ~ -maxdepth 4 -name compose.yaml -print
   ```

   `cd` into the directory printed for your CURRENT FindAUA installation and verify with `pwd`, `ls -la compose.yaml .env`, and `sudo docker compose ps`. Do not substitute a new directory.

3. Make a database-and-photos backup **before updating code**:

   ```bash
   sudo docker compose exec -T findaua node backup.mjs
   ```

   Record the printed backup folder. This backup lives in the persistent volume; also copy it to private off-server storage as soon as practical. Never publish a database backup.

4. From the same existing project directory, extract the update into a temporary folder and copy application files over the current project. `.env` and the live data directory are intentionally absent from the update ZIP:

   ```bash
   mkdir -p /tmp/findaua-v79-release
   unzip -oq "$HOME/FindAUA_v7_9_Events_Moments_Refinement.zip" -d /tmp/findaua-v79-release
   cp -a /tmp/findaua-v79-release/FindAUA/. .
   ```

   If `unzip` is not installed, use `python3 -m zipfile -e "$HOME/FindAUA_v7_9_Events_Moments_Refinement.zip" /tmp/findaua-v79-release` instead.

5. Rebuild and replace **only the existing FindAUA application container**:

   ```bash
   sudo docker compose up -d --build --no-deps findaua
   sudo docker compose ps
   sudo docker compose exec -T findaua node -p "require('./package.json').version"
   ```

   Expected version: `7.9.0`. Caddy and its volumes remain untouched. Wait for the FindAUA app service to show `healthy`, then load `https://findaua.com` from a working network and test both a regular member and Admin Center account.

6. After deployment, verify new-event location choices, a nonmember viewing event details, photo owner Delete, admin All Campus Moments photos and image previews. If the website fails, inspect:

   ```bash
   sudo docker compose logs --tail=120 findaua
   ```

If a rollback is needed, restore only the v7.8 application files into the **same existing** project directory, then rebuild the `findaua` service. Keep the data volume untouched. The 7.9 changes do not require a destructive database migration.
