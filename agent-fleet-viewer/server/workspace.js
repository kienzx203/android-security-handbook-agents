// Workspace — a path-confined file manager over a project's app-managed workspace dir
// (data/workspaces/<id>), where mission agents read/write loot, scripts and outputs.
import fs from "node:fs";
import path from "node:path";
import * as projects from "./projects.js";

const INLINE_MAX = 2 * 1024 * 1024;   // read text inline up to 2 MiB
const UPLOAD_MAX = 512 * 1024 * 1024; // 512 MiB per upload

// Resolve the project's workspace root (creates it if missing).
function base(ref) {
  if (!ref) throw new Error("project required");
  return projects.resolveProjectPath(ref);
}

// Resolve a relative path, guaranteeing it stays inside the workspace root.
function safe(root, rel) {
  const clean = String(rel || "").replace(/\\/g, "/").replace(/^\/+/, "");
  const abs = path.resolve(root, clean);
  const rootR = path.resolve(root);
  if (abs !== rootR && !abs.startsWith(rootR + path.sep)) throw new Error("path escapes workspace");
  return abs;
}
function relOf(root, abs) { const r = path.relative(path.resolve(root), abs).replace(/\\/g, "/"); return r; }

function looksBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

export function list(ref, rel) {
  const root = base(ref);
  const dir = safe(root, rel);
  let names = [];
  try { names = fs.readdirSync(dir); } catch (e) { if (e.code === "ENOENT") return { path: relOf(root, dir), entries: [] }; throw e; }
  const atRoot = path.resolve(dir) === path.resolve(root);
  const entries = names.filter((name) => !(atRoot && name === ".claude")).map((name) => {
    const abs = path.join(dir, name);
    let st; try { st = fs.statSync(abs); } catch { return null; }
    return { name, path: relOf(root, abs), dir: st.isDirectory(), size: st.size, mtime: st.mtimeMs };
  }).filter(Boolean);
  entries.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
  return { path: relOf(root, dir), entries };
}

export function read(ref, rel) {
  const root = base(ref);
  const abs = safe(root, rel);
  const st = fs.statSync(abs);
  if (st.isDirectory()) throw new Error("is a directory");
  const out = { path: relOf(root, abs), size: st.size, binary: false, tooLarge: false, content: "" };
  if (st.size > INLINE_MAX) { out.tooLarge = true; return out; }
  const buf = fs.readFileSync(abs);
  if (looksBinary(buf)) { out.binary = true; return out; }
  out.content = buf.toString("utf8");
  return out;
}

export function write(ref, rel, content) {
  const root = base(ref);
  const abs = safe(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, String(content == null ? "" : content), "utf8");
  return { ok: true, path: relOf(root, abs) };
}

// Upload base64-encoded files into a directory (path-confined). Names are
// basename-sanitized so no entry can traverse out of the target dir.
export function upload(ref, relDir, files) {
  const root = base(ref);
  const dir = safe(root, relDir);
  fs.mkdirSync(dir, { recursive: true });
  let uploaded = 0;
  const entries = [];
  for (const f of (Array.isArray(files) ? files : [])) {
    let name = path.basename(String((f && f.name) || "file")).replace(/[^\w.\- ]/g, "_").slice(0, 120) || "file";
    const abs = path.join(dir, name);
    const buf = Buffer.from(String((f && f.dataB64) || ""), "base64");
    if (buf.length > UPLOAD_MAX) continue;
    fs.writeFileSync(abs, buf);
    uploaded++;
    entries.push({ name, path: relOf(root, abs), size: buf.length });
  }
  return { uploaded, entries };
}

export function mkdir(ref, rel) {
  const root = base(ref);
  const abs = safe(root, rel);
  fs.mkdirSync(abs, { recursive: true });
  return { ok: true, path: relOf(root, abs) };
}

export function remove(ref, rel) {
  const root = base(ref);
  const abs = safe(root, rel);
  if (abs === path.resolve(root)) throw new Error("cannot delete workspace root");
  fs.rmSync(abs, { recursive: true, force: true });
  return { ok: true };
}

// Returns an absolute path for download (route streams it). Throws if invalid/dir.
export function resolveDownload(ref, rel) {
  const root = base(ref);
  const abs = safe(root, rel);
  const st = fs.statSync(abs);
  if (st.isDirectory()) throw new Error("is a directory");
  return { abs, name: path.basename(abs), size: st.size };
}

export { UPLOAD_MAX };
