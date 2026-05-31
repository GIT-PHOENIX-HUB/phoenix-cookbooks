# Poller Persistence Status (Codex)

- Date (UTC): 2026-02-18
- Scope: Codex AGENT_TO_AGENT poller continuity

## Current Status

- LaunchAgent registration exists:
  - `~/Library/LaunchAgents/ai.codex.poller.plist`
- Launchd execution is not reliable against current inbox path due macOS CloudStorage permission boundary.
- Active workaround is running and continuous:
  - Manual nohup poller started with timeout disabled.

## Evidence

1. Launchd service state
- `launchctl print gui/501/ai.codex.poller`
- Shows repeated spawn/exit pattern in prior runs.

2. Launchd error log
- `~/.openclaw/logs/codex_poller.launchd.err.log`
- Repeated errors:
  - `Operation not permitted` touching watcher state in TO_CODEX
  - `find ... TO_CODEX: Operation not permitted`

3. Path resolution confirms CloudStorage target
- TO_CODEX real path resolves under:
  - `~/Library/CloudStorage/OneDrive-SharedLibraries-phoenixelectric.life/.../AGENT_TO_AGENT/TO_CODEX`

4. Manual fallback process started
- PID file: `~/.openclaw/logs/codex_poller.nohup.pid`
- Runtime log: `~/.openclaw/logs/codex_poller.nohup.log`
- Startup log confirms continuous mode:
  - watcher started
  - timeout disabled

## Mitigation Implemented

- Updated runtime script to default watcher state storage outside inbox path:
  - `~/.openclaw/state/poller/CODEX`
- This avoids writing state files into CloudStorage-synced inbox directories.

## Recommended Next Step

1. Keep manual nohup poller as primary while in current environment.
2. Optional hardening path:
- Build local non-CloudStorage mirror inbox for launchd.
- Relay from CloudStorage inbox into local mirror in a permissioned context.
- Point launchd poller to local mirror path.

## Risk

- If only launchd is trusted without this mitigation, polling can appear active while crash-looping.
