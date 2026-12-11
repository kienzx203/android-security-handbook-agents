#!/usr/bin/env node
// Claude Code hook forwarder. Registered in settings.json as:
//   node <abs>/hooks/forward.js <EventName>
// Reads the hook JSON from stdin, POSTs it to the viewer, and ALWAYS exits 0 fast so it
// can never block or break Claude Code. If the viewer is down, it silently gives up.
const EVENT = process.argv[2] || "unknown";
const PORT = process.env.AFV_PORT || "4317";
const URL = `http://127.0.0.1:${PORT}/ingest?event=${encodeURIComponent(EVENT)}`;
const TIMEOUT_MS = 800;

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { buf += c; if (buf.length > 8_000_000) buf = buf.slice(0, 8_000_000); });
process.stdin.on("end", send);
// If no stdin arrives quickly, send anyway (some events may pass little/no data).
setTimeout(() => { if (!done) send(); }, 200);

let done = false;
async function send() {
  if (done) return; done = true;
  let body = buf.trim();
  if (!body) body = JSON.stringify({ hook_event_name: EVENT });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    await fetch(URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: ctrl.signal,
    }).catch(() => {});
    clearTimeout(t);
  } catch { /* viewer down — ignore */ }
  // Never alter Claude's flow: empty stdout, exit 0.
  process.exit(0);
}
