// Mission orchestrator — a real Planner + autonomous Worker pool over the graph blackboard.
// Planner (one strong model) reads the board and emits `intent` nodes; the Worker pool (N
// parallel Claude sessions) atomically claims intents, executes them with tools, and writes
// facts/findings/coverage/hints back to the board. Lease/heartbeat + reclaim keep it honest.
//
// SAFETY: workers run with permissionMode=bypassPermissions (like the interactive chat) so they
// can actually do work. Only start a mission in a project folder you trust. Restrict worker tools
// with AFV_WORKER_ALLOWED_TOOLS (comma list) if you want a read-only pool.
import { query, createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { EventEmitter } from "node:events";
import { execSync } from "node:child_process";
import fs from "node:fs";
import * as G from "./graph.js";
import * as fleet from "./fleet.js";
import * as brains from "./brains.js";
import * as llm from "./llm.js";

// Flatten a tool_result's content (string | array of blocks) into plain text for the log.
function toolResultText(c) {
  if (c == null) return "";
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((b) => (typeof b === "string" ? b : (b && b.type === "text" ? b.text : (b && b.type === "image" ? "[image]" : "")))).filter(Boolean).join("\n");
  return typeof c === "object" ? (c.text || JSON.stringify(c)) : String(c);
}

export const bus = new EventEmitter();
const missions = new Map(); // projectPath -> Mission

function detectClaude() {
  if (process.env.AFV_CLAUDE_BIN && fs.existsSync(process.env.AFV_CLAUDE_BIN)) return process.env.AFV_CLAUDE_BIN;
  for (const c of ["claude", "claude.cmd", "claude.exe"]) {
    try { const w = process.platform === "win32" ? "where" : "command -v"; const p = execSync(`${w} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim().split(/\r?\n/)[0]; if (p) return p; } catch {}
  }
  return undefined;
}
const CLAUDE_BIN = detectClaude();
const ok = (o) => ({ content: [{ type: "text", text: typeof o === "string" ? o : JSON.stringify(o) }] });
const WORKER_TOOLS = (process.env.AFV_WORKER_ALLOWED_TOOLS || "").split(",").map((s) => s.trim()).filter(Boolean);

const DEFAULTS = {
  cap: 3, plannerModel: "opus", workerModel: "sonnet", effort: null,
  maxPlannerRuns: 8, maxIntents: 40, maxWorkerRuns: 80,
};

// ---------- MCP tool servers ----------
function plannerServer(project) {
  return createSdkMcpServer({
    name: "mission", version: "1.0.0",
    instructions:
      "You are the PLANNER of a shared Mission Board (blackboard). Decompose the task into concrete, " +
      "independently-executable INTENTS for a worker pool. First call plan_get_board to see the task, goals, " +
      "what intents already exist (avoid duplicates), findings and coverage. Call plan_set_goals once with the " +
      "deliverables. Then call plan_add_intent for each next unit of work (small, specific, parallelisable). " +
      "When the goals are covered and the board shows no promising leads left, call plan_finish. Do NOT do the " +
      "work yourself — only plan.",
    tools: [
      tool("plan_get_board", "Read the current board (task, goals, open/active/done intents, findings, coverage, hints).", {}, async () => ok(G.boardText(project))),
      tool("plan_set_goals", "Set the mission's concrete goals/deliverables.", { goals: z.array(z.object({ text: z.string(), vuln_class: z.string().optional() })) }, async (a) => ok(G.setGoals(project, a.goals))),
      tool("plan_add_target", "Record a target/asset to examine.", { title: z.string(), body: z.string().optional() }, async (a) => ok(G.addTarget(project, a))),
      tool("plan_add_intent", "Queue one concrete unit of work for a worker to claim.", { title: z.string(), detail: z.string().optional(), priority: z.number().optional(), class: z.string().optional() }, async (a) => ok({ id: G.addIntent(project, { title: a.title, detail: a.detail, priority: a.priority, kind: a.class, by: "planner" }).id })),
      tool("plan_finish", "Signal the mission's goals are covered and no promising leads remain.", { reason: z.string().optional() }, async (a) => { const m = missions.get(project); if (m) m.plannerDone = true; return ok("ok"); }),
    ],
  });
}
function workerServer(project, intentId, workerId) {
  return createSdkMcpServer({
    name: "mission", version: "1.0.0",
    instructions:
      "You are a WORKER executing ONE assigned intent. Do the work with your tools, then record results on the " +
      "shared board: work_add_finding for every confirmed issue (with severity + evidence), work_record_coverage " +
      "for every area you examined INCLUDING negatives (tested_safe/no_issue), work_add_fact for durable facts, and " +
      "work_add_hint to hand leads to the planner/other workers. Check work_get_board first to avoid duplicating. " +
      "Stay strictly within your intent.",
    tools: [
      tool("work_get_board", "Read the shared board.", {}, async () => ok(G.boardText(project))),
      tool("work_add_fact", "Record a durable fact discovered while working.", { text: z.string() }, async (a) => ok({ id: G.addFact(project, { text: a.text, by: workerId, from: intentId }).id })),
      tool("work_add_finding", "Record a confirmed finding (issue) with evidence.", { title: z.string(), severity: z.enum(["critical", "high", "medium", "low", "info"]).optional(), evidence: z.string().optional() }, async (a) => ok({ id: G.addFinding(project, { title: a.title, severity: a.severity, evidence: a.evidence, by: workerId, intent: intentId }).id })),
      tool("work_record_coverage", "Record an examined area and its outcome (include negatives).", { surface: z.string(), area: z.string().optional(), outcome: z.enum(["in_progress", "tested_safe", "no_issue", "found", "ruled_out"]).optional(), note: z.string().optional() }, async (a) => ok({ id: G.recordCoverage(project, { ...a, by: workerId, intent: intentId }).id })),
      tool("work_add_hint", "Hand a lead to the planner / other workers.", { text: z.string() }, async (a) => ok({ id: G.addHint(project, { text: a.text, by: workerId, from: intentId }).id })),
    ],
  });
}

// ---------- run one Claude turn, stream to a callback ----------
async function runAgent({ project, cwd, prompt, model, effort, mcp, label, onMsg, onQuery }) {
  const q = query({
    prompt,
    options: {
      cwd, permissionMode: process.env.AFV_PERMISSION_MODE || "bypassPermissions",
      includePartialMessages: false, settingSources: ["user", "project", "local"],
      mcpServers: { mission: mcp },
      ...(WORKER_TOOLS.length ? { allowedTools: WORKER_TOOLS.concat(["mcp__mission"]) } : {}),
      ...(model ? { model } : {}), ...(effort ? { effort } : {}),
      ...(CLAUDE_BIN ? { pathToClaudeCodeExecutable: CLAUDE_BIN } : {}),
    },
  });
  if (onQuery) onQuery(q);
  let usage = null, sessionId = null;
  for await (const m of q) {
    if (m.type === "system" && m.subtype === "init") sessionId = m.session_id;
    if (onMsg) onMsg(m, sessionId);
    if (m.type === "result") usage = { cost: m.total_cost_usd, usage: m.usage, numTurns: m.num_turns };
  }
  return { usage, sessionId };
}

class Mission {
  constructor(project, cwd, opts = {}) {
    this.project = project; this.cwd = cwd;
    const lc = llm.getConfig();
    this.cap = Math.max(1, Math.min(24, opts.cap || DEFAULTS.cap));
    this.plannerModel = opts.plannerModel || lc.plannerModel || DEFAULTS.plannerModel;
    this.workerModel = opts.workerModel || opts.model || lc.workerModel || DEFAULTS.workerModel;
    this.effort = opts.effort || lc.effort || DEFAULTS.effort;
    this.maxPlannerRuns = opts.maxPlannerRuns || DEFAULTS.maxPlannerRuns;
    this.maxIntents = opts.maxIntents || DEFAULTS.maxIntents;
    this.maxWorkerRuns = opts.maxWorkerRuns || DEFAULTS.maxWorkerRuns;
    this.task = opts.task || "";
    this.name = opts.name || "";
    this.mission = opts.mission || "pentest"; // selects which Mission Brain the planner/worker use
    this.state = "idle"; this.paused = false; this.plannerDone = false; this.plannerBusy = false;
    this.plannerRuns = 0; this.workerRuns = 0; this.workerSeq = 0;
    this.active = new Map(); // workerId -> {intentId, title, status, sessionId}
    this.tokens = { in: 0, out: 0, cache: 0, cost: 0 };
    this.sys = []; // system audit log
  }
  emit(o) { bus.emit("event", { project: this.project, ...o }); }
  log(text, level) { const e = { t: Date.now(), text, level: level || "info" }; this.sys.push(e); if (this.sys.length > 200) this.sys.shift(); this.emit({ type: "system", text, level: e.level }); }
  // Main-Agent directive channel: a user message mid-mission is recorded on the
  // board as a high-priority hint the planner reads on its next cycle, and echoed
  // in the "main" lane so the operator can nudge/intervene (ARTEX Main Agent lane).
  message(text) {
    text = String(text || "").trim(); if (!text) return { ok: false };
    this.emit({ type: "main_msg", sub: "user", text });
    try { G.addHint(this.project, { text: "[USER DIRECTIVE] " + text, by: "user", from: null }); } catch {}
    this.emit({ type: "main_msg", sub: "assistant", text: "Recorded as a user directive on the board — the planner will fold it into its next planning cycle." });
    return { ok: true };
  }
  snap() {
    return {
      project: this.project, state: this.state, paused: this.paused, cap: this.cap, mission: this.mission,
      task: this.task, name: this.name,
      plannerModel: this.plannerModel, workerModel: this.workerModel, effort: this.effort,
      plannerBusy: this.plannerBusy, plannerDone: this.plannerDone,
      plannerRuns: this.plannerRuns, workerRuns: this.workerRuns,
      workers: [...this.active.entries()].map(([id, w]) => ({ id, intentId: w.intentId, title: w.title, status: w.status, sessionId: w.sessionId, startedAt: w.startedAt })),
      tokens: this.tokens, sys: this.sys.slice(-60), counts: G.snapshot(this.project).counts,
    };
  }
  push() { this.emit({ type: "mission", snap: this.snap() }); }
  addUsage(u) {
    if (!u) return;
    this.tokens.cost += Number(u.cost || 0);
    const us = u.usage || {};
    this.tokens.in += (us.input_tokens || 0); this.tokens.out += (us.output_tokens || 0);
    this.tokens.cache += (us.cache_read_input_tokens || 0) + (us.cache_creation_input_tokens || 0);
  }

  start() {
    if (this.state === "running") return;
    G.ensureStart(this.project, this.task);
    this.state = "running"; this.paused = false;
    this.log("mission started · cap=" + this.cap + " · planner=" + this.plannerModel + " · worker=" + this.workerModel);
    this.push();
    this.runPlanner().then(() => this.fill());
  }
  pause() { this.paused = true; this.log("paused"); this.push(); }
  resume() { if (this.state !== "running") return; this.paused = false; this.log("resumed"); this.push(); this.fill(); }
  async stop() {
    this.state = "stopped";
    for (const [, w] of this.active) { try { await w.q?.interrupt?.(); } catch {} }
    this.log("stopped"); this.push();
  }

  async runPlanner() {
    if (this.plannerBusy || this.state !== "running" || this.paused) return;
    if (this.plannerDone || this.plannerRuns >= this.maxPlannerRuns) return;
    const board = G.snapshot(this.project).counts;
    if (board.intents >= this.maxIntents) { this.log("intent budget reached — planner paused"); return; }
    this.plannerBusy = true; this.plannerRuns++;
    this.log("planner run #" + this.plannerRuns);
    this.emit({ type: "planner", sub: "start" });
    this.push();
    const prompt =
      brains.effectiveBrain(this.mission, "planner") + "\n\n" +
      "--- Mission task ---\n" + this.task + "\n\n" +
      "Call plan_get_board first. Set goals if not set. Then queue the next concrete, parallelisable units of work " +
      "with plan_add_intent (aim for " + Math.min(this.cap * 2, 8) + " at a time; avoid duplicating existing open/done " +
      "intents). If goals are covered and no leads remain, call plan_finish. Be concise.";
    try {
      const r = await runAgent({
        project: this.project, cwd: this.cwd, prompt, model: this.plannerModel, effort: this.effort, mcp: plannerServer(this.project),
        label: "planner", onMsg: (m) => this.onAgentMsg("planner", null, m),
      });
      this.addUsage(r.usage);
    } catch (e) { this.log("planner error: " + (e?.message || e), "error"); }
    this.plannerBusy = false;
    this.emit({ type: "planner", sub: "done" });
    this.push();
  }

  // Fill the worker pool from open intents; drive planning when the pool drains.
  fill() {
    if (this.state !== "running" || this.paused) return;
    while (this.active.size < this.cap) {
      if (this.workerRuns >= this.maxWorkerRuns) { this.log("worker-run budget reached"); break; }
      const intent = G.claimIntent(this.project, "pending");
      if (!intent) break;
      this.spawnWorker(intent);
    }
    // Pool idle + nothing to claim → ask the planner to assess (or finish the mission).
    if (this.active.size === 0) {
      const c = G.snapshot(this.project).counts;
      if (c.open === 0 && c.claimed === 0) {
        if (!this.plannerDone && this.plannerRuns < this.maxPlannerRuns && this.workerRuns < this.maxWorkerRuns) {
          this.runPlanner().then(() => this.fill());
        } else {
          this.complete();
        }
      }
    }
  }

  spawnWorker(intent) {
    const id = "#" + (++this.workerSeq);
    const token = intent.claim ? intent.claim.token : 0;
    // re-stamp the claim to this worker id (claimIntent used a placeholder owner)
    intent.claim && (intent.claim.worker = id);
    this.workerRuns++;
    const rec = { intentId: intent.id, title: intent.title, status: "running", sessionId: null, q: null, startedAt: Date.now() };
    this.active.set(id, rec);
    this.log(id + " claimed [" + intent.id + "] " + intent.title);
    this.emit({ type: "worker", sub: "start", worker: { id, intentId: intent.id, title: intent.title } });
    this.push();
    const hb = setInterval(() => G.heartbeat(this.project, intent.id, id, token), 30_000);
    const prompt =
      brains.effectiveBrain(this.mission, "worker") + "\n\n" +
      "You are worker " + id + ". Your assigned intent:\n\n" + intent.title +
      (intent.body ? "\n\n" + intent.body : "") +
      "\n\n--- Mission task (context) ---\n" + this.task +
      "\n\nDo the work, then record results with the work_* tools (findings with severity+evidence, coverage " +
      "including negatives, hints for leads). Then stop.";
    runAgent({
      project: this.project, cwd: this.cwd, prompt, model: this.workerModel, effort: this.effort,
      mcp: workerServer(this.project, intent.id, id),
      label: id, onQuery: (q) => { rec.q = q; }, onMsg: (m, sid) => { if (sid && !rec.sessionId) { rec.sessionId = sid; } this.onAgentMsg("worker", id, m); },
    }).then((r) => {
      this.addUsage(r.usage);
      G.completeIntent(this.project, intent.id, { worker: id });
      rec.status = "done";
      this.log(id + " done [" + intent.id + "]");
    }).catch((e) => {
      G.failIntent(this.project, intent.id, { worker: id, reason: String(e?.message || e) });
      rec.status = "failed";
      this.log(id + " failed [" + intent.id + "]: " + (e?.message || e), "error");
    }).finally(() => {
      clearInterval(hb);
      this.active.delete(id);
      this.emit({ type: "worker", sub: "end", worker: { id, intentId: intent.id, status: rec.status } });
      this.push();
      this.fill();
    });
  }

  // Map an agent's streamed messages to UI events + the fleet tree.
  onAgentMsg(role, workerId, m) {
    const chan = role === "planner" ? "planner" : "worker";
    if (m.type === "assistant") {
      for (const b of (m.message?.content || [])) {
        if (b.type === "text" && b.text) this.emit({ type: chan + "_msg", worker: workerId, sub: "assistant", text: b.text });
        if (b.type === "thinking" && b.thinking) this.emit({ type: chan + "_msg", worker: workerId, sub: "thinking", text: b.thinking });
        if (b.type === "tool_use") {
          this.emit({ type: chan + "_msg", worker: workerId, sub: "tool", tool: b.name, input: b.input });
        }
      }
    } else if (m.type === "stream_event") {
      const ev = m.event;
      if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text)
        this.emit({ type: chan + "_msg", worker: workerId, sub: "delta", text: ev.delta.text });
    } else if (m.type === "result") {
      this.emit({ type: chan + "_msg", worker: workerId, sub: "result", cost: m.total_cost_usd, numTurns: m.num_turns });
    }
  }

  complete() {
    if (this.state !== "running") return;
    this.state = "done";
    G.finish(this.project, "mission complete");
    this.log("mission complete · intents done, planner " + (this.plannerDone ? "finished" : "exhausted runs"));
    this.push();
  }
}

// ---------- public API ----------
export function startMission(project, cwd, opts) {
  let m = missions.get(project);
  if (!m) { m = new Mission(project, cwd, opts || {}); missions.set(project, m); }
  else { Object.assign(m, { cap: opts?.cap || m.cap, workerModel: opts?.model || m.workerModel, plannerModel: opts?.plannerModel || m.plannerModel, effort: opts?.effort ?? m.effort, task: opts?.task || m.task, name: opts?.name || m.name, mission: opts?.mission || m.mission }); }
  m.start();
  return m.snap();
}
export function pauseMission(project) { const m = missions.get(project); if (m) m.pause(); return m ? m.snap() : null; }
export function resumeMission(project) { const m = missions.get(project); if (m) m.resume(); return m ? m.snap() : null; }
export async function stopMission(project) { const m = missions.get(project); if (m) { await m.stop(); missions.delete(project); } return { ok: true }; }
export function missionState(project) { const m = missions.get(project); return m ? m.snap() : { project, state: "idle", workers: [], tokens: { in: 0, out: 0, cache: 0, cost: 0 }, sys: [], counts: G.snapshot(project).counts }; }
export function allMissions() { const out = {}; for (const [p, m] of missions) out[p] = m.snap(); return out; }
export function setCap(project, cap) { const m = missions.get(project); if (m) { m.cap = Math.max(1, Math.min(24, cap)); m.push(); m.fill(); } return m ? m.snap() : null; }
export function message(project, text) { const m = missions.get(project); return m ? m.message(text) : { ok: false }; }
