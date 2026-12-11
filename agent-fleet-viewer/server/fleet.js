// Fleet state: agents, sessions and events. Fed by BOTH Claude Code hooks (/ingest) and the
// in-app chat SDK stream. Emits updates on `bus` so the HTTP layer can broadcast them.
import { EventEmitter } from "node:events";

export const bus = new EventEmitter();

const MAX_EVENTS = 2000;
const AGENT_TOOLS = new Set(["Agent", "Task"]);
const TERMINAL = new Set(["SubagentStop", "Stop", "SessionEnd"]);

const agents = new Map();
const sessions = new Map();
const events = [];
const pendingSpawn = new Map();  // Agent tool_use_id -> parent agentId
const childParent = new Map();   // child agentId -> parent agentId
const now = () => Date.now();

function extractChildId(resp) {
  if (!resp) return null;
  if (typeof resp === "object") { if (resp.agentId) return String(resp.agentId); if (resp.agent_id) return String(resp.agent_id); }
  const s = typeof resp === "string" ? resp : JSON.stringify(resp);
  const m = s.match(/"agent_?[iI]d"\s*:\s*"([^"]+)"/);
  return m ? m[1] : null;
}

function normalize(raw, meta) {
  const event = meta.event || raw.hook_event_name || "unknown";
  const sessionId = raw.session_id || raw.sessionId || meta.sessionId || "main";
  const hasAgent = raw.agent_id != null && raw.agent_id !== "";
  return {
    ts: now(), event, sessionId,
    agentId: hasAgent ? String(raw.agent_id) : `main:${sessionId}`,
    agentName: hasAgent ? (raw.agent_type || null) : "main",
    isRoot: !hasAgent,
    tool: raw.tool_name || null,
    toolUseId: raw.tool_use_id || null,
    toolInput: raw.tool_input ?? null,
    toolResponse: raw.tool_response ?? null,
    durationMs: raw.duration_ms ?? null,
    prompt: raw.prompt ?? null,
    message: raw.message ?? null,
    source: meta.source || "hook",
  };
}

function apply(ev) {
  const s = sessions.get(ev.sessionId) || { id: ev.sessionId, firstTs: ev.ts, events: 0 };
  s.events++; s.lastTs = ev.ts; sessions.set(ev.sessionId, s);

  if (ev.event === "PreToolUse" && ev.tool && AGENT_TOOLS.has(ev.tool) && ev.toolUseId) {
    pendingSpawn.set(ev.toolUseId, ev.agentId);
  }
  if (ev.event === "PostToolUse" && ev.tool && AGENT_TOOLS.has(ev.tool)) {
    const child = extractChildId(ev.toolResponse);
    const parent = ev.toolUseId ? pendingSpawn.get(ev.toolUseId) : null;
    if (child && parent) linkParent(child, parent);
    if (ev.toolUseId) pendingSpawn.delete(ev.toolUseId);
  }

  const key = ev.agentId;
  const a = agents.get(key) || {
    id: key, name: ev.agentName, parentId: childParent.get(key) || null, sessionId: ev.sessionId,
    status: "running", firstTs: ev.ts, toolCalls: 0, lastTool: null, lastEvent: null, isRoot: ev.isRoot,
  };
  if (ev.agentName && (!a.name || (a.name === "main" && ev.agentName !== "main"))) a.name = ev.agentName;
  if (!a.parentId && childParent.get(key)) a.parentId = childParent.get(key);
  if (ev.event === "PreToolUse" && ev.tool) { a.lastTool = ev.tool; if (!AGENT_TOOLS.has(ev.tool)) a.toolCalls++; }
  a.lastEvent = ev.event; a.lastTs = ev.ts;
  a.status = TERMINAL.has(ev.event) ? "done" : "running";
  agents.set(key, a);

  events.push(ev);
  if (events.length > MAX_EVENTS) events.shift();
}

export function linkParent(child, parent) {
  if (!child || !parent || child === parent) return;
  childParent.set(child, parent);
  const a = agents.get(child);
  if (a && !a.parentId) { a.parentId = parent; agents.set(child, a); }
}

export function ingest(raw, meta = {}) {
  const ev = normalize(raw, meta);
  apply(ev);
  bus.emit("fleet", { type: "event", event: ev, agents: [...agents.values()] });
  return ev;
}

export function snapshot() {
  return { type: "snapshot", agents: [...agents.values()], sessions: [...sessions.values()], events: events.slice(-300) };
}
export function reset() {
  agents.clear(); events.length = 0; sessions.clear(); pendingSpawn.clear(); childParent.clear();
  bus.emit("fleet", { type: "reset" });
}
