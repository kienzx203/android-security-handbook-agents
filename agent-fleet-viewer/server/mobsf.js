// MobSF (Mobile Security Framework) runner — drive a local Docker container from the UI.
// Equivalent of:  docker run -d --rm --name afv-mobsf -p 8000:8000 opensecurity/mobile-security-framework-mobsf
// NOTE: the interactive `-it` form cannot run from a headless backend (no TTY), so we run
//       DETACHED (-d). The MobSF web UI / REST API then lives at http://localhost:8000.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const NAME = "afv-mobsf";
const IMAGE = "opensecurity/mobile-security-framework-mobsf";
const PORT = 8000;
const URL = "http://localhost:" + PORT;
const KEY_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "mobsf.json");

function docker(args, opts) { return spawnSync("docker", args, { encoding: "utf8", ...(opts || {}) }); }
function hasDocker() { try { return docker(["--version"]).status === 0; } catch { return false; } }

// A fixed REST API key, persisted locally (data/ is gitignored). MobSF honours the
// MOBSF_API_KEY env var, so we inject the SAME key when starting the container — that
// way the key is deterministic (v4.x no longer prints it to the logs).
export function apiKey() {
  try { const j = JSON.parse(fs.readFileSync(KEY_FILE, "utf8")); if (j && typeof j.apiKey === "string" && j.apiKey.length >= 32) return j.apiKey; } catch {}
  const k = randomBytes(32).toString("hex"); // 64 hex chars
  try { fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true }); fs.writeFileSync(KEY_FILE, JSON.stringify({ apiKey: k }, null, 2)); } catch {}
  return k;
}
export function key() { return { ok: true, apiKey: apiKey(), url: URL }; }

export function status() {
  if (!hasDocker()) return { docker: false, running: false, imagePresent: false, url: URL, name: NAME, detail: "Docker không thấy trên PATH" };
  let imagePresent = false;
  try {
    const img = docker(["images", "--format", "{{.Repository}}", "--filter", "reference=" + IMAGE]);
    imagePresent = (img.stdout || "").split(/\r?\n/).some((l) => l.trim() === IMAGE);
  } catch {}
  let st = "";
  try { st = (docker(["ps", "--filter", "name=^/" + NAME + "$", "--format", "{{.Status}}"]).stdout || "").trim(); } catch {}
  return { docker: true, running: !!st, status: st, imagePresent, url: URL, name: NAME };
}

export function start() {
  if (!hasDocker()) throw new Error("Docker không thấy trên PATH (cần Docker Desktop + WSL integration).");
  const cur = status();
  if (cur.running) return { ok: true, already: true, detail: "MobSF đang chạy: " + (cur.status || "up"), url: URL };
  try { docker(["rm", "-f", NAME]); } catch {} // clear any stale container with the same name
  const runArgs = ["run", "-d", "--rm", "--name", NAME, "-p", PORT + ":" + PORT, "-e", "MOBSF_API_KEY=" + apiKey(), IMAGE];
  if (cur.imagePresent) {
    const r = docker(runArgs, { timeout: 120000 });
    if (r.error) throw new Error("docker run lỗi: " + (r.error.message || r.error));
    if (r.status !== 0) throw new Error(((r.stderr || "docker run thất bại").trim()).slice(0, 400));
    return { ok: true, started: true, detail: "MobSF đã khởi động — " + URL, url: URL, id: (r.stdout || "").trim().slice(0, 12) };
  }
  // image not pulled yet: pull+run in the background so the request returns immediately
  const child = spawn("docker", runArgs, { stdio: "ignore", detached: true });
  child.unref();
  return { ok: true, started: true, pulling: true, detail: "Đang tải image lần đầu (vài phút) rồi tự chạy — " + URL, url: URL };
}

export function stop() {
  if (!hasDocker()) throw new Error("Docker không thấy trên PATH.");
  const r = docker(["stop", NAME]);
  if (r.status !== 0 && !/no such container/i.test(r.stderr || "")) throw new Error(((r.stderr || "docker stop thất bại").trim()).slice(0, 400));
  return { ok: true, detail: "Đã dừng " + NAME };
}

// Read recent container logs and try to surface the MobSF REST API key printed at boot.
export function logs(tail) {
  if (!hasDocker()) throw new Error("Docker không thấy trên PATH.");
  const n = String(Math.max(1, Math.min(800, Number(tail) || 160)));
  const r = docker(["logs", "--tail", n, NAME]);
  if (r.status !== 0) throw new Error(((r.stderr || "không đọc được log").trim()).slice(0, 400));
  const out = ((r.stdout || "") + "\n" + (r.stderr || "")).trim();
  const m = out.match(/REST\s*API\s*Key[^0-9a-f]*([0-9a-f]{32,64})/i) || out.match(/\b([0-9a-f]{40,64})\b/);
  return { ok: true, apiKey: m ? m[1] : "", logs: out.slice(-6000) };
}
