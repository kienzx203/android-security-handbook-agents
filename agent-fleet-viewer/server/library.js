// System-wide skill/agent library the app owns (data/library/{skills,agents}).
// It is mirrored into every project workspace's .claude/ so the Claude Agent SDK
// (settingSources: ["user","project","local"]) loads them for every project —
// add once, available everywhere. Does NOT touch the user's real ~/.claude.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const LIB = path.join(DATA_DIR, "library");
const SKILLS = path.join(LIB, "skills");   // each skill = <slug>/SKILL.md (+ files)
const AGENTS = path.join(LIB, "agents");   // each agent = <slug>.md

function ensureDirs() { fs.mkdirSync(SKILLS, { recursive: true }); fs.mkdirSync(AGENTS, { recursive: true }); }
ensureDirs();

function slugify(s) {
  const slug = String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!slug) throw new Error("name must contain letters or digits");
  if (slug.length > 64) throw new Error("name too long");
  return slug;
}
function safeId(id) {
  if (!id || !/^[a-z0-9-]+$/.test(id)) throw new Error("invalid id");
  return id;
}
function safeReaddir(d) { try { return fs.readdirSync(d); } catch { return []; } }

// minimal YAML frontmatter parser (key: value lines between --- fences)
function parseFront(md) {
  const m = /^---\s*\n([\s\S]*?)\n---\s*\n?/.exec(md || "");
  const out = {};
  if (m) m[1].split("\n").forEach((line) => {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  });
  return out;
}
function front(obj) {
  return "---\n" + Object.entries(obj).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${v}`).join("\n") + "\n---\n";
}

export function listSkills() {
  return safeReaddir(SKILLS)
    .filter((e) => { try { return fs.statSync(path.join(SKILLS, e)).isDirectory(); } catch { return false; } })
    .map((e) => {
      let f = {}; try { f = parseFront(fs.readFileSync(path.join(SKILLS, e, "SKILL.md"), "utf8")); } catch {}
      return { id: e, name: f.name || e, description: f.description || "" };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
export function listAgents() {
  return safeReaddir(AGENTS)
    .filter((e) => e.endsWith(".md"))
    .map((e) => {
      let f = {}; try { f = parseFront(fs.readFileSync(path.join(AGENTS, e), "utf8")); } catch {}
      const id = e.slice(0, -3);
      return {
        id, name: f.name || id, description: f.description || "", tools: f.tools || "",
        builtin: String(f.builtin).trim() === "true",
        order: Number(f.order) || 999,
        key: f.key || id,
        icon: f.icon || "",
        bindings: f.bindings || "",
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
export function summary() { return { skills: listSkills().length, agents: listAgents().length }; }

export function addSkill({ name, description = "", body = "" } = {}) {
  ensureDirs();
  const id = slugify(name);
  const dir = path.join(SKILLS, id);
  if (fs.existsSync(dir)) throw new Error("a skill with that name already exists");
  fs.mkdirSync(dir, { recursive: true });
  const md = front({ name: name.trim(), description: String(description).replace(/\n/g, " ").trim() }) + "\n" + (body || `# ${name.trim()}\n`);
  fs.writeFileSync(path.join(dir, "SKILL.md"), md.endsWith("\n") ? md : md + "\n");
  return { id, name: name.trim(), description };
}
export function addAgent({ name, description = "", body = "", tools = "" } = {}) {
  ensureDirs();
  const id = slugify(name);
  const file = path.join(AGENTS, id + ".md");
  if (fs.existsSync(file)) throw new Error("an agent with that name already exists");
  const fm = { name: name.trim(), description: String(description).replace(/\n/g, " ").trim() };
  if (tools && String(tools).trim()) fm.tools = String(tools).trim();
  const md = front(fm) + "\n" + (body || `You are the ${name.trim()} agent.\n`);
  fs.writeFileSync(file, md.endsWith("\n") ? md : md + "\n");
  return { id, name: name.trim(), description, tools };
}
export function removeSkill(id) {
  const dir = path.join(SKILLS, safeId(id));
  if (!fs.existsSync(dir)) throw new Error("not found");
  fs.rmSync(dir, { recursive: true, force: true });
  return { removed: id };
}
export function removeAgent(id) {
  const file = path.join(AGENTS, safeId(id) + ".md");
  if (!fs.existsSync(file)) throw new Error("not found");
  fs.rmSync(file, { force: true });
  return { removed: id };
}
// The agent's instruction body (markdown after the YAML frontmatter) — used as the
// appendSystemPrompt for a chat conversation bound to this agent. "" if not found.
export function agentBody(id) {
  try {
    const raw = fs.readFileSync(path.join(AGENTS, safeId(id) + ".md"), "utf8");
    return raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "").trim();
  } catch { return ""; }
}
// Replace the agent's instruction body, preserving its YAML frontmatter. Used by the
// Agent prompt editor (Save as new version / Restore defaults).
export function setAgentBody(id, body) {
  const file = path.join(AGENTS, safeId(id) + ".md");
  if (!fs.existsSync(file)) throw new Error("not found");
  const raw = fs.readFileSync(file, "utf8");
  const m = /^(---\s*\n[\s\S]*?\n---\s*\n?)/.exec(raw);
  const fm = m ? m[1] : "";
  const nb = String(body == null ? "" : body);
  fs.writeFileSync(file, (fm ? (fm.endsWith("\n") ? fm : fm + "\n") : "") + nb + (nb.endsWith("\n") ? "" : "\n"));
  return { ok: true };
}
// Full detail for one skill: frontmatter + SKILL.md body + the skill folder's file list.
export function skillDetail(id) {
  const dir = path.join(SKILLS, safeId(id));
  let f = {}, body = "", files = [];
  try { const raw = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"); f = parseFront(raw); body = raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "").trim(); } catch {}
  try { files = fs.readdirSync(dir).filter((e) => { try { return fs.statSync(path.join(dir, e)).isFile(); } catch { return false; } }); } catch {}
  return { id, name: f.name || id, description: f.description || "", body, files };
}
export function agentDetail(id) {
  const list = listAgents().find((a) => a.id === id) || { id, name: id, description: "", tools: "" };
  return { ...list, body: agentBody(id) };
}

// Make <cwd>/.claude/{skills,agents} point at the shared library. We prefer a
// symlink (instant, zero duplication, always reflects the live library — the
// ASH library alone is ~73MB, far too much to copy into every workspace); if the
// filesystem refuses symlinks we fall back to a full copy. Only these two subdirs
// are managed; everything else under .claude is left alone.
function mirror(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of safeReaddir(dest)) { try { fs.rmSync(path.join(dest, e), { recursive: true, force: true }); } catch {} }
  for (const e of safeReaddir(src)) { try { fs.cpSync(path.join(src, e), path.join(dest, e), { recursive: true }); } catch {} }
}
function linkInto(target, linkPath) {
  try {
    try { const st = fs.lstatSync(linkPath); if (st.isSymbolicLink()) fs.unlinkSync(linkPath); else fs.rmSync(linkPath, { recursive: true, force: true }); } catch {}
    fs.mkdirSync(path.dirname(linkPath), { recursive: true });
    fs.symlinkSync(path.resolve(target), linkPath, "dir");
    return true;
  } catch { return false; }
}
export function applyTo(cwd) {
  if (!cwd) return;
  ensureDirs();
  const cdir = path.join(cwd, ".claude");
  try { fs.mkdirSync(cdir, { recursive: true }); } catch {}
  if (!linkInto(SKILLS, path.join(cdir, "skills"))) mirror(SKILLS, path.join(cdir, "skills"));
  if (!linkInto(AGENTS, path.join(cdir, "agents"))) mirror(AGENTS, path.join(cdir, "agents"));
}

