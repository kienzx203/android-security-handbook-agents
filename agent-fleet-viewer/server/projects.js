// Project management: list / create / (soft) delete project folders under a root directory.
// A "project" is just a directory the chat can run Claude Code in.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const SETTINGS = path.join(DATA_DIR, "settings.json");

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS, "utf8")); } catch { return {}; }
}
function saveSettings(s) { fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2) + "\n"); }

export function getRoot() {
  const s = loadSettings();
  return s.root || process.env.AFV_PROJECTS_ROOT || os.homedir();
}
export function setRoot(dir) {
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw new Error("Not a directory: " + abs);
  const s = loadSettings(); s.root = abs; saveSettings(s);
  return abs;
}

// reject names that escape the root
function safeName(name) {
  if (!name || typeof name !== "string") throw new Error("name required");
  if (name.includes("/") || name.includes("\\") || name.includes("..") || path.isAbsolute(name))
    throw new Error("invalid project name");
  return name.trim();
}
function inRoot(p) {
  const root = getRoot();
  const abs = path.resolve(p);
  const rel = path.relative(root, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("outside projects root");
  return abs;
}

export function list() {
  const root = getRoot();
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return { root, projects: [] }; }
  const projects = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules")
    .map((e) => {
      const p = path.join(root, e.name);
      let mtime = 0, hasClaude = false, skills = 0, agents = 0;
      try { mtime = fs.statSync(p).mtimeMs; } catch {}
      try { hasClaude = fs.existsSync(path.join(p, ".claude")); } catch {}
      if (hasClaude) {
        try { skills = fs.readdirSync(path.join(p, ".claude", "skills")).length; } catch {}
        try { agents = fs.readdirSync(path.join(p, ".claude", "agents")).filter(f=>f.endsWith(".md")).length; } catch {}
      }
      return { name: e.name, path: p, mtime, hasClaude, skills, agents };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return { root, projects };
}

export function create(name, { withClaude = false } = {}) {
  const n = safeName(name);
  const dir = inRoot(path.join(getRoot(), n));
  if (fs.existsSync(dir)) throw new Error("already exists");
  fs.mkdirSync(dir, { recursive: true });
  if (withClaude) {
    fs.mkdirSync(path.join(dir, ".claude", "skills"), { recursive: true });
    fs.mkdirSync(path.join(dir, ".claude", "agents"), { recursive: true });
  }
  return { name: n, path: dir };
}

// Soft delete: move to <root>/.afv-trash/<name>-<ts> instead of destroying data.
export function remove(name) {
  const n = safeName(name);
  const dir = inRoot(path.join(getRoot(), n));
  if (!fs.existsSync(dir)) throw new Error("not found");
  const trash = path.join(getRoot(), ".afv-trash");
  fs.mkdirSync(trash, { recursive: true });
  const dest = path.join(trash, `${n}-${Date.now()}`);
  try {
    fs.renameSync(dir, dest);
  } catch (e) {
    // Cross-device or a locked handle on DrvFs (/mnt/c): fall back to copy+rm.
    if (e && (e.code === "EXDEV" || e.code === "EPERM" || e.code === "EBUSY")) {
      fs.cpSync(dir, dest, { recursive: true });
      fs.rmSync(dir, { recursive: true, force: true });
    } else throw e;
  }
  return { trashed: dest, name: n };
}

// Restore a soft-deleted project folder back under the root (Undo).
export function restore(trashPath) {
  if (!trashPath || typeof trashPath !== "string") throw new Error("trash path required");
  const trashRoot = path.resolve(path.join(getRoot(), ".afv-trash"));
  const abs = path.resolve(trashPath);
  const rel = path.relative(trashRoot, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("not a trashed project");
  if (!fs.existsSync(abs)) throw new Error("trashed item no longer exists");
  // strip the -<timestamp> suffix we appended on delete
  const base = path.basename(abs).replace(/-\d{10,}$/, "");
  let name = base, dest = inRoot(path.join(getRoot(), name));
  if (fs.existsSync(dest)) { name = `${base}-restored-${Date.now()}`; dest = inRoot(path.join(getRoot(), name)); }
  try {
    fs.renameSync(abs, dest);
  } catch (e) {
    if (e && (e.code === "EXDEV" || e.code === "EPERM" || e.code === "EBUSY")) {
      fs.cpSync(abs, dest, { recursive: true });
      fs.rmSync(abs, { recursive: true, force: true });
    } else throw e;
  }
  return { name, path: dest };
}

export function resolveProjectPath(name) {
  return inRoot(path.join(getRoot(), safeName(name)));
}
