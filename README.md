# 0xDR0ID

**Control plane reverse-engineering Android cho [Claude Code](https://claude.com/claude-code).**
Gồm bộ **Android Security Handbook** (81 chương skill + agent chuyên gia) và app web **0xDR0ID**
(`agent-fleet-viewer/`) lái một session Claude: chat theo agent, Tasks, Workspace, trình **quản lý
MCP đồng bộ Claude Code**, và **chạy MobSF bằng một nút Docker**.

---

## 1. Trong repo có gì

**(A) Android Security Handbook** — `.claude/skills/` + `.claude/agents/`
- 81 chương; mỗi chương một **skill** (kiến thức nguyên văn tiếng Anh) + một **agent** chuyên gia `ash-<nn>-<slug>-expert`.
- Router `ash-handbook` (chỉ đúng chương) + điều phối đa chuyên gia `ash-orchestrator`.

**(B) App 0xDR0ID** — [`agent-fleet-viewer/`](./agent-fleet-viewer/)
- Web control plane (Node + vanilla JS, **một** session Claude). Trang: Chat · Tasks · Findings · Workspace · LLM · Agent · Skill · Tool · **MCP**.
- **MCP manager** đồng bộ 2 chiều với config Claude Code (đọc mọi scope, ghi user scope — atomic + backup).
- **Nút MobSF (Docker)** — Start/Stop container MobSF, cấp **API key cố định**, áp thẳng vào server `mobsf`.
- **Panel Device/Emulator** — Start AVD (`-writable-system`), root+remount, frida-server, cài CA cert vào `/system` — 1 chạm trên trang MCP.

---

## 2. Cài đặt ALL (theo phase)

> ⚡ **Cài TỰ ĐỘNG (Windows) — 1 lệnh:** clone repo rồi chạy script, nó cài hết tools nền + 6 MCP server:
> ```powershell
> git clone https://github.com/kienzx203/0xDR0ID_k1nz.git; cd 0xDR0ID_k1nz
> powershell -ExecutionPolicy Bypass -File .\install-all.ps1
> ```
> Xong **mở lại PowerShell** → `cd agent-fleet-viewer; npm start`. frida-server tải bằng nút **"Tải frida mới nhất"** trong app (tự khớp ABI). Các phase dưới là bản thủ công/chi tiết nếu cần tự làm.

### Phase 0 · Yêu cầu

| Thành phần | Dùng cho |
|---|---|
| **Claude Code** (đã đăng nhập) | tất cả |
| **Node.js ≥ 18** + `git` | app 0xDR0ID + clone |
| **Docker** (Docker Desktop, bật WSL integration nếu chạy trong WSL) | nút MobSF |
| Python 3.11+ · `uv` · JDK 17+ · `adb` | các MCP tool RE (Phase 5, tùy chọn) |

> **Nền tảng khuyến nghị:** app 0xDR0ID chạy bằng **Node của WSL/Linux**; Claude Code dùng để RE có thể là **Claude trên Windows gốc**. Phase 4 chỉ cách cho app quản lý đúng config Claude bạn dùng.

### Phase 1 · Lấy mã nguồn
```bash
git clone https://github.com/kienzx203/0xDR0ID_k1nz.git
cd 0xDR0ID_k1nz
```

### Phase 2 · Cài handbook skills + agents (phần A)
```bash
./install.sh                     # cài vào ~/.claude (mọi project) — khuyến nghị
# ./install.sh --scope project . # chỉ project hiện tại
# ./install.sh --what skills     # chỉ skills
```
Windows (PowerShell): `./install.ps1` · `-Scope project -Dir C:\app` · `-What skills`.

<details><summary>Thủ công (global)</summary>

```bash
mkdir -p ~/.claude/skills ~/.claude/agents
cp -r .claude/skills/* ~/.claude/skills/
cp -r .claude/agents/* ~/.claude/agents/
```
</details>

Kiểm tra: trong Claude Code gõ `/agents` → thấy `ash-01-…-expert` … `ash-81-…-expert`.

### Phase 3 · Chạy app 0xDR0ID (phần B)
**Khuyến nghị: chạy bằng Node trên Windows** (PowerShell) — để phiên chat trong app lái **Claude Windows**
và tự nạp **6 MCP server** từ config Windows (mọi thứ Windows-native, không lệch WSL):
```powershell
cd agent-fleet-viewer
npm install
npm start                 # mở http://127.0.0.1:4317
```
> App tự dò `claude.cmd`/`claude.exe` trên PATH; chat dùng `settingSources:["user"]` nên **tự load MCP + handbook** từ `C:\Users\<you>\.claude.json`. Không cần `data/mcp-config.json` khi chạy native Windows.
- Sửa `server/*.js` (backend) → **restart** `npm start`. Sửa `public/index.html` → chỉ **refresh** trình duyệt.

### Phase 4 · Config Claude app quản lý
App chọn file config MCP theo thứ tự: 1) env `AFV_CLAUDE_JSON` → 2) `data/mcp-config.json` → `claudeJsonPath` → 3) `~/.claude.json` (mặc định).

