# Cài Android Studio + SDK + máy ảo (Windows) cho 0xDR0ID

Hướng dẫn từ số 0: cài **Android Studio** → lấy **adb / apksigner / aapt2 / emulator** → tạo &
chạy **máy ảo (AVD)** → nối vào 0xDR0ID (server MCP `android` + `apktool`, và scan MobSF).

> Thay `<you>` = tên user Windows. Mọi lệnh chạy trong **PowerShell**. Sau khi đổi PATH/env phải **mở lại PowerShell**.

> 🧩 Sau khi có `adb`/`emulator` trên PATH, các thao tác ở **§4b** (Start writable-emulator · Root+remount · frida-server · cài CA cert) có sẵn **1 chạm** trong app: trang **MCP → panel "Device / Emulator"**. Bỏ `frida-server` đã giải nén vào `agent-fleet-viewer/data/frida/` để nút frida dùng.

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

## 4b. Chạy emulator với quyền ghi /system (writable-system)

Cần cho RE: push file vào `/system`, cài **CA cert hệ thống** (đọc HTTPS của app), sửa `hosts`, thay lib…
Yêu cầu: AVD dùng ảnh **google_apis / AOSP** (KHÔNG playstore) để `adb root` chạy được.

```powershell
emulator -list-avds                         # lấy tên AVD, vd Pixel_8_Pro
# Cold boot KÈM -writable-system (BẮT BUỘC; nút ▶ trong GUI KHÔNG truyền cờ này):
emulator -avd Pixel_8_Pro -writable-system -no-snapshot
```
Mở PowerShell thứ 2:
```powershell
adb root
adb remount                                 # nếu OK → /system đã ghi được, xong
# nếu remount đòi tắt verity:
adb disable-verity
adb reboot
# chờ boot xong; nếu bạn TẮT rồi MỞ LẠI emulator thì phải kèm -writable-system lần nữa
adb root
adb remount
```
> Cách gộp (mới hơn): `adb remount -R` = remount + tự reboot. Nếu `disable-verity` làm **treo máy** (hay gặp ở API cũ): thay bằng `adb shell avbctl disable-verification` rồi `adb reboot`.

Kiểm tra đã ghi được:
```powershell
adb shell mount | findstr /i system         # thấy "rw"
adb shell "touch /system/_rw_test && echo WRITABLE_OK"
```

**Cài CA cert hệ thống** (để Burp/mitmproxy giải mã HTTPS của app targetSdk ≥ 24):
```powershell
# Tạo tên hash (máy có openssl): openssl x509 -inform PEM -subject_hash_old -in cert.pem  → đổi tên cert thành <hash>.0
adb push <hash>.0 /data/local/tmp/
adb shell "mv /data/local/tmp/<hash>.0 /system/etc/security/cacerts/ && chmod 644 /system/etc/security/cacerts/<hash>.0 && chown root:root /system/etc/security/cacerts/<hash>.0"
adb reboot
```

> **API 37 là bản preview** — nếu writable-system/verity giở chứng, tạo AVD **API 34 hoặc 35 (google_apis, x86_64)**: 2 bản này được cộng đồng xác nhận chạy ổn writable-system.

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
