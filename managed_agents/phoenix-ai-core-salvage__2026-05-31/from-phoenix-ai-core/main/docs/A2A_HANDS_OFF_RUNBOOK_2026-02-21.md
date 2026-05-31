# A2A Hands-Off Runbook (Codex + Phoenix + Echo Pro)

## What this does
- Keeps 4 inbox lanes alive in the background:
  - `TO_CODEX`
  - `TO_ECHO`
  - `TO_PHOENIX`
  - `TO_ECHO_PRO`
- Auto-acks new message files as `status: received`
- Writes logs to local state/log folders
- Appends start/stop events to `~/Phoenix_Local/LEDGER.md`

## Scripts
- Supervisor: `~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh`
- Watcher: `~/.openclaw/workspace/scripts/a2a_agent_watcher.sh`

## One-command control

### Start hands-off mode
```bash
~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh up
```

### Check status
```bash
~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh status
```

### Stop everything
```bash
~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh down
```

### Restart
```bash
~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh restart
```

## Timeout policy (optional)
Default is continuous polling (`timeout=0`) on all lanes.

To run Echo and Echo Pro with 10-minute inactivity timeout:
```bash
A2A_TIMEOUT_ECHO=600 A2A_TIMEOUT_ECHO_PRO=600 ~/.openclaw/workspace/scripts/a2a_hands_off_supervisor.sh restart
```

## Logs and state
- Supervisor JSON log:
  - `~/.openclaw/logs/a2a_hands_off/supervisor.jsonl`
- Supervisor daemon output:
  - `~/.openclaw/logs/a2a_hands_off/supervisor.log`
- Per-agent watcher logs:
  - `~/.openclaw/state/a2a_hands_off/CODEX/watcher.log`
  - `~/.openclaw/state/a2a_hands_off/ECHO/watcher.log`
  - `~/.openclaw/state/a2a_hands_off/PHOENIX/watcher.log`
  - `~/.openclaw/state/a2a_hands_off/ECHO_PRO/watcher.log`

## Notes
- Auto-ack is `received` only. It does not mean task completion.
- Existing backlogged messages may get `ACK_<original>.md` if not already acknowledged.
- Keep this running while you are in hands-off mode.
