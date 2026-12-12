// MCP server manager — ALWAYS IN SYNC WITH CLAUDE CODE.
// Source of truth is Claude Code's own config, not a private store:
//   - read  : user scope (~/.claude.json → mcpServers), local scope
//              (~/.claude.json → projects[path].mcpServers) and project scope
//              (<workspace>/.mcp.json → mcpServers).
//   - write : user scope only (~/.claude.json → mcpServers), exactly like
//             `claude mcp add -s user`, so the `claude` CLI and this app see the same set.
// The live chat session loads these automatically (chat.js settingSources:["user","project","local"]).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as projects from "./projects.js";

// Which Claude config this app syncs with. Resolution order:
//   1. env AFV_CLAUDE_JSON (highest), 2. data/mcp-config.json → claudeJsonPath
//   (persistent, gitignored — survives restarts with no env, shell-independent),
//   3. ~/.claude.json. Lets this WSL app manage the NATIVE WINDOWS Claude,
//   e.g. claudeJsonPath = "/mnt/c/Users/<you>/.claude.json".
const CFG_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "mcp-config.json");
function resolveClaudeJson() {
  if (process.env.AFV_CLAUDE_JSON) return path.resolve(process.env.AFV_CLAUDE_JSON);
  try {
    const c = JSON.parse(fs.readFileSync(CFG_FILE, "utf8"));
    const p = c && c.claudeJsonPath ? String(c.claudeJsonPath) : "";
    // Running natively on Windows, a WSL-style "/mnt/..." override is invalid → ignore it and
    // use the native ~/.claude.json (same file). The override only matters for the WSL-hybrid run.
    if (p && !(process.platform === "win32" && /^\/mnt\//i.test(p))) return path.resolve(p);
  } catch {}
  return path.join(os.homedir(), ".claude.json");
}
const CLAUDE_JSON = resolveClaudeJson();
const BACKUP = CLAUDE_JSON + ".afv-backup"; // one-time pre-AFV snapshot, never overwritten
const TRANSPORTS = new Set(["stdio", "http", "sse"]);
const NAME_RE = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

function readJsonFile(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }
function readClaude() { return readJsonFile(CLAUDE_JSON) || {}; }
function backupOnce() { try { if (fs.existsSync(CLAUDE_JSON) && !fs.existsSync(BACKUP)) fs.copyFileSync(CLAUDE_JSON, BACKUP); } catch {} }
function writeClaude(obj) {
  backupOnce();
  const tmp = CLAUDE_JSON + ".afv-tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, CLAUDE_JSON); // atomic replace, preserves every other key
}

// ---- input coercion (client sends strings) ----
function parseArgs(v) {
  if (Array.isArray(v)) return v.map(String);
  const s = String(v == null ? "" : v).trim(); if (!s) return [];
  const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m;
  while ((m = re.exec(s))) out.push(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
  return out;
}
function parsePairs(v) {
  if (v && typeof v === "object" && !Array.isArray(v)) { const o = {}; for (const k of Object.keys(v)) o[String(k)] = String(v[k]); return o; }
  const o = {}; String(v == null ? "" : v).split(/\n+/).forEach((line) => { const i = line.indexOf("="); if (i > 0) { const k = line.slice(0, i).trim(); if (k) o[k] = line.slice(i + 1).trim(); } }); return o;
}

// Normalize a Claude Code mcpServers entry → the shape the UI/API uses.
function normalize(name, raw, scope, project) {
  raw = raw || {};
  const transport = TRANSPORTS.has(raw.type) ? raw.type : (raw.url ? "http" : "stdio");
  return {
    name, scope, project: project || "", editable: scope === "user",
    transport,
    command: String(raw.command || ""),
    args: Array.isArray(raw.args) ? raw.args.map(String) : [],
    env: (raw.env && typeof raw.env === "object") ? raw.env : {},
    url: String(raw.url || ""),
    headers: (raw.headers && typeof raw.headers === "object") ? raw.headers : {},
  };
}

// Aggregate across every scope Claude Code reads. User scope first (editable).
export function list() {
  const out = []; const j = readClaude();
  const um = j.mcpServers || {};
  for (const n of Object.keys(um)) out.push(normalize(n, um[n], "user", ""));
  // local scope: per-project overrides stored in ~/.claude.json
  if (j.projects && typeof j.projects === "object") {
    for (const p of Object.keys(j.projects)) {
      const lm = j.projects[p] && j.projects[p].mcpServers;
      if (lm && typeof lm === "object") for (const n of Object.keys(lm)) out.push(normalize(n, lm[n], "local", path.basename(p)));
    }
  }
  // project scope: committed .mcp.json in each workspace
  let projList = []; try { projList = (projects.list() || {}).projects || []; } catch {}
  for (const pr of projList) {
    if (!pr || !pr.path) continue;
    const f = path.join(pr.path, ".mcp.json"); const pj = readJsonFile(f);
    const pm = pj && pj.mcpServers;
    if (pm && typeof pm === "object") for (const n of Object.keys(pm)) out.push(normalize(n, pm[n], "project", pr.name));
  }
  return out;
}

function toClaudeEntry(s) {
  if (s.transport === "stdio") {
    return { type: "stdio", command: s.command, ...(s.args.length ? { args: s.args } : {}), ...(Object.keys(s.env).length ? { env: s.env } : {}) };
  }
  return { type: s.transport, url: s.url, ...(Object.keys(s.headers).length ? { headers: s.headers } : {}) };
}
function coerce(obj) {
  const transport = TRANSPORTS.has(obj.transport) ? obj.transport : "stdio";
  return { name: String(obj.name || "").trim(), transport, command: String(obj.command || "").trim(), args: parseArgs(obj.args), env: parsePairs(obj.env), url: String(obj.url || "").trim(), headers: parsePairs(obj.headers) };
}
function validate(s) {
  if (!NAME_RE.test(s.name)) throw new Error("Name must start with a letter and contain only letters, digits, _ or -");
  if (s.transport === "stdio") { if (!s.command) throw new Error("A stdio server requires a command"); }
  else if (!/^https?:\/\//i.test(s.url)) throw new Error("A " + s.transport + " server requires an http(s) URL");
}

export function add(obj) {
  const s = coerce(obj || {}); validate(s);
  const j = readClaude(); j.mcpServers = j.mcpServers || {};
  if (j.mcpServers[s.name]) throw new Error('a user-scope MCP server named "' + s.name + '" already exists');
  j.mcpServers[s.name] = toClaudeEntry(s); writeClaude(j);
  return normalize(s.name, j.mcpServers[s.name], "user", "");
}
export function update(name, patch) {
  const j = readClaude(); const um = j.mcpServers || {};
  if (!um[name]) throw new Error("no user-scope MCP server named " + name + " (only user-scope servers are editable here)");
  const cur = normalize(name, um[name], "user", "");
  const s = coerce({ ...cur, ...(patch || {}) }); validate(s);
  if (s.name !== name && um[s.name]) throw new Error('a user-scope MCP server named "' + s.name + '" already exists');
  delete um[name]; um[s.name] = toClaudeEntry(s); j.mcpServers = um; writeClaude(j);
  return normalize(s.name, um[s.name], "user", "");
}
export function remove(name) {
  const j = readClaude(); const um = j.mcpServers || {};
  if (!um[name]) throw new Error("no user-scope MCP server named " + name);
  delete um[name]; j.mcpServers = um; writeClaude(j);
  return { ok: true };
}

// chat.js: permit every synced server's tools (allowedTools acts as an allowlist).
export function allowedToolPrefixes() { return list().map((s) => "mcp__" + s.name); }

// Lightweight reachability check (NOT a full MCP handshake):
//  - stdio : resolve the command on PATH (no execution of the server).
//  - http/sse : GET the URL and report the HTTP status.
export async function test(name) {
  const s = list().find((x) => x.name === name);
  if (!s) throw new Error("unknown MCP server: " + name);
  if (s.transport === "stdio") {
    if (!s.command) return { ok: false, detail: "no command set" };
    const cmd = s.command;
    const onWin = process.platform === "win32";
    // Absolute Windows path (e.g. C:\...\python.exe) → check the real file. On WSL, translate to /mnt.
    const win = cmd.match(/^([A-Za-z]):[\\/](.*)$/);
    if (win) {
      const target = onWin ? cmd : "/mnt/" + win[1].toLowerCase() + "/" + win[2].replace(/\\/g, "/");
      return fs.existsSync(target)
        ? { ok: true, detail: "file có thật: " + cmd }
        : { ok: false, detail: "không thấy file (chưa build/cài?): " + cmd };
    }
    // Running under WSL but managing the native Windows config: a bare command resolves on the
    // WINDOWS PATH, which this WSL process cannot see. Don't report a false error.
    if (!onWin && CLAUDE_JSON.startsWith("/mnt/") && !cmd.includes("/")) {
      return { ok: null, unknown: true, detail: "lệnh PATH phía Windows — xác minh bằng /mcp trong Claude Code" };
    }
    const r = onWin
      ? spawnSync("where", [cmd], { encoding: "utf8" })
      : spawnSync("sh", ["-c", 'command -v "$1" || which "$1"', "sh", cmd], { encoding: "utf8" });
    const found = (r.stdout || "").trim().split(/\r?\n/)[0];
    return found ? { ok: true, detail: "found on PATH: " + found } : { ok: false, detail: "command not found on PATH: " + cmd };
  }
  try {
    const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(s.url, { method: "GET", headers: s.headers, signal: ctrl.signal });
    clearTimeout(to);
    return { ok: res.status < 500, detail: "HTTP " + res.status + (res.statusText ? " " + res.statusText : "") };
  } catch (e) { return { ok: false, detail: "unreachable: " + (e && e.message || e) }; }
}
