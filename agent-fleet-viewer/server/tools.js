// Tool catalog — the tools agents in this system can call, with live usage counts.
// Adapted to this app: "System" tools are the Claude Code built-ins the SDK exposes to every
// agent (not user-editable — agents already have real Bash/WebFetch, so custom exec-tools from
// ARTEX aren't ported); "MCP" tools are the in-process `mission` blackboard tools this app
// defines (chat board + planner/worker). Call counts come from the tool-executions log.

// Claude Code built-in tools the Agent SDK grants to chat + mission agents.
const SYSTEM = [
  { key: "Read", desc: "Read a file from the workspace (text, images, PDFs, notebooks)." },
  { key: "Write", desc: "Create or overwrite a file." },
  { key: "Edit", desc: "Exact string replacement in a file." },
  { key: "Bash", desc: "Run a shell command (the agents' main hands-on tool)." },
  { key: "Glob", desc: "Find files by glob pattern." },
  { key: "Grep", desc: "Search file contents with regex." },
  { key: "WebFetch", desc: "Fetch and read a web page / URL." },
  { key: "WebSearch", desc: "Search the web." },
  { key: "Task", desc: "Spawn a sub-agent for a focused multi-step job." },
  { key: "TodoWrite", desc: "Track a task list for the current turn." },
  { key: "NotebookEdit", desc: "Edit a Jupyter notebook cell." },
];

// In-process MCP server "mission" — the shared blackboard. Logged as mcp__mission__<key>.
const MCP = [
  // chat board tools (chat.js)
  { key: "mission_set_goals", desc: "Set the task's concrete goals/deliverables." },
  { key: "mission_prove_goal", desc: "Mark a goal done/closed." },
  { key: "mission_add_finding", desc: "Record a confirmed finding on the board." },
  { key: "mission_update_finding", desc: "Update a finding's status/severity/evidence." },
  { key: "mission_record_coverage", desc: "Record an examined surface/area + outcome." },
  { key: "mission_add_hypothesis", desc: "Record a lead/hypothesis for other agents." },
  { key: "mission_close_hypothesis", desc: "Close a hypothesis with a reason." },
  { key: "mission_note", desc: "Append a coordination note to the board." },
  { key: "mission_get_board", desc: "Read the current shared Mission Board." },
  // planner tools (engine.js)
  { key: "plan_get_board", desc: "Planner: read the board (task/goals/intents/findings/coverage)." },
  { key: "plan_set_goals", desc: "Planner: set the mission's goals." },
  { key: "plan_add_target", desc: "Planner: record a target/asset to examine." },
  { key: "plan_add_intent", desc: "Planner: queue one unit of work for a worker." },
  { key: "plan_finish", desc: "Planner: signal the goals are covered." },
  // worker tools (engine.js)
  { key: "work_get_board", desc: "Worker: read the shared board." },
  { key: "work_add_fact", desc: "Worker: record a durable fact." },
  { key: "work_add_finding", desc: "Worker: record a confirmed finding with evidence." },
  { key: "work_record_coverage", desc: "Worker: record an examined area (incl. negatives)." },
  { key: "work_add_hint", desc: "Worker: hand a lead to the planner / other workers." },
];

import * as customtools from "./customtools.js";
export const SYSTEM_KEYS = SYSTEM.map((t) => t.key);
customtools.setSystemKeys(SYSTEM_KEYS);

export function catalog() {
  const ovr = customtools.overrides();
  const system = SYSTEM.map((t) => {
    const o = ovr[t.key] || {};
    return { key: t.key, system: true, kind: "system", desc: o.description != null ? o.description : t.desc, description: o.description != null ? o.description : t.desc, agents: Array.isArray(o.agents) ? o.agents : [], enabled: o.enabled !== false, calls: 0 };
  });
  const mcp = MCP.map((t) => ({ ...t, kind: "mcp", server: "mission", loggedAs: "mcp__mission__" + t.key }));
  const custom = customtools.list().map((t) => ({ ...t, system: false, desc: t.description, calls: 0 }));
  return { system, mcp, custom, counts: { system: system.length, mcp: mcp.length, custom: custom.length } };
}
