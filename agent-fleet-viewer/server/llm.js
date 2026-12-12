// LLM settings — default models the engine + chat use. Adapted to this app's reality:
// it drives one logged-in Claude Code CLI (no multi-provider API keys), so "LLM config"
// here means the default model per role (planner/worker/chat) + reasoning effort.
// Stored in data/llm.json. Per-task / per-chat pins still override these defaults.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "llm.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DEFAULTS = { plannerModel: "opus", workerModel: "sonnet", chatModel: "", effort: "" };
const EFFORTS = ["", "low", "medium", "high", "xhigh", "max"];
const KEYS = Object.keys(DEFAULTS);

function load() {
  try { const r = JSON.parse(fs.readFileSync(FILE, "utf8")); return r && typeof r === "object" ? r : {}; }
  catch { return {}; }
}
function save(o) { fs.writeFileSync(FILE, JSON.stringify(o, null, 2) + "\n"); }

export function getConfig() { return { ...DEFAULTS, ...load() }; }

export function setConfig(partial) {
  const cur = load();
  const next = { ...cur };
  for (const k of KEYS) {
    if (partial && partial[k] != null) {
      let v = String(partial[k]);
      if (k === "effort" && EFFORTS.indexOf(v) < 0) v = "";
      next[k] = v;
    }
  }
  save(next);
  return getConfig();
}

/* ---------- Model profiles (named {model, effort} presets) ----------
   This app drives one logged-in Claude Code CLI, so a "profile" is a named
   preset of model + reasoning effort. The active profile's model/effort
   become the default (config.chatModel/effort). Fully persisted + CRUD. */
function normEffort(v) { v = String(v || ""); return EFFORTS.indexOf(v) < 0 ? "" : v; }
function pid() { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function numOr0(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; }
function s_(v) { return v == null ? "" : String(v); }
function maskKey(k) { k = String(k || ""); if (!k) return ""; return k.length <= 4 ? "••••" : "••••" + k.slice(-4); }
const FMTS = ["anthropic", "openai", "openai-responses", "ollama"];

// Build a stored profile from input, falling back to `base` for omitted fields.
function sanitize(p, base) {
  p = p || {}; base = base || {};
  const pick = (k, def) => (p[k] != null ? p[k] : (base[k] != null ? base[k] : def));
  let fmt = s_(pick("format", "anthropic")); if (FMTS.indexOf(fmt) < 0) fmt = "anthropic";
  // apiKey: overwrite only when a non-empty string is supplied; blank = keep existing (unchanged)
  const apiKey = (typeof p.apiKey === "string" && p.apiKey !== "") ? p.apiKey : s_(base.apiKey);
  return {
    name: s_(pick("name", "")).trim(),
    format: fmt,
    model: s_(pick("model", "")),
    effort: normEffort(pick("effort", "")),
    baseUrl: s_(pick("baseUrl", "")).trim(),
    proxy: s_(pick("proxy", "")).trim(),
    sessionHeader: s_(pick("sessionHeader", "")).trim(),
    apiKey,
    ratePerSecond: numOr0(pick("ratePerSecond", 0)),
    ratePerMinute: numOr0(pick("ratePerMinute", 0)),
    contextK: numOr0(pick("contextK", 0)),
    maxConcurrent: numOr0(pick("maxConcurrent", 0)),
  };
}
// Strip the raw key before returning a profile to the client; expose a masked hint only.
function pub(prof) { const { apiKey, ...rest } = prof; return { ...rest, apiKeyHint: maskKey(apiKey), hasKey: !!apiKey }; }

export function getState() {
  const o = load();
  const profiles = (Array.isArray(o.profiles) ? o.profiles : []).map(pub);
  return { config: getConfig(), profiles, activeProfile: o.activeProfile || "" };
}

export function addProfile(p) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles.slice() : [];
  const s = sanitize(p, {});
  if (!s.name) throw new Error("Enter a name");
  const prof = { id: pid(), ...s };
  profiles.push(prof);
  o.profiles = profiles;
  save(o);
  return pub(prof);
}

export function updateProfile(id, p) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles.slice() : [];
  const i = profiles.findIndex((x) => x.id === id);
  if (i < 0) throw new Error("Profile not found");
  const s = sanitize(p, profiles[i]);
  if (!s.name) throw new Error("Enter a name");
  profiles[i] = { ...profiles[i], ...s };
  o.profiles = profiles;
  // if this is the active profile, re-apply its model/effort to the defaults BEFORE saving
  if (o.activeProfile === id) applyActive(o, profiles[i]);
  save(o);
  return pub(profiles[i]);
}

export function deleteProfile(id) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles : [];
  const next = profiles.filter((x) => x.id !== id);
  o.profiles = next;
  if (o.activeProfile === id) o.activeProfile = "";
  save(o);
  return { ok: true };
}

function applyActive(o, prof) {
  o.chatModel = prof ? String(prof.model || "") : "";
  o.effort = prof ? normEffort(prof.effort) : (o.effort || "");
}

export function activateProfile(id) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles : [];
  const prof = profiles.find((x) => x.id === id);
  if (!prof) throw new Error("Profile not found");
  o.activeProfile = id;
  applyActive(o, prof);
  save(o);
  return getState();
}
