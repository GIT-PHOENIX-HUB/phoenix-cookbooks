#!/usr/bin/env bash
set -euo pipefail

AGDIR="${A2A_DIR:-${HOME}/Phoenix_Local/_GATEWAY/AGENT_TO_AGENT}"
SCRIPTS_DIR="${HOME}/.openclaw/workspace/scripts"
WATCHER_SCRIPT="${SCRIPTS_DIR}/a2a_agent_watcher.sh"
STATE_ROOT="${HOME}/.openclaw/state/a2a_hands_off"
LOG_ROOT="${HOME}/.openclaw/logs/a2a_hands_off"
JSONL_LOG="${LOG_ROOT}/supervisor.jsonl"
LEDGER_FILE="${HOME}/Phoenix_Local/LEDGER.md"
SUP_PID_FILE="${STATE_ROOT}/supervisor.pid"
SUP_LOG_FILE="${LOG_ROOT}/supervisor.log"

INTERVAL_SEC="${A2A_INTERVAL_SEC:-30}"
TIMEOUT_CODEX="${A2A_TIMEOUT_CODEX:-0}"
TIMEOUT_ECHO="${A2A_TIMEOUT_ECHO:-0}"
TIMEOUT_PHOENIX="${A2A_TIMEOUT_PHOENIX:-0}"
TIMEOUT_ECHO_PRO="${A2A_TIMEOUT_ECHO_PRO:-0}"

mkdir -p "$STATE_ROOT" "$LOG_ROOT"

utc_now() {
  date -u +"%Y-%m-%dT%H:%M:%SZ"
}

log_json() {
  local level="$1"
  local action="$2"
  local notes="${3:-}"
  printf '{"timestamp_utc":"%s","level":"%s","action":"%s","notes":"%s"}\n' \
    "$(utc_now)" "$level" "$action" "${notes//\"/\'}" >> "$JSONL_LOG"
}

append_ledger() {
  local line="$1"
  if [[ -f "$LEDGER_FILE" && -w "$LEDGER_FILE" ]]; then
    printf -- '- %s | A2A_SUPERVISOR | %s\n' "$(utc_now)" "$line" >> "$LEDGER_FILE"
  fi
}

inbox_for_agent() {
  case "$1" in
    CODEX) echo "${AGDIR}/TO_CODEX" ;;
    ECHO) echo "${AGDIR}/TO_ECHO" ;;
    PHOENIX) echo "${AGDIR}/TO_PHOENIX" ;;
    ECHO_PRO) echo "${AGDIR}/TO_ECHO_PRO" ;;
    *) return 1 ;;
  esac
}

timeout_for_agent() {
  case "$1" in
    CODEX) echo "$TIMEOUT_CODEX" ;;
    ECHO) echo "$TIMEOUT_ECHO" ;;
    PHOENIX) echo "$TIMEOUT_PHOENIX" ;;
    ECHO_PRO) echo "$TIMEOUT_ECHO_PRO" ;;
    *) echo 0 ;;
  esac
}

pid_file_for_agent() {
  echo "${STATE_ROOT}/$1.pid"
}

