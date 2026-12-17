# Deploy v7.12 to the existing OVH VPS (findaua.com)

This release contains the complete updated app; no need to deploy intermediate versions. It does not contain `.env`, live database, photo uploads, or secrets.

1. On your Windows computer, open PowerShell in the folder containing the ZIP and run:

   ```powershell
   scp ".\FindAUA_v7_12_Mobile_Date_Time_Pickers.zip" ubuntu@54.37.10.5:~/
   ssh ubuntu@54.37.10.5
   ```

2. On your VPS find and enter the existing Compose project folder:

   ```bash
   find ~ -maxdepth 4 -name compose.yaml -print
   cd /path/to/YOUR_EXISTING/FindAUA
   ls -la compose.yaml .env
   sudo docker compose ps
   ```

3. Back up the data volume and verify the backup exists; ideally retain a tested, off-server backup of live data and photo uploads:

   ```bash
   sudo docker compose exec -T findaua node backup.mjs
   ```

4. In that existing Compose folder, update app files and rebuild only the Node service:

   ```bash
   mkdir -p /tmp/findaua-v712-release
   unzip -oq "$HOME/FindAUA_v7_12_Mobile_Date_Time_Pickers.zip" -d /tmp/findaua-v712-release
   cp -a /tmp/findaua-v712-release/FindAUA/. .
   sudo docker compose up -d --build --no-deps findaua
   sudo docker compose ps
   sudo docker compose exec -T findaua node -p "require('./package.json').version"
   ```

   The version should be `7.12.0`. Test sign-in, new standard event date/time selection on phone, repeat days, Quick Meetup, Campus Moments, and existing user data.

**Do not run** `docker compose down -v`, `docker volume prune`, or delete the live data directory. Do not overwrite `.env`. App changes go live after the container is healthy; DNS does not need to be changed for routine code updates.
