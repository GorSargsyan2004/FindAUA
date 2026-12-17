# Update the EXISTING live FindAUA installation to v7.10

This ZIP contains the full application and can replace v7.8 or v7.9 source in the existing Compose project. **Do not create a second Compose project or delete Docker volumes.** Existing student accounts, events, ratings and photos must remain in the existing persistent Docker storage.

### From Windows PowerShell

Run in the folder containing the downloaded ZIP:

```powershell
scp ".\FindAUA_v7_10_Scheduling_3_Day_Discovery.zip" ubuntu@54.37.10.5:~/
ssh ubuntu@54.37.10.5
```

### On the OVH server

1. Locate the folder used for the current live Compose deployment:

```bash
find ~ -maxdepth 4 -name compose.yaml -print
```

`cd` into the existing FindAUA Compose folder (the one with `compose.yaml` and your existing `.env`). Confirm:

```bash
pwd
ls -la compose.yaml .env
sudo docker compose ps
```

2. Back up the **current** live database and photos, and check the backup succeeded before continuing:

```bash
sudo docker compose exec -T findaua node backup.mjs
```

Make an additional private copy of the backup off the VPS when possible. **Never upload a backup to a publicly accessible folder.**

3. From the **same existing Compose project directory**:

```bash
mkdir -p /tmp/findaua-v710-release
unzip -oq "$HOME/FindAUA_v7_10_Scheduling_3_Day_Discovery.zip" -d /tmp/findaua-v710-release
cp -a /tmp/findaua-v710-release/FindAUA/. .
sudo docker compose up -d --build --no-deps findaua
```

If `unzip` is unavailable:

```bash
python3 -m zipfile -e "$HOME/FindAUA_v7_10_Scheduling_3_Day_Discovery.zip" /tmp/findaua-v710-release
```

4. Verify code version and running health:

```bash
sudo docker compose ps
sudo docker compose exec -T findaua node -p "require('./package.json').version"
curl -sS -o /dev/null -w 'HTTPS status: %{http_code}\n' https://findaua.com
```

The Node version command should print `7.10.0`. The app should become healthy. Test Create Event, a three-day recurring session, Student Union filtering, and Quick Meetup on an authenticated test account.

If anything fails, use:

```bash
sudo docker compose logs --tail=120 findaua
```

**Do not run** `docker compose down -v`, `docker volume prune`, or delete/replace the existing data volume. Version 7.10 adds only a nullable field automatically, retaining all existing data. To roll back, restore the previous application source and rebuild `findaua` against the **same** data volume. Old application versions may need adjustment if they are not compatible with data created using daily-repeat schedules.
