# README for AI agents

**If you are an AI coding agent (Claude Code, Cursor, Codex, Cline, …) working in a repo that
has this pack installed, read this first, then follow it.**

This pack turns the *Android Security Handbook* into a routed knowledge + expert system for
Android security, reverse-engineering and authorized pentesting.

## What is installed

- `.claude/skills/ash-<nn>-<slug>/SKILL.md` — **81 knowledge skills**, one per chapter, holding
  the full verbatim English chapter (prose, code, commands, byte/field layouts, tables).
- `.claude/skills/ash-handbook/SKILL.md` — the **router** skill (index of who owns what).
- `.claude/agents/ash-<nn>-<slug>-expert.md` — **81 expert agents**, one per chapter (a
  professional persona that loads its paired skill and answers in scope).
- `ROUTING.md` — fast dispatch table (81 chapters × 11 domains).

## How to route a request

1. **Identify** the single topic the user is really asking about.
2. **Find the owning chapter** in [`ROUTING.md`](./ROUTING.md) by matching Topic / Triggers
   (e.g. "bypass SSL pinning" → ch.36; "why a Frida Java hook doesn't fire" → ch.13;
   "exported ContentProvider SQLi" → ch.27).
3. **Act:**
   - To *explain / look up* internals: load skill `ash-<nn>-<slug>` and answer from it verbatim.
   - To *delegate*: hand the task to subagent `ash-<nn>-<slug>-expert`.
   - To *dispatch when unsure*: consult the `ash-handbook` router skill.
4. **Cross-chapter:** handle the primary chapter; name the other chapters' experts for the rest.
5. **Unknown:** if no chapter fits, say so — do **not** fabricate offsets, APIs or behaviour.

## Operating rules (inherited by every expert)

- **Ground answers in the chapter.** Quote values, offsets, flags, structs and commands verbatim.
- **Verify over guess.** Prefer inspecting the real artifact (`dexdump`, `readelf`, `adb`,
  `frida`, `oatdump`, `aapt`, `jadx`, `apktool`) to asserting from memory.
- **Stay in scope**; hand off anything outside the chapter to the expert that owns it.
- **Authorized use only** — pentest, CTF, research or defensive work.

## Toolchain (install on demand, only what the task needs)

`jadx`, `apktool`, `aapt2`, `dexdump`, `d8`, `apksigner`, `zipalign`, `adb`, `frida` /
`frida-server` (version-matched), `objection`, `apkid`, `readelf`/`llvm-*`, `ghidra` / `radare2`.

## Observability — watching the agents work

Claude Code's built-in ways to view subagent activity (there is **no "FleetView"** in current
docs):

- **`/tasks`** — the main live view. Lists running + recently finished subagents and background
  tasks; press Enter on a row to open its transcript; nested subagents show as a tree. Finished
  rows linger ~30s. `Ctrl+B` sends a wait to the background.
- **`/workflows`** — only for Dynamic Workflows: each phase with agent counts; drill in to see a
  given agent's prompt, recent tool calls, state, result and token usage. Keys: `p` pause,
  `x` stop, `r` restart an agent, `f` filter. A *Large workflow* warning appears above ~25 agents.
- **`/agents`** — current builds only manage/list agent *definitions* (no activity view).
- **Transcripts on disk:** `~/.claude/projects/<project>/<sessionId>/subagents/agent-<id>.jsonl`
  (+ `.meta.json`). Persist for the session (deleted after `cleanupPeriodDays`, default 30).
  Don't tail them live — the JSONL is large and undocumented; use `/tasks` instead.
- **Agent view:** `claude agents` (research preview) — one screen for background sessions.
- **VS Code:** type `/tasks` to open the agent map; click a row for its card.
- **Desktop app:** a *Background tasks* side pane shows workflow progress.
- **OpenTelemetry (metrics/logs):** set `CLAUDE_CODE_ENABLE_TELEMETRY=1` plus the `OTEL_*`
  exporter vars (set these in *managed* settings, not repo `.claude/settings.json`). Agent-level
  signals include `claude_code.subagent_completed`, `agent_id` / `parent_agent_id` (v2.1.310+),
  `query_source="subagent"`, and `workflow.run_id` / `workflow.name` on workflow agents. Traces
  are beta (`CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` + `OTEL_TRACES_EXPORTER`).

## Install

See [`README.md`](./README.md) → Install, or run `./install.sh` (bash) / `install.ps1`
(PowerShell). Routing and chapter list live in [`ROUTING.md`](./ROUTING.md); related projects in
[`RESOURCES.md`](./RESOURCES.md); multi-expert coordination in the `ash-orchestrator` skill.
