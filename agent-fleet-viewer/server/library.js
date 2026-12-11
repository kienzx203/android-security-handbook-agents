// System-wide skill/agent library the app owns (data/library/{skills,agents}).
// It is mirrored into every project workspace's .claude/ so the Claude Agent SDK
// (settingSources: ["user","project","local"]) loads them for every project —
// add once, available everywhere. Does NOT touch the user's real ~/.claude.
import fs from "node:fs";
import path from "node:path";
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
      return { id, name: f.name || id, description: f.description || "", tools: f.tools || "" };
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

// Mirror the whole library into <cwd>/.claude/{skills,agents}. Only these two
// subdirs are managed; everything else under .claude is left alone.
function mirror(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of safeReaddir(dest)) { try { fs.rmSync(path.join(dest, e), { recursive: true, force: true }); } catch {} }
  for (const e of safeReaddir(src)) { try { fs.cpSync(path.join(src, e), path.join(dest, e), { recursive: true }); } catch {} }
}
export function applyTo(cwd) {
  if (!cwd) return;
  try {
    mirror(SKILLS, path.join(cwd, ".claude", "skills"));
    mirror(AGENTS, path.join(cwd, ".claude", "agents"));
  } catch {}
}
