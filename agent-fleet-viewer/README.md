# 🛰️ Agent Fleet Console

A local **control plane for Claude Code**. One browser window lets you:

- **Projects** — browse / create / soft-delete project folders under a root directory.
- **Chat** — talk to Claude Code *in a chosen project*, right in the browser (multi-turn), driven by the **Claude Agent SDK**. Answers stream token-by-token and render as markdown.
- **Fleet** — watch the live agent tree (main → subagents), **handoffs** (delegation edges), and a tool/event timeline, built straight from the chat stream (and, optionally, from Claude Code hooks for external sessions).
- **Mission Board** — a shared *blackboard* (goals · findings · coverage · hypotheses · notes) that the main agent **and its subagents** read/write through in-process MCP tools, so they coordinate through shared state instead of ad-hoc messages (the ScopeWeaver/ARTEX pattern). Right panel → **Mission Board** tab.

```
                         ┌─────────── browser (React, 3-pane) ───────────┐
                         │  Projects  │        Chat        │    Fleet     │
                         └──────┬───────────────┬──────────────────┬──────┘
                                │ WebSocket /ws  │                  │
┌───────────────────────────────┴────────────────┴──────────────────┴────────────┐
│ Node server (Express + ws)                                                       │
│  projects.js  ── list/create/trash folders under a root                          │
│  chat.js      ── Agent SDK query() per project  ──drives──► your installed claude │
│  fleet.js     ── agent/event state  ◄── chat stream  ◄── hooks (POST /ingest)     │
└──────────────────────────────────────────────────────────────────────────────────┘
```

## Quick start

```bash
cd agent-fleet-viewer
npm install
AFV_PROJECTS_ROOT="/path/to/your/projects" npm start   # http://127.0.0.1:4317
```
Open **http://127.0.0.1:4317**, pick a project on the left, and start chatting. The agent fleet
populates on the right as Claude Code uses tools and spawns subagents.

> Chat needs a working, logged-in `claude` CLI on the machine (this is what the SDK drives — see
> **How chat works**). No `ANTHROPIC_API_KEY` is required if `claude` is already logged in.

## How chat works
`chat.js` opens one long-lived Agent SDK `query()` per project folder, with a streaming
(async-generator) prompt so the browser can send many turns into the same session. SDK messages are
mapped to:
- **chat** — `assistant` text, `tool_use` chips (with args), `result` (cost/turns), errors;
- **fleet** — each `tool_use` becomes a `PreToolUse`; subagents carry `agent_id` +
  `parent_tool_use_id`, so the **parent→child tree is rebuilt from the stream itself** (no hooks needed).

### Driving the right `claude` binary
The SDK ships a platform-native binary as an optional dependency. When `agent-fleet-viewer` lives
on a Windows-mounted path (`/mnt/c/...` under WSL), npm may fetch the **win32** binary, and the SDK
then can't find a `linux-x64` one. `chat.js` sidesteps this by auto-detecting an already-installed
`claude` (via `command -v claude`) and passing it as `pathToClaudeCodeExecutable`. Override with:
```bash
AFV_CLAUDE_BIN=/home/you/.local/bin/claude npm start
```

### Permissions
Default `permissionMode` is **`bypassPermissions`** so the in-browser agent can actually run tools
without a terminal approval prompt. This runs tools **without asking** in the project folder you
pick — only point the root at folders you trust. Change it with:
```bash
AFV_PERMISSION_MODE=acceptEdits npm start   # default | acceptEdits | plan | bypassPermissions
```
(`bypassPermissions` refuses to run as root/sudo; run the server as a normal user.)

## Mission Board (shared blackboard)
Instead of agents messaging each other, they coordinate through one **per-project board** — the
lightweight version of ScopeWeaver/ARTEX's exploration graph. `chat.js` attaches an in-process
**MCP server `mission`** (SDK `createSdkMcpServer`) to every session; its tools are auto-approved
(`allowedTools: ["mcp__mission"]`) and its instructions nudge every agent to use it:

| tool | purpose |
|---|---|
| `mission_set_goals` | set concrete deliverables at the start |
| `mission_get_board` | read current goals/findings/coverage/hypotheses **before** working (avoid duplication) |
| `mission_add_finding` / `mission_update_finding` | record/verify a finding (severity + evidence) |
| `mission_record_coverage` | record what was examined, **including negatives** (`tested_safe`/`no_issue`) |
| `mission_add_hypothesis` / `mission_close_hypothesis` | share/kill leads |
| `mission_note` / `mission_prove_goal` | coordination note / close a goal |

Because the server is session-scoped and bound to the project `cwd`, **the main agent and all its
subagents write to the same board** — verified: a `Task`-spawned subagent's `mission_add_finding`
lands on the shared board. Boards persist to `data/boards/<hash>.json` and stream to the UI live.
`ash-orchestrator` is instructed to drive this board when the tools are present.

## Projects
- Root directory is `AFV_PROJECTS_ROOT`, or set it live in the UI (persisted to `data/settings.json`).
- **Create** makes a new folder (optionally scaffolds an empty `.claude/skills` + `.claude/agents`).
- **Delete** is a **soft delete** — the folder is moved to `<root>/.afv-trash/<name>-<ts>`, never `rm -rf`.
- Names are validated (no `/`, `\`, `..`, or absolute paths) and confined to the root.

## Hooks (optional — for watching *external* Claude Code sessions)
The fleet view also accepts Claude Code hook events over HTTP, so you can watch a terminal/IDE
Claude Code session that this app did not start.

**Linux / macOS / WSL** (hook runs `node forward.js`):
```bash
node scripts/print-hooks-config.js --merge ~/.claude/settings.json
```
**Windows** (hook runs built-in `curl.exe`, no Node-on-PATH needed):
```bash
node scripts/merge-hooks-windows.js --settings /mnt/c/Users/<you>/.claude/settings.json
```
Registers `SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure,
Notification, SubagentStart, SubagentStop, Stop, SessionEnd` as `async` (fire-and-forget) hooks.

## The UI
- **Left — Projects:** root path (editable), project cards (skills/agents badges, age), new-project box, trash.
- **Center — Chat:** per-project transcript (user / assistant / tool chips / thinking / result),
  session status + model pill, `interrupt` + `stop session`, multiline input (Enter sends).
- **Right — Fleet:** agent tree (green = running, grey = done; tool count / last tool / age) and a live event feed.
- **Header:** connection, active/total agents, event count, reset.

## Endpoints
| | |
|---|---|
| `GET /api/projects` · `POST /api/projects` · `DELETE /api/projects/:name` | list / create / trash projects |
| `GET /api/settings` · `POST /api/settings` | get / set the projects root |
| `GET /api/board?project=` · `POST /api/board/reset` | read / clear a project's Mission Board |
| `POST /api/chat/send` · `/api/chat/interrupt` · `/api/chat/stop` | chat control (also over WS) |
| `POST /ingest?event=<Name>` | hook sink (external sessions) |
| `GET /api/state` · `GET /api/health` · `POST /api/reset` | snapshot / liveness / clear |
| `WS /ws` | live stream: snapshot + chatLog on connect, then chat/session/fleet events; send `{cmd:"chat.send",project,text}` |

## Notes
- **Local only.** Binds `127.0.0.1`. Fleet state is in-memory (ring buffer, 2000 events); chat
  sessions live until the server stops or you `stop session`.
- **Env:** `AFV_PORT` (4317), `AFV_PROJECTS_ROOT`, `AFV_CLAUDE_BIN`, `AFV_PERMISSION_MODE`.
- **No build step.** UI is one CDN-React file (`public/index.html`); swap for Vite/React if it grows.
