// Agent Fleet Viewer — control plane server.
// - Projects: list / create / soft-delete folders (projects.js)
// - Chat: drive Claude Code per project via the Agent SDK (chat.js)
// - Fleet: live agent/tool activity from the chat stream AND from Claude Code hooks (fleet.js)
// Streams everything to the browser over one WebSocket.
import express from "express";
import { WebSocketServer } from "ws";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as fleet from "./fleet.js";
import * as chat from "./chat.js";
import * as projects from "./projects.js";
import * as board from "./board.js";
import * as engine from "./engine.js";
import * as graph from "./graph.js";
import * as library from "./library.js";
import * as brains from "./brains.js";
import * as workspace from "./workspace.js";
import * as llm from "./llm.js";
import * as toolcat from "./tools.js";
import * as customtools from "./customtools.js";
import * as mcpservers from "./mcpservers.js";
import * as mobsf from "./mobsf.js";
import * as android from "./android.js";
import * as conversations from "./conversations.js";
import * as agentcfg from "./agentcfg.js";
import * as tasktemplates from "./tasktemplates.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.AFV_PORT ? Number(process.env.AFV_PORT) : 4317;

const chatLog = [];            // recent chat/session events, replayed to new clients
const CHATLOG_MAX = 800;

// ---------- HTTP ----------
const app = express();
app.use(express.json({ limit: "64mb" }));
app.use(express.text({ type: "text/*", limit: "16mb" }));

// hook sink (external Claude Code sessions)
app.post("/ingest", (req, res) => {
  let raw = req.body;
  if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch { raw = { message: raw }; } }
  fleet.ingest(raw || {}, { event: req.query.event, source: "hook" });
  res.json({ ok: true });
});

app.get("/api/state", (_req, res) => res.json({ ...fleet.snapshot(), chat: chat.status(), chatLog, boards: board.all() }));
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.post("/api/reset", (_req, res) => { fleet.reset(); chatLog.length = 0; res.json({ ok: true }); });

// projects
const wrap = (fn) => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(400).json({ error: String(e.message || e) }); } };
app.get("/api/projects", wrap(() => projects.list()));
app.post("/api/projects", wrap((req) => { const p = projects.create(req.body?.name, { withClaude: !!req.body?.withClaude }); library.applyTo(p.path); return p; }));
app.delete("/api/projects/:name", wrap((req) => {
  try { engine.stopMission(projects.resolveProjectPath(req.params.name)); } catch {}
  try { for (const c of conversations.list(req.params.name)) { try { chat.stop(c.id); } catch {} } conversations.removeByProject(req.params.name); } catch {}
  return projects.remove(req.params.name);
}));
app.post("/api/projects/restore", wrap((req) => { const p = projects.restore(req.body?.trash); library.applyTo(p.path); return p; }));
app.get("/api/settings", wrap(() => ({ root: projects.getRoot() })));
app.post("/api/settings", wrap((req) => ({ root: projects.setRoot(req.body?.root) })));

// system-wide skill/agent library (mirrored into every project workspace)
function syncLibraryToAll() { try { for (const p of projects.list().projects) library.applyTo(p.path); } catch {} }
app.get("/api/library", wrap(() => ({ skills: library.listSkills(), agents: library.listAgents() })));
app.get("/api/library/skill/:id", wrap((req) => library.skillDetail(req.params.id)));
app.get("/api/library/agent/:id", wrap((req) => library.agentDetail(req.params.id)));
app.post("/api/library/skill", wrap((req) => { const r = library.addSkill(req.body || {}); syncLibraryToAll(); return r; }));
app.post("/api/library/agent", wrap((req) => { const r = library.addAgent(req.body || {}); syncLibraryToAll(); return r; }));
app.delete("/api/library/skill/:id", wrap((req) => { const r = library.removeSkill(req.params.id); syncLibraryToAll(); return r; }));
app.delete("/api/library/agent/:id", wrap((req) => { const r = library.removeAgent(req.params.id); agentcfg.remove(req.params.id); syncLibraryToAll(); return r; }));

