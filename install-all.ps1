# 0xDR0ID — cài đặt TẤT CẢ trên Windows (1 script)
# Chạy trong PowerShell (nên "Run as Administrator" cho winget):
#   powershell -ExecutionPolicy Bypass -File .\install-all.ps1
# Idempotent: chạy lại được; cái đã có sẽ bỏ qua.

$ErrorActionPreference = "Continue"
$repo = $PSScriptRoot
$srv  = Join-Path $env:USERPROFILE "mcp-servers"
$ok = @(); $warn = @()
function Head($t){ Write-Host "`n==== $t ====" -ForegroundColor Cyan }
function Good($t){ Write-Host "  [OK] $t" -ForegroundColor Green; $script:ok += $t }
function Warn($t){ Write-Host "  [!!] $t" -ForegroundColor Yellow; $script:warn += $t }
function Has($c){ return [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function Wg($id){ try { winget install -e --id $id --accept-source-agreements --accept-package-agreements --silent | Out-Null; Good "winget $id" } catch { Warn "winget $id lỗi: $_" } }

Head "0. Công cụ nền (winget)"
Wg Git.Git
Wg OpenJS.NodeJS.LTS
Wg Python.Python.3.12
Wg EclipseAdoptium.Temurin.17.JDK
Wg Apache.Maven
Wg Google.PlatformTools
Wg Docker.DockerDesktop
Wg Google.AndroidStudio

Head "0b. uv (uvx cho ghidra + android)"
if (Has uv) { Good "uv đã có" } else {
  try { powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"; Good "uv cài xong" } catch { Warn "uv lỗi: $_" }
  $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
}

# nạp lại PATH trong tiến trình hiện tại để các bước sau thấy tool mới
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";$env:USERPROFILE\.local\bin"

Head "1. android-re (MCP lõi) + frida-tools (host)"
if (Has python) {
  try { python -m pip install --upgrade "android-re-mcp[all]" frida-tools | Out-Null; Good "pip android-re-mcp + frida-tools" } catch { Warn "pip lỗi: $_" }
  try { if (Has android-re-mcp) { android-re-mcp --setup | Out-Null; Good "android-re-mcp --setup" } else { Warn "android-re-mcp chưa lên PATH — mở lại PowerShell rồi chạy: android-re-mcp --setup" } } catch { Warn "setup: $_" }
} else { Warn "python chưa lên PATH — mở lại PowerShell rồi chạy lại script" }

Head "2. jadx-mcp-server (clone + build + venv)"
New-Item -ItemType Directory -Force $srv | Out-Null
$jadx = Join-Path $srv "jadx-mcp-server"
if (-not (Test-Path $jadx)) { git clone https://github.com/Qtty/jadx-mcp-server.git $jadx }
if (Test-Path $jadx) {
  Push-Location $jadx
  try {
    if (Has mvn) { mvn -q clean package | Out-Null; Good "jadx mvn package" } else { Warn "thiếu mvn (Maven) — build jadx bỏ qua" }
    if (Has python) { python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r mcp_server\requirements.txt | Out-Null; Good "jadx venv + requirements" }
  } catch { Warn "jadx: $_" }
  Pop-Location
} else { Warn "clone jadx thất bại" }

Head "3. apk-studio-mcp (clone + npm install)"
$apk = Join-Path $srv "apk-studio-mcp"
if (-not (Test-Path $apk)) { git clone https://github.com/dzshowrav/apk-studio-mcp.git $apk }
if (Test-Path $apk) { Push-Location $apk; try { npm install --silent | Out-Null; Good "apk-studio npm install" } catch { Warn "apk-studio npm: $_" }; Pop-Location } else { Warn "clone apk-studio thất bại" }

Head "4. App 0xDR0ID (npm install)"
$afv = Join-Path $repo "agent-fleet-viewer"
if (Test-Path $afv) { Push-Location $afv; try { npm install --silent | Out-Null; Good "agent-fleet-viewer npm install" } catch { Warn "afv npm: $_" }; Pop-Location } else { Warn "không thấy agent-fleet-viewer" }

Head "5. Android SDK (platform-tools, build-tools, emulator, image) + PATH"
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$sm  = Join-Path $sdk "cmdline-tools\latest\bin\sdkmanager.bat"
if (Test-Path $sm) {
  try { & $sm --licenses 2>$null | Out-Null } catch {}
  try { & $sm "platform-tools" "emulator" "platforms;android-35" "build-tools;35.0.0" "system-images;android-35;google_apis;x86_64" | Out-Null; Good "SDK components" } catch { Warn "sdkmanager: $_" }
} else { Warn "chưa thấy sdkmanager — mở Android Studio → Settings → Android SDK (tab SDK Tools) tick Command-line Tools, Build-Tools, Platform-Tools, Emulator; rồi chạy lại script" }
if (Test-Path "$sdk\platform-tools") {
  $bt = (Get-ChildItem "$sdk\build-tools" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1).FullName
  [Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdk, "User")
  [Environment]::SetEnvironmentVariable("ANDROID_SDK_ROOT", $sdk, "User")
  $add = @("$sdk\platform-tools","$sdk\emulator","$sdk\cmdline-tools\latest\bin",$bt) | Where-Object { $_ }
  $cur = [Environment]::GetEnvironmentVariable("Path","User")
  foreach ($p in $add) { if ($cur -notlike "*$p*") { $cur = "$cur;$p" } }
  [Environment]::SetEnvironmentVariable("Path", $cur, "User")
  Good "PATH: adb/emulator/build-tools"
}

Write-Host "`n================ TÓM TẮT ================" -ForegroundColor Cyan
Write-Host ("OK   : " + ($ok.Count))  -ForegroundColor Green
if ($warn.Count) { Write-Host "CẢNH BÁO / CẦN TAY:" -ForegroundColor Yellow; $warn | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow } }
Write-Host "`nTIẾP THEO:" -ForegroundColor Cyan
Write-Host "  1) ĐÓNG & MỞ LẠI PowerShell (nạp PATH mới)."
Write-Host "  2) cd agent-fleet-viewer ; npm start   → http://127.0.0.1:4317"
Write-Host "  3) Tạo máy ảo: Android Studio → Device Manager (google_apis, x86_64)."
Write-Host "  4) frida-server: bấm nút 'Tải frida mới nhất' trong panel Device/Emulator (tự khớp ABI)."
Write-Host "  5) Trang MCP → Test/Refresh; vào Chat hỏi 'liệt kê MCP tool'."
