// Agent Fleet Viewer — ingest server.
// Receives Claude Code hook events over HTTP (/ingest), keeps live state in memory,
// and streams it to browsers over WebSocket (/ws).
//
// Hook facts this relies on (Claude Code hooks reference):
//  - Hooks fire inside subagents; payload carries `agent_id` + `agent_type`.
//  - Main-thread events have no `agent_id`  -> treated as the session root ("main").
//  - There is NO `parent_agent_id` in hook payloads. We rebuild the parent→child tree by
//    joining the Agent/Task tool's PreToolUse `tool_use_id` (caller = parent) with the
//    `agentId` returned in that tool's PostToolUse `tool_response` (the spawned child).
import express from "express";
import { WebSocketServer } from "ws";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.AFV_PORT ? Number(process.env.AFV_PORT) : 4317;
const MAX_EVENTS = 2000;
const AGENT_TOOLS = new Set(["Agent", "Task"]);
const TERMINAL = new Set(["SubagentStop", "Stop", "SessionEnd"]);

// ---------- in-memory state ----------
const agents = new Map();         // agentId -> node
const sessions = new Map();       // sessionId -> node
const events = [];                // ring buffer of normalized events
const pendingSpawn = new Map();   // Agent-tool tool_use_id -> parent agentId
const childParent = new Map();    // child agentId -> parent agentId

const now = () => Date.now();

function extractChildId(resp) {
  if (!resp) return null;
  if (typeof resp === "object") {
    if (resp.agentId) return String(resp.agentId);
    if (resp.agent_id) return String(resp.agent_id);
  }
  const s = typeof resp === "string" ? resp : JSON.stringify(resp);
  const m = s.match(/"agent_?[iI]d"\s*:\s*"([^"]+)"/);
  return m ? m[1] : null;
}

function normalize(raw, meta) {
  const event = meta.event || raw.hook_event_name || "unknown";
  const sessionId = raw.session_id || raw.sessionId || meta.sessionId || "main";
  const hasAgent = raw.agent_id != null && raw.agent_id !== "";
  return {
    ts: now(),
    event,
    sessionId,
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
    cwd: raw.cwd || null,
    transcript: raw.transcript_path || raw.agent_transcript_path || null,
    raw,
  };
}

function apply(ev) {
  const s = sessions.get(ev.sessionId) || { id: ev.sessionId, firstTs: ev.ts, events: 0 };
  s.events++; s.lastTs = ev.ts; sessions.set(ev.sessionId, s);

  // discover parent→child edges from the Agent/Task tool lifecycle
  if (ev.event === "PreToolUse" && ev.tool && AGENT_TOOLS.has(ev.tool) && ev.toolUseId) {
    pendingSpawn.set(ev.toolUseId, ev.agentId);
  }
  if (ev.event === "PostToolUse" && ev.tool && AGENT_TOOLS.has(ev.tool)) {
    const child = extractChildId(ev.toolResponse);
    const parent = ev.toolUseId ? pendingSpawn.get(ev.toolUseId) : null;
    if (child && parent) {
      childParent.set(child, parent);
      const ca = agents.get(child);
      if (ca && !ca.parentId) { ca.parentId = parent; agents.set(child, ca); }
    }
    if (ev.toolUseId) pendingSpawn.delete(ev.toolUseId);
  }

  // upsert the agent node
  const key = ev.agentId;
  const a = agents.get(key) || {
    id: key, name: ev.agentName, parentId: childParent.get(key) || null,
    sessionId: ev.sessionId, status: "running", firstTs: ev.ts,
    toolCalls: 0, lastTool: null, lastEvent: null, isRoot: ev.isRoot,
  };
  if (ev.agentName && (!a.name || (a.name === "main" && ev.agentName !== "main"))) a.name = ev.agentName;
  if (!a.parentId && childParent.get(key)) a.parentId = childParent.get(key);
  if (ev.event === "PreToolUse" && ev.tool) {
    a.lastTool = ev.tool;
    if (!AGENT_TOOLS.has(ev.tool)) a.toolCalls++;
  }
  a.lastEvent = ev.event;
  a.lastTs = ev.ts;
  a.status = TERMINAL.has(ev.event) ? "done" : "running";
  agents.set(key, a);

  events.push(ev);
  if (events.length > MAX_EVENTS) events.shift();
}

const agentList = () => [...agents.values()];
function snapshot() {
  return { type: "snapshot", agents: agentList(), sessions: [...sessions.values()], events: events.slice(-300) };
}

// ---------- HTTP ----------
const app = express();
app.use(express.json({ limit: "16mb" }));
app.use(express.text({ type: "*/*", limit: "16mb" }));

app.post("/ingest", (req, res) => {
  let raw = req.body;
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = { message: raw }; } }
  raw = raw || {};
  const ev = normalize(raw, { event: req.query.event || raw.hook_event_name, sessionId: req.query.session });
  apply(ev);
  broadcast({ type: "event", event: ev, agents: agentList() });
  res.json({ ok: true });
});

app.get("/api/state", (_req, res) => res.json(snapshot()));
app.get("/api/health", (_req, res) => res.json({ ok: true, agents: agents.size, events: events.length }));
app.post("/api/reset", (_req, res) => {
  agents.clear(); events.length = 0; sessions.clear(); pendingSpawn.clear(); childParent.clear();
  broadcast({ type: "reset" }); res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "..", "public")));

// ---------- WS ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(data);
}
wss.on("connection", (ws) => ws.send(JSON.stringify(snapshot())));

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Agent Fleet Viewer → http://127.0.0.1:${PORT}   (POST /ingest?event=<Name>)`);
});
