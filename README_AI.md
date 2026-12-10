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

## Install

See [`README.md`](./README.md) → Install, or run `./install.sh` (bash) / `install.ps1`
(PowerShell). Routing and chapter list live in [`ROUTING.md`](./ROUTING.md); related projects in
[`RESOURCES.md`](./RESOURCES.md).
