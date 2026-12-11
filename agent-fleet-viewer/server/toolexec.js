// Tool executions — a searchable log of every tool call any agent made.
// Built by pairing tool_use (recordUse) with its tool_result (recordResult) by toolUseId,
// exactly like ARTEX derives its command log from the activity stream.
// In-memory ring buffer, mirrored to data/toolexecs.json (capped). Survives restart.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "toolexecs.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

const CAP = 2000;          // most-recent N executions kept
const IN_MAX = 4000;       // truncate stored input
const OUT_MAX = 8000;      // truncate stored output

let recs = [];             // oldest -> newest
let seq = 1;
const pending = new Map(); // toolUseId -> rec (awaiting its result)

function str(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}
function trunc(s, n) { s = str(s); return s.length > n ? s.slice(0, n) + "\n…[+" + (s.length - n) + " chars]" : s; }

function load() {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (Array.isArray(j.recs)) { recs = j.recs.slice(-CAP); seq = (j.seq | 0) || (recs.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1); }
  } catch {}
}
load();

let saveTimer = null;
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; try { fs.writeFileSync(FILE, JSON.stringify({ seq, recs }, null, 0)); } catch {} }, 400);
}

export function recordUse({ project, agent, tool, toolUseId, input }) {
  const rec = {
    id: seq++, ts: Date.now(), endTs: null, durMs: null,
    project: project || "", agent: agent || "", tool: tool || "",
    toolUseId: toolUseId || null, input: trunc(input, IN_MAX), output: "", isError: false, status: "running",
  };
  recs.push(rec);
  while (recs.length > CAP) { const g = recs.shift(); if (g.toolUseId) pending.delete(g.toolUseId); }
  if (toolUseId) pending.set(toolUseId, rec);
  saveSoon();
  return rec;
}

export function recordResult({ toolUseId, output, isError }) {
  const rec = toolUseId ? pending.get(toolUseId) : null;
  if (!rec) return;
  rec.output = trunc(output, OUT_MAX);
  rec.isError = !!isError;
  rec.endTs = Date.now();
  rec.durMs = rec.endTs - rec.ts;
  rec.status = isError ? "error" : "ok";
  pending.delete(toolUseId);
  saveSoon();
}

function match(rec, project, q) {
  if (project && rec.project !== project) return false;
  if (q) {
    const hay = (rec.tool + " " + rec.agent + " " + rec.input + " " + rec.output).toLowerCase();
    if (hay.indexOf(q.toLowerCase()) < 0) return false;
  }
  return true;
}

export function list({ project, q, page, size } = {}) {
  page = Math.max(1, page | 0 || 1);
  size = Math.min(200, Math.max(1, size | 0 || 50));
  const all = recs.filter((r) => match(r, project, q)).reverse(); // newest first
  const total = all.length;
  const items = all.slice((page - 1) * size, (page - 1) * size + size);
  return { items, total, page, size, pages: Math.max(1, Math.ceil(total / size)) };
}

export function stats({ project, q } = {}) {
  const by = new Map();
  for (const r of recs) {
    if (!match(r, project, q)) continue;
    const s = by.get(r.tool) || { tool: r.tool, total: 0, errors: 0 };
    s.total++; if (r.isError) s.errors++;
    by.set(r.tool, s);
  }
  const tools = [...by.values()].sort((a, b) => b.total - a.total);
  return { tools, total: tools.reduce((n, s) => n + s.total, 0), errors: tools.reduce((n, s) => n + s.errors, 0) };
}

export function reset() { recs = []; pending.clear(); seq = 1; saveSoon(); }
