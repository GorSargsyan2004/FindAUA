#!/usr/bin/env bash
set -Eeuo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -z "${FINDAUA_HEALTH_URL:-}" && -f "$ROOT_DIR/.env" ]]; then
  DOMAIN="$(grep -E '^FINDAUA_DOMAIN=' "$ROOT_DIR/.env" | head -n 1 | cut -d= -f2- | tr -d '"\r')"
  if [[ -n "$DOMAIN" ]]; then
    FINDAUA_HEALTH_URL="https://${DOMAIN}/api/health"
  fi
fi
: "${FINDAUA_HEALTH_URL:=https://findaua.com/api/health}"
if ! curl --max-time 12 --fail --silent --show-error "$FINDAUA_HEALTH_URL" | grep -q '"ok":true'; then
  echo "FindAUA health check FAILED: $FINDAUA_HEALTH_URL" >&2
  # Optional Discord-compatible webhook, provided by the owner.
  if [[ -n "${FINDAUA_ALERT_WEBHOOK:-}" ]]; then
    curl --max-time 8 --silent --show-error -f -H 'Content-Type: application/json' -d '{"content":"ALERT: FindAUA health check failed; investigate server and application logs."}' "$FINDAUA_ALERT_WEBHOOK" >/dev/null || true
  fi
  exit 1
fi
printf 'FindAUA health OK (%s)\n' "$FINDAUA_HEALTH_URL"