// ---- Skill page: file tree editor + per-skill meta + per-Agent visibility ----
app.get("/api/library/skill/:id/file", wrap((req) => library.readSkillFile(req.params.id, req.query.path)));
app.put("/api/library/skill/:id/file", wrap((req) => { const r = library.writeSkillFile(req.params.id, req.body?.path, req.body?.content); syncLibraryToAll(); return r; }));
app.delete("/api/library/skill/:id/file", wrap((req) => { const r = library.deleteSkillPath(req.params.id, req.query.path); syncLibraryToAll(); return r; }));
app.post("/api/library/skill/:id/dir", wrap((req) => { const r = library.createSkillDir(req.params.id, req.body?.path); syncLibraryToAll(); return r; }));
app.post("/api/library/skill/upload", wrap((req) => { const r = library.installSkillZip(req.body?.data, !!req.body?.overwrite); syncLibraryToAll(); return r; }));
app.put("/api/library/skill/:id/meta", wrap((req) => { const r = library.updateSkillMeta(req.params.id, req.body || {}); syncLibraryToAll(); return r; }));
app.get("/api/library/skill/:id/visibility", wrap((req) => library.skillVisibility(req.params.id)));
app.get("/api/agents/:key/skills", wrap((req) => library.agentSkills(req.params.key)));
app.post("/api/skill-visibility/toggle", wrap((req) => library.toggleSkillVisibility(req.body?.agent_id, req.body?.skill_name, !!req.body?.visible)));
// Skill overview (ranking/recent/unused/unmatched) + per-skill call history, from the real skill-call log.
app.get("/api/skills/overview", wrap(() => library.skillsOverview()));
app.get("/api/skills/:id/usage", wrap((req) => library.skillUsage(req.params.id, req.query.limit)));

// ---- Agent detail drawer (config / prompt versions / mission brains / wrap-up / visibility) ----
app.get("/api/agents/:key", wrap((req) => agentcfg.getDetail(req.params.key)));
app.put("/api/agents/:key/config", wrap((req) => agentcfg.saveConfig(req.params.key, req.body || {})));
app.put("/api/agents/:key/prompt", wrap((req) => { const r = agentcfg.savePrompt(req.params.key, req.body?.template, req.body?.note); syncLibraryToAll(); return r; }));
app.post("/api/agents/:key/prompt/reset", wrap((req) => { const r = agentcfg.resetPrompt(req.params.key); syncLibraryToAll(); return r; }));
app.post("/api/agents/:key/prompt/preview", wrap((req) => agentcfg.preview(req.params.key, req.body?.template)));
app.put("/api/mission-prompts/:mission/:agent", wrap((req) => agentcfg.saveMissionPrompt(req.params.agent, req.params.mission, req.body?.body)));
app.put("/api/agents/:key/wrapup", wrap((req) => agentcfg.saveWrapup(req.params.key, req.body || {})));
app.post("/api/agents/:key/wrapup/reset", wrap((req) => agentcfg.resetWrapup(req.params.key)));
app.put("/api/agents/:key/wrapup/task-timeout", wrap((req) => agentcfg.saveTaskTimeoutWrapup(req.params.key, req.body || {})));
app.post("/api/agents/:key/wrapup/task-timeout/reset", wrap((req) => agentcfg.resetTaskTimeoutWrapup(req.params.key)));
app.put("/api/agents/:key/visibility", wrap((req) => agentcfg.saveVisibility(req.params.key, req.body || {})));
app.get("/api/library/sources", wrap(() => library.scanSources()));
app.post("/api/library/import", wrap((req) => { const r = library.importItems(req.body || {}); syncLibraryToAll(); return r; }));

// mission brains (editable system prompts per mission/role)
app.get("/api/brains", wrap(() => brains.list()));
app.put("/api/brains/:mission/:role", wrap((req) => brains.setBrain(req.params.mission, req.params.role, req.body?.body ?? "")));

