# 🛰️ Agent Fleet Viewer

A live web dashboard for **Claude Code subagent activity**. Claude Code *hooks* forward every
event to a small Node server, which streams them to a browser showing the **agent tree** (main →
subagents) and a **live event timeline** — built for driving the `ash-orchestrator` + 81
`ash-*-expert` agents, but works with any Claude Code setup.

```
Claude Code ──hook (async)──> hooks/forward.js ──HTTP POST /ingest──> server ──WebSocket──> browser UI
```

## Why hooks
Claude Code hooks fire **inside subagents** and carry `agent_id` + `agent_type`, so we can
attribute every tool call to the right agent. Hooks don't expose `parent_agent_id`, so the
parent→child tree is rebuilt by joining the `Agent`/`Task` tool's `tool_use_id` (the caller =
parent) with the `agentId` returned in that tool's result (the spawned child).

## Quick start

```bash
cd agent-fleet-viewer
npm install
npm start                       # serves http://127.0.0.1:4317  (set AFV_PORT to change)
```
Open **http://127.0.0.1:4317** in a browser.

### Wire up the hooks (one time)

**Linux / macOS / WSL Claude Code** (hook runs `node forward.js`):
```bash
node scripts/print-hooks-config.js --merge ~/.claude/settings.json   # or `npm run hooks:print`
```

**Windows Claude Code** (hook runs built-in `curl.exe` — no Node-on-PATH needed). Run from WSL
editing the Windows file, or from Windows Node:
```bash
# from WSL, targeting the Windows user settings:
node scripts/merge-hooks-windows.js --settings /mnt/c/Users/<you>/.claude/settings.json
```
This writes `curl.exe … POST /ingest?event=<E>` hooks (async, fire-and-forget) and a `.bak`.
The viewer server can run in WSL or on Windows; Windows reaches a WSL server at `127.0.0.1`
via WSL2 localhost forwarding.
Then start Claude Code normally (or `claude --agent ash-orchestrator`) and ask a multi-expert
question — agents and events appear live.

> The config registers these events: `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse,
> PostToolUseFailure, Notification, SubagentStart, SubagentStop, Stop, SessionEnd`, each as an
> `async` command hook (fire-and-forget, never blocks Claude).

## The UI
- **Left — Agents:** tree of main session → subagents; green dot = running, grey = done; shows
  tool-call count, last tool, last event, age. Click an agent to filter the timeline to it.
- **Right — Live events:** scrolling feed (time · agent · event:tool · detail).
- **Header:** connection state, active/total agents, event count, filter clear, reset.

## Notes
- **Local only.** The server binds `127.0.0.1`; nothing leaves your machine. No data is persisted
  (in-memory ring buffer, 2000 events). `POST /api/reset` clears it.
- **OS / path.** `print-hooks-config.js` fills the absolute path to `hooks/forward.js` for the
  environment it runs in. If Claude Code runs under a different OS/path (e.g. Windows while you
  generate from WSL), pass `--node "C:\\path\\to\\node.exe"` and fix the forwarder path.
- **Safe forwarder.** `hooks/forward.js` always exits 0 within ~1s and swallows errors, so if the
  viewer isn't running Claude Code is unaffected.

## Endpoints
| | |
|---|---|
| `POST /ingest?event=<Name>` | Hook sink (body = hook JSON) |
| `GET /api/state` | Snapshot (agents, sessions, recent events) |
| `GET /api/health` | Liveness |
| `POST /api/reset` | Clear state |
| `WS /ws` | Live stream (snapshot on connect, then events) |

## Extending
- **Metrics/cost/history:** add OpenTelemetry (`CLAUDE_CODE_ENABLE_TELEMETRY=1` + `OTEL_*`) →
  Prometheus/Grafana; OTel emits exact `agent_id`/`parent_agent_id` + token usage per subagent.
- **Persistence:** append events to a file/DB in `apply()`.
- **Build step:** the UI is a single no-build React (CDN) file; swap for Vite/React if you grow it.
