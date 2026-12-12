# Cài đặt bộ MCP Android-RE (Windows)

Hướng dẫn cài **công cụ nền** để **6 MCP server** trong 0xDR0ID chạy thật trên **Windows**.
Làm theo thứ tự. Config 6 server đã có sẵn trong `C:\Users\<you>\.claude.json` (trang MCP quản lý).

> Thay `<you>` bằng tên user Windows của bạn. Sau mỗi lần cài, **mở PowerShell mới** để nạp lại PATH.

---

## Bước 0 — Công cụ nền (cài 1 lần)

```powershell
winget install -e --id Git.Git
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Python.Python.3.12
winget install -e --id EclipseAdoptium.Temurin.17.JDK
winget install -e --id Apache.Maven
winget install -e --id Google.PlatformTools      # adb
winget install -e --id Docker.DockerDesktop      # cho MobSF
# uv — cung cấp `uvx` (BẮT BUỘC cho ghidra + android):
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

> ⚠️ **uv cài vào `%USERPROFILE%\.local\bin`** — sau khi cài phải **đóng & mở lại PowerShell** (và restart `npm start`) thì `uvx` mới lên PATH. Nếu trang MCP báo `command not found on PATH: uvx` ở card **ghidra**/**android** → đây chính là bước còn thiếu.

Mở **PowerShell mới** và kiểm tra:
```powershell
git --version; node -v; python --version; java -version; mvn -v; uv --version; adb version; docker --version
```
> Nếu `mvn`/`java` báo thiếu `JAVA_HOME`: `setx JAVA_HOME "C:\Program Files\Eclipse Adoptium\jdk-17.x.x-hotspot"` rồi mở PowerShell mới.

---

## 1. `android-re` — lõi all-in-one (97 tool)

```powershell
python -m pip install "android-re-mcp[all]"
android-re-mcp --setup        # tải apktool/jadx/uber-apk-signer/il2cpp/APKEditor vào %USERPROFILE%\tools
```
- Command trong config: `android-re-mcp`. Nếu báo *command not found*, lấy path đầy đủ và sửa lại ở trang MCP → Edit:
```powershell
where android-re-mcp          # vd C:\Users\<you>\AppData\...\Python312\Scripts\android-re-mcp.exe
```

## 2. `jadx` — đọc Java (headless) *(repo đã clone sẵn)*

```powershell
cd C:\Users\<you>\mcp-servers\jadx-mcp-server
mvn clean package                                   # tạo target\jadx-mcp-server-1.0.0.jar (JDK17 + Maven)
python -m venv .venv
.\.venv\Scripts\pip install -r mcp_server\requirements.txt
```
Config đã trỏ sẵn: `…\jadx-mcp-server\.venv\Scripts\python.exe  …\mcp_server\jadx_mcp.py`.

## 3. `apktool` — smali/patch/build/sign *(repo đã clone + npm install sẵn)*

Cần `apktool`, `aapt2`, `apksigner`, `adb` trên PATH:
- **apktool:** tải `apktool.bat` + `apktool.jar` theo https://apktool.org/docs/install, đặt vào 1 thư mục trong PATH (vd `C:\tools\apktool\`). *(Có Chocolatey thì: `choco install apktool`.)*
- **aapt2 / apksigner / zipalign:** từ Android SDK **build-tools** — cài Android Studio, hoặc dùng cmdline-tools:
  ```powershell
  sdkmanager "build-tools;35.0.0"
  ```
  rồi thêm `...\Android\Sdk\build-tools\35.0.0` vào PATH.
- **adb:** đã có từ `Google.PlatformTools` (Bước 0).

Config đã trỏ: `node  C:\Users\<you>\mcp-servers\apk-studio-mcp\index.js`.

> `apksigner`/`aapt2`/`adb` lấy từ Android Studio SDK → **[ANDROID-SETUP.md](./ANDROID-SETUP.md)**.

## 4. `android` — điều khiển thiết bị (adb UI)

```powershell
# cần uvx — nếu Test báo "command not found: uvx" thì cài uv rồi mở lại PowerShell:
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
adb devices                   # bật USB debugging trên máy/emulator, chấp nhận prompt
```
`uvx` (Bước 0) tự kéo `android-pilot`. Config: `uvx android-pilot`.

> 📱 Chưa có `adb`/máy ảo? Cài Android Studio + SDK + AVD đầy đủ: **[ANDROID-SETUP.md](./ANDROID-SETUP.md)**.

## 5. `ghidra` — native `.so` decompiler

```powershell
# cần uvx — nếu Test báo "command not found: uvx" thì cài uv rồi mở lại PowerShell:
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```
1. Tải Ghidra: https://github.com/NationalSecurityAgency/ghidra/releases → giải nén (vd `C:\ghidra`).
2. Tải plugin: https://github.com/LaurieWired/GhidraMCP/releases (`GhidraMCP-*.zip`).
3. Mở Ghidra → **File → Install Extensions → `+`** → chọn zip → OK → **restart Ghidra**.
4. **File → Configure → Developer** → tick **GhidraMCPPlugin**.
5. Mở/import 1 binary → plugin serve HTTP `:8080`. `uvx` bridge (trong config) sẽ kết nối.

Config: `uvx --from git+https://github.com/LaurieWired/GhidraMCP ghidra-mcp --ghidra-server http://127.0.0.1:8080/`.

## 6. `mobsf` — full-scan (dùng nút Docker trong app)

1. Bật **Docker Desktop**.
2. Trang **MCP** → panel **MobSF scanner (Docker)** → **Start** → đợi ~30s.
3. **Lấy API key** → **Áp vào server mobsf**.

Config: `npx -y gc-mobsf-mcp` + env `MOBSF_URL=http://localhost:8000`, `MOBSF_API_KEY=<tự điền khi Áp key>`.

---

## Hoàn tất

**Restart Claude Code trên Windows** để nạp lại MCP. Trong Claude gõ **`/mcp`** để xem trạng thái kết nối **thật** của từng server (đáng tin hơn nút *Test* của app — Test chạy ở phía WSL nên không thấy PATH của Windows).

| Server | Phụ thuộc chính | Cách kiểm tra nhanh |
|---|---|---|
| android-re | `python`+pip, `--setup` | `android-re-mcp --help` |
| jadx | JDK17, Maven, venv | có file `target\jadx-mcp-server-1.0.0.jar` |
| apktool | `node`, apktool, build-tools | `apktool -version`, `apksigner --version` |
| android | `uv`, `adb`, thiết bị | `adb devices` thấy máy |
| ghidra | `uv`, Ghidra + plugin chạy | Ghidra mở, port 8080 |
| mobsf | Docker | panel badge `running` |
