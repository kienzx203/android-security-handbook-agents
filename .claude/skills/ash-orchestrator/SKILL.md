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

# Android Security Handbook — Orchestrator

**v2.0 · multi-expert dispatcher.** Bạn (agent chính) dùng skill này khi yêu cầu không gói gọn
trong 1 chương. Vai trò: chia việc → gọi đúng expert → chuyền kết quả giữa chúng → tổng hợp một
câu trả lời có bằng chứng. Mỗi `ash-<nn>-<slug>-expert` là subagent context riêng (fresh), nên
**luôn truyền đủ dữ kiện** và **xin kết quả gọn**.

Chi tiết nằm trong `references/` (chỉ đọc khi cần — progressive disclosure):
- `references/delegation-protocol.md` — khuôn brief một expert + định dạng trả về.
- `references/audit-playbooks.md` — các playbook nhiều phase (audit APK, bypass chain, RE native…).
- `references/findings-and-reporting.md` — finding card, mức độ/CVSS, báo cáo tiếng Việt.

## 1. Khi nào dùng
- **Dùng** khi câu hỏi đụng ≥ 2 chương, hoặc là một *quy trình* (audit/chain/triage).
- **Không cần** nếu gọn trong 1 chương → gọi thẳng 1 expert.

## 2. Preflight — phạm vi & ủy quyền
Trước mọi bước tấn công/động: xác nhận **mục tiêu được phép test** (pentest/CTF/lab/nghiên cứu/
phòng thủ). Nếu không rõ ủy quyền → chỉ làm phần tĩnh/giải thích, hỏi lại trước khi chạy exploit.

## 3. Workflow theo phase (có cổng vào/ra)

| Phase | Việc | Expert tiêu biểu | Cổng ra |
|---|---|---|---|
| **0 Intake** | Thu thập input (APK/source/câu hỏi), xác định mục tiêu & phạm vi | — | Biết rõ cần trả lời gì |
| **1 Decompose & Route** | Tách câu con theo chủ đề; map sang chương qua `ROUTING.md`/11 domain; mơ hồ thì hỏi `ash-handbook` | router | Danh sách expert cần (2–6) + thứ tự |
| **2 Analyze** | Gọi expert: độc lập → song song; phụ thuộc → pipeline | theo chủ đề | Mỗi câu con có kết luận + bằng chứng |
| **3 Confirm** | Xác nhận động các điểm nghi (chỉ khi được phép) | `ash-51/53/54/66` | Finding "confirmed" hoặc "needs dynamic" |
| **4 Synthesize** | Gộp, đối chiếu, chấm mức độ, xuất báo cáo | `security-report-writer` | Câu trả lời/báo cáo thống nhất |

## 4. Giao tiếp giữa các agent (tóm tắt)
- **Song song:** nhiều lần gọi Agent trong cùng một lượt cho các câu con độc lập; giữ ≤ vài agent/lượt.
- **Pipeline:** lấy output expert A → nhét vào prompt gọi expert B (kèm đủ ngữ cảnh).
- Khuôn brief & định dạng trả về chuẩn: xem `references/delegation-protocol.md`.

### 4b. Mission Board — blackboard dùng chung (khi chạy trong Agent Fleet Console)
*Nếu* có các tool `mcp__mission__*` (console inject sẵn; chạy ngoài console thì bỏ qua mục này),
hãy **phối hợp qua bảng đen dùng chung** thay vì chỉ truyền tay giữa các agent:
- **Mở đầu:** `mission_set_goals` — đặt các mục tiêu/deliverable cụ thể (không phải bước).
- **Trước khi giao việc:** `mission_get_board` để xem goals/findings/coverage/hypotheses đã có → **tránh làm trùng**; brief cho expert biết phần đã kiểm.
- **Mỗi phát hiện xác nhận:** `mission_add_finding` (title, severity, evidence) — cả bạn lẫn expert đều ghi vào cùng board.
- **Mỗi vùng đã kiểm:** `mission_record_coverage` kể cả **kết quả âm** (`tested_safe`/`no_issue`) → "không có finding" ≠ "an toàn".
- **Lead chưa chắc:** `mission_add_hypothesis`; đóng lead chết bằng `mission_close_hypothesis` để không ai đuổi lại.
- **Chốt mục tiêu:** `mission_prove_goal` khi một goal đã xong. Nhắc expert cũng ghi vào board (họ thấy cùng tool).

## 5. Chuẩn bằng chứng (bắt buộc)
Mọi phát hiện phải có: **vị trí** (file/offset/API) · **bằng chứng verbatim** · **mức độ** (CVSS) ·
**độ tin cậy** (confirmed / needs-dynamic) · **PoC** (lệnh adb / hook Frida / intent) · **khắc phục**.
Không báo "grep thô" không ngữ cảnh. Chi tiết & template: `references/findings-and-reporting.md`.

## 6. Guardrails
- Chỉ gọi expert cần thiết; không fan-out cả 81.
- Mỗi subagent fresh context → truyền đủ, xin gọn (để không tràn context chính).
- Ưu tiên kiến thức chương (`ash-*`); `vendor/` + "Tài nguyên ngoài" chỉ **bổ sung**, không phải thẩm quyền.
- Mâu thuẫn giữa experts → ưu tiên expert **sở hữu** chủ đề, nêu rõ khác biệt.
- Fan-out lớn (nhiều chục agent, pipeline nặng) → dùng **Dynamic Workflows** (`/workflows`).

## 7. Theo dõi hoạt động (observability)
- **`/tasks`** — xem trực tiếp subagent đang/đã chạy; Enter vào một dòng để mở transcript; subagent lồng hiện dạng cây. Đây là cách xem live chính cho điều phối thường.
- **`/workflows`** — chỉ khi chạy Dynamic Workflow: từng phase + từng agent (prompt, tool call, state, token); phím `p` pause, `x` stop, `r` restart.
- Transcript lưu tại `~/.claude/projects/<project>/<sessionId>/subagents/agent-<id>.jsonl` (đừng tail khi đang chạy — dễ tràn context).
- Chi tiết đầy đủ (VS Code, OTel…): mục "Observability" trong [README_AI.md](https://github.com/kienzx203/android-security-handbook-agents/blob/main/README_AI.md).

## 8. Tài nguyên khi cần đào sâu
- Chấm điểm/CVSS, finding card, mẫu report: `vendor/Android-Pentesting-Skill/references/`
  (`cvss-scoring-guide.md`, `finding-template-cards.md`, `reporting-templates.md`) — offline.
- Frida/RASP nâng cao: `vendor/Android-Pentesting-Skill/references/` (`frida-advanced-patterns.md`,
  `rasp-bypass-workflow.md`).