- **Chạy native Windows (khuyến nghị):** không cần làm gì — app dùng `C:\Users\<you>\.claude.json` mặc định, cùng file Claude CLI Windows đọc. (Nếu còn file `data/mcp-config.json` kiểu `/mnt/...` từ setup cũ, app **tự bỏ qua** trên Windows.)
- **Chạy WSL-hybrid (tuỳ chọn):** nếu vẫn muốn chạy app trong WSL mà quản lý Claude Windows, tạo `agent-fleet-viewer/data/mcp-config.json`:
  ```json
  { "claudeJsonPath": "/mnt/c/Users/<you>/.claude.json" }
  ```
  Lưu ý: chạy WSL thì chat trong app lái **Claude WSL** (không có 6 MCP server Windows) — chỉ trang MCP là đồng bộ. Muốn chat dùng được 6 server → chạy native Windows.

### Phase 5 · Bộ 6 MCP server Android-RE
> 📘 **Chi tiết cài nền từng server (Windows):** [MCP-SETUP.md](./MCP-SETUP.md)

Thêm bằng trang **MCP → Add server** (hoặc `claude mcp add`). Cài nền (Windows PowerShell):
```powershell
winget install -e --id OpenJS.NodeJS.LTS; winget install -e --id Python.Python.3.12; winget install -e --id Git.Git
# uv — cung cấp `uvx` (BẮT BUỘC cho ghidra + android), rồi MỞ LẠI PowerShell:
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
mkdir C:\Users\<you>\mcp-servers
```
> Chi tiết từng server + xử lý `uvx not found`: **[MCP-SETUP.md](./MCP-SETUP.md)**.

| Tên | Vai trò | Command · Args | Cài nền |
|---|---|---|---|
| **android-re** | all-in-one 97 tool (lõi) | `android-re-mcp` | `pip install "android-re-mcp[all]"` → `android-re-mcp --setup` |
| **ghidra** | native `.so` decompiler | `uvx` · `--from git+https://github.com/LaurieWired/GhidraMCP ghidra-mcp --ghidra-server http://127.0.0.1:8080/` | mở Ghidra + plugin GhidraMCP (hoặc `--headless`) |
| **jadx** | đọc Java sâu (headless) | `…\jadx-mcp-server\.venv\Scripts\python.exe` · `…\mcp_server\jadx_mcp.py` | clone `Qtty/jadx-mcp-server` → `mvn clean package` + venv (JDK17+) |
| **apktool** | smali/patch/build/sign | `node` · `…\apk-studio-mcp\index.js` | clone `dzshowrav/apk-studio-mcp` → `npm install` (+apktool/aapt/apksigner trên PATH) |
| **android** | điều khiển thiết bị (adb) | `uvx` · `android-pilot` | `uv` + adb + bật USB debugging |
| **mobsf** | full-scan APK/IPA | `npx` · `-y gc-mobsf-mcp` · env `MOBSF_URL`,`MOBSF_API_KEY` | xem Phase 6 |

Sau khi cài nền → **restart Claude Code** để nạp.
> Nút **Test** chỉ kiểm PATH ở **máy chạy app** (WSL). Tool cài trên Windows sẽ báo "not found" — hãy tin Claude Code thật.

### Phase 6 · MobSF (nút Docker)
Trang **MCP** có panel **"MobSF scanner (Docker)"**:
1. **Start MobSF** → `docker run -d --rm --name afv-mobsf -p 8000:8000 -e MOBSF_API_KEY=<key> opensecurity/mobile-security-framework-mobsf` (detached; lần đầu tự pull ~vài phút). API key **cố định** sinh sẵn, lưu `data/mobsf.json`.
2. Đợi MobSF boot (~20–30s).
3. **Lấy API key** → **Áp vào server mobsf** (ghi `MOBSF_API_KEY` vào config) → **restart Claude Code**.
4. Web/REST ở `http://localhost:8000` (đăng nhập mặc định `mobsf/mobsf`).

Cần `docker` trên PATH của máy chạy app (Docker Desktop + WSL integration). Panel hiện badge `no docker` nếu thiếu.

---

## 3. Cách dùng nhanh
- **Handbook:** hỏi đúng chủ đề → skill khớp trigger tự nạp. Gọi thẳng expert: *"Dùng agent `ash-53-frida-expert`: …"*. Chưa rõ chương → hỏi router `ash-handbook`.
- **Điều phối đa chuyên gia:** vấn đề trải nhiều chủ đề (*"audit APK này toàn diện"*) → `claude --agent ash-orchestrator`.
- **App:** mở `:4317` → tạo conversation gắn agent → chat/RE; trang MCP quản lý server; Tasks/Findings/Workspace theo dõi.

## 4. Cập nhật / Gỡ
```bash
cd 0xDR0ID_k1nz && git pull          # cập nhật; rồi chạy lại ./install.sh
# Gỡ handbook (global):
rm -rf ~/.claude/skills/ash-* ~/.claude/agents/ash-*-expert.md
```

## 5. Tài liệu
[MCP-SETUP.md](./MCP-SETUP.md) (cài nền 6 MCP server) · [ANDROID-SETUP.md](./ANDROID-SETUP.md) (Android Studio + adb + máy ảo) · [ROUTING.md](./ROUTING.md) (định tuyến 81 chương) · [README_AI.md](./README_AI.md) (bootstrap AI) · [agent-fleet-viewer/README.md](./agent-fleet-viewer/README.md) (app) · [RESOURCES.md](./RESOURCES.md) · [ATTRIBUTION.md](./ATTRIBUTION.md)

> ℹ️ `data/` trong app là **local, gitignore** (LLM key/profile, library, `mcp-config.json`, `mobsf.json`, workspaces) — không lên git.
