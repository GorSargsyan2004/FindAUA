#!/usr/bin/env bash
# Root cron on Ubuntu VPS. Alerts are Discord-webhook compatible.
set -Eeuo pipefail
: "${FINDAUA_DISK_LIMIT_PERCENT:=85}"
: "${FINDAUA_MEMORY_LIMIT_PERCENT:=90}"
used_disk="$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
used_ram="$(free -m | awk '/Mem:/ {if ($2>0) printf "%d", 100*($2-$7)/$2; else print 0}')"
cpus="$(nproc)"
load="$(awk '{print $1}' /proc/loadavg)"
issues=()
(( used_disk >= FINDAUA_DISK_LIMIT_PERCENT )) && issues+=("disk=${used_disk}%")
(( used_ram >= FINDAUA_MEMORY_LIMIT_PERCENT )) && issues+=("ram=${used_ram}%")
# 5-min load is measured as running/runnable tasks relative to CPU capacity.
if awk -v load="$load" -v cpus="$cpus" 'BEGIN{exit !(load > cpus*2)}'; then issues+=("cpu-load=$load on $cpus vCPUs"); fi
if (( ${#issues[@]} )); then
  msg="FindAUA VPS ALERT: ${issues[*]}"
  echo "$msg" >&2
  if [[ -n "${FINDAUA_ALERT_WEBHOOK:-}" ]]; then
    json="$(printf '%s' "$msg" | python3 -c 'import json,sys;print(json.dumps({"content":sys.stdin.read()}))')"
    curl --max-time 8 --silent -f -H 'Content-Type: application/json' -d "$json" "$FINDAUA_ALERT_WEBHOOK" >/dev/null || true
  fi
  exit 1
fi
printf 'VPS resources OK: disk=%s%% ram=%s%% load=%s/%s\n' "$used_disk" "$used_ram" "$load" "$cpus"
