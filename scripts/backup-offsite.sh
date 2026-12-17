#!/usr/bin/env bash
# Intended for daily cron on the VPS. Encrypted rclone remote REQUIRED.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
: "${FINDAUA_RCLONE_REMOTE:?Configure an rclone crypt remote; e.g. cryptremote:findaua-backups}"
command -v rclone >/dev/null || { echo 'Install and configure rclone first'; exit 1; }
remote="${FINDAUA_RCLONE_REMOTE%%:*}"
if ! rclone config show "$remote" | grep -Eq '^[[:space:]]*type[[:space:]]*=[[:space:]]*crypt[[:space:]]*$'; then
  echo 'Refusing unencrypted backups: FINDAUA_RCLONE_REMOTE must point to an rclone crypt remote.' >&2
  exit 1
fi
command -v docker >/dev/null || exit 1
local_dir="${FINDAUA_LOCAL_BACKUPS:-/var/backups/findaua}"
mkdir -p "$local_dir"
output="$(docker compose exec -T findaua node backup.mjs)"
path="$(printf '%s\n' "$output" | sed -n 's/^Backup created: \([^ ]*\) (.*/\1/p')"
[[ "$path" == /app/data/backups/findaua-* ]] || { echo "Unexpected backup path: $output" >&2; exit 1; }
name="$(basename "$path")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
# Only the newly created snapshot is exported. No copying of a live SQLite DB.
docker compose cp "findaua:$path" "$work/"
docker compose exec -T findaua node check-backup.mjs "$path"
tar -C "$work" -czf "$local_dir/$name.tar.gz" "$name"
# Crypt remote encryption and secure credentials are configured by the operator.
rclone copy "$local_dir/$name.tar.gz" "$FINDAUA_RCLONE_REMOTE/" --retries 3
# Preserve 30 days of off-site history. Keep only our specific named backup archives.
rclone delete "$FINDAUA_RCLONE_REMOTE/" --min-age 30d --include 'findaua-*.tar.gz' --retries 3
docker compose exec -T findaua node prune-backups.mjs 1
find "$local_dir" -type f -name 'findaua-*.tar.gz' -mtime +1 -delete
printf 'Encrypted off-server backup uploaded: %s\n' "$name"
