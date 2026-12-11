// Mission Board — a lightweight shared "blackboard" per project. Orchestrator + expert agents
// read/write it through the in-process MCP tools (see chat.js) so they coordinate through shared
// state instead of ad-hoc messages (the ScopeWeaver/ARTEX pattern, adapted to Claude Code).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { fileURLToPath } from "node:url";

export const bus = new EventEmitter();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(__dirname, "..", "data", "boards");
fs.mkdirSync(DIR, { recursive: true });

const boards = new Map(); // projectPath -> board
const file = (p) => path.join(DIR, crypto.createHash("sha1").update(p).digest("hex").slice(0, 16) + ".json");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const now = () => Date.now();

function blank(p) {
  return { project: p, goals: [], findings: [], coverage: [], hypotheses: [], notes: [], updatedAt: now() };
}
function load(p) {
  if (boards.has(p)) return boards.get(p);
  let b;
  try { b = JSON.parse(fs.readFileSync(file(p), "utf8")); } catch { b = blank(p); }
  boards.set(p, b);
  return b;
}
function save(b) {
  b.updatedAt = now();
  try { fs.writeFileSync(file(b.project), JSON.stringify(b)); } catch {}
  bus.emit("board", { type: "board", project: b.project, board: b });
}

export function get(p) { return load(p); }
export function all() { return [...boards.values()]; }

export function setGoals(p, goals) {
  const b = load(p);
  b.goals = (goals || []).map((g) => ({ id: uid(), text: typeof g === "string" ? g : g.text, vulnClass: g.vuln_class || g.vulnClass || null, status: "open", ts: now() }));
  save(b); return b.goals;
}
export function proveGoal(p, id, outcome) {
  const b = load(p); const g = b.goals.find((x) => x.id === id || x.text === id);
  if (g) { g.status = outcome || "done"; g.ts = now(); save(b); }
  return g || null;
}
export function addFinding(p, f) {
  const b = load(p);
  const row = { id: uid(), title: f.title, severity: (f.severity || "info").toLowerCase(), status: f.status || "unverified",
    evidence: f.evidence || "", agent: f.agent || null, ts: now() };
  b.findings.unshift(row); save(b); return row;
}
export function updateFinding(p, id, patch) {
  const b = load(p); const f = b.findings.find((x) => x.id === id);
  if (f) { if (patch.status) f.status = patch.status; if (patch.severity) f.severity = String(patch.severity).toLowerCase();
    if (patch.evidence) f.evidence = patch.evidence; f.ts = now(); save(b); }
  return f || null;
}
export function recordCoverage(p, c) {
  const b = load(p);
  const row = { id: uid(), surface: c.surface, area: c.area || null, outcome: c.outcome || "in_progress", note: c.note || "", agent: c.agent || null, ts: now() };
  // collapse duplicate surface+area → keep latest
  b.coverage = b.coverage.filter((x) => !(x.surface === row.surface && x.area === row.area));
  b.coverage.unshift(row); save(b); return row;
}
export function addHypothesis(p, h) {
  const b = load(p);
  const row = { id: uid(), text: h.text, direction: h.direction || null, status: "open", agent: h.agent || null, ts: now() };
  b.hypotheses.unshift(row); save(b); return row;
}
export function closeHypothesis(p, id, reason) {
  const b = load(p); const h = b.hypotheses.find((x) => x.id === id);
  if (h) { h.status = "closed"; h.reason = reason || ""; h.ts = now(); save(b); }
  return h || null;
}
export function note(p, text, agent) {
  const b = load(p);
  b.notes.unshift({ id: uid(), text, agent: agent || null, ts: now() });
  b.notes = b.notes.slice(0, 200);
  save(b); return b.notes[0];
}
export function reset(p) { const b = blank(p); boards.set(p, b); save(b); return b; }
