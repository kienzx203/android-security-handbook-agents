// Per-agent configuration, prompt version history, mission "brains", wrap-up prompts
// and MCP/Skill/Tool visibility — the data behind the ARTEX-style Agent detail drawer.
//
// AFV reality vs ARTEX: AFV drives ONE Claude CLI (no Postgres, no worker loop engine).
// So the FUNCTIONAL parts are: prompt editing (writes the agent .md body, which is the
// appendSystemPrompt of real chats bound to the agent) + version history + Restore
// defaults + LLM-profile binding + web-search toggle. The rest (max loop, runtime,
// interactive shell, mission brains, wrap-up, visibility) are persisted faithfully but
// have no AFV runtime effect — the drawer labels them accordingly.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as library from "./library.js";
import * as llm from "./llm.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CFG_DIR = path.join(__dirname, "..", "data", "agent-config");
fs.mkdirSync(CFG_DIR, { recursive: true });

const MISSION_AGENTS = new Set(["mainagent", "planner", "worker", "goals"]);
const MISSIONS = ["redteam", "review-source", "design-review", "pentest"];

const GLOBAL_VARS = [
  { name: "Now", source: "runtime", example: "2026-12-12 14:30:00", description: "Server current time, refreshed live each run." },
  { name: "DataDir", source: "runtime", example: "/app/data", description: "Server data root dir (each agent writes to <DataDir>/<taskID>)." },
];
const AGENT_VARS = {
  goals: [{ name: "EngagementDescription", source: "exploration", example: "test the example.com site", description: "Task description / target background." }],
  planner: [
    { name: "Goal", source: "exploration", example: "gain administrator access to example.com", description: "Overall task goal." },
    { name: "AssetSummary", source: "distilled", example: "domain:3 ip:5 site:2", description: "Asset count/type-distribution summary (optional)." },
  ],
  mainagent: [
    { name: "Goal", source: "exploration", example: "gain administrator access to example.com", description: "Current task goal." },
    { name: "AssetSummary", source: "distilled", example: "domain:3 ip:5", description: "Opening situation summary (optional)." },
    { name: "FindingsSummary", source: "distilled", example: "high:1 medium:2", description: "Confirmed vulnerability summary (optional)." },
  ],
  worker: [
    { name: "ProxyAddr", source: "runtime", example: "127.0.0.1:8080", description: "Recording proxy address." },
    { name: "WorkerName", source: "runtime", example: "worker-1", description: "Worker self-identifier (optional)." },
  ],
};

const GENERIC_WRAPUP_DEFAULT = "You are about to stop. First persist any identified-but-unrecorded findings/facts with the appropriate tools, then give a one-line summary of what you accomplished and what remains.";
const WRAPUP_MAX_DEFAULT = 10;

function file(id) { return path.join(CFG_DIR, String(id).replace(/[^a-zA-Z0-9._-]/g, "_") + ".json"); }
function load(id) { try { return JSON.parse(fs.readFileSync(file(id), "utf8")); } catch { return {}; } }
function save(id, o) { fs.writeFileSync(file(id), JSON.stringify(o, null, 2)); }
function num0(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0; }
function exists(id) { return library.listAgents().some((a) => a.id === id); }

// On first access, capture the current .md body as the built-in default + seed version v1.
function ensureSeed(id, cfg) {
  let dirty = false;
  if (cfg.default == null) { cfg.default = library.agentBody(id); dirty = true; }
  if (!Array.isArray(cfg.versions) || !cfg.versions.length) {
    cfg.versions = [{ version: 1, ts: new Date().toISOString(), note: "built-in default", template_text: library.agentBody(id) }];
    dirty = true;
  }
  if (cfg.runSeconds == null) { cfg.runSeconds = 1200; dirty = true; }
  if (cfg.maxTurns == null) { cfg.maxTurns = 0; dirty = true; }
  if (dirty) save(id, cfg);
  return cfg;
}

// Raw config for chat.js (LLM-profile binding + web-search).
export function getConfig(id) { return ensureSeed(id, load(id)); }
export function remove(id) { try { fs.rmSync(file(id), { force: true }); } catch {} }

export function getDetail(id) {
  if (!exists(id)) throw new Error("agent not found");
  const a = library.agentDetail(id);
  const cfg = ensureSeed(id, load(id));
  const st = llm.getState();
  const vars = (AGENT_VARS[id] || []).filter((v) => !GLOBAL_VARS.some((g) => g.name === v.name)).concat(GLOBAL_VARS);
  return {
    agent: {
      key: id, name: a.name, description: a.description, builtin: !!a.builtin, icon: a.icon || "", bindings: a.bindings || "",
      llm_profile_id: cfg.llmProfileId || "", max_turns: cfg.maxTurns || 0, run_seconds: cfg.runSeconds == null ? 1200 : cfg.runSeconds,
      web_search: !!cfg.webSearch, interactive_shell: !!cfg.interactiveShell,
    },
    prompt: library.agentBody(id),
    variables: vars,
    versions: (cfg.versions || []).slice().sort((x, y) => y.version - x.version),
    llm_profiles: (st.profiles || []).map((p) => ({ id: p.id, name: p.name, model: p.model, is_default: p.id === st.activeProfile })),
    mission_agent: MISSION_AGENTS.has(id),
    missions: MISSIONS,
    mission_prompts: cfg.missionPrompts || {},
    visibility: { mcp: cfg.visibilityMcp || [], skill: cfg.visibilitySkill || [], tools: cfg.visibilityTools || [] },
    wrapup_prompt: cfg.wrapupPrompt || "", wrapup_default: GENERIC_WRAPUP_DEFAULT,
    wrapup_max_turns: cfg.wrapupMaxTurns || 0, wrapup_max_turns_default: WRAPUP_MAX_DEFAULT,
    task_timeout_wrapup_supported: id === "worker" || id === "planner",
    task_timeout_wrapup_prompt: cfg.taskTimeoutWrapupPrompt || "", task_timeout_wrapup_default: GENERIC_WRAPUP_DEFAULT,
    task_timeout_wrapup_max_turns: cfg.taskTimeoutWrapupMaxTurns || 0, task_timeout_wrapup_max_turns_default: WRAPUP_MAX_DEFAULT,
  };
}

