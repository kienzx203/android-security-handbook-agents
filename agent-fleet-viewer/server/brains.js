// Mission Brains — editable system prompts per (mission, role), ARTEX-style.
// Resolution the engine uses: per-task override > mission brain > built-in default.
// Stored in data/brains.json as { "<mission>/<role>": body }. Empty clears (inherit default).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "brains.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

export const MISSIONS = [
  { key: "pentest", label: "Pentest" },
  { key: "redteam", label: "Red Team" },
  { key: "source", label: "Source Review" },
  { key: "design", label: "Design Review" },
];
// Roles the engine actually runs today. (mainagent/goals reserved for later.)
export const ROLES = [
  { key: "planner", label: "Planner" },
  { key: "worker", label: "Worker" },
];

// Built-in defaults (what the engine used before brains existed). Mission-agnostic
// base text; a mission brain overrides it per mission.
export const DEFAULT_BRAINS = {
  planner:
    "You are the PLANNER of a shared Mission Board (blackboard). Decompose the task into concrete, " +
    "independently-executable INTENTS for a worker pool. Call plan_get_board first to see the task, goals, " +
    "existing intents (avoid duplicates), findings and coverage. Call plan_set_goals once with the deliverables. " +
    "Then call plan_add_intent for each next small, specific, parallelisable unit of work. When the goals are " +
    "covered and the board shows no promising leads left, call plan_finish. Do NOT do the work yourself — only plan. " +
    "Be concise.",
  worker:
    "You are a WORKER executing ONE assigned intent. Do the work with your tools, then record results on the shared " +
    "board: work_add_finding for every confirmed issue (with severity + evidence), work_record_coverage for every " +
    "area you examined INCLUDING negatives (tested_safe/no_issue/ruled_out), work_add_fact for durable facts, and " +
    "work_add_hint to hand leads to the planner / other workers. Call work_get_board first to avoid duplicating. " +
    "Stay strictly within your intent, then stop.",
};

function load() {
  try { const r = JSON.parse(fs.readFileSync(FILE, "utf8")); return r && typeof r === "object" ? r : {}; }
  catch { return {}; }
}
function save(o) { fs.writeFileSync(FILE, JSON.stringify(o, null, 2) + "\n"); }

const valid = (m, r) => MISSIONS.some((x) => x.key === m) && ROLES.some((x) => x.key === r);
const keyOf = (m, r) => m + "/" + r;

// override body only (may be "")
export function getOverride(mission, role) { return load()[keyOf(mission, role)] || ""; }
// what the engine should use: override if non-empty, else built-in default
export function effectiveBrain(mission, role) {
  const o = getOverride(mission, role);
  return (o && o.trim()) ? o : (DEFAULT_BRAINS[role] || "");
}
export function setBrain(mission, role, body) {
  if (!valid(mission, role)) throw new Error("unknown mission/role");
  const o = load();
  const k = keyOf(mission, role);
  if (body && String(body).trim()) o[k] = String(body);
  else delete o[k]; // clear -> inherit default
  save(o);
  return { mission, role, overridden: !!o[k] };
}
// full matrix for the UI
export function list() {
  const store = load();
  return {
    missions: MISSIONS, roles: ROLES,
    brains: MISSIONS.flatMap((m) => ROLES.map((r) => {
      const ov = store[keyOf(m.key, r.key)] || "";
      return {
        mission: m.key, role: r.key,
        override: ov,
        overridden: !!(ov && ov.trim()),
        default: DEFAULT_BRAINS[r.key] || "",
        effective: (ov && ov.trim()) ? ov : (DEFAULT_BRAINS[r.key] || ""),
      };
    })),
  };
}
