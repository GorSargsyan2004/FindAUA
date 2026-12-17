#!/usr/bin/env bash
# Run from the NEW server only, using a trusted, decrypted snapshot directory.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
if [[ $# != 1 ]]; then echo 'Usage: sudo bash scripts/restore-new-server.sh /absolute/path/to/findaua-backup-folder' >&2; exit 2; fi
backup=$(realpath -- "$1")
[[ -f "$backup/findaua.sqlite" && -d "$backup/uploads" ]] || { echo 'Backup must contain findaua.sqlite and uploads/.' >&2; exit 2; }
[[ "$backup" != *:* ]] || { echo 'Backup path must not contain a colon.' >&2; exit 2; }
[[ -f .env ]] || { echo 'Configure .env first.' >&2; exit 2; }
if [[ -n "$(docker compose ps --status running -q findaua)" ]]; then
  echo 'Refusing restore while FindAUA is running. Use only a new, empty data volume.' >&2; exit 1
fi
docker compose build findaua
# The existing restore utility verifies SQLite, foreign keys, image filenames and sizes,
# and refuses a nonempty destination. Root can read a private host backup; runtime is node.
docker compose run --rm --no-deps --user 0:0 \
  -v "$backup:/restore-source:ro" findaua sh -ec '
    node restore-backup.mjs --restore /restore-source /app/data
    chown -R node:node /app/data
    chmod 700 /app/data /app/data/uploads
    node check-backup.mjs /app/data
  '
echo 'Verified restore complete. Start the app using docker compose up -d only after configuring DNS.'
