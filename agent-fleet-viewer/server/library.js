// System-wide skill/agent library the app owns (data/library/{skills,agents}).
// It is mirrored into every project workspace's .claude/ so the Claude Agent SDK
// (settingSources: ["user","project","local"]) loads them for every project —
// add once, available everywhere. Does NOT touch the user's real ~/.claude.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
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
// comma/space list -> array of trimmed names
function splitList(s) { return String(s || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean); }
// reject path traversal; return a clean relative path under a skill dir
function safeRel(p) {
  const rel = String(p == null ? "" : p).replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = rel.split("/").filter((s) => s !== "");
  if (!parts.length || parts.some((s) => s === "." || s === "..")) throw new Error("invalid path");
  return parts.join("/");
}
// recursive file tree: dirs carry a trailing "/", files do not (ARTEX skillFileNode.files)
function walkSkillTree(dir, base) {
  base = base || "";
  let out = [];
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  ents.sort((a, b) => { const ad = a.isDirectory(), bd = b.isDirectory(); if (ad !== bd) return ad ? -1 : 1; return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
  for (const e of ents) {
    if (e.name.startsWith(".")) continue;
    const rel = base ? base + "/" + e.name : e.name;
    if (e.isDirectory()) { out.push(rel + "/"); out = out.concat(walkSkillTree(path.join(dir, e.name), rel)); }
    else out.push(rel);
  }
  return out;
}
function skillMeta(id) {
  let f = {};
  try { f = parseFront(fs.readFileSync(path.join(SKILLS, safeId(id), "SKILL.md"), "utf8")); } catch {}
  return { name: f.name || id, description: f.description || "", license: f.license || "", compatibility: f.compatibility || "", mcps: splitList(f.mcps) };
}

export function listSkills() {
  const stats = callStats();
  return safeReaddir(SKILLS)
    .filter((e) => { try { return fs.statSync(path.join(SKILLS, e)).isDirectory(); } catch { return false; } })
    .map((e) => {
      let f = {}; try { f = parseFront(fs.readFileSync(path.join(SKILLS, e, "SKILL.md"), "utf8")); } catch {}
      const s = stats.get(e);
      return { id: e, name: f.name || e, description: f.description || "", license: f.license || "", compatibility: f.compatibility || "", mcps: splitList(f.mcps), calls: s ? s.calls : 0, tasks: s ? s.tasks.size : 0, usage_agents: s ? Array.from(s.agents) : [], last_used: s ? s.last_used : null };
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

export function addSkill({ name, description = "", body = "", instructions = "", license = "", compatibility = "", mcps = [] } = {}) {
  ensureDirs();
  const id = slugify(name);
  const dir = path.join(SKILLS, id);
  if (fs.existsSync(dir)) throw new Error("a skill with that name already exists");
  const nm = name.trim();
  const desc = String(description).replace(/\n/g, " ").trim();
  const mcpArr = Array.isArray(mcps) ? mcps : splitList(mcps);
  const fm = { name: nm, description: desc };
  if (String(license).trim()) fm.license = String(license).trim();
  if (String(compatibility).trim()) fm.compatibility = String(compatibility).trim();
  if (mcpArr.length) fm.mcps = mcpArr.join(", ");
  const text = (instructions || body || "").trim() || `## ${nm}\n\n<!-- Describe the procedure here -->\n\n1. \n2. \n3. \n`;
  fs.mkdirSync(dir, { recursive: true });
  const md = front(fm) + "\n" + text;
  fs.writeFileSync(path.join(dir, "SKILL.md"), md.endsWith("\n") ? md : md + "\n");
  return { id, name: nm, description: desc };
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
// Full detail for one skill: frontmatter meta + SKILL.md body + the recursive file
// tree (dirs carry a trailing "/"). calls/tasks/usage come from the real skill-call
// log (recordSkillCall), so they are honest zeros until a skill is actually invoked.
export function skillDetail(id) {
  const dir = path.join(SKILLS, safeId(id));
  let f = {}, body = "";
  try { const raw = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"); f = parseFront(raw); body = raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "").trim(); } catch {}
  const s = callStats().get(id);
  return { id, name: f.name || id, description: f.description || "", license: f.license || "", compatibility: f.compatibility || "", mcps: splitList(f.mcps), body, files: walkSkillTree(dir), calls: s ? s.calls : 0, tasks: s ? s.tasks.size : 0, usage_agents: s ? Array.from(s.agents) : [], last_used: s ? s.last_used : null };
}
// --- skill file operations (used by the Skill page file-tree editor) ---
export function readSkillFile(id, rel) {
  const p = path.join(SKILLS, safeId(id), safeRel(rel));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) throw new Error("not found");
  return { file: safeRel(rel), content: fs.readFileSync(p, "utf8") };
}
export function writeSkillFile(id, rel, content) {
  const r = safeRel(rel);
  const p = path.join(SKILLS, safeId(id), r);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, String(content == null ? "" : content));
  return { ok: true, file: r };
}
export function createSkillDir(id, rel) {
  const r = safeRel(rel);
  fs.mkdirSync(path.join(SKILLS, safeId(id), r), { recursive: true });
  return { ok: true, dir: r };
}
export function deleteSkillPath(id, rel) {
  const r = safeRel(rel);
  const p = path.join(SKILLS, safeId(id), r);
  if (!fs.existsSync(p)) throw new Error("not found");
  if (r === "SKILL.md") throw new Error("SKILL.md cannot be deleted");
  fs.rmSync(p, { recursive: true, force: true });
  return { deleted: r };
}
// Rewrite ONLY the SKILL.md frontmatter (description/license/compatibility/mcps),
// preserving the body — matches ARTEX updateSkillMeta.
export function updateSkillMeta(id, meta) {
  const dir = path.join(SKILLS, safeId(id));
  const file = path.join(dir, "SKILL.md");
  let raw = ""; try { raw = fs.readFileSync(file, "utf8"); } catch { throw new Error("not found"); }
  const f = parseFront(raw);
  const body = raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "");
  const fm = { name: f.name || id, description: f.description || "" };
  if (meta.description != null) fm.description = String(meta.description).replace(/\n/g, " ").trim();
  const lic = meta.license != null ? meta.license : f.license;
  const comp = meta.compatibility != null ? meta.compatibility : f.compatibility;
  const mcpArr = meta.mcps != null ? (Array.isArray(meta.mcps) ? meta.mcps : splitList(meta.mcps)) : splitList(f.mcps);
  if (String(lic || "").trim()) fm.license = String(lic).trim();
  if (String(comp || "").trim()) fm.compatibility = String(comp).trim();
  if (mcpArr.length) fm.mcps = mcpArr.join(", ");
  fs.writeFileSync(file, front(fm) + "\n" + body.replace(/^\n+/, ""));
  return { ok: true };
}
// --- per-Agent skill visibility (sidecar; stored for parity, like the drawer) ---
const SKILL_VIS = path.join(DATA_DIR, "skill-visibility.json");
function readVis() { try { return JSON.parse(fs.readFileSync(SKILL_VIS, "utf8")) || {}; } catch { return {}; } }
function writeVis(v) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SKILL_VIS, JSON.stringify(v, null, 2)); }
// Install a skill from an uploaded .zip (base64). Dependency-free ZIP reader:
// parse the central directory, inflate each entry (stored/deflate), require a
// SKILL.md, and write the skill folder. Rejects zip-slip paths.
export function installSkillZip(base64, overwrite) {
  const buf = Buffer.from(String(base64 || ""), "base64");
  if (buf.length < 22) throw new Error("not a zip file");
  let eo = -1;
  for (let i = buf.length - 22; i >= 0 && buf.length - i < 66000; i--) { if (buf.readUInt32LE(i) === 0x06054b50) { eo = i; break; } }
  if (eo < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eo + 10);
  let p = buf.readUInt32LE(eo + 16);
  const entries = [];
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    entries.push({ name, method, csize, lho });
    p = p + 46 + nlen + elen + clen;
  }
  const files = [];
  for (const e of entries) {
    if (e.name.endsWith("/")) continue;
    if (buf.readUInt32LE(e.lho) !== 0x04034b50) continue;
    const start = e.lho + 30 + buf.readUInt16LE(e.lho + 26) + buf.readUInt16LE(e.lho + 28);
    const comp = buf.slice(start, start + e.csize);
    let data;
    if (e.method === 0) data = comp;
    else if (e.method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error("unsupported compression in zip");
    files.push({ name: e.name.replace(/\\/g, "/"), data });
  }
  const skill = files.find((f) => /(^|\/)SKILL\.md$/i.test(f.name));
  if (!skill) throw new Error("the archive must contain a SKILL.md");
  const prefix = skill.name.slice(0, skill.name.length - "SKILL.md".length);
  const f = parseFront(skill.data.toString("utf8"));
  const id = slugify((f.name || "").trim() || (prefix ? prefix.replace(/\/+$/, "").split("/").pop() : "") || "skill");
  const dir = path.join(SKILLS, id);
  if (fs.existsSync(dir)) { if (!overwrite) throw new Error("Already exists"); fs.rmSync(dir, { recursive: true, force: true }); }
  let wrote = 0;
  for (const file of files) {
    if (prefix && file.name.indexOf(prefix) !== 0) continue;
    const parts = file.name.slice(prefix.length).split("/").filter((s) => s !== "");
    if (!parts.length || parts.some((s) => s === "." || s === "..")) continue;
    const dest = path.join(dir, parts.join("/"));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.data);
    wrote++;
  }
  return { name: id, files: wrote };
}
export function skillVisibility(name) { const v = readVis(); return { agents: Array.isArray(v[name]) ? v[name] : [] }; }
// Inverse view: which skills a given Agent is granted (for the Agent drawer Skill tab).
export function agentSkills(agentId) { const v = readVis(); const out = []; for (const name of Object.keys(v)) { if (Array.isArray(v[name]) && v[name].indexOf(agentId) >= 0) out.push(name); } return { skills: out }; }
export function toggleSkillVisibility(agentId, name, visible) {
  const v = readVis();
  const set = new Set(Array.isArray(v[name]) ? v[name] : []);
  if (visible) set.add(agentId); else set.delete(agentId);
  v[name] = Array.from(set);
  writeVis(v);
  return { ok: true, agents: v[name] };
}

// ---- Skill call log (real usage) ------------------------------------------
// Every time a skill is invoked in a driven session it is appended here (see
// chat.js, the `Skill` tool_use). The Skill overview (ranking / recent / unused /
// unmatched) and the per-skill call badges are all derived from this log — so the
// numbers are real, and a call to a skill that is not in the library naturally
// becomes an "unmatched call" (exactly ARTEX's definition).
const SKILL_CALLS = path.join(DATA_DIR, "skill-calls.json");
function readCalls() { try { const a = JSON.parse(fs.readFileSync(SKILL_CALLS, "utf8")); return Array.isArray(a) ? a : []; } catch { return []; } }
function writeCalls(a) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SKILL_CALLS, JSON.stringify(a.slice(-5000))); }
export function recordSkillCall({ skill_name, agent_key = "", session_id = "", task_id = 0 } = {}) {
  const name = String(skill_name || "").trim();
  if (!name) return { ok: false };
  const a = readCalls();
  a.push({ skill: name, agent_key: String(agent_key || ""), session_id: String(session_id || ""), task_id: Number(task_id) || 0, ts: new Date().toISOString() });
  writeCalls(a);
  return { ok: true };
}
// skill -> { calls, last_used, agents:Set, tasks:Set } aggregated from the log.
function callStats() {
  const m = new Map();
  for (const c of readCalls()) {
    let e = m.get(c.skill);
    if (!e) { e = { calls: 0, last_used: null, agents: new Set(), tasks: new Set() }; m.set(c.skill, e); }
    e.calls++;
    if (!e.last_used || c.ts > e.last_used) e.last_used = c.ts;
    if (c.agent_key) e.agents.add(c.agent_key);
    if (c.task_id) e.tasks.add(c.task_id);
  }
  return m;
}
export function skillUsage(name, limit = 20) {
  const a = readCalls().filter((c) => c.skill === name).sort((x, y) => (x.ts < y.ts ? 1 : -1));
  return { calls: a.slice(0, Math.max(1, Number(limit) || 20)) };
}
export function skillsOverview() {
  const ids = listSkills().map((s) => s.id);
  const idSet = new Set(ids);
  const stats = callStats();
  const all = readCalls();
  let called = 0;
  const unused = [], ranking = [];
  for (const id of ids) {
    const e = stats.get(id);
    const calls = e ? e.calls : 0;
    if (calls > 0) { called++; ranking.push({ name: id, calls, last_used: e.last_used }); } else unused.push(id);
  }
  ranking.sort((a, b) => b.calls - a.calls);
  const missing = [];
  for (const [name, e] of stats) if (!idSet.has(name)) missing.push({ skill: name, calls: e.calls, last_used: e.last_used, agents: Array.from(e.agents) });
  missing.sort((a, b) => b.calls - a.calls);
  const recent = all.filter((c) => idSet.has(c.skill)).sort((x, y) => (x.ts < y.ts ? 1 : -1)).slice(0, 6)
    .map((c) => ({ skill: c.skill, agent_key: c.agent_key, ts: c.ts, task_id: c.task_id, session_id: c.session_id }));
  return {
    total_skills: ids.length, called_count: called, total_calls: all.length,
    unused, unused_count: unused.length,
    ranking: ranking.slice(0, 8), recent,
    missing, missing_calls: missing.reduce((s, m) => s + m.calls, 0),
  };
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
