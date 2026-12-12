// Custom tools + system-tool overrides (ARTEX "Tool" page).
// - Custom tools (shell/command/script/http) are stored in data/custom-tools.json and
//   can be exercised with a real Test run; enabled exec tools are also registered as an
//   in-process MCP server so the live agents can actually call them (chat.js).
// - System (built-in) tools can't be redefined, but their description / Agent bindings /
//   enabled flag are overridden in data/tool-overrides.json.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const CT_FILE = path.join(DATA_DIR, "custom-tools.json");
const OVR_FILE = path.join(DATA_DIR, "tool-overrides.json");
const KINDS = new Set(["shell", "command", "script", "http"]);
const KEY_RE = /^[a-z][a-z0-9_]*$/;

function readJson(f, dflt) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return dflt; } }
function writeJson(f, v) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); }

// ---- custom tools ----
export function list() { const a = readJson(CT_FILE, []); return Array.isArray(a) ? a : []; }
export function get(key) { return list().find((t) => t.key === key) || null; }
function save(arr) { writeJson(CT_FILE, arr); }

function sanitize(t, isNew) {
  const kind = KINDS.has(t.kind) ? t.kind : "shell";
  const exec = (t.exec && typeof t.exec === "object") ? t.exec : {};
  const out = {
    key: String(t.key || ""),
    description: String(t.description || ""),
    schema: (t.schema && typeof t.schema === "object") ? t.schema : {},
    agents: Array.isArray(t.agents) ? t.agents.map(String) : [],
    enabled: t.enabled !== false,
    kind,
    exec: kind === "shell" ? {} : exec,
    deferred: kind === "shell" ? false : !!t.deferred,
  };
  return out;
}

export function create(t) {
  t = t || {};
  const key = String(t.key || "").trim();
  if (!KEY_RE.test(key)) throw new Error("Key must start with a lowercase letter and contain only lowercase letters, digits, and underscores");
  if (SYSTEM_KEYS.has(key) || get(key)) throw new Error("this key already exists (built-in or custom tool)");
  if (t.kind === "http" && !hasProps(t.schema)) throw new Error("HTTP tools require a nonempty parameter JSON Schema with properties");
  const arr = list();
  arr.push(sanitize({ ...t, key }, true));
  save(arr);
  return { key };
}
export function update(key, patch) {
  const arr = list();
  const i = arr.findIndex((t) => t.key === key);
  if (i < 0) throw new Error("only custom tools can be edited");
  const kind = patch.kind || arr[i].kind;
  if (kind === "http" && !hasProps(patch.schema != null ? patch.schema : arr[i].schema)) throw new Error("HTTP tools require a nonempty parameter JSON Schema with properties");
  arr[i] = sanitize({ ...arr[i], ...patch, key }, false);
  save(arr);
  return { ok: true };
}
export function remove(key) {
  const arr = list();
  const next = arr.filter((t) => t.key !== key);
  if (next.length === arr.length) throw new Error("not found");
  save(next);
  return { deleted: key };
}
function hasProps(schema) { return !!(schema && typeof schema === "object" && schema.properties && Object.keys(schema.properties).length); }

// ---- system-tool overrides ----
let SYSTEM_KEYS = new Set();
export function setSystemKeys(keys) { SYSTEM_KEYS = new Set(keys); }
export function overrides() { const o = readJson(OVR_FILE, {}); return (o && typeof o === "object") ? o : {}; }
export function saveOverride(key, patch) {
  if (!SYSTEM_KEYS.has(key)) throw new Error("only system tools can be overridden here");
  const o = overrides();
  const cur = o[key] || {};
  if (patch.description != null) cur.description = String(patch.description);
  if (patch.agents != null) cur.agents = Array.isArray(patch.agents) ? patch.agents.map(String) : [];
  if (patch.enabled != null) cur.enabled = !!patch.enabled;
  if (patch.schema != null && typeof patch.schema === "object") cur.schema = patch.schema;
  o[key] = cur;
  writeJson(OVR_FILE, o);
  return { ok: true };
}
export function resetOverride(key) { const o = overrides(); delete o[key]; writeJson(OVR_FILE, o); return { ok: true }; }

// ---- execution (Test run + live runtime) ----
function subst(str, params) {
  return String(str == null ? "" : str).replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (m, k) => (params && params[k] != null ? String(params[k]) : m));
}
function clip(s) { s = String(s == null ? "" : s); return s.length > 20000 ? s.slice(0, 20000) + "\n…(truncated)" : s; }

// Run one exec spec with the given params. Returns { output, is_error }.
export async function runExec({ kind, exec, params }) {
  exec = exec || {}; params = params || {};
  const timeout = Math.min(Math.max(Number(exec.timeout_ms) || 15000, 1000), 60000);
  if (kind === "shell") return { output: "a shell-kind tool is a bash environment declaration and has nothing to execute", is_error: true };
  if (kind === "command") {
    const cmd = subst(exec.command || "", params);
    const r = process.platform === "win32"
      ? spawnSync("cmd", ["/d", "/s", "/c", cmd], { encoding: "utf8", timeout, maxBuffer: 4 * 1024 * 1024 })
      : spawnSync("bash", ["-lc", cmd], { encoding: "utf8", timeout, maxBuffer: 4 * 1024 * 1024 });
    if (r.error) return { output: String(r.error.message || r.error), is_error: true };
    return { output: clip((r.stdout || "") + (r.stderr ? "\n" + r.stderr : "")), is_error: r.status !== 0 };
  }
  if (kind === "script") {
    const env = { ...process.env };
    for (const k of Object.keys(params)) env["TOOL_" + k.toUpperCase()] = String(params[k]);
    const py = process.platform === "win32" ? "python" : "python3";
    const r = spawnSync(py, ["-I", "-c", String(exec.code || ""), "--"], { input: JSON.stringify(params), env, encoding: "utf8", timeout, maxBuffer: 4 * 1024 * 1024 });
    if (r.error) return { output: String(r.error.message || r.error), is_error: true };
    return { output: clip((r.stdout || "") + (r.stderr ? "\n" + r.stderr : "")), is_error: r.status !== 0 };
  }
  if (kind === "http") {
    const url = subst(exec.url || "", params);
    const headers = {};
    const hsrc = (exec.headers && typeof exec.headers === "object") ? exec.headers : {};
    for (const k of Object.keys(hsrc)) headers[k] = subst(hsrc[k], params);
    const method = String(exec.method || "GET").toUpperCase();
    const body = (method === "GET" || method === "HEAD") ? undefined : subst(exec.body || "", params);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(url, { method, headers, body, signal: ctl.signal });
      const text = await res.text();
      return { output: clip("HTTP " + res.status + " " + res.statusText + "\n\n" + text), is_error: !res.ok };
    } catch (e) { return { output: String(e && e.message || e), is_error: true }; }
    finally { clearTimeout(to); }
  }
  return { output: "unknown kind", is_error: true };
}
