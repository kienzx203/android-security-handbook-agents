// ExplorationStore — the shared blackboard as a typed graph, one per project (mission).
// Adapted from ScopeWeaver/ARTEX: typed nodes (start/target/intent/fact/finding/hint/digest)
// + typed edges (derived/intent/output/proof/covers), with an atomic intent claim protocol
// (fencing token + lease + heartbeat) so a worker pool can coordinate without stepping on
// each other. All mutations are synchronous (Node is single-threaded) → claims are race-free.
import { EventEmitter } from "node:events";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dir = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(__dir, "..", "data", "graph");

export const bus = new EventEmitter();

export const NODE_KINDS = ["start", "target", "intent", "fact", "finding", "hint", "digest"];
export const EDGE_KINDS = ["derived", "intent", "output", "proof", "covers"];
const LEASE_MS = 90_000;        // a claim is valid this long without a heartbeat
const MAX_ATTEMPTS = 3;         // reopen a failed/stuck intent at most this many times

const graphs = new Map();       // projectPath -> graph
const keyOf = (p) => crypto.createHash("sha1").update(String(p)).digest("hex").slice(0, 16);

function blank(project) {
  return { project, seq: 0, nodes: new Map(), edges: [], startId: null, finished: false, createdAt: Date.now() };
}
function load(project) {
  if (graphs.has(project)) return graphs.get(project);
  let g = blank(project);
  try {
    const f = path.join(DATA, keyOf(project) + ".json");
    if (fs.existsSync(f)) {
      const raw = JSON.parse(fs.readFileSync(f, "utf8"));
      g.seq = raw.seq || 0; g.startId = raw.startId || null; g.finished = !!raw.finished; g.createdAt = raw.createdAt || Date.now();
      for (const n of raw.nodes || []) g.nodes.set(n.id, n);
      g.edges = raw.edges || [];
    }
  } catch {}
  graphs.set(project, g);
  return g;
}
function save(g) {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    const f = path.join(DATA, keyOf(g.project) + ".json");
    fs.writeFileSync(f, JSON.stringify({ seq: g.seq, startId: g.startId, finished: g.finished, createdAt: g.createdAt, nodes: [...g.nodes.values()], edges: g.edges }));
  } catch {}
}
function emit(g, type, extra) { bus.emit("graph", { type, project: g.project, ...extra }); }
function touch(g, node) { g.seq++; save(g); emit(g, "node", { node }); }

const nid = (g) => "n" + (++g.seq).toString(36) + crypto.randomBytes(2).toString("hex");

// ---- nodes ----
export function addNode(project, { kind, title, body, by, severity, meta, status }) {
  const g = load(project);
  if (!NODE_KINDS.includes(kind)) kind = "fact";
  const node = {
    id: nid(g), kind, title: title || "", body: body || "", by: by || "system",
    ts: Date.now(),
    ...(kind === "intent" ? { status: status || "open", attempts: 0, claim: null, priority: (meta && meta.priority) || 1 } : {}),
    ...(kind === "finding" ? { severity: severity || "info", verified: !!(meta && meta.verified) } : {}),
    ...(meta ? { meta } : {}),
  };
  g.nodes.set(node.id, node);
  touch(g, node);
  return node;
}
export function addEdge(project, from, to, kind) {
  const g = load(project);
  if (!from || !to || !g.nodes.has(from) || !g.nodes.has(to)) return null;
  if (!EDGE_KINDS.includes(kind)) kind = "derived";
  const e = { id: "e" + (++g.seq).toString(36), from, to, kind };
  g.edges.push(e); save(g); emit(g, "edge", { edge: e });
  return e;
}
// Ensure the single "start" root exists; (re)sets the task description.
export function ensureStart(project, task) {
  const g = load(project);
  if (g.startId && g.nodes.has(g.startId)) {
    if (task) { g.nodes.get(g.startId).body = task; touch(g, g.nodes.get(g.startId)); }
    return g.nodes.get(g.startId);
  }
  const n = addNode(project, { kind: "start", title: "Mission", body: task || "", by: "system" });
  g.startId = n.id; save(g);
  return n;
}

// ---- intents (tasks for workers) ----
export function addIntent(project, { title, detail, by, priority, parent, kind }) {
  const g = load(project);
  const n = addNode(project, { kind: "intent", title, body: detail, by: by || "planner", meta: { priority: priority || 1, class: kind } });
  const root = parent && g.nodes.has(parent) ? parent : g.startId;
  if (root) addEdge(project, root, n.id, "intent");
  return n;
}
// Atomic claim: pick the highest-priority open (or reclaimable) intent, stamp a fencing token
// + lease. Synchronous → no two workers get the same intent.
export function claimIntent(project, worker) {
  const g = load(project);
  reclaim(g);
  let best = null;
  for (const n of g.nodes.values()) {
    if (n.kind !== "intent" || n.status !== "open") continue;
    if (!best || (n.priority || 1) > (best.priority || 1) || ((n.priority || 1) === (best.priority || 1) && n.ts < best.ts)) best = n;
  }
  if (!best) return null;
  const token = ++g.seq;
  best.status = "claimed";
  best.claim = { worker, token, lease: Date.now() + LEASE_MS, heartbeat: Date.now() };
  touch(g, best);
  emit(g, "claim", { id: best.id, worker });
  return best;
}
export function heartbeat(project, id, worker, token) {
  const g = load(project); const n = g.nodes.get(id);
  if (!n || !n.claim || n.claim.worker !== worker || n.claim.token !== token) return false;
  n.claim.lease = Date.now() + LEASE_MS; n.claim.heartbeat = Date.now(); return true;
}
export function completeIntent(project, id, { worker, outcome } = {}) {
  const g = load(project); const n = g.nodes.get(id);
  if (!n || n.kind !== "intent") return null;
  n.status = "done"; n.outcome = outcome || "done"; n.claim = null; touch(g, n);
  emit(g, "intent_done", { id, worker });
  return n;
}
export function failIntent(project, id, { worker, reason } = {}) {
  const g = load(project); const n = g.nodes.get(id);
  if (!n || n.kind !== "intent") return null;
  n.attempts = (n.attempts || 0) + 1; n.claim = null;
  n.status = n.attempts >= MAX_ATTEMPTS ? "failed" : "open";
  n.lastError = reason || "";
  touch(g, n);
  return n;
}
// Return expired claims to the pool (worker died / hung).
function reclaim(g) {
  const now = Date.now();
  for (const n of g.nodes.values()) {
    if (n.kind === "intent" && n.status === "claimed" && n.claim && n.claim.lease < now) {
      n.attempts = (n.attempts || 0) + 1;
      n.status = n.attempts >= MAX_ATTEMPTS ? "failed" : "open";
      n.claim = null; touch(g, n);
      emit(g, "reclaim", { id: n.id });
    }
  }
}
export function reclaimStuck(project) { const g = load(project); reclaim(g); }