// workspace file manager (per-project, path-confined)
app.get("/api/workspace/list", wrap((req) => workspace.list(req.query.project, req.query.path || "")));
app.get("/api/workspace/read", wrap((req) => workspace.read(req.query.project, req.query.path || "")));
app.post("/api/workspace/write", wrap((req) => workspace.write(req.body?.project, req.body?.path, req.body?.content)));
app.post("/api/workspace/mkdir", wrap((req) => workspace.mkdir(req.body?.project, req.body?.path)));
app.post("/api/workspace/upload", wrap((req) => workspace.upload(req.body?.project, req.body?.path || "", req.body?.files)));
app.delete("/api/workspace/delete", wrap((req) => workspace.remove(req.query.project, req.query.path || "")));
app.get("/api/workspace/download", (req, res) => {
  try { const { abs, name } = workspace.resolveDownload(req.query.project, req.query.path || ""); res.download(abs, name); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

// LLM defaults (model per role + effort) — drives engine + new-chat defaults
app.get("/api/llm", wrap(async () => {
  let models = null;
  try { models = await chat.probeModels(); } catch {}
  const norm = Array.isArray(models) ? models.filter((m) => m && m.value && m.value !== "default").map((m) => ({ value: m.value, label: m.displayName || m.value, desc: m.description || "" })) : null;
  const st = llm.getState();
  return { config: st.config, models: norm, claudeBin: chat.claudeBin ? chat.claudeBin() : "", profiles: st.profiles, activeProfile: st.activeProfile };
}));
app.post("/api/llm", wrap((req) => llm.setConfig(req.body || {})));
// Model profiles (named model+effort presets) — full CRUD + activate
app.post("/api/llm/profiles", wrap((req) => llm.addProfile(req.body || {})));
app.put("/api/llm/profiles/:id", wrap((req) => llm.updateProfile(req.params.id, req.body || {})));
app.delete("/api/llm/profiles/:id", wrap((req) => llm.deleteProfile(req.params.id)));
app.post("/api/llm/profiles/:id/activate", wrap((req) => llm.activateProfile(req.params.id)));

// tool catalog (System built-ins + MCP mission tools + custom tools) with usage counts
app.get("/api/tools", wrap(() => toolcat.catalog()));
// system-tool overrides (description / Agent bindings / enabled)
app.put("/api/tools/:key", wrap((req) => customtools.saveOverride(req.params.key, req.body || {})));
app.post("/api/tools/:key/reset", wrap((req) => customtools.resetOverride(req.params.key)));
// custom tools (shell / command / script / http)
app.post("/api/tools/custom", wrap((req) => customtools.create(req.body || {})));
app.put("/api/tools/custom/:key", wrap((req) => customtools.update(req.params.key, req.body || {})));
app.delete("/api/tools/custom/:key", wrap((req) => customtools.remove(req.params.key)));
app.post("/api/tools/custom/test", wrap((req) => customtools.runExec(req.body || {})));

// MCP servers — synced with Claude Code: read user/project/local scope, write user scope
app.get("/api/mcp/servers", wrap(() => ({ servers: mcpservers.list() })));
app.post("/api/mcp/servers", wrap((req) => mcpservers.add(req.body || {})));
app.put("/api/mcp/servers/:name", wrap((req) => mcpservers.update(req.params.name, req.body || {})));
app.delete("/api/mcp/servers/:name", wrap((req) => mcpservers.remove(req.params.name)));
app.post("/api/mcp/servers/:name/test", wrap((req) => mcpservers.test(req.params.name)));

// MobSF Docker runner (powers the "MobSF scanner" panel on the MCP page)
app.get("/api/mobsf/status", wrap(() => mobsf.status()));
app.post("/api/mobsf/start", wrap(() => mobsf.start()));
app.post("/api/mobsf/stop", wrap(() => mobsf.stop()));
app.get("/api/mobsf/logs", wrap(() => mobsf.logs(160)));
app.get("/api/mobsf/key", wrap(() => mobsf.key()));
app.post("/api/mobsf/apply-key", wrap(() => {
  const k = mobsf.apiKey();
  mcpservers.update("mobsf", { env: { MOBSF_URL: "http://localhost:8000", MOBSF_API_KEY: k } });
  return { ok: true, apiKey: k };
}));

// Device / Emulator control (host-side adb + emulator bootstrap)
app.get("/api/android/status", wrap(() => android.status()));
app.post("/api/android/start", wrap((req) => android.start((req.body || {}).avd, (req.body || {}).writable)));
app.post("/api/android/root-remount", wrap(() => android.rootRemount()));
app.post("/api/android/frida", wrap(() => android.frida()));
app.post("/api/android/frida-download", wrap(() => android.fridaDownload()));
app.post("/api/android/cert", wrap((req) => android.installCert((req.body || {}).path)));

// task templates (named presets that pre-fill the New-task form)
app.get("/api/task-templates", wrap(() => tasktemplates.list()));
app.post("/api/task-templates", wrap((req) => tasktemplates.create(req.body || {})));
app.put("/api/task-templates/:id", wrap((req) => tasktemplates.update(req.params.id, req.body || {})));
app.delete("/api/task-templates/:id", wrap((req) => tasktemplates.remove(req.params.id)));

// mission board
app.get("/api/board", wrap((req) => board.get(projects.resolveProjectPath(req.query.project))));
app.post("/api/board/reset", wrap((req) => board.reset(projects.resolveProjectPath(req.body.project))));

// chat conversations (named threads per project, each with an optional agent)
app.get("/api/conversations", wrap((req) => conversations.list(req.query.project || "")));
app.post("/api/conversations", wrap((req) => conversations.create(req.body?.project, { title: req.body?.title, agent: req.body?.agent })));
app.patch("/api/conversations/:id", wrap((req) => conversations.update(req.params.id, req.body || {})));
app.delete("/api/conversations/:id", wrap((req) => { try { chat.stop(req.params.id); } catch {} return conversations.remove(req.params.id); }));

// chat (also available over WS) — keyed by conversation id
app.post("/api/chat/send", wrap((req) => chat.send(req.body.conv, String(req.body.text || ""), req.body.attachments)));
app.post("/api/chat/stop", wrap((req) => chat.stop(req.body.conv)));
app.post("/api/chat/interrupt", wrap((req) => chat.interrupt(req.body.conv)));
// chat file upload — base64 JSON (avoids a multipart dependency); saved into the
// conversation's workspace under uploads/ so the agent can Read them by relative path.
app.post("/api/chat/upload", wrap((req) => {
  const conv = conversations.get(req.body.conv);
  if (!conv) throw new Error("unknown conversation");
  const cwd = projects.resolveProjectPath(conv.project);
  const dir = path.join(cwd, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  const dirAbs = path.resolve(dir);
  const out = [];
  for (const f of (Array.isArray(req.body.files) ? req.body.files : [])) {
    let name = path.basename(String(f.name || "file")).replace(/[^\w.\- ]/g, "_").slice(0, 120) || "file";
    const abs = path.join(dir, name);
    if (!path.resolve(abs).startsWith(dirAbs + path.sep)) continue; // confine to uploads/
    const buf = Buffer.from(String(f.dataB64 || ""), "base64");
    if (buf.length > 10 * 1024 * 1024) continue; // 10 MiB per file
    fs.writeFileSync(abs, buf);
    out.push({ name, path: "uploads/" + name, size: buf.length });
  }
  return { attachments: out };
}));
app.get("/api/models", wrap((req) => chat.listModels(req.query.conv)));

// mission orchestrator (planner + worker pool)
app.get("/api/mission", wrap((req) => engine.missionState(projects.resolveProjectPath(req.query.project))));
app.get("/api/graph", wrap((req) => graph.snapshot(projects.resolveProjectPath(req.query.project))));
app.post("/api/mission/start", wrap((req) => engine.startMission(projects.resolveProjectPath(req.body.project), projects.resolveProjectPath(req.body.project), req.body)));
app.post("/api/mission/pause", wrap((req) => engine.pauseMission(projects.resolveProjectPath(req.body.project))));
app.post("/api/mission/resume", wrap((req) => engine.resumeMission(projects.resolveProjectPath(req.body.project))));
app.post("/api/mission/stop", wrap((req) => engine.stopMission(projects.resolveProjectPath(req.body.project))));
app.post("/api/mission/cap", wrap((req) => engine.setCap(projects.resolveProjectPath(req.body.project), Number(req.body.cap))));
app.post("/api/graph/reset", wrap((req) => graph.reset(projects.resolveProjectPath(req.body.project))));
app.post("/api/chat/model", wrap((req) => chat.setModel(req.body.conv, req.body.model)));
app.post("/api/chat/effort", wrap((req) => chat.setEffort(req.body.conv, req.body.effort)));

// Never cache the UI — some embedded browsers hold a stale copy across edits.
app.use(express.static(path.join(__dirname, "..", "public"), {
  etag: false,
  lastModified: false,
  setHeaders: (res, filePath) => {
    if (/\.(woff2?|ttf|otf)$/i.test(filePath)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    else res.setHeader("Cache-Control", "no-store, must-revalidate");
  },
}));

// ---------- WS ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(data);
}
fleet.bus.on("fleet", broadcast);
board.bus.on("board", broadcast);
// engine (mission/planner/worker/system) + graph (blackboard) streams
const missionLog = [];
const MISSIONLOG_MAX = 1200;
engine.bus.on("event", (m) => {
  // keep transcript/system events for replay; mission snapshots are state (not logged)
  if (m.type !== "mission") { missionLog.push(m); if (missionLog.length > MISSIONLOG_MAX) missionLog.shift(); }
  broadcast({ type: "engine", ev: m });
});
graph.bus.on("graph", (m) => broadcast({ type: "graphev", ev: m }));
chat.bus.on("event", (m) => {
  // delta/delta_stop are live-only streaming frames — don't persist them (history keeps the
  // full replayOnly assistant message instead).
  const ephemeral = m.type === "chat" && (m.sub === "delta" || m.sub === "delta_stop");
  if (!ephemeral) { chatLog.push(m); if (chatLog.length > CHATLOG_MAX) chatLog.shift(); }
  broadcast(m);
});

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ ...fleet.snapshot(), chatLog, boards: board.all(), missions: engine.allMissions(), graphs: graph.all(), missionLog }));
  ws.on("message", (buf) => {
    let m; try { m = JSON.parse(buf.toString()); } catch { return; }
    try {
      if (m.cmd === "chat.send") chat.send(m.conv, String(m.text || ""), m.attachments);
      else if (m.cmd === "chat.stop") chat.stop(m.conv);
      else if (m.cmd === "chat.interrupt") chat.interrupt(m.conv);
      else if (m.cmd === "chat.model") chat.setModel(m.conv, m.model);
      else if (m.cmd === "chat.effort") chat.setEffort(m.conv, m.effort);
      else if (m.cmd === "mission.start") engine.startMission(projects.resolveProjectPath(m.project), projects.resolveProjectPath(m.project), m);
      else if (m.cmd === "mission.pause") engine.pauseMission(projects.resolveProjectPath(m.project));
      else if (m.cmd === "mission.resume") engine.resumeMission(projects.resolveProjectPath(m.project));
      else if (m.cmd === "mission.stop") engine.stopMission(projects.resolveProjectPath(m.project));
      else if (m.cmd === "mission.message") engine.message(projects.resolveProjectPath(m.project), String(m.text || ""));
      else if (m.cmd === "mission.cap") engine.setCap(projects.resolveProjectPath(m.project), Number(m.cap));
    } catch (e) {
      ws.send(JSON.stringify({ type: "chat", sub: "system", conv: m.conv, project: m.project, text: "ERROR: " + (e.message || e) }));
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Agent Fleet Viewer → http://127.0.0.1:${PORT}`);
  syncLibraryToAll(); // propagate the shared library into every workspace on boot
});
