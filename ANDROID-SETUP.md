# Cài Android Studio + SDK + máy ảo (Windows) cho 0xDR0ID

Hướng dẫn từ số 0: cài **Android Studio** → lấy **adb / apksigner / aapt2 / emulator** → tạo &
chạy **máy ảo (AVD)** → nối vào 0xDR0ID (server MCP `android` + `apktool`, và scan MobSF).

> Thay `<you>` = tên user Windows. Mọi lệnh chạy trong **PowerShell**. Sau khi đổi PATH/env phải **mở lại PowerShell**.

---

## 1. Cài Android Studio
```powershell
winget install -e --id Google.AndroidStudio
```
Mở **Android Studio** → **Setup Wizard** → chọn **Standard** → Next/Finish. Nó tự tải:
`platform-tools` (adb), `emulator`, 1 system image, `platforms`. SDK nằm ở:
```
C:\Users\<you>\AppData\Local\Android\Sdk
```

> Cần **ảo hoá phần cứng** để chạy emulator mượt. Bạn đã dùng WSL2/Docker nên Hyper-V thường đã bật. Nếu emulator báo thiếu: bật **Windows Features → Virtual Machine Platform + Windows Hypervisor Platform**, và bật **Virtualization (VT-x/AMD-V)** trong BIOS.

---

## 2. Cài đủ gói SDK (adb, build-tools, emulator, system image)

**Cách A — GUI (dễ):** Android Studio → **Settings → Languages & Frameworks → Android SDK**:
- Tab **SDK Platforms**: tick 1 bản (vd **Android 15 / API 35**).
- Tab **SDK Tools**: tick **Android SDK Build-Tools**, **Platform-Tools**, **Emulator**, **Android SDK Command-line Tools (latest)** → Apply.

**Cách B — CLI** (sau khi có `cmdline-tools`):
```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" --list   # xem phiên bản mới nhất
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" "platform-tools" "emulator" "platforms;android-35" "build-tools;35.0.0" "system-images;android-35;google_apis;x86_64"
```
> **Chọn `google_apis` (KHÔNG phải `google_apis_playstore`)** → máy ảo cho phép **`adb root`**, bắt buộc để RE/hook. Dùng `x86_64` cho máy Intel/AMD (nhanh hơn arm).

---

## 3. Đưa adb / apksigner / aapt2 / emulator lên PATH
Dán nguyên khối này vào PowerShell (an toàn, chỉ sửa PATH của user):
```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$bt  = (Get-ChildItem "$sdk\build-tools" | Sort-Object Name -Descending | Select-Object -First 1).FullName
[Environment]::SetEnvironmentVariable("ANDROID_HOME", $sdk, "User")
[Environment]::SetEnvironmentVariable("ANDROID_SDK_ROOT", $sdk, "User")
$add = @("$sdk\platform-tools","$sdk\emulator","$sdk\cmdline-tools\latest\bin",$bt)
$cur = [Environment]::GetEnvironmentVariable("Path","User")
foreach ($p in $add) { if ($p -and $cur -notlike "*$p*") { $cur = "$cur;$p" } }
[Environment]::SetEnvironmentVariable("Path", $cur, "User")
"Đã thêm: $($add -join '; ')"
```
**Đóng & mở lại PowerShell**, kiểm tra:
```powershell
adb version; apksigner --version; aapt2 version; emulator -version
```
→ `adb` dùng cho MCP server **android**; `apksigner`/`aapt2` cho MCP server **apktool**.

---

## 4. Tạo & chạy máy ảo (AVD)

**Cách A — GUI:** Android Studio → **Device Manager** (biểu tượng điện thoại) → **Create Device** →
chọn **Pixel 6** → chọn system image **API 35 (google_apis)** → Finish → bấm ▶ để chạy.

**Cách B — CLI:**
```powershell
avdmanager create avd -n re_pixel -k "system-images;android-35;google_apis;x86_64" -d pixel_6
emulator -avd re_pixel          # (thêm -writable-system nếu cần remount /system)
```

Kiểm tra máy ảo đã lên:
```powershell
adb devices                     # thấy emulator-5554   device
adb root                        # restart adbd với quyền root (ảnh google_apis)
adb shell getprop ro.build.version.release
```

> Máy thật thay cho máy ảo: bật **Developer options → USB debugging**, cắm USB, `adb devices` rồi chấp nhận prompt trên máy.

---

## 5. (Tuỳ chọn) frida-server trên máy ảo — cho dynamic analysis/hook
```powershell
pip install frida-tools
# Tải frida-server khớp kiến trúc x86_64 từ https://github.com/frida/frida/releases (frida-server-<ver>-android-x86_64.xz), giải nén:
adb root
adb push frida-server-<ver>-android-x86_64 /data/local/tmp/frida-server
adb shell "chmod 755 /data/local/tmp/frida-server"
adb shell "/data/local/tmp/frida-server &"
frida-ps -U                     # thấy tiến trình → frida sẵn sàng
```
> `android-re` MCP đã bundle sẵn Frida phía client; `frida-server` ở trên là phần chạy **trên thiết bị**.

---

## 6. Nối vào 0xDR0ID
Sau khi adb + máy ảo chạy:
- Server MCP **android** (`uvx android-pilot`) → điều khiển máy ảo qua adb (cài/gỡ app, pull/push, logcat…).
- Server MCP **apktool** → giờ có `apksigner`/`aapt2` để build & ký lại APK.
- **MobSF** (nút Docker trong app): scan file APK; dynamic-analysis của MobSF cần cấu hình riêng với máy ảo (nâng cao).
- Trong **Chat** của app hỏi: *"dùng android liệt kê package đã cài trên thiết bị"* → kiểm tra luồng end-to-end.

**Thứ tự chạy mỗi phiên:** mở emulator → `adb devices` thấy máy → mở app `npm start` → chat.

---

## Khắc phục nhanh
| Triệu chứng | Xử lý |
|---|---|
| `adb` not found | chưa thêm `platform-tools` vào PATH (mục 3) / chưa mở lại PowerShell |
| `apksigner`/`aapt2` not found | chưa thêm `build-tools\<ver>` vào PATH |
| emulator đen màn/treo | bật Virtual Machine Platform + Hypervisor; dùng image `x86_64` |
| `adb root` báo "not permitted" | đang dùng image **playstore** → tạo AVD mới bằng **google_apis** |
| máy ảo không hiện trong `adb devices` | `adb kill-server; adb start-server; adb devices` |
