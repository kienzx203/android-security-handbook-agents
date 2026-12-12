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

export function getState() {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles : [];
  return { config: getConfig(), profiles, activeProfile: o.activeProfile || "" };
}

export function addProfile(p) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles.slice() : [];
  const name = String((p && p.name) || "").trim();
  if (!name) throw new Error("Enter a name");
  const prof = { id: pid(), name, model: String((p && p.model) || ""), effort: normEffort(p && p.effort) };
  profiles.push(prof);
  o.profiles = profiles;
  save(o);
  return prof;
}

export function updateProfile(id, p) {
  const o = load();
  const profiles = Array.isArray(o.profiles) ? o.profiles.slice() : [];
  const i = profiles.findIndex((x) => x.id === id);
  if (i < 0) throw new Error("Profile not found");
  const prev = profiles[i];
  const name = p && p.name != null ? String(p.name).trim() : prev.name;
  if (!name) throw new Error("Enter a name");
  profiles[i] = {
    ...prev,
    name,
    model: p && p.model != null ? String(p.model) : prev.model,
    effort: p && p.effort != null ? normEffort(p.effort) : prev.effort,
  };
  o.profiles = profiles;
  // if this is the active profile, re-apply its model/effort to the defaults BEFORE saving
  if (o.activeProfile === id) applyActive(o, profiles[i]);
  save(o);
  return profiles[i];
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
