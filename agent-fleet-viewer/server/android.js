// Device / Emulator control — drive the Android SDK `adb` + `emulator` from the UI.
// Host-side bootstrap the android MCP server / chat CANNOT do by itself: launch an AVD
// with -writable-system, root + remount /system, start frida-server, install a system CA cert.
// (In-device adb ops — install/pull/logcat/shell — stay in the `android` MCP server + chat.)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FRIDA_DIR = path.join(DIR, "..", "data", "frida"); // drop frida-server-<ver>-android-<abi> here

function adb(args, opts) { return spawnSync("adb", args, { encoding: "utf8", timeout: 20000, ...(opts || {}) }); }
function emu(args, opts) { return spawnSync("emulator", args, { encoding: "utf8", timeout: 15000, ...(opts || {}) }); }
function hasAdb() { try { return !adb(["version"]).error; } catch { return false; } }
function hasEmu() { try { return !emu(["-version"]).error; } catch { return false; } }

function devices() {
  if (!hasAdb()) return [];
  const r = adb(["devices"]);
  const list = [];
  for (const line of (r.stdout || "").split(/\r?\n/).slice(1)) {
    const m = line.trim().match(/^(\S+)\s+(\S+)/);
    if (m && m[2] !== "offline") list.push({ serial: m[1], state: m[2] });
    else if (m) list.push({ serial: m[1], state: m[2] });
  }
  return list;
}
function avds() {
  if (!hasEmu()) return [];
  return (emu(["-list-avds"]).stdout || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}
function onlineSerial() { const d = devices().find((x) => x.state === "device"); return d ? d.serial : ""; }

function rootState(serial) {
  if (!serial) return null;
  const r = adb(["-s", serial, "shell", "id", "-u"]);
  if (r.error) return null;
  return (r.stdout || "").trim() === "0";
}
function systemRw(serial) {
  if (!serial) return null;
  const r = adb(["-s", serial, "shell", "mount"]);
  if (r.error) return null;
  const line = (r.stdout || "").split(/\r?\n/).find((l) => /\/system(\s|\b)/.test(l) && !/\/system\//.test(l));
  return line ? /\brw\b/.test(line) : null;
}

export function status() {
  const adbOk = hasAdb(), emuOk = hasEmu();
  if (!adbOk && !emuOk) {
    return { adb: false, emulator: false, devices: [], avds: [], detail: "adb/emulator không thấy trên PATH — cài Android SDK (xem ANDROID-SETUP.md).", fridaDir: FRIDA_DIR };
  }
  const devs = devices();
  const serial = (devs.find((d) => d.state === "device") || {}).serial || "";
  return {
    adb: adbOk, emulator: emuOk, devices: devs, avds: avds(), online: !!serial,
    root: serial ? rootState(serial) : null, systemRw: serial ? systemRw(serial) : null, fridaDir: FRIDA_DIR,
  };
}

// Launch an AVD. Cold boot + -writable-system by default (needed for /system remount).
export function start(avd, writable) {
  if (!hasEmu()) throw new Error("emulator không thấy trên PATH (Android SDK emulator).");
  const names = avds();
  if (!names.length) throw new Error("Chưa có AVD — tạo trong Android Studio → Device Manager.");
  if (!avd) avd = names[0];
  if (!names.includes(avd)) throw new Error("AVD không tồn tại: " + avd);
  const args = ["-avd", avd, "-no-snapshot"];
  if (writable !== false) args.push("-writable-system");
  const child = spawn("emulator", args, { stdio: "ignore", detached: true });
  child.unref();
  return { ok: true, started: true, avd, detail: "Đang khởi động " + avd + (writable !== false ? " (-writable-system)" : "") + " — chờ ~30s rồi Refresh." };
}

// adb root → remount; if verity blocks it, disable-verity + reboot (user re-runs after boot).
export function rootRemount() {
  if (!hasAdb()) throw new Error("adb không thấy trên PATH.");
  const serial = onlineSerial();
  if (!serial) throw new Error("Không có thiết bị online (adb devices rỗng).");
  const s = ["-s", serial];
  const steps = [];
  let r = adb([...s, "root"], { timeout: 30000 });
  steps.push("root: " + (((r.stdout || "") + (r.stderr || "")).trim() || "ok"));
  adb(["-s", serial, "wait-for-device"], { timeout: 30000 });
  r = adb([...s, "remount"], { timeout: 30000 });
  const out = ((r.stdout || "") + (r.stderr || "")).trim();
  steps.push("remount: " + (out || "ok"));
  if (r.status !== 0 || /disable[- ]?verity|verity is enabled|not permitted|read-only|Permission denied/i.test(out)) {
    const dv = adb([...s, "disable-verity"], { timeout: 30000 });
    steps.push("disable-verity: " + (((dv.stdout || "") + (dv.stderr || "")).trim() || "ok"));
    adb([...s, "reboot"]);
    return { ok: true, needReboot: true, detail: "Đã tắt verity — máy đang reboot (~30s). Boot xong bấm 'Root + remount' lại.", steps };
  }
  return { ok: true, detail: "root + remount xong — /system ghi được.", steps };
}

// Push + run frida-server. Needs a binary in data/frida/ matching the device ABI.
export function frida() {
  if (!hasAdb()) throw new Error("adb không thấy trên PATH.");
  const serial = onlineSerial();
  if (!serial) throw new Error("Không có thiết bị online.");
  const s = ["-s", serial];
  const abi = (adb([...s, "shell", "getprop", "ro.product.cpu.abi"]).stdout || "").trim();
  let file = "";
  try {
    const names = fs.readdirSync(FRIDA_DIR).filter((f) => /frida-?server/i.test(f) && !/\.(xz|gz|zip)$/i.test(f));
    file = (abi && names.find((f) => f.includes(abi))) || names[0] || "";
  } catch {}
  if (!file) {
    try { fs.mkdirSync(FRIDA_DIR, { recursive: true }); } catch {}
    return { ok: false, detail: "Chưa thấy frida-server. Tải frida-server-<ver>-android-" + (abi || "<abi>") + " (github.com/frida/frida/releases), GIẢI NÉN .xz, bỏ file vào: " + FRIDA_DIR };
  }
  const local = path.join(FRIDA_DIR, file);
  adb([...s, "root"], { timeout: 20000 }); adb([...s, "wait-for-device"], { timeout: 20000 });
  const pr = adb([...s, "push", local, "/data/local/tmp/frida-server"], { timeout: 60000 });
  if (pr.status !== 0) throw new Error("push lỗi: " + ((pr.stderr || "").trim()).slice(0, 300));
  adb([...s, "shell", "chmod", "755", "/data/local/tmp/frida-server"]);
  const child = spawn("adb", [...s, "shell", "/data/local/tmp/frida-server"], { stdio: "ignore", detached: true });
  child.unref();
  return { ok: true, detail: "frida-server (" + file + ") đã push & chạy trên " + serial + ". Kiểm: frida-ps -U", abi };
}

// Install a CA cert into the system trust store (/system/etc/security/cacerts/<hash>.0).
export function installCert(certPath) {
  if (!hasAdb()) throw new Error("adb không thấy trên PATH.");
  certPath = String(certPath || "").trim().replace(/^["']|["']$/g, "");
  if (!certPath) throw new Error("Chưa nhập đường dẫn file cert (PEM/DER).");
  if (!fs.existsSync(certPath)) throw new Error("Không thấy file: " + certPath);
  const serial = onlineSerial();
  if (!serial) throw new Error("Không có thiết bị online.");
  const s = ["-s", serial];
  if (spawnSync("openssl", ["version"], { encoding: "utf8" }).status !== 0) {
    throw new Error("Cần openssl trên PATH để tính hash cert (có sẵn trong Git for Windows: ...\\usr\\bin).");
  }
  let inform = "PEM";
  let hr = spawnSync("openssl", ["x509", "-inform", "PEM", "-subject_hash_old", "-noout", "-in", certPath], { encoding: "utf8" });
  if (hr.status !== 0) { inform = "DER"; hr = spawnSync("openssl", ["x509", "-inform", "DER", "-subject_hash_old", "-noout", "-in", certPath], { encoding: "utf8" }); }
  const hash = (hr.stdout || "").trim().split(/\r?\n/)[0];
  if (!/^[0-9a-f]{8}$/i.test(hash)) throw new Error("Không tính được hash (file có phải cert X.509?).");
  const pem = spawnSync("openssl", ["x509", "-inform", inform, "-in", certPath], { encoding: "utf8" });
  const tmp = path.join(os.tmpdir(), hash + ".0");
  fs.writeFileSync(tmp, (pem.status === 0 && pem.stdout) ? pem.stdout : fs.readFileSync(certPath));
  adb([...s, "root"], { timeout: 20000 }); adb([...s, "wait-for-device"], { timeout: 20000 });
  adb([...s, "remount"], { timeout: 20000 });
  const pr = adb([...s, "push", tmp, "/data/local/tmp/" + hash + ".0"], { timeout: 30000 });
  try { fs.unlinkSync(tmp); } catch {}
  if (pr.status !== 0) throw new Error("push lỗi: " + ((pr.stderr || "").trim()).slice(0, 200));
  const r = adb([...s, "shell",
    "cp /data/local/tmp/" + hash + ".0 /system/etc/security/cacerts/ && chmod 644 /system/etc/security/cacerts/" + hash + ".0 && chown root:root /system/etc/security/cacerts/" + hash + ".0 && echo DONE"]);
  const out = ((r.stdout || "") + (r.stderr || "")).trim();
  if (r.status !== 0 || !/DONE/.test(out) || /read-only|denied|not permitted/i.test(out)) {
    throw new Error("Cài vào /system thất bại (" + out.slice(0, 200) + "). Bấm 'Root + remount' trước (emulator phải chạy -writable-system).");
  }
  return { ok: true, hash, detail: "Đã cài cert " + hash + ".0 vào /system. Reboot để có hiệu lực: adb reboot." };
}

// Auto-download the LATEST frida-server for the connected device's ABI into data/frida/.
// Public GitHub release download; generic User-Agent, no user data sent. Extract via python's
// stdlib lzma (Node has no .xz). Then the "Start frida-server" button can push & run it.
export async function fridaDownload() {
  if (!hasAdb()) throw new Error("adb không thấy trên PATH.");
  const serial = onlineSerial();
  if (!serial) throw new Error("Không có thiết bị online (cần ABI để chọn đúng bản).");
  const abi = (adb(["-s", serial, "shell", "getprop", "ro.product.cpu.abi"]).stdout || "").trim();
  if (!abi) throw new Error("Không đọc được ABI thiết bị.");
  const ua = { "User-Agent": "0xDR0ID-afv" };
  const rel = await fetch("https://api.github.com/repos/frida/frida/releases/latest", { headers: { ...ua, Accept: "application/vnd.github+json" } });
  if (!rel.ok) throw new Error("GitHub API lỗi HTTP " + rel.status + (rel.status === 403 ? " (rate limit — thử lại sau)" : ""));
  const j = await rel.json();
  const ver = String(j.tag_name || "").replace(/^v/, "");
  if (!ver) throw new Error("Không lấy được phiên bản frida mới nhất.");
  const want = "frida-server-" + ver + "-android-" + abi + ".xz";
  const asset = (j.assets || []).find((a) => a.name === want);
  if (!asset) throw new Error("Release " + ver + " không có asset " + want + ".");
  fs.mkdirSync(FRIDA_DIR, { recursive: true });
  const xz = path.join(FRIDA_DIR, want);
  const out = path.join(FRIDA_DIR, want.replace(/\.xz$/, ""));
  const dl = await fetch(asset.browser_download_url, { headers: ua });
  if (!dl.ok) throw new Error("Tải lỗi HTTP " + dl.status);
  fs.writeFileSync(xz, Buffer.from(await dl.arrayBuffer()));
  const py = process.platform === "win32" ? "python" : "python3";
  const r = spawnSync(py, ["-I", "-c", "import lzma,sys;open(sys.argv[2],'wb').write(lzma.open(sys.argv[1]).read())", xz, out], { encoding: "utf8", timeout: 60000 });
  if (r.status !== 0) {
    return { ok: false, detail: "Đã tải " + want + " nhưng giải nén .xz lỗi (cần python). Giải nén tay vào " + FRIDA_DIR + ". " + ((r.stderr || "").trim().slice(0, 140)) };
  }
  try { fs.unlinkSync(xz); } catch {}
  return { ok: true, version: ver, abi, file: path.basename(out), detail: "Đã tải & giải nén frida-server " + ver + " (" + abi + "). Bấm 'Start frida-server' để chạy." };
}