// ---- worker outputs ----
export function addFact(project, { text, by, from }) {
  const n = addNode(project, { kind: "fact", title: "", body: text, by: by || "worker" });
  if (from) addEdge(project, from, n.id, "derived");
  return n;
}
export function addFinding(project, { title, severity, evidence, by, intent, verified }) {
  const n = addNode(project, { kind: "finding", title, body: evidence, severity, by: by || "worker", meta: { verified: !!verified } });
  if (intent) addEdge(project, intent, n.id, "output");
  emit(load(project), "finding", { node: n });
  return n;
}
export function verifyFinding(project, id, { verified, by } = {}) {
  const g = load(project); const n = g.nodes.get(id);
  if (!n || n.kind !== "finding") return null;
  n.verified = verified !== false; if (n.meta) n.meta.verified = n.verified; touch(g, n);
  return n;
}
export function addHint(project, { text, by, from }) {
  const n = addNode(project, { kind: "hint", title: "", body: text, by: by || "worker" });
  if (from) addEdge(project, from, n.id, "derived");
  return n;
}
export function addTarget(project, { title, body, by }) { return addNode(project, { kind: "target", title, body, by: by || "planner" }); }

// Coverage ledger lives as a lightweight projection over nodes (records negatives too).
export function recordCoverage(project, { surface, area, outcome, note, by, intent }) {
  const n = addNode(project, { kind: "fact", title: "coverage:" + (surface || ""), body: [area, outcome, note].filter(Boolean).join(" · "), by: by || "worker", meta: { coverage: true, surface, area, outcome: outcome || "in_progress" } });
  if (intent) addEdge(project, intent, n.id, "covers");
  return n;
}

export function setGoals(project, goals) {
  const g = load(project);
  // store goals on the start node
  const s = ensureStart(project);
  s.meta = Object.assign({}, s.meta, { goals: (goals || []).map((x) => (typeof x === "string" ? { text: x } : x)) });
  touch(g, s);
  return s.meta.goals;
}
export function finish(project, reason) {
  const g = load(project); g.finished = true; save(g);
  emit(g, "finished", { reason: reason || "" });
  return { finished: true };
}

// ---- reads ----
export function snapshot(project) {
  const g = load(project);
  const nodes = [...g.nodes.values()];
  const intents = nodes.filter((n) => n.kind === "intent");
  const counts = {
    nodes: nodes.length, edges: g.edges.length,
    intents: intents.length,
    open: intents.filter((n) => n.status === "open").length,
    claimed: intents.filter((n) => n.status === "claimed").length,
    done: intents.filter((n) => n.status === "done").length,
    failed: intents.filter((n) => n.status === "failed").length,
    findings: nodes.filter((n) => n.kind === "finding").length,
    facts: nodes.filter((n) => n.kind === "fact").length,
  };
  return { project, startId: g.startId, finished: g.finished, nodes, edges: g.edges, counts };
}
// Compact board for a model prompt (what the planner/worker should see).
export function boardText(project, { limit = 60 } = {}) {
  const g = load(project);
  const s = g.startId && g.nodes.get(g.startId);
  const goals = (s && s.meta && s.meta.goals) || [];
  const nodes = [...g.nodes.values()];
  const intents = nodes.filter((n) => n.kind === "intent");
  const findings = nodes.filter((n) => n.kind === "finding");
  const cov = nodes.filter((n) => n.meta && n.meta.coverage);
  const hints = nodes.filter((n) => n.kind === "hint");
  const fmtI = (n) => `[${n.id}] (${n.status}) ${n.title}`;
  return {
    task: s ? s.body : "",
    goals: goals.map((x) => x.text),
    openIntents: intents.filter((n) => n.status === "open").slice(0, limit).map(fmtI),
    activeIntents: intents.filter((n) => n.status === "claimed").slice(0, limit).map(fmtI),
    doneIntents: intents.filter((n) => n.status === "done").slice(-limit).map((n) => n.title),
    findings: findings.slice(0, limit).map((n) => `[${n.severity}] ${n.title}${n.verified ? " (verified)" : ""}`),
    coverage: cov.slice(-limit).map((n) => `${n.meta.surface || ""}: ${n.meta.outcome}`),
    hints: hints.slice(-limit).map((n) => n.body),
  };
}
export function all() {
  const out = {};
  for (const [p] of graphs) out[p] = snapshot(p);
  return out;
}
export function reset(project) {
  const g = blank(project); graphs.set(project, g); save(g); emit(g, "reset", {});
  return snapshot(project);
}
