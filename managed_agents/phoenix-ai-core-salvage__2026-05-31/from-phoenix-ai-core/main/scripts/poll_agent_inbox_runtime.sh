#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <AGENT_NAME> <INBOX_DIR> <ACKS_DIR> [INTERVAL_SEC=30] [TIMEOUT_SEC=600|0=disabled] [STATE_DIR=~/.openclaw/state/poller/<AGENT_NAME>]" >&2
  exit 1
fi

AGENT_NAME="$1"
INBOX_DIR="$2"
ACKS_DIR="$3"
INTERVAL_SEC="${4:-30}"
TIMEOUT_SEC="${5:-600}"
STATE_DIR_ARG="${6:-}"

if [[ ! -d "$INBOX_DIR" ]]; then
  echo "ERROR: inbox directory not found: $INBOX_DIR" >&2
  exit 1
fi

mkdir -p "$ACKS_DIR"

# Keep watcher state out of synced inbox directories (e.g. OneDrive) to avoid
# launchd sandbox/permission issues while still allowing manual overrides.
if [[ -n "$STATE_DIR_ARG" ]]; then
  STATE_DIR="$STATE_DIR_ARG"
else
  STATE_DIR="${HOME}/.openclaw/state/poller/${AGENT_NAME}"
fi

SEEN_FILE="${STATE_DIR}/seen.txt"
LOG_FILE="${STATE_DIR}/watcher.log"
mkdir -p "$STATE_DIR"
touch "$SEEN_FILE"

utc_now() {
  date -u +"%Y-%m-%dT%H:%M:%SZ"
}

safe_stamp() {
  date -u +"%Y-%m-%dT%H-%M-%SZ"
}

log() {
  local msg="$1"
  echo "[$(utc_now)] ${msg}" | tee -a "$LOG_FILE"
}

write_timeout_ack() {
  local ts
  ts="$(utc_now)"
  local ack_file
  ack_file="${ACKS_DIR}/ACK_WATCHER_TIMEOUT_${AGENT_NAME}_$(safe_stamp).md"
  cat > "$ack_file" <<EOF
# ACK

- status: blocked
- owner: ${AGENT_NAME}
- timestamp_utc: ${ts}
- notes: timeout_no_reply_10m
EOF
  log "Timeout reached. Wrote ACK: ${ack_file}"
}

last_activity_epoch="$(date +%s)"
log "Watcher started for ${AGENT_NAME}. inbox=${INBOX_DIR} interval=${INTERVAL_SEC}s timeout=${TIMEOUT_SEC}s"
if (( TIMEOUT_SEC <= 0 )); then
  log "Timeout disabled. Watcher will run continuously."
fi

while true; do
  while IFS= read -r f; do
    base="$(basename "$f")"
    if ! grep -Fxq "$base" "$SEEN_FILE"; then
      echo "$base" >> "$SEEN_FILE"
      last_activity_epoch="$(date +%s)"
      log "NEW_MESSAGE ${base}"
    fi
  done < <(find "$INBOX_DIR" -maxdepth 1 -type f -name '*.md' | sort)

  if (( TIMEOUT_SEC > 0 )); then
    now_epoch="$(date +%s)"
    idle_sec=$((now_epoch - last_activity_epoch))
    if (( idle_sec >= TIMEOUT_SEC )); then
      write_timeout_ack
      log "Watcher exiting due to inactivity (${idle_sec}s)."
      exit 0
    fi
  fi

  sleep "$INTERVAL_SEC"
done
