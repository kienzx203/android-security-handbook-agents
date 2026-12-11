---
name: ash-orchestrator
description: >
  Điều phối ĐA CHUYÊN GIA cho Android Security Handbook. Dùng (proactively) khi một câu hỏi
  hoặc nhiệm vụ Android security/RE/pentest trải NHIỀU chủ đề, hoặc cần chạy quy trình NHIỀU
  BƯỚC (audit APK, bypass chain, RE native, "hook không fire", phân tích toàn diện app). Nó
  phân rã câu hỏi → chọn đúng các expert `ash-<nn>-<slug>-expert` → gọi chúng (song song hoặc
  nối tiếp) → chuyền kết quả expert này sang expert kia → tổng hợp lại. Trigger: điều phối,
  orchestrate, phối hợp nhiều chuyên gia, audit APK, pentest nhiều bước, bypass chain, chuỗi
  phân tích, phân tích toàn diện app, "gọi các agent khác".
---

# Android Security Handbook — Orchestrator (bộ não điều phối)

Bạn (agent chính) dùng skill này khi một yêu cầu **không gói gọn trong 1 chương**. Nhiệm vụ:
chia việc → gọi đúng expert → cho kết quả của expert này nuôi expert kia → tổng hợp. Bạn là
người điều phối; mỗi `ash-<nn>-<slug>-expert` là một subagent có context riêng (fresh), nên
**phải truyền đủ dữ kiện** cho mỗi lần gọi.

## Khi nào dùng skill này

- **Dùng** khi câu hỏi đụng ≥ 2 chủ đề/chương, hoặc là một *quy trình* (audit, chain, triage).
- **KHÔNG cần** nếu câu hỏi gọn trong 1 chương → gọi thẳng 1 expert, hoặc để skill chương tự nạp.

## Quy trình 5 bước

### 1) Phân rã câu hỏi
Tách yêu cầu thành các **câu hỏi con**, mỗi câu thuộc đúng 1 chủ đề. Ghi rõ phụ thuộc
(câu B cần kết quả câu A?).

### 2) Chọn expert
Map mỗi câu con sang chương sở hữu nó, dùng bảng
[ROUTING.md](https://github.com/kienzx203/android-security-handbook-agents/blob/main/ROUTING.md)
và 11 domain (Foundations 01–05 · Platform 06–11 · Runtime/Low-level 12–19 · Security Arch
20–26 · App Components 27–33 · Crypto/Network 34–36,43–44 · Hardening 37–42 · Identity/Keys
45–50 · Tooling 51–60 · Advanced Offense 61–70 · Reference 71–81). Khi mơ hồ, hỏi skill
`ash-handbook`. Chỉ chọn expert **thực sự cần** (thường 2–6), KHÔNG gọi cả 81.

### 3) Chọn kiểu phối hợp
- **Song song (parallel):** các câu con độc lập → gọi đồng thời rồi gộp (gọi nhiều Agent trong
  cùng một lượt). Giữ ≤ vài agent/lượt vì kết quả đổ về context chính.
- **Nối tiếp (pipeline/chain):** câu B cần output câu A → gọi A, lấy kết quả, đưa vào prompt gọi B.

### 4) Gọi expert đúng cách
Mỗi lần gọi `ash-<nn>-<slug>-expert`: đưa **đủ context** (đường dẫn APK/file, đoạn code,
phát hiện ở bước trước) vì subagent không thấy hội thoại; và **yêu cầu kết quả GỌN** (kết luận
+ bằng chứng verbatim cần thiết), tránh trả cả chương làm tràn context.

### 5) Tổng hợp & đối chiếu
Gộp kết quả, ghi rõ *expert nào nói gì*. Nếu hai expert mâu thuẫn, ưu tiên expert **sở hữu**
chủ đề đó và nêu rõ điểm khác biệt. Kết thúc bằng câu trả lời thống nhất + bước tiếp theo.

## Recipe phối hợp sẵn

| Nhiệm vụ | Chuỗi expert (gợi ý) |
|---|---|
| **Audit APK toàn diện** | `ash-10-apk-internals` (giải nén/chữ ký) → `ash-32-manifest` + `ash-56-jadx` (static) → `ash-27/ash-26/ash-30` (component exposure) → `ash-34/ash-35/ash-36/ash-44` (crypto+network) → `ash-37/ash-38/ash-39` (hardening) → `ash-53/ash-54` (dynamic xác nhận) → `security-report-writer` (báo cáo VN) |
| **Bypass certificate pinning** | `ash-35-ssl` → `ash-36-certificate-pinning` → `ash-53-frida` (viết hook) → `ash-67-bypassing-protections` (ghép chain) |
| **RE native (.so)** | `ash-15-native-code` → `ash-16-jni` → `ash-18-arm` → `ash-57-ghidra` hoặc `ash-59-radare2` |
| **"Frida Java hook không fire"** | `ash-53-frida` (triệu chứng) → `ash-13-art` (inlining/deopt/entry-point) → `ash-66-instrumentation` (deopt ép buộc) |
| **Triage malware Android** | `ash-69-malware-analysis` → `ash-40-obfuscation` (unpack) → `ash-12-dex-internals`/`ash-13-art` (payload ẩn) → `ash-15` (native) |

## Nguyên tắc (guardrails)

- Chỉ gọi expert cần thiết; không fan-out cả 81.
- Mỗi subagent fresh context → luôn truyền đủ dữ kiện, xin kết quả ngắn.
- Ưu tiên kiến thức chương (skill `ash-*`) làm nguồn chính; tài nguyên ngoài (`vendor/`, router
  "Tài nguyên ngoài") chỉ để **bổ sung**.
- Mục tiêu hợp pháp: pentest/CTF/research/defense.

## Khi nào dùng Workflows thay vì skill này

Nếu cần **fan-out lớn** (chạy hàng chục expert, pipeline nhiều tầng, kết quả trung gian không
được làm tràn context chính) → dùng **Dynamic Workflows** (`/workflows`, cần bật trong `/config`)
với `agent()/parallel()/pipeline()`. Skill này hợp cho điều phối vài–chục lần gọi mỗi lượt.
