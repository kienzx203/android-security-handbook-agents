// System projects: a registry the app owns, NOT a listing of folders on disk.
// Each project is a named entity with a stable id. The app auto-creates and owns
// a hidden working directory for it under data/workspaces/<id>/ so the chat and
// mission engine have a cwd to run Claude Code in — the user never deals with paths.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const WORKSPACES = path.join(DATA_DIR, "workspaces");
const TRASH = path.join(DATA_DIR, ".trash");
const REGISTRY = path.join(DATA_DIR, "projects.json");

function ensureDirs() {
  fs.mkdirSync(WORKSPACES, { recursive: true });
  fs.mkdirSync(TRASH, { recursive: true });
}
ensureDirs();

function loadRegistry() {
  try { const r = JSON.parse(fs.readFileSync(REGISTRY, "utf8")); return { projects: Array.isArray(r.projects) ? r.projects : [] }; }
  catch { return { projects: [] }; }
}
function saveRegistry(r) { fs.writeFileSync(REGISTRY, JSON.stringify({ projects: r.projects || [] }, null, 2) + "\n"); }

function genId() { return "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); }

function cleanName(name) {
  if (!name || typeof name !== "string") throw new Error("name required");
  const n = name.trim();
  if (!n) throw new Error("name required");
  if (n.length > 80) throw new Error("name too long");
  if (n.includes("/") || n.includes("\\")) throw new Error("name cannot contain slashes");
  return n;
}

// rename with copy+rm fallback for DrvFs (/mnt/c) locked-handle / cross-device cases
function moveDir(src, dest) {
  try { fs.renameSync(src, dest); }
  catch (e) {
    if (e && (e.code === "EXDEV" || e.code === "EPERM" || e.code === "EBUSY" || e.code === "ENOTEMPTY")) {
      fs.cpSync(src, dest, { recursive: true });
      fs.rmSync(src, { recursive: true, force: true });
    } else throw e;
  }
}

function wsPath(id) { return path.join(WORKSPACES, id); }

function stat(entry) {
  const p = wsPath(entry.id);
  let mtime = entry.createdAt || 0, hasClaude = false, skills = 0, agents = 0;
  try { mtime = fs.statSync(p).mtimeMs; } catch {}
  try { hasClaude = fs.existsSync(path.join(p, ".claude")); } catch {}
  if (hasClaude) {
    try { skills = fs.readdirSync(path.join(p, ".claude", "skills")).length; } catch {}
    try { agents = fs.readdirSync(path.join(p, ".claude", "agents")).filter((f) => f.endsWith(".md")).length; } catch {}
  }
  return { id: entry.id, name: entry.name, path: p, mtime, createdAt: entry.createdAt || 0, hasClaude, skills, agents };
}

// Kept for /api/settings display only — this is the app-managed workspaces base,
// no longer a user-editable "projects root".
export function getRoot() { return WORKSPACES; }
export function setRoot() { return WORKSPACES; }

export function list() {
  ensureDirs();
  const reg = loadRegistry();
  const projects = reg.projects.map(stat).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { root: WORKSPACES, projects };
}

export function create(name, { withClaude = true } = {}) {
  const n = cleanName(name);
  const reg = loadRegistry();
  if (reg.projects.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new Error("a project with that name already exists");
  ensureDirs();
  const id = genId();
  const dir = wsPath(id);
  if (withClaude) {
    fs.mkdirSync(path.join(dir, ".claude", "skills"), { recursive: true });
    fs.mkdirSync(path.join(dir, ".claude", "agents"), { recursive: true });
  } else {
    fs.mkdirSync(dir, { recursive: true });
  }
  const entry = { id, name: n, createdAt: Date.now() };
  reg.projects.push(entry);
  saveRegistry(reg);
  return { id, name: n, path: dir };
}

// Soft delete: unregister + move the workspace to data/.trash/<id>-<ts> (with
// a meta file so it can be restored). Accepts a project name or id.
export function remove(ref) {
  const reg = loadRegistry();
  const i = reg.projects.findIndex((p) => p.name === ref || p.id === ref);
  if (i < 0) throw new Error("not found");
  const entry = reg.projects[i];
  ensureDirs();
  const dest = path.join(TRASH, `${entry.id}-${Date.now()}`);
  const src = wsPath(entry.id);
  if (fs.existsSync(src)) moveDir(src, dest);
  else fs.mkdirSync(dest, { recursive: true });
  try { fs.writeFileSync(path.join(dest, ".afv-meta.json"), JSON.stringify(entry) + "\n"); } catch {}
  reg.projects.splice(i, 1);
  saveRegistry(reg);
  return { trashed: dest, id: entry.id, name: entry.name };
}

// Restore a soft-deleted project (Undo): move its workspace back + re-register.
export function restore(trashPath) {
  if (!trashPath || typeof trashPath !== "string") throw new Error("trash path required");
  const abs = path.resolve(trashPath);
  const rel = path.relative(path.resolve(TRASH), abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("not a trashed project");
  if (!fs.existsSync(abs)) throw new Error("trashed item no longer exists");
  let entry;
  try { entry = JSON.parse(fs.readFileSync(path.join(abs, ".afv-meta.json"), "utf8")); }
  catch { throw new Error("trash metadata missing"); }
  const reg = loadRegistry();
  let name = entry.name;
  if (reg.projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) name = name + " (restored)";
  const dir = wsPath(entry.id);
  ensureDirs();
  moveDir(abs, dir);
  try { fs.rmSync(path.join(dir, ".afv-meta.json"), { force: true }); } catch {}
  reg.projects.push({ id: entry.id, name, createdAt: entry.createdAt || Date.now() });
  saveRegistry(reg);
  return { id: entry.id, name, path: dir };
}

// Resolve a project (by name or id, as sent from the UI) to its workspace path.
export function resolveProjectPath(ref) {
  const reg = loadRegistry();
  const e = reg.projects.find((p) => p.name === ref || p.id === ref);
  if (!e) throw new Error("unknown project: " + ref);
  const dir = wsPath(e.id);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
