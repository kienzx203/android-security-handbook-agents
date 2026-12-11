#!/usr/bin/env node
// Posts a realistic multi-agent scenario to the viewer so you can see the UI populate
// without wiring up real hooks. Usage: node scripts/demo-feed.js
const PORT = process.env.AFV_PORT || "4317";
const base = `http://127.0.0.1:${PORT}/ingest`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(event, body) {
  await fetch(`${base}?event=${event}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }).catch(() => {});
}
const S = "demo-" + Date.now().toString(36);

const experts = [
  ["ag_jadx", "ash-56-jadx-expert", [["Bash", "jadx -d out app.apk"], ["Grep", "api_key|secret"]]],
  ["ag_manifest", "ash-32-manifest-expert", [["Read", "AndroidManifest.xml"]]],
  ["ag_frida", "ash-53-frida-expert", [["Bash", "frida -U -f com.target"], ["Write", "hook.js"]]],
];

async function main() {
  console.log("Feeding demo fleet to", base, "session", S);
  await post("SessionStart", { session_id: S, source: "startup" });
  await post("UserPromptSubmit", { session_id: S, prompt: "Audit app.apk toàn diện rồi viết report" });
  await sleep(400);
  await post("PreToolUse", { session_id: S, tool_name: "Read", tool_use_id: "r1", tool_input: { file_path: "app.apk" } });
  await post("PostToolUse", { session_id: S, tool_name: "Read", tool_use_id: "r1", tool_response: "zip/apk" });

  let i = 0;
  for (const [id, type, calls] of experts) {
    const tu = "spawn" + ++i;
    await post("PreToolUse", { session_id: S, tool_name: "Agent", tool_use_id: tu, tool_input: { subagent_type: type } });
    await post("SubagentStart", { session_id: S, agent_id: id, agent_type: type });
    await sleep(500);
    for (const [tool, cmd] of calls) {
      await post("PreToolUse", { session_id: S, agent_id: id, agent_type: type, tool_name: tool, tool_use_id: tu + tool, tool_input: { cmd } });
      await sleep(450);
      await post("PostToolUse", { session_id: S, agent_id: id, agent_type: type, tool_name: tool, tool_use_id: tu + tool, tool_response: "ok", duration_ms: 320 });
    }
    await post("PostToolUse", { session_id: S, tool_name: "Agent", tool_use_id: tu, tool_response: { agentId: id, result: "done" } });
    await post("SubagentStop", { session_id: S, agent_id: id, agent_type: type });
  }
  await post("Stop", { session_id: S, stop_hook_active: false });
  console.log("Demo feed complete.");
}
main();
