#!/usr/bin/env node
// Prints the "hooks" block to paste into a Claude Code settings.json
// (~/.claude/settings.json for all projects, or <project>/.claude/settings.json).
// Usage: node scripts/print-hooks-config.js [--node <path-to-node>] [--merge <settings.json>]
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FORWARD = path.resolve(__dirname, "..", "hooks", "forward.js");

const args = process.argv.slice(2);
const nodeBin = args.includes("--node") ? args[args.indexOf("--node") + 1] : "node";
const mergeTarget = args.includes("--merge") ? args[args.indexOf("--merge") + 1] : null;

// Events worth streaming to the fleet viewer.
const WITH_MATCHER = ["PreToolUse", "PostToolUse", "PostToolUseFailure"];
const PLAIN = ["SessionStart", "UserPromptSubmit", "Notification",
               "SubagentStart", "SubagentStop", "Stop", "SessionEnd"];

const cmd = (event) => ({ type: "command", command: `${nodeBin} "${FORWARD}" ${event}`, async: true });

const hooks = {};
for (const e of WITH_MATCHER) hooks[e] = [{ matcher: "*", hooks: [cmd(e)] }];
for (const e of PLAIN) hooks[e] = [{ hooks: [cmd(e)] }];

const block = { hooks };

if (mergeTarget) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(mergeTarget, "utf8")); } catch {}
  cur.hooks = { ...(cur.hooks || {}), ...hooks };
  fs.mkdirSync(path.dirname(mergeTarget), { recursive: true });
  fs.writeFileSync(mergeTarget, JSON.stringify(cur, null, 2) + "\n");
  console.error(`Merged hooks into ${mergeTarget}`);
} else {
  console.log(JSON.stringify(block, null, 2));
  console.error("\n# Paste the above into ~/.claude/settings.json (merge with any existing keys),");
  console.error("# or run with --merge <path/to/settings.json> to write it automatically.");
  console.error(`# forwarder: ${FORWARD}`);
  console.error(`# If Claude Code runs under a different OS/path than this shell, fix the path/node accordingly.`);
}
