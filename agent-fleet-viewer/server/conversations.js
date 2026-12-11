// Chat conversations — multiple named threads per project (ARTEX-style).
// Each conversation carries its own agent (library slug or ""), model, effort, pinned.
// The chat session (chat.js) is keyed by conversation id; cwd comes from the project.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "conversations.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

function load() {
  try { const j = JSON.parse(fs.readFileSync(FILE, "utf8")); return Array.isArray(j.list) ? j.list : []; }
  catch { return []; }
}
function save(list) { fs.writeFileSync(FILE, JSON.stringify({ list }, null, 2) + "\n"); }
const rid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function order(list) {
  return list.slice().sort((a, b) => (a.pinned === b.pinned ? (b.updatedAt || 0) - (a.updatedAt || 0) : a.pinned ? -1 : 1));
}

export function list(project) {
  return order(load().filter((c) => !project || c.project === project));
}
export function get(id) { return load().find((c) => c.id === id) || null; }

export function create(project, { title = "", agent = "", model = "", effort = "" } = {}) {
  if (!project) throw new Error("project required");
  const all = load();
  const c = {
    id: rid(), project: String(project), title: String(title || "New chat").slice(0, 120),
    agent: String(agent || ""), model: String(model || ""), effort: String(effort || ""),
    pinned: false, createdAt: Date.now(), updatedAt: Date.now(),
  };
  all.push(c); save(all);
  return c;
}
export function update(id, patch) {
  const all = load();
  const c = all.find((x) => x.id === id);
  if (!c) throw new Error("unknown conversation");
  if (patch.title != null) c.title = String(patch.title).slice(0, 120);
  if (patch.agent != null) c.agent = String(patch.agent);
  if (patch.model != null) c.model = String(patch.model);
  if (patch.effort != null) c.effort = String(patch.effort);
  if (patch.pinned != null) c.pinned = !!patch.pinned;
  c.updatedAt = Date.now();
  save(all);
  return c;
}
export function touch(id) {
  const all = load();
  const c = all.find((x) => x.id === id);
  if (c) { c.updatedAt = Date.now(); save(all); }
  return c || null;
}
export function remove(id) {
  const all = load();
  const i = all.findIndex((x) => x.id === id);
  if (i < 0) throw new Error("unknown conversation");
  const [c] = all.splice(i, 1);
  save(all);
  return { removed: id, project: c.project };
}
// Drop every conversation of a project (called when a project is deleted).
export function removeByProject(project) {
  const all = load();
  const keep = all.filter((c) => c.project !== project);
  if (keep.length !== all.length) save(keep);
  return { removed: all.length - keep.length };
}