export function saveConfig(id, patch) {
  if (!exists(id)) throw new Error("agent not found");
  const cfg = ensureSeed(id, load(id));
  if (patch.llm_profile_id !== undefined) cfg.llmProfileId = patch.llm_profile_id == null ? "" : String(patch.llm_profile_id);
  if (patch.max_turns !== undefined) cfg.maxTurns = num0(patch.max_turns);
  if (patch.run_seconds !== undefined) cfg.runSeconds = num0(patch.run_seconds);
  if (patch.web_search !== undefined) cfg.webSearch = !!patch.web_search;
  if (patch.interactive_shell !== undefined) cfg.interactiveShell = !!patch.interactive_shell;
  save(id, cfg);
  return { ok: true, max_turns: cfg.maxTurns, run_seconds: cfg.runSeconds };
}

export function savePrompt(id, template, note) {
  if (!exists(id)) throw new Error("agent not found");
  const cfg = ensureSeed(id, load(id));
  const body = String(template == null ? "" : template);
  library.setAgentBody(id, body); // affects real chats bound to this agent
  const v = (cfg.versions || []).reduce((m, x) => Math.max(m, x.version), 0) + 1;
  cfg.versions = (cfg.versions || []).concat([{ version: v, ts: new Date().toISOString(), note: String(note || "") || "(no note)", template_text: body }]);
  save(id, cfg);
  return { version: v };
}

export function resetPrompt(id) {
  if (!exists(id)) throw new Error("agent not found");
  const cfg = ensureSeed(id, load(id));
  const def = cfg.default != null ? cfg.default : library.agentBody(id);
  library.setAgentBody(id, def);
  const v = (cfg.versions || []).reduce((m, x) => Math.max(m, x.version), 0) + 1;
  cfg.versions = (cfg.versions || []).concat([{ version: v, ts: new Date().toISOString(), note: "reset to built-in default", template_text: def }]);
  save(id, cfg);
  return { version: v };
}

export function saveMissionPrompt(id, mission, body) {
  if (!exists(id)) throw new Error("agent not found");
  if (!MISSION_AGENTS.has(id)) throw new Error("not a mission agent");
  if (!MISSIONS.includes(mission)) throw new Error("unknown mission");
  const cfg = ensureSeed(id, load(id));
  cfg.missionPrompts = cfg.missionPrompts || {};
  cfg.missionPrompts[mission] = String(body || "");
  save(id, cfg);
  return { ok: true };
}

export function saveWrapup(id, patch) {
  const cfg = ensureSeed(id, load(id));
  if (patch.prompt !== undefined) cfg.wrapupPrompt = String(patch.prompt || "");
  if (patch.max_turns !== undefined) cfg.wrapupMaxTurns = num0(patch.max_turns);
  save(id, cfg);
  return { ok: true };
}
export function resetWrapup(id) {
  const cfg = ensureSeed(id, load(id)); cfg.wrapupPrompt = ""; cfg.wrapupMaxTurns = 0; save(id, cfg);
  return { ok: true, wrapup_default: GENERIC_WRAPUP_DEFAULT, wrapup_max_turns_default: WRAPUP_MAX_DEFAULT };
}
export function saveTaskTimeoutWrapup(id, patch) {
  const cfg = ensureSeed(id, load(id));
  if (patch.prompt !== undefined) cfg.taskTimeoutWrapupPrompt = String(patch.prompt || "");
  if (patch.max_turns !== undefined) cfg.taskTimeoutWrapupMaxTurns = num0(patch.max_turns);
  save(id, cfg);
  return { ok: true };
}
export function resetTaskTimeoutWrapup(id) {
  const cfg = ensureSeed(id, load(id)); cfg.taskTimeoutWrapupPrompt = ""; cfg.taskTimeoutWrapupMaxTurns = 0; save(id, cfg);
  return { ok: true, task_timeout_wrapup_default: GENERIC_WRAPUP_DEFAULT, task_timeout_wrapup_max_turns_default: WRAPUP_MAX_DEFAULT };
}

export function saveVisibility(id, { mcp, skill, tools }) {
  const cfg = ensureSeed(id, load(id));
  if (Array.isArray(mcp)) cfg.visibilityMcp = mcp.slice();
  if (Array.isArray(skill)) cfg.visibilitySkill = skill.slice();
  if (Array.isArray(tools)) cfg.visibilityTools = tools.slice();
  save(id, cfg);
  return { ok: true };
}

// Substitute {{.Var}} with each variable's example value (global + per-agent catalog).
export function preview(id, template) {
  const map = {};
  (AGENT_VARS[id] || []).concat(GLOBAL_VARS).forEach((v) => { map[v.name] = v.example; });
  const tmpl = template != null && template !== "" ? String(template) : library.agentBody(id);
  let unknown = null;
  const rendered = tmpl.replace(/\{\{\s*\.([A-Za-z0-9_]+)\s*\}\}/g, (m, n) => {
    if (n in map) return map[n];
    unknown = unknown || n; return m;
  });
  if (unknown) return { rendered: "", error: "unknown variable {{." + unknown + "}} (not in this agent's catalog)" };
  return { rendered };
}
