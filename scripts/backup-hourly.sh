#!/usr/bin/env bash
# Hourly verified FindAUA backup into ./backup/ with automatic max-50 rotation.
# Safe to run from cron or `make backup` while the application is serving traffic.
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${FINDAUA_BACKUP_OUTPUT_DIR:-$ROOT_DIR/backup}"
MAX_BACKUPS="${FINDAUA_MAX_BACKUPS:-50}"
LOCK_FILE="/tmp/findaua-backup-hourly.lock"

if ! [[ "$MAX_BACKUPS" =~ ^[0-9]+$ ]] || (( MAX_BACKUPS < 1 )); then
  echo "Invalid FINDAUA_MAX_BACKUPS='$MAX_BACKUPS' (must be a positive integer)." >&2
  exit 2
fi

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Another FindAUA backup is already running; skipping." >&2
  exit 0
fi

cd "$ROOT_DIR"
mkdir -p "$BACKUP_DIR"

if [[ -z "$(docker compose ps --status running -q findaua)" ]]; then
  echo "ERROR: findaua container is not running. Start it with 'make run' first." >&2
  exit 1
fi

output="$(docker compose exec -T findaua node backup.mjs)"
snap_path="$(printf '%s\n' "$output" | sed -n 's/^Backup created: \([^ ]*\) (.*/\1/p')"
if [[ "$snap_path" != /app/data/backups/findaua-* ]]; then
  echo "ERROR: Unexpected backup output: $output" >&2
  exit 1
fi

snap_name="$(basename "$snap_path")"
docker compose exec -T findaua node check-backup.mjs "$snap_path" >/dev/null

work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT

docker compose cp "findaua:$snap_path" "$work_dir/" >/dev/null
archive_tmp="$BACKUP_DIR/.${snap_name}.tar.gz.tmp"
archive_final="$BACKUP_DIR/${snap_name}.tar.gz"

tar -C "$work_dir" -czf "$archive_tmp" "$snap_name"
tar -tzf "$archive_tmp" >/dev/null
chmod 640 "$archive_tmp"
mv -f "$archive_tmp" "$archive_final"

# Keep only the 1 newest snapshot inside the Docker volume so container storage stays small.
docker compose exec -T findaua sh -ec '
  cd /app/data/backups 2>/dev/null || exit 0
  ls -1dt findaua-* 2>/dev/null | tail -n +2 | xargs -r rm -rf --
'

# Enforce maximum compressed backup count (delete oldest when exceeding MAX_BACKUPS).
mapfile -t archives < <(ls -1t "$BACKUP_DIR"/findaua-*.tar.gz 2>/dev/null || true)
total="${#archives[@]}"
removed=0
if (( total > MAX_BACKUPS )); then
  for (( i = MAX_BACKUPS; i < total; i++ )); do
    rm -f -- "${archives[$i]}"
    removed=$((removed + 1))
  done
fi

kept=$((total - removed))
size_human="$(du -h "$archive_final" | awk '{print $1}')"
printf '[%s] Backup saved: %s (%s) | Kept: %d/%d | Pruned: %d\n' \
  "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" \
  "$(basename "$archive_final")" \
  "$size_human" \
  "$kept" \
  "$MAX_BACKUPS" \
  "$removed"