// ---------- import from existing .claude folders on disk ----------
// Discover skills/agents the user already has, so they can be pushed into the
// shared library. Sources are server-resolved (never client-supplied paths).
const IMPORT_SOURCES = [
  { label: "Handbook repo", dir: path.join(__dirname, "..", "..", ".claude") },
  { label: "User (~/.claude)", dir: path.join(os.homedir(), ".claude") },
];
function frontOf(file) { try { return parseFront(fs.readFileSync(file, "utf8")); } catch { return {}; } }
function skillMd(dir) { for (const c of ["SKILL.md", "skill.md"]) { const p = path.join(dir, c); if (fs.existsSync(p)) return p; } return null; }

export function scanSources() {
  const haveS = new Set(listSkills().map((s) => s.id));
  const haveA = new Set(listAgents().map((a) => a.id));
  const out = { skills: [], agents: [] };
  for (const src of IMPORT_SOURCES) {
    const sdir = path.join(src.dir, "skills");
    for (const e of safeReaddir(sdir)) {
      const dir = path.join(sdir, e);
      let isDir = false; try { isDir = fs.statSync(dir).isDirectory(); } catch {}
      const md = isDir ? skillMd(dir) : null;
      if (!md) continue;
      const f = frontOf(md);
      out.skills.push({ id: e, name: f.name || e, description: f.description || "", source: src.label, exists: haveS.has(e) });
    }
    const adir = path.join(src.dir, "agents");
    for (const e of safeReaddir(adir)) {
      if (!e.endsWith(".md")) continue;
      const id = e.slice(0, -3);
      const f = frontOf(path.join(adir, e));
      out.agents.push({ id, name: f.name || id, description: f.description || "", source: src.label, exists: haveA.has(id) });
    }
  }
  return out;
}

export function importItems({ items = null, all = false } = {}) {
  const found = scanSources();
  const map = {};
  for (const s of found.skills) map["skill|" + s.source + "|" + s.id] = { kind: "skill", id: s.id, source: s.source, exists: s.exists };
  for (const a of found.agents) map["agent|" + a.source + "|" + a.id] = { kind: "agent", id: a.id, source: a.source, exists: a.exists };
  const srcDir = (label) => (IMPORT_SOURCES.find((s) => s.label === label) || {}).dir;
  let sel;
  if (all) sel = Object.values(map).filter((m) => !m.exists);
  else sel = (items || []).map((it) => map[it.kind + "|" + it.source + "|" + it.id]).filter(Boolean);
  ensureDirs();
  let skills = 0, agents = 0, skipped = 0;
  for (const m of sel) {
    try {
      const base = srcDir(m.source); if (!base) { skipped++; continue; }
      if (m.kind === "skill") {
        const id = safeId(m.id), dest = path.join(SKILLS, id), from = path.join(base, "skills", id);
        if (fs.existsSync(dest) || !fs.existsSync(from)) { skipped++; continue; }
        fs.cpSync(from, dest, { recursive: true });
        skills++;
      } else {
        const id = safeId(m.id), dest = path.join(AGENTS, id + ".md"), from = path.join(base, "agents", id + ".md");
        if (fs.existsSync(dest) || !fs.existsSync(from)) { skipped++; continue; }
        fs.copyFileSync(from, dest);
        agents++;
      }
    } catch { skipped++; }
  }
  return { skills, agents, skipped };
}
