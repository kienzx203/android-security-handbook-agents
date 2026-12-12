# 0xDR0ID — Hướng dẫn cài đặt (ALL)

Repo này gồm **2 phần** dùng chung cho công việc reverse / security Android với [Claude Code](https://claude.com/claude-code):

- **(A) Android Security Handbook** — 81 chương **skill** (kiến thức nguyên văn) + **agent** chuyên gia + router `ash-handbook` / điều phối `ash-orchestrator`.
- **(B) 0xDR0ID** (`agent-fleet-viewer/`) — web control plane lái **một** session Claude Code, chuyên Android RE: chat theo agent, Tasks, Workspace, **trình quản lý MCP đồng bộ 2 chiều với Claude Code**, và **nút chạy MobSF bằng Docker**.

---

## 1. Yêu cầu

| Thành phần | Dùng cho |
|---|---|
| **Claude Code** (đã đăng nhập) | tất cả |
| **Node.js ≥ 18** + `git` | app 0xDR0ID + clone |
| **Docker Desktop** (bật WSL integration nếu chạy trong WSL) | nút MobSF |
| Python 3.11+ · `uv` · JDK 17+ · `adb` (platform-tools) | các MCP tool RE (tùy chọn, xem mục 6) |

> **Môi trường khuyến nghị:** app 0xDR0ID chạy bằng **Node của WSL/Linux**, còn Claude Code dùng để RE có thể là **Claude trên Windows gốc**. Mục 5 chỉ cách cho app quản lý đúng config Claude bạn dùng.

---

## 2. Lấy mã nguồn

```bash
git clone https://github.com/kienzx203/0xDR0ID_k1nz.git
cd 0xDR0ID_k1nz
```

---

## 3. Cài handbook skills + agents (phần A)

```bash
./install.sh                     # cài vào ~/.claude (mọi project)
# ./install.sh --scope project . # chỉ project hiện tại
# ./install.sh --what skills     # chỉ skills
```
Windows (PowerShell): `./install.ps1` · `-Scope project -Dir C:\app` · `-What skills`.
Chi tiết: xem [README.md](./README.md) mục 2.

---

## 4. Chạy app 0xDR0ID (phần B)

```bash
cd agent-fleet-viewer
npm install
npm start                 # mở http://127.0.0.1:4317
# npm run demo            # feed demo xem thử nhanh
```
- Đổi `server/*.js` (backend) → **phải restart** `node server/index.js`.
- Đổi `public/index.html` (frontend) → chỉ cần **refresh** trình duyệt.

---

## 5. Trỏ app tới đúng config Claude của bạn

Trang **MCP** đọc/ghi config MCP của Claude Code. App chọn file config theo thứ tự ưu tiên:

1. Biến môi trường `AFV_CLAUDE_JSON`
2. `agent-fleet-viewer/data/mcp-config.json` → `claudeJsonPath`  *(bền, không cần env)*
3. `~/.claude.json` (mặc định)

**Chạy app trong WSL nhưng dùng Claude trên Windows?** Thư mục `data/` bị gitignore nên tự tạo file:

`agent-fleet-viewer/data/mcp-config.json`
```json
{ "claudeJsonPath": "/mnt/c/Users/<you>/.claude.json" }
```
Rồi restart app → trang MCP quản lý đúng `C:\Users\<you>\.claude.json`.
> ⚠️ Đừng nhét biến env vào `npm` script trên WSL: `npm` ở đây thường là npm **Windows** (chạy script qua `cmd.exe`) nên vỡ cú pháp shell. Dùng file `mcp-config.json` là chắc nhất.

Ghi vào config là **atomic + tạo backup một lần** (`<config>.afv-backup`), giữ nguyên mọi key khác.

---

## 6. Bộ MCP server Android-RE khuyến nghị (6)

Thêm bằng trang **MCP → Add server**, hoặc `claude mcp add`. Lệnh cài nền (Windows PowerShell):

```powershell
winget install Astral.UV OpenJS.NodeJS Python.Python.3.12 Git.Git
mkdir C:\Users\<you>\mcp-servers
```

| Tên | Vai trò | Command / Args | Cài nền |
|---|---|---|---|
| **android-re** | all-in-one 97 tool (lõi) | `android-re-mcp` | `pip install "android-re-mcp[all]"` → `android-re-mcp --setup` |
| **ghidra** | native `.so` decompiler | `uvx` · `--from git+https://github.com/LaurieWired/GhidraMCP ghidra-mcp --ghidra-server http://127.0.0.1:8080/` | mở Ghidra 12.x + plugin GhidraMCP (hoặc `--headless`) |
| **jadx** | đọc Java sâu (headless) | `C:\Users\<you>\mcp-servers\jadx-mcp-server\.venv\Scripts\python.exe` · `...\mcp_server\jadx_mcp.py` | clone Qtty/jadx-mcp-server → `mvn clean package` + venv (JDK17+) |
| **apktool** | smali/patch/build/sign | `node` · `C:\Users\<you>\mcp-servers\apk-studio-mcp\index.js` | clone dzshowrav/apk-studio-mcp → `npm install` (+apktool/aapt/apksigner trên PATH) |
| **android** | điều khiển thiết bị (adb) | `uvx` · `android-pilot` | `uv` + adb + bật USB debugging |
| **mobsf** | full-scan APK/IPA | `npx` · `-y gc-mobsf-mcp` · env `MOBSF_URL`,`MOBSF_API_KEY` | MobSF instance (xem mục 7) |

Sau khi cài nền, **restart Claude Code** để nạp. (Nút *Test* trên mỗi card chỉ kiểm PATH ở phía máy chạy app, nên nếu app ở WSL mà tool ở Windows sẽ báo "not found" — hãy tin Claude Code thật.)

---

## 7. Nút MobSF (Docker)

Trên trang **MCP** có panel **"MobSF scanner (Docker)"**:

- **Start MobSF** → chạy `docker run -d --rm --name afv-mobsf -p 8000:8000 opensecurity/mobile-security-framework-mobsf` (detached; lần đầu tự pull image ~vài phút). Web/REST ở `http://localhost:8000`.
- **Stop / Restart / Refresh** quản lý container.
- **Lấy API key** → đọc log container tìm REST API key MobSF in lúc boot.

Luồng dùng: Start → đợi MobSF boot (~20–30s) → **Lấy API key** → dán vào `MOBSF_API_KEY` của server `mobsf` (card MCP → Edit) → restart Claude Code → server `mobsf` scan được.

Yêu cầu: `docker` có trên PATH của máy chạy app (Docker Desktop + WSL integration). Panel sẽ hiện badge `no docker` nếu thiếu.

---

## 8. Lưu ý

- `data/` là **local, gitignore** — LLM key/profile, library agents/skills, `mcp-config.json`, workspaces… **không** lên git.
- Backup config MCP tạo một lần ở `<config>.afv-backup`.
- Version UI hiện ở góc (biến `AFV_BUILD`).

---

Xem thêm: [README.md](./README.md) (handbook) · [agent-fleet-viewer/README.md](./agent-fleet-viewer/README.md) (app).
