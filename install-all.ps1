# 0xDR0ID - cai dat TAT CA tren Windows (1 script)
# Chay trong PowerShell (nen "Run as Administrator" cho winget):
#   powershell -ExecutionPolicy Bypass -File .\install-all.ps1
# Idempotent: chay lai duoc; cai da co se bo qua.
# (ASCII-only de khong vo parse tren Windows PowerShell 5.1)

$ErrorActionPreference = "Continue"
$repo = $PSScriptRoot
$srv  = Join-Path $env:USERPROFILE "mcp-servers"
$script:ok = @(); $script:warn = @()
function Head($t){ Write-Host ""; Write-Host "==== $t ====" -ForegroundColor Cyan }
function Good($t){ Write-Host "  [OK] $t" -ForegroundColor Green; $script:ok += $t }
function Warn($t){ Write-Host "  [!!] $t" -ForegroundColor Yellow; $script:warn += $t }
function Has($c){ return [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function Wg($id){ try { winget install -e --id $id --accept-source-agreements --accept-package-agreements --silent | Out-Null; Good "winget $id" } catch { Warn "winget $id error: $_" } }

Head "0. Cong cu nen (winget)"
Wg "Git.Git"
Wg "OpenJS.NodeJS.LTS"
Wg "Python.Python.3.12"
Wg "EclipseAdoptium.Temurin.17.JDK"
Wg "Apache.Maven"
Wg "Google.PlatformTools"
Wg "Docker.DockerDesktop"
Wg "Google.AndroidStudio"

Head "0b. uv (uvx cho ghidra + android)"
if (Has "uv") { Good "uv da co" } else {
  try { powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"; Good "uv cai xong" } catch { Warn "uv error: $_" }
}

# Nap lai PATH trong tien trinh hien tai de cac buoc sau thay tool moi
$machine = [Environment]::GetEnvironmentVariable("Path","Machine")
$user    = [Environment]::GetEnvironmentVariable("Path","User")
$env:Path = "$machine;$user;$env:USERPROFILE\.local\bin"

Head "1. android-re (MCP loi) + frida-tools (host)"
if (Has "python") {
  try { python -m pip install --upgrade "android-re-mcp[all]" frida-tools | Out-Null; Good "pip android-re-mcp + frida-tools" } catch { Warn "pip error: $_" }
  if (Has "android-re-mcp") {
    try { android-re-mcp --setup | Out-Null; Good "android-re-mcp --setup" } catch { Warn "setup error: $_" }
  } else { Warn "android-re-mcp chua len PATH - mo lai PowerShell roi chay: android-re-mcp --setup" }
} else { Warn "python chua len PATH - mo lai PowerShell roi chay lai script" }

Head "2. jadx-mcp-server (clone + build + venv)"
New-Item -ItemType Directory -Force $srv | Out-Null
$jadx = Join-Path $srv "jadx-mcp-server"
if (-not (Test-Path $jadx)) { git clone https://github.com/Qtty/jadx-mcp-server.git $jadx }
if (Test-Path $jadx) {
  Push-Location $jadx
  if (Has "mvn") {
    try { mvn -q clean package | Out-Null; Good "jadx mvn package" } catch { Warn "jadx mvn error: $_" }
  } else { Warn "thieu mvn (Maven) - build jadx bo qua" }
  if (Has "python") {
    try { python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r mcp_server\requirements.txt | Out-Null; Good "jadx venv + requirements" } catch { Warn "jadx venv error: $_" }
  }
  Pop-Location
} else { Warn "clone jadx that bai" }

Head "3. apk-studio-mcp (clone + npm install)"
$apk = Join-Path $srv "apk-studio-mcp"
if (-not (Test-Path $apk)) { git clone https://github.com/dzshowrav/apk-studio-mcp.git $apk }
if (Test-Path $apk) {
  Push-Location $apk
  try { npm install --silent | Out-Null; Good "apk-studio npm install" } catch { Warn "apk-studio npm error: $_" }
  Pop-Location
} else { Warn "clone apk-studio that bai" }

Head "4. App 0xDR0ID (npm install)"
$afv = Join-Path $repo "agent-fleet-viewer"
if (Test-Path $afv) {
  Push-Location $afv
  try { npm install --silent | Out-Null; Good "agent-fleet-viewer npm install" } catch { Warn "afv npm error: $_" }
  Pop-Location
} else { Warn "khong thay agent-fleet-viewer" }

Head "5. Android SDK (platform-tools, build-tools, emulator, image) + PATH"
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$sm  = Join-Path $sdk "cmdline-tools\latest\bin\sdkmanager.bat"
if (Test-Path $sm) {
  try { "y`ny`ny`ny`ny`ny`ny`n" | & $sm --licenses | Out-Null } catch {}
  try { & $sm "platform-tools" "emulator" "platforms;android-35" "build-tools;35.0.0" "system-images;android-35;google_apis;x86_64" | Out-Null; Good "SDK components" } catch { Warn "sdkmanager error: $_" }
} else {
  Warn "chua thay sdkmanager - mo Android Studio: Settings > Android SDK > tab SDK Tools tick Command-line Tools + Build-Tools + Platform-Tools + Emulator, roi chay lai script"
}
if (Test-Path "$sdk\platform-tools") {
  $btDir = Get-ChildItem "$sdk\build-tools" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  $bt = if ($btDir) { $btDir.FullName } else { "" }
  [Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdk, "User")
  [Environment]::SetEnvironmentVariable("ANDROID_SDK_ROOT", $sdk, "User")
  $add = @("$sdk\platform-tools", "$sdk\emulator", "$sdk\cmdline-tools\latest\bin", $bt) | Where-Object { $_ }
  $cur = [Environment]::GetEnvironmentVariable("Path","User")
  foreach ($p in $add) { if ($cur -notlike "*$p*") { $cur = "$cur;$p" } }
  [Environment]::SetEnvironmentVariable("Path", $cur, "User")
  Good "PATH: adb/emulator/build-tools"
}

Write-Host ""
Write-Host "================ TOM TAT ================" -ForegroundColor Cyan
Write-Host ("OK   : " + $script:ok.Count) -ForegroundColor Green
if ($script:warn.Count) {
  Write-Host "CAN LAM TAY / CANH BAO:" -ForegroundColor Yellow
  $script:warn | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
}
Write-Host ""
Write-Host "TIEP THEO:" -ForegroundColor Cyan
Write-Host "  1) DONG va MO LAI PowerShell (nap PATH moi)."
Write-Host "  2) cd agent-fleet-viewer ; npm start   -> http://127.0.0.1:4317"
Write-Host "  3) Tao may ao: Android Studio > Device Manager (google_apis, x86_64)."
Write-Host "  4) frida-server: bam nut 'Tai frida moi nhat' trong panel Device/Emulator."
Write-Host "  5) Trang MCP > Test/Refresh; vao Chat hoi 'liet ke MCP tool'."
