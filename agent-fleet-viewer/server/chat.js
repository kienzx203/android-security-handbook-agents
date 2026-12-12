// Chat sessions backed by the Claude Agent SDK. One long-lived query() per project folder,
// driven by a streaming (async-generator) prompt so the browser can send many turns.
// Maps SDK messages to chat events (bus) and feeds the fleet view (fleet.ingest).
import { query, createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { EventEmitter } from "node:events";
import { execSync } from "node:child_process";
import fs from "node:fs";
import * as fleet from "./fleet.js";
import * as board from "./board.js";
import * as llm from "./llm.js";
import * as conversations from "./conversations.js";
import * as projects from "./projects.js";
import * as library from "./library.js";
import * as agentcfg from "./agentcfg.js";
import * as customtools from "./customtools.js";
import * as mcpservers from "./mcpservers.js";

// In-process MCP "mission" server — the shared blackboard tools. Bound to one project path so
// every agent/subagent in that session coordinates through the same board.
function missionServer(cwd) {
  const ok = (o) => ({ content: [{ type: "text", text: typeof o === "string" ? o : JSON.stringify(o) }] });
  return createSdkMcpServer({
    name: "mission",
    version: "1.0.0",
    instructions:
      "Shared Mission Board (blackboard) for coordinating ALL agents and subagents on this task. " +
      "At the START call mission_set_goals with the concrete deliverables. Before deep work call " +
      "mission_get_board to see goals/findings/coverage/hypotheses already recorded and AVOID DUPLICATE work. " +
      "Record every confirmed issue with mission_add_finding (severity + evidence); record every area you " +
      "examined with mission_record_coverage INCLUDING negative results (tested_safe/no_issue); share leads " +
      "with mission_add_hypothesis and close dead ones. This board is shared across every agent on this project.",
    tools: [
      tool("mission_set_goals", "Set the task's concrete goals/deliverables (replaces existing).",
        { goals: z.array(z.object({ text: z.string(), vuln_class: z.string().optional() })) },
        async (a) => ok({ goals: board.setGoals(cwd, a.goals) })),
      tool("mission_prove_goal", "Mark a goal done/closed by id or exact text.",
        { id: z.string(), outcome: z.string().optional() },
        async (a) => ok(board.proveGoal(cwd, a.id, a.outcome) || "not found")),
      tool("mission_add_finding", "Record a confirmed finding on the shared board.",
        { title: z.string(), severity: z.enum(["critical", "high", "medium", "low", "info"]).optional(), evidence: z.string().optional(), status: z.string().optional() },
        async (a) => ok(board.addFinding(cwd, a))),
      tool("mission_update_finding", "Update a finding's status/severity/evidence by id.",
        { id: z.string(), status: z.string().optional(), severity: z.string().optional(), evidence: z.string().optional() },
        async (a) => ok(board.updateFinding(cwd, a.id, a) || "not found")),
      tool("mission_record_coverage", "Record which surface/area was examined and the outcome (include negatives).",
        { surface: z.string(), area: z.string().optional(), outcome: z.enum(["in_progress", "tested_safe", "no_issue", "found", "ruled_out"]).optional(), note: z.string().optional() },
        async (a) => ok(board.recordCoverage(cwd, a))),
      tool("mission_add_hypothesis", "Record a lead/hypothesis for other agents to pick up.",
        { text: z.string(), direction: z.string().optional() },
        async (a) => ok(board.addHypothesis(cwd, a))),
      tool("mission_close_hypothesis", "Close a hypothesis by id with a reason.",
        { id: z.string(), reason: z.string().optional() },
        async (a) => ok(board.closeHypothesis(cwd, a.id, a.reason) || "not found")),
      tool("mission_note", "Append a short coordination note to the board.",
        { text: z.string() },
        async (a) => ok(board.note(cwd, a.text))),
      tool("mission_get_board", "Read the current shared Mission Board (goals/findings/coverage/hypotheses/notes).",
        {},
        async () => ok(board.get(cwd))),
    ],
  });
}

// Build a zod shape from a custom tool's JSON-Schema properties (scalars only).
function zodFor(schema) {
  const props = (schema && schema.properties) || {};
  const req = new Set(Array.isArray(schema && schema.required) ? schema.required : []);
  const keys = Object.keys(props);
  if (!keys.length) return { args: z.string().optional().describe("JSON or free-text arguments") };
  const shape = {};
  for (const k of keys) {
    const p = props[k] || {};
    let zt = (p.type === "number" || p.type === "integer") ? z.number() : p.type === "boolean" ? z.boolean() : z.string();
    if (p.description) zt = zt.describe(String(p.description));
    shape[k] = req.has(k) ? zt : zt.optional();
  }
  return shape;
}
// In-process MCP server exposing the user's enabled command/script/http custom tools to
// the live agent (bound to this agent, or unbound = all). Returns null if there are none.
function customServer(cwd, agentKey) {
  let defs = []; try { defs = customtools.list(); } catch {}
  const usable = defs.filter((t) => t.enabled && t.kind !== "shell" && (!t.agents || !t.agents.length || t.agents.indexOf(agentKey) >= 0));
  if (!usable.length) return null;
  const tools = usable.map((t) => tool(t.key, t.description || ("custom " + t.kind + " tool"), zodFor(t.schema), async (args) => {
    try { const r = await customtools.runExec({ kind: t.kind, exec: t.exec, params: args || {} }); return { content: [{ type: "text", text: String(r.output || "") }], isError: !!r.is_error }; }
    catch (e) { return { content: [{ type: "text", text: "tool error: " + (e && e.message || e) }], isError: true }; }
  }));
  return createSdkMcpServer({ name: "custom", version: "1.0.0", instructions: "User-defined custom tools for this console.", tools });
}
// shell-kind custom tools: appended to the system prompt as Bash-available declarations.
function shellDeclarations(agentKey) {
  let defs = []; try { defs = customtools.list(); } catch {}
  const sh = defs.filter((t) => t.enabled && t.kind === "shell" && (!t.agents || !t.agents.length || t.agents.indexOf(agentKey) >= 0));
  if (!sh.length) return "";
  return "\n\nAdditional command-line tools available in your Bash environment:\n" + sh.map((t) => "- `" + t.key + "` — " + (t.description || "")).join("\n");
}
function disabledSystemTools() { try { const o = customtools.overrides(); return Object.keys(o).filter((k) => o[k] && o[k].enabled === false); } catch { return []; } }

// Flatten a tool_result's content (string | array of blocks) into plain text for the log.
function toolResultText(c) {
  if (c == null) return "";
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((b) => (typeof b === "string" ? b : (b && b.type === "text" ? b.text : (b && b.type === "image" ? "[image]" : "")))).filter(Boolean).join("\n");
  return typeof c === "object" ? (c.text || JSON.stringify(c)) : String(c);
}

export const bus = new EventEmitter();
const AGENT_TOOLS = new Set(["Agent", "Task"]);
const sessions = new Map(); // conversationId -> ChatSession

// The SDK may ship the wrong-platform native binary (e.g. win32 when installed on a /mnt/c
// path). Prefer an already-installed, logged-in `claude` CLI via pathToClaudeCodeExecutable.
function detectClaude() {
  if (process.env.AFV_CLAUDE_BIN && fs.existsSync(process.env.AFV_CLAUDE_BIN)) return process.env.AFV_CLAUDE_BIN;
  for (const c of ["claude", "claude.cmd", "claude.exe"]) {
    try { const w = process.platform === "win32" ? "where" : "command -v"; const p = execSync(`${w} ${c}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim().split(/\r?\n/)[0]; if (p) return p; } catch {}
  }
  return undefined; // fall back to the SDK's bundled binary
}
const CLAUDE_BIN = detectClaude();
if (CLAUDE_BIN) console.log("chat: using claude executable", CLAUDE_BIN);
export function claudeBin() { return CLAUDE_BIN || ""; }

class ChatSession {
  constructor(convId, cwd, { model = null, effort = null, appendPrompt = "", webSearch = false, agentKey = "" } = {}) {
    this.agentKey = agentKey || "";
    this.convId = convId;
    this.cwd = cwd;
    this.model = model || null; // pinned model (null = account default)
    this.effort = effort || null; // reasoning effort (null = model default)
    this.appendPrompt = appendPrompt || ""; // the bound agent's instructions, if any
    this.webSearch = !!webSearch; // bound agent's Web search toggle → allow the WebSearch tool
    this.queue = [];
    this.waiters = [];
    this.closed = false;
    this.sdkSessionId = null;
    this.status = "starting";
    this.toolUseAgent = new Map();  // Agent tool_use_id -> caller agentId
    this.toolUseName = new Map();   // Agent tool_use_id -> subagent name
    this.spawnChild = new Map();    // Agent tool_use_id -> spawned child agentId
    this.q = null;
    this.run();
  }

  async *input() {
    while (!this.closed) {
      if (this.queue.length) yield this.queue.shift();
      else await new Promise((r) => this.waiters.push(r));
    }
  }
  push(text, opts = {}) {
    const content = opts.prompt != null ? opts.prompt : text;
    this.queue.push({ type: "user", message: { role: "user", content }, parent_tool_use_id: null });
    const w = this.waiters.shift(); if (w) w();
    this.emit({ sub: "user", text, ...(opts.attachments && opts.attachments.length ? { attachments: opts.attachments } : {}) });
  }
  emit(o) { bus.emit("event", { type: "chat", conv: this.convId, project: this.cwd, ...o }); }
  session(o) { bus.emit("event", { type: "session", conv: this.convId, project: this.cwd, ...o }); }

  async run() {
    try {
      const customSrv = customServer(this.cwd, this.agentKey);
      const disabled = disabledSystemTools();
      const appendSystemPrompt = (this.appendPrompt || "") + shellDeclarations(this.agentKey);
      // MCP servers synced with Claude Code (user/project/local scope) load automatically via
      // settingSources below; here we just allow their tools (allowedTools acts as an allowlist).
      let extAllowed = [];
      try { extAllowed = mcpservers.allowedToolPrefixes(); } catch {}
      this.q = query({
        prompt: this.input(),
        options: {
          cwd: this.cwd,
          permissionMode: process.env.AFV_PERMISSION_MODE || "bypassPermissions",
          includePartialMessages: true,
          settingSources: ["user", "project", "local"],
          mcpServers: { mission: missionServer(this.cwd), ...(customSrv ? { custom: customSrv } : {}) },
          allowedTools: ["mcp__mission"].concat(customSrv ? ["mcp__custom"] : []).concat(this.webSearch ? ["WebSearch"] : []).concat(extAllowed),
          ...(disabled.length ? { disallowedTools: disabled } : {}),
          ...(appendSystemPrompt ? { appendSystemPrompt } : {}),
          ...(this.model ? { model: this.model } : {}),
          ...(this.effort ? { effort: this.effort } : {}),
          ...(CLAUDE_BIN ? { pathToClaudeCodeExecutable: CLAUDE_BIN } : {}),
        },
      });
      this.status = "running";
      this.session({ status: "running",
        ...(this.model ? { model: this.model, pinned: this.model, modelPinned: true } : {}),
        ...(this.effort ? { effort: this.effort } : {}) });
      for await (const m of this.q) this.handle(m);
      this.status = "ended";
      this.session({ status: "ended" });
    } catch (e) {
      this.status = "error";
      this.emit({ sub: "system", text: "ERROR: " + (e?.message || e) });
      this.session({ status: "error", error: String(e?.message || e) });
    }
  }

  handle(m) {
    if (m.type === "system" && m.subtype === "init") {
      this.sdkSessionId = m.session_id;
      this.session({ status: "running", sdkSessionId: m.session_id, model: m.model });
      return;
    }
    if (m.type === "assistant") {
      const agentId = m.agent_id || null;
      for (const b of (m.message?.content || [])) {
        if (b.type === "text" && b.text) {
          // Main-thread text is streamed live via `delta`; emit the full block as replayOnly
          // (stored for history/reconnect, ignored by already-streaming clients). Subagent text
          // isn't streamed, so render it in full.
          if (agentId) this.emit({ sub: "assistant", text: b.text, agentId });
          else this.emit({ sub: "assistant", text: b.text, replayOnly: true });
        }
        if (b.type === "thinking" && b.thinking) this.emit({ sub: "thinking", text: b.thinking, agentId });
        if (b.type === "tool_use") {
          fleet.ingest({ session_id: this.sdkSessionId, agent_id: agentId || undefined, tool_name: b.name, tool_use_id: b.id },
            { event: "PreToolUse", source: "chat" });
          if (AGENT_TOOLS.has(b.name)) {
            this.toolUseAgent.set(b.id, agentId || `main:${this.sdkSessionId}`);
            this.toolUseName.set(b.id, b.input?.subagent_type || b.input?.description || null);
          }
          // Record real skill invocations for the Skill page (ranking/recent/unused/unmatched).
          if (b.name === "Skill" && b.input && b.input.skill) {
            try { library.recordSkillCall({ skill_name: b.input.skill, agent_key: agentId || this.agentKey || "", session_id: this.sdkSessionId || "" }); } catch {}
          }
          this.emit({ sub: "tool", tool: b.name, input: b.input, agentId, toolUseId: b.id });
        }
      }
      return;
    }
    if (m.type === "user") {
      const agentId = m.agent_id || null;
      const p = m.parent_tool_use_id;
      if (agentId && p) {
        this.spawnChild.set(p, agentId);
        const parent = this.toolUseAgent.get(p);
        const name = this.toolUseName.get(p);
        if (parent) fleet.linkParent(agentId, parent);
        fleet.ingest({ session_id: this.sdkSessionId, agent_id: agentId, agent_type: name || undefined },
          { event: "SubagentStart", source: "chat" });
      }
      // A subagent finishing shows up as the Agent tool's tool_result in the parent context —
      // flip that child to "done".
      const content = m.message && m.message.content;
      if (Array.isArray(content)) {
        for (const b of content) {
          if (b && b.type === "tool_result" && b.tool_use_id) {
            if (this.spawnChild.has(b.tool_use_id)) {
              fleet.ingest({ session_id: this.sdkSessionId, agent_id: this.spawnChild.get(b.tool_use_id) },
                { event: "SubagentStop", source: "chat" });
            }
          }
        }
      }
      return;
    }
    if (m.type === "stream_event") {
      const ev = m.event;
      if (ev && ev.type === "content_block_delta" && ev.delta && ev.delta.type === "text_delta" && ev.delta.text)
        this.emit({ sub: "delta", text: ev.delta.text });
      else if (ev && ev.type === "content_block_stop")
        this.emit({ sub: "delta_stop" });
      return;
    }
    if (m.type === "result") {
      this.emit({ sub: "result", cost: m.total_cost_usd, usage: m.usage, subtype: m.subtype, numTurns: m.num_turns });
      fleet.ingest({ session_id: this.sdkSessionId }, { event: "Stop", source: "chat" });
      this.session({ status: "idle" });
      return;
    }
  }

  // Switch the model for subsequent responses (live — no session restart).
  async applyModel(model) {
    this.model = model || null;
    try { await this.q?.setModel?.(model || undefined); } catch (e) { this.emit({ sub: "system", text: "model switch failed: " + (e?.message || e) }); }
    const ev = { status: this.status === "running" ? "running" : "idle", pinned: this.model || null, modelPinned: !!this.model };
    if (this.model) ev.model = this.model;
    this.session(ev);
  }
  // Switch reasoning effort live via the flag-settings layer (null = model default).
  async applyEffort(effort) {
    this.effort = effort || null;
    try { await this.q?.applyFlagSettings?.({ effortLevel: effort || null }); }
    catch (e) { this.emit({ sub: "system", text: "effort switch failed: " + (e?.message || e) }); }
    this.session({ status: this.status === "running" ? "running" : "idle", effort: this.effort });
  }
  async models() {
    try { const a = await this.q?.supportedModels?.(); return Array.isArray(a) ? a : null; } catch { return null; }
  }

  async interrupt() { try { await this.q?.interrupt?.(); } catch {} }
  stop() { this.closed = true; const w = this.waiters.shift(); if (w) w(); this.interrupt(); }
}

// Resolve a conversation to its project workspace path (cwd for the SDK session).
function cwdOf(conv) { return projects.resolveProjectPath(conv.project); }

export function send(convId, text, attachments) {
  const conv = conversations.get(convId);
  if (!conv) throw new Error("unknown conversation");
  let s = sessions.get(convId);
  if (!s) {
    const lc = llm.getConfig();
    // Priority (ARTEX): Agent LLM-profile binding > task/session selection > global active.
    let model = conv.model || lc.chatModel || null;
    let effort = conv.effort || lc.effort || null;
    let webSearch = false;
    if (conv.agent) {
      try {
        const acfg = agentcfg.getConfig(conv.agent);
        webSearch = !!acfg.webSearch;
        if (acfg.llmProfileId) {
          const prof = (llm.getState().profiles || []).find((p) => p.id === acfg.llmProfileId);
          if (prof) { if (prof.model) model = prof.model; if (prof.effort) effort = prof.effort; }
        }
      } catch {}
    }
    s = new ChatSession(convId, cwdOf(conv), {
      model, effort, webSearch, agentKey: conv.agent || "",
      appendPrompt: conv.agent ? library.agentBody(conv.agent) : "",
    });
    sessions.set(convId, s);
  }
  conversations.touch(convId);
  const atts = Array.isArray(attachments) ? attachments.filter((a) => a && a.path) : [];
  let prompt = text;
  if (atts.length) {
    const lines = atts.map((a) => "- " + a.path).join("\n");
    prompt = (text ? text + "\n\n" : "") + "[Attached files — read them with the Read tool:\n" + lines + "\n]";
  }
  s.push(text, { prompt, attachments: atts });
  return { ok: true };
}
export function interrupt(convId) { sessions.get(convId)?.interrupt(); return { ok: true }; }
export function stop(convId) {
  const s = sessions.get(convId);
  if (s) { s.stop(); sessions.delete(convId); }
  return { ok: true };
}
// Pin a model for this conversation. Applies live to a running session; persisted on the conversation.
export function setModel(convId, model) {
  const m = model ? String(model) : null;
  try { conversations.update(convId, { model: m || "" }); } catch {}
  const s = sessions.get(convId);
  if (s) s.applyModel(m);
  return { ok: true, model: m };
}
// Pin reasoning effort for this conversation. Applies live; persisted on the conversation.
export function setEffort(convId, effort) {
  const e = effort ? String(effort) : null;
  try { conversations.update(convId, { effort: e || "" }); } catch {}
  const s = sessions.get(convId);
  if (s) s.applyEffort(e);
  return { ok: true, effort: e };
}
// List models the account can use (live session only); null → client uses its static fallback.
// Fetch the account's supported models WITHOUT running a turn or needing a chat session.
// A never-yielding async-generator prompt keeps the query in streaming mode (so supportedModels
// is available) but sends nothing, so it costs no tokens. Cached for the process lifetime.
let _modelCache = null, _modelProbe = null;
export async function probeModels() {
  if (_modelCache) return _modelCache;
  if (_modelProbe) return _modelProbe;
  _modelProbe = (async () => {
    let q;
    try {
      q = query({
        prompt: (async function* () { await new Promise(() => {}); })(),
        options: {
          permissionMode: "bypassPermissions",
          ...(CLAUDE_BIN ? { pathToClaudeCodeExecutable: CLAUDE_BIN } : {}),
        },
      });
      const a = await q.supportedModels?.();
      if (Array.isArray(a) && a.length) _modelCache = a;
      return a && a.length ? a : null;
    } catch { return null; }
    finally { try { q?.interrupt?.(); } catch {} _modelProbe = null; }
  })();
  return _modelProbe;
}
export async function listModels(convId) {
  const s = sessions.get(convId);
  let models = s ? await s.models() : null;
  if (!models || !models.length) models = await probeModels();
  const conv = conversations.get(convId);
  const current = s ? s.model : (conv ? conv.model : "");
  const effort = s ? s.effort : (conv ? conv.effort : "");
  return { current: current || "", effort: effort || "", models };
}
export function status() {
  return [...sessions.entries()].map(([id, s]) => ({ conv: id, project: s.cwd, status: s.status, sdkSessionId: s.sdkSessionId, model: s.model, modelPinned: !!s.model, effort: s.effort }));
}
