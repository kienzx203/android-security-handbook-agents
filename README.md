# Android Security Handbook — Claude Code Skills & Agents

Bộ **81 skill + 81 expert agent** cho [Claude Code](https://claude.com/claude-code),
mỗi chương của *Android Security Handbook* một cặp, cộng một skill **router** điều phối.

- `./.claude/skills/ash-<nn>-<slug>/SKILL.md` — kiến thức nguyên văn (verbatim, tiếng Anh)
  của chương `<nn>`.
- `./.claude/agents/ash-<nn>-<slug>-expert.md` — persona chuyên gia mỏng: nạp skill cùng
  tên, trả lời trong phạm vi chương, đẩy câu hỏi lệch sang expert chương khác.
- `./.claude/skills/ash-handbook/SKILL.md` — router: mục lục 81 chương, 11 nhóm chủ đề,
  gợi ý trigger và chương nào phụ trách chủ đề gì.

## Cách dùng

Clone repo rồi copy thư mục `.claude/` vào project của bạn (hoặc dùng trực tiếp làm
project cho Claude Code):

```bash
git clone <repo-url>
cp -r ash-handbook-agents/.claude /đường/dẫn/project-của-bạn/
```

Claude Code sẽ tự nạp skill khi câu hỏi khớp trigger, hoặc bạn gọi thẳng expert
(vd `ash-53-frida-expert` cho Frida, `ash-22-selinux-expert` cho SELinux). Khi chưa rõ
chương nào phụ trách, hỏi router `ash-handbook`.

## Quy ước

| | |
|---|---|
| Skill name | `ash-<nn>-<slug>` — `<nn>` = số chương gốc (01–81) |
| Agent name | `ash-<nn>-<slug>-expert` |
| Router | `ash-handbook` |
| Nội dung skill | nguyên văn tiếng Anh; tag cấu trúc Notion đổi sang markdown (callout/quote → blockquote, `<code>` → backtick, …), giữ 100% chữ/code/bảng |

## 11 nhóm chủ đề

1. Foundations (01–05) · 2. Platform Internals (06–11) · 3. Runtime & Low-level (12–19)
· 4. Security Architecture (20–26) · 5. App Components (27–33) · 6. Crypto & Network
(34–36, 43–44) · 7. Hardening & Anti-analysis (37–42) · 8. Identity & Keys (45–50)
· 9. Tooling (51–60) · 10. Advanced Offense (61–70) · 11. Reference/Meta (71–81).

## Nguồn & giấy phép

Nội dung các chương trích từ **Android Security Handbook (FlyPhantomFly)** —
<https://github.com/FlyPhantomFly/android-security-handbook>. Theo giấy phép gốc:
**nội dung CC BY 4.0, code MIT**. Mỗi `SKILL.md` giữ dòng attribution riêng (folder
chương + Notion page_id + link GitHub). Xem [`ATTRIBUTION.md`](./ATTRIBUTION.md).

Phần scaffolding (frontmatter skill, persona agent, router, README) là bản dựng mới cho
Claude Code. Repo này chỉ dùng cho mục đích học tập / security testing hợp pháp.
