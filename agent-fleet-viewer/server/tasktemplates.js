// Task templates (ARTEX-style) — named presets that pre-fill the New-task form.
// ARTEX stores name/description/goal(+category/intercept rules). This app has no
// pentest asset model, so a template keeps the fields our task form actually uses:
// name, description, target. Stored in data/task-templates.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "task-templates.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

function load() {
  try { const j = JSON.parse(fs.readFileSync(FILE, "utf8")); return Array.isArray(j.list) ? j.list : []; }
  catch { return []; }
}
function save(list) { fs.writeFileSync(FILE, JSON.stringify({ list }, null, 2) + "\n"); }
const rid = () => "tt" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function clean(t) {
  return {
    id: t.id,
    name: String(t.name || "").slice(0, 120),
    description: String(t.description || "").slice(0, 4000),
    target: String(t.target || "").slice(0, 4000),
    createdAt: t.createdAt || Date.now(),
    updatedAt: t.updatedAt || Date.now(),
  };
}

export function list() {
  return load().slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function create(input = {}) {
  const name = String(input.name || "").trim();
  const description = String(input.description || "").trim();
  if (!name) throw new Error("name required");
  if (!description) throw new Error("description required");
  const all = load();
  const t = clean({ id: rid(), name, description, target: input.target, createdAt: Date.now(), updatedAt: Date.now() });
  all.push(t); save(all);
  return t;
}

export function update(id, patch = {}) {
  const all = load();
  const i = all.findIndex((t) => t.id === id);
  if (i < 0) throw new Error("unknown template");
  const cur = all[i];
  if (patch.name != null) { const n = String(patch.name).trim(); if (!n) throw new Error("name required"); cur.name = n.slice(0, 120); }
  if (patch.description != null) { const d = String(patch.description).trim(); if (!d) throw new Error("description required"); cur.description = d.slice(0, 4000); }
  if (patch.target != null) cur.target = String(patch.target).slice(0, 4000);
  cur.updatedAt = Date.now();
  all[i] = clean(cur); save(all);
  return all[i];
}

export function remove(id) {
  const all = load();
  const next = all.filter((t) => t.id !== id);
  if (next.length === all.length) throw new Error("unknown template");
  save(next);
  return { ok: true };
}
