#!/usr/bin/env node
// Install Agent Fleet Viewer hooks into a Windows Claude Code settings.json using curl.exe
// (built into Windows 10/11) — no Node needed on the Windows PATH for the hook itself.
//
// Usage (run anywhere Node is available, e.g. WSL editing the Windows file):
//   node scripts/merge-hooks-windows.js [--settings <path>] [--port 4317]
// Default --settings: %USERPROFILE%\.claude\settings.json, resolved for WSL as
//   /mnt/c/Users/<you>/.claude/settings.json if you pass it, else $HOME/.claude/settings.json.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const args = process.argv.slice(2);
const get = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const PORT = get("--port", process.env.AFV_PORT || "4317");
const SETTINGS = get("--settings", path.join(os.homedir(), ".claude", "settings.json"));
const U = `http://127.0.0.1:${PORT}/ingest`;

const cmd = (e) => ({
  type: "command",
  command: `curl.exe -s -m 2 -X POST -H "content-type: application/json" --data-binary @- "${U}?event=${e}"`,
  async: true,
});
const WITH_MATCHER = ["PreToolUse", "PostToolUse", "PostToolUseFailure"];
const PLAIN = ["SessionStart", "UserPromptSubmit", "Notification", "SubagentStart", "SubagentStop", "Stop", "SessionEnd"];

const hooks = {};
for (const e of WITH_MATCHER) hooks[e] = [{ matcher: "*", hooks: [cmd(e)] }];
for (const e of PLAIN) hooks[e] = [{ hooks: [cmd(e)] }];

let cur = {};
try { cur = JSON.parse(fs.readFileSync(SETTINGS, "utf8")); } catch {}
try { fs.writeFileSync(SETTINGS + ".bak", fs.readFileSync(SETTINGS)); } catch {}
cur.hooks = { ...(cur.hooks || {}), ...hooks };
fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
fs.writeFileSync(SETTINGS, JSON.stringify(cur, null, 2) + "\n");
console.log(`Installed ${Object.keys(hooks).length} hooks into ${SETTINGS} (backup: ${SETTINGS}.bak)`);
console.log("Restart Claude Code so hooks load, and keep the viewer server running.");
