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
