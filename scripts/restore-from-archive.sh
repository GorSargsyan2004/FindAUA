#!/usr/bin/env bash
# Safely restore a compressed backup archive (from ./backup/findaua-*.tar.gz) into a clean findaua_data volume.
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ARCHIVE="${1:-}"

if [[ -z "$ARCHIVE" || ! -f "$ARCHIVE" ]]; then
  echo "Usage: bash scripts/restore-from-archive.sh backup/findaua-YYYY-MM-DDTHH-MM-SS-MMMZ.tar.gz" >&2
  exit 2
fi

cd "$ROOT_DIR"
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

tar -xzf "$ARCHIVE" -C "$WORK_DIR"
SNAP_DB="$(find "$WORK_DIR" -maxdepth 3 -type f -name 'findaua.sqlite' | head -n 1)"
if [[ -z "$SNAP_DB" ]]; then
  echo "ERROR: No findaua.sqlite found inside $ARCHIVE" >&2
  exit 1
fi
SNAP_DIR="$(dirname "$SNAP_DB")"

echo "Stopping containers..."
docker compose down

echo "Recreating empty findaua_data volume..."
docker volume rm findaua_data >/dev/null 2>&1 || true

echo "Validating and restoring snapshot from $(basename "$ARCHIVE")..."
bash scripts/restore-new-server.sh "$SNAP_DIR"

echo "Starting FindAUA containers..."
docker compose up -d
echo "Restore complete and services started."
