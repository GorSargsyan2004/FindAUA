# Deploy v7.11 to the existing FindAUA OVH VPS

Current known container names: `findaua-findaua-1` (Node app), `findaua-caddy-1` (proxy). This release does not contain live database, images, secrets or deployment environment configuration.

1. On your computer, upload `FindAUA_v7_11_Flexible_Dates_Social_Form.zip` via `scp` to `ubuntu@54.37.10.5:~/`.
2. SSH to `ubuntu@54.37.10.5` and locate the **existing** Compose project folder (`find ~ -maxdepth 4 -name compose.yaml -print`). `cd` to that directory, confirm with `ls -la compose.yaml .env` and `sudo docker compose ps`.
3. Back up persistent live data first: `sudo docker compose exec -T findaua node backup.mjs`. Check success and retain a verified off-server backup of the database and uploads.
4. In that same Compose directory:

   ```bash
   mkdir -p /tmp/findaua-v711-release
   unzip -oq "$HOME/FindAUA_v7_11_Flexible_Dates_Social_Form.zip" -d /tmp/findaua-v711-release
   cp -a /tmp/findaua-v711-release/FindAUA/. .
   sudo docker compose up -d --build --no-deps findaua
   sudo docker compose ps
   sudo docker compose exec -T findaua node -p "require('./package.json').version"
   ```

   Version must show `7.11.0`. Test the homepage, sign-in, regular events with sparse dates, Quick Meetups, admin photo listings and existing accounts.

5. After verification, an unused old ZIP or dangling Docker image can be cleaned up separately. **Never use `docker compose down -v` or `docker volume prune` to update**. Do not overwrite your `.env` with `.env.example` or manually delete the production data directory.

Note: Updating app files does not require changing DNS records or waiting for nameserver propagation; healthy Docker rebuilds normally appear as soon as the new container starts. Browser caching can sometimes require refresh.
