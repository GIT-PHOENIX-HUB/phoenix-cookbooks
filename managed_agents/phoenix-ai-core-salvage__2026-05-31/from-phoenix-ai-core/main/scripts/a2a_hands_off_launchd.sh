#!/usr/bin/env bash
set -euo pipefail

LABEL="ai.phoenix.a2a.hands_off"
PLIST="${HOME}/Library/LaunchAgents/${LABEL}.plist"
SUPERVISOR="${HOME}/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh"
LOG_DIR="${HOME}/.openclaw/logs/a2a_hands_off"
OUT_LOG="${LOG_DIR}/launchd.out.log"
ERR_LOG="${LOG_DIR}/launchd.err.log"

mkdir -p "${HOME}/Library/LaunchAgents" "$LOG_DIR"

write_plist() {
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>${SUPERVISOR}</string>
    <string>daemon-loop</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>WorkingDirectory</key>
  <string>${HOME}</string>
  <key>StandardOutPath</key>
  <string>${OUT_LOG}</string>
  <key>StandardErrorPath</key>
  <string>${ERR_LOG}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
</dict>
</plist>
PLIST
}

load_agent() {
  launchctl unload "$PLIST" >/dev/null 2>&1 || true
  launchctl load "$PLIST"
}

status_agent() {
  launchctl print "gui/$(id -u)/${LABEL}" >/dev/null 2>&1 && {
    echo "launchd service running: ${LABEL}"
    return 0
  }
  echo "launchd service not running: ${LABEL}"
  return 1
}

case "${1:-status}" in
  install)
    write_plist
    load_agent
    echo "installed and started: $LABEL"
    ;;
  start)
    [[ -f "$PLIST" ]] || write_plist
    load_agent
    echo "started: $LABEL"
    ;;
  stop)
    launchctl unload "$PLIST" >/dev/null 2>&1 || true
    echo "stopped: $LABEL"
    ;;
  uninstall)
    launchctl unload "$PLIST" >/dev/null 2>&1 || true
    rm -f "$PLIST"
    echo "uninstalled: $LABEL"
    ;;
  status)
    status_agent
    ;;
  *)
    echo "Usage: $0 <install|start|stop|status|uninstall>" >&2
    exit 1
    ;;
esac
