#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <AGENT_NAME> <INBOX_DIR> <ACKS_DIR> [INTERVAL_SEC=30] [TIMEOUT_SEC=0] [STATE_DIR=~/.openclaw/state/a2a_hands_off/<AGENT_NAME>]" >&2
  exit 1
fi

AGENT_NAME="$1"
INBOX_DIR="$2"
ACKS_DIR="$3"
INTERVAL_SEC="${4:-30}"
TIMEOUT_SEC="${5:-0}"
STATE_DIR="${6:-${HOME}/.openclaw/state/a2a_hands_off/${AGENT_NAME}}"

mkdir -p "$STATE_DIR" "$ACKS_DIR"

SEEN_FILE="${STATE_DIR}/seen.txt"
LOG_FILE="${STATE_DIR}/watcher.log"
HEARTBEAT_FILE="${STATE_DIR}/heartbeat.txt"

if [[ ! -d "$INBOX_DIR" ]]; then
  echo "ERROR: inbox directory not found: $INBOX_DIR" >&2
  exit 1
fi

touch "$SEEN_FILE"

utc_now() {
  date -u +"%Y-%m-%dT%H:%M:%SZ"
}

safe_stamp() {
  date -u +"%Y-%m-%dT%H-%M-%SZ"
}

log() {
  echo "[$(utc_now)] $*" | tee -a "$LOG_FILE" >/dev/null
}

write_received_ack() {
  local original_file="$1"
  local ack_file="${ACKS_DIR}/ACK_${original_file}"
  local ts
  ts="$(utc_now)"

  if [[ -f "$ack_file" ]]; then
    return 0
  fi

  cat > "$ack_file" <<ACK
# ACK

- status: received
- owner: ${AGENT_NAME}
- timestamp_utc: ${ts}
- notes: auto-received by a2a_agent_watcher; pending full processing
ACK

  log "ACK_RECEIVED ${original_file} -> $(basename "$ack_file")"
}

write_timeout_ack() {
  local ts
  ts="$(utc_now)"
  local ack_file="${ACKS_DIR}/ACK_WATCHER_TIMEOUT_${AGENT_NAME}_$(safe_stamp).md"

  cat > "$ack_file" <<ACK
# ACK

- status: blocked
- owner: ${AGENT_NAME}
- timestamp_utc: ${ts}
- notes: timeout_no_activity
ACK

  log "TIMEOUT ${ack_file}"
}

last_activity_epoch="$(date +%s)"
log "START agent=${AGENT_NAME} inbox=${INBOX_DIR} interval=${INTERVAL_SEC}s timeout=${TIMEOUT_SEC}s"

while true; do
  while IFS= read -r f; do
    base="$(basename "$f")"
    if ! grep -Fxq "$base" "$SEEN_FILE"; then
      echo "$base" >> "$SEEN_FILE"
      last_activity_epoch="$(date +%s)"
      log "NEW_MESSAGE ${base}"
      write_received_ack "$base"
    fi
  done < <(find "$INBOX_DIR" -maxdepth 1 -type f -name '*.md' | sort)

  printf '%s\n' "$(utc_now)" > "$HEARTBEAT_FILE"

  if (( TIMEOUT_SEC > 0 )); then
    now_epoch="$(date +%s)"
    idle_sec=$((now_epoch - last_activity_epoch))
    if (( idle_sec >= TIMEOUT_SEC )); then
      write_timeout_ack
      log "EXIT inactivity=${idle_sec}s"
      exit 0
    fi
  fi

  sleep "$INTERVAL_SEC"
done