is_running() {
  local pid="$1"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

start_agent() {
  local agent="$1"
  local inbox
  inbox="$(inbox_for_agent "$agent")"
  local timeout
  timeout="$(timeout_for_agent "$agent")"
  local state_dir="${STATE_ROOT}/${agent}"
  local log_file="${LOG_ROOT}/${agent}.log"
  local pid_file
  pid_file="$(pid_file_for_agent "$agent")"

  if [[ ! -d "$inbox" ]]; then
    log_json "ERROR" "start_agent" "agent=${agent} missing_inbox=${inbox}"
    return 1
  fi

  if [[ -f "$pid_file" ]]; then
    local existing
    existing="$(cat "$pid_file" 2>/dev/null || true)"
    if is_running "$existing"; then
      log_json "INFO" "start_agent_skip" "agent=${agent} pid=${existing} already_running"
      return 0
    fi
  fi

  nohup "$WATCHER_SCRIPT" "$agent" "$inbox" "${AGDIR}/ACKS" "$INTERVAL_SEC" "$timeout" "$state_dir" > "$log_file" 2>&1 &
  local new_pid="$!"
  echo "$new_pid" > "$pid_file"

  log_json "INFO" "start_agent" "agent=${agent} pid=${new_pid} interval=${INTERVAL_SEC} timeout=${timeout}"
  append_ledger "start agent=${agent} pid=${new_pid} interval=${INTERVAL_SEC} timeout=${timeout}"
}

stop_agent() {
  local agent="$1"
  local pid_file
  pid_file="$(pid_file_for_agent "$agent")"

  if [[ ! -f "$pid_file" ]]; then
    return 0
  fi

  local pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"

  if is_running "$pid"; then
    kill "$pid" 2>/dev/null || true
    sleep 1
    if is_running "$pid"; then
      kill -9 "$pid" 2>/dev/null || true
    fi
    log_json "INFO" "stop_agent" "agent=${agent} pid=${pid}"
    append_ledger "stop agent=${agent} pid=${pid}"
  fi

  rm -f "$pid_file"
}

status_agent() {
  local agent="$1"
  local pid_file
  pid_file="$(pid_file_for_agent "$agent")"

  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if is_running "$pid"; then
      printf '%-9s running pid=%s\n' "$agent" "$pid"
      return 0
    fi
  fi

  printf '%-9s stopped\n' "$agent"
}

reconcile_once() {
  local rc=0
  for agent in CODEX ECHO PHOENIX ECHO_PRO; do
    if ! start_agent "$agent"; then
      rc=1
    fi
  done
  return "$rc"
}

start_supervisor_daemon() {
  if [[ -f "$SUP_PID_FILE" ]]; then
    local pid
    pid="$(cat "$SUP_PID_FILE" 2>/dev/null || true)"
    if is_running "$pid"; then
      echo "Supervisor already running (pid=${pid})"
      return 0
    fi
  fi

  nohup "$0" daemon-loop > "$SUP_LOG_FILE" 2>&1 &
  local pid="$!"
  echo "$pid" > "$SUP_PID_FILE"
  log_json "INFO" "supervisor_up" "pid=${pid}"
  append_ledger "supervisor up pid=${pid}"
  echo "Supervisor started (pid=${pid})"
}

stop_supervisor_daemon() {
  if [[ -f "$SUP_PID_FILE" ]]; then
    local pid
    pid="$(cat "$SUP_PID_FILE" 2>/dev/null || true)"
    if is_running "$pid"; then
      kill "$pid" 2>/dev/null || true
      sleep 1
      if is_running "$pid"; then
        kill -9 "$pid" 2>/dev/null || true
      fi
      log_json "INFO" "supervisor_down" "pid=${pid}"
      append_ledger "supervisor down pid=${pid}"
    fi
    rm -f "$SUP_PID_FILE"
  fi

  for agent in CODEX ECHO PHOENIX ECHO_PRO; do
    stop_agent "$agent"
  done

  echo "Supervisor and watchers stopped"
}

print_status() {
  echo "A2A hands-off status"
  echo "- dir: $AGDIR"
  if [[ -f "$SUP_PID_FILE" ]]; then
    local spid
    spid="$(cat "$SUP_PID_FILE" 2>/dev/null || true)"
    if is_running "$spid"; then
      echo "- supervisor: running pid=${spid}"
    else
      echo "- supervisor: stale pid file"
    fi
  else
    echo "- supervisor: stopped"
  fi

  for agent in CODEX ECHO PHOENIX ECHO_PRO; do
    status_agent "$agent"
  done
}

run_daemon_loop() {
  echo "$$" > "$SUP_PID_FILE"
  trap 'rm -f "$SUP_PID_FILE"; log_json "WARN" "daemon_loop_exit" "received_signal_or_shell_exit"' EXIT INT TERM
  log_json "INFO" "daemon_loop_start" "interval=${INTERVAL_SEC}s"
  while true; do
    reconcile_once || true
    sleep "$INTERVAL_SEC"
  done
}

usage() {
  cat <<USAGE
Usage: $0 <up|down|status|once|restart|daemon-loop>

Commands:
  up          Start supervisor daemon and reconcile watchers continuously
  down        Stop supervisor daemon and all watcher processes
  status      Show supervisor + watcher state
  once        Run one reconciliation pass (start missing watchers)
  restart     down + up
USAGE
}

main() {
  local cmd="${1:-status}"

  if [[ ! -x "$WATCHER_SCRIPT" ]]; then
    echo "ERROR: missing watcher script: $WATCHER_SCRIPT" >&2
    exit 1
  fi

  case "$cmd" in
    up)
      start_supervisor_daemon
      ;;
    down)
      stop_supervisor_daemon
      ;;
    status)
      print_status
      ;;
    once)
      reconcile_once
      print_status
      ;;
    restart)
      stop_supervisor_daemon
      start_supervisor_daemon
      ;;
    daemon-loop)
      run_daemon_loop
      ;;
    *)
      usage
      exit 1
      ;;
  esac
}

main "$@"
