# Android Security Handbook — Claude Code Skills & Agents

**81 skill + 81 expert agent** cho [Claude Code](https://claude.com/claude-code), mỗi chương của
*Android Security Handbook* một cặp, cộng một skill **router** (`ash-handbook`) để điều phối.

- **Skill** = nguyên văn (verbatim) tiếng Anh toàn bộ kiến thức chương.
- **Agent** = persona chuyên gia (Identity → Mission → Rules → Workflow → Scope/Handoff) *nạp* skill
  cùng tên, trả lời trong phạm vi chương, đẩy câu hỏi lệch sang expert khác.

| | |
|---|---|
| Skills | **83** (81 chương + router `ash-handbook` + điều phối `ash-orchestrator`) |
| Expert agents | **82** (81 × `ash-<nn>-<slug>-expert` + `ash-orchestrator`) |
| Ngôn ngữ nội dung | tiếng Anh (verbatim) · persona tiếng Anh |

**Điều phối đa chuyên gia:** hỏi một vấn đề trải nhiều chủ đề (vd *"audit APK này toàn diện"*) →
`ash-orchestrator` tự phân rã, gọi đúng các expert `ash-<nn>-<slug>-expert`, chuyền kết quả giữa
chúng rồi tổng hợp. Chạy chắc chắn nhất khi làm agent chính: `claude --agent ash-orchestrator`.

**Xem agent chạy (tool kèm theo):** [`agent-fleet-viewer/`](./agent-fleet-viewer/) — dashboard web
theo dõi subagent live qua Claude Code hooks (cây agent + timeline). `cd agent-fleet-viewer &&
npm install && npm start` → mở `http://127.0.0.1:4317`; `npm run demo` để xem thử ngay.

**Tài liệu:** [INSTALL.md](./INSTALL.md) (**cài đặt ALL**: handbook + app 0xDR0ID + MCP + MobSF) · [ROUTING.md](./ROUTING.md) (bảng định tuyến 81 chương) · [README_AI.md](./README_AI.md) (bootstrap cho AI agent) · [RESOURCES.md](./RESOURCES.md) (repo liên quan) · [ATTRIBUTION.md](./ATTRIBUTION.md)

---

## 0. Cài nhanh bằng script ⚡

```bash
git clone https://github.com/kienzx203/android-security-handbook-agents.git
cd android-security-handbook-agents
./install.sh                         # cài tất cả vào ~/.claude (mọi project)
# ./install.sh --scope project .     # chỉ project hiện tại
# ./install.sh --what skills         # chỉ skills
```
Windows (PowerShell): `./install.ps1` · `-Scope project -Dir C:\app` · `-What skills`.

Hoặc cài thủ công theo mục 2 dưới.

## 1. Yêu cầu

- Đã cài **Claude Code** ([hướng dẫn](https://docs.claude.com/en/docs/claude-code/overview)).
- `git` để clone.

## 2. Cài đặt

Claude Code nạp skill/agent từ hai nơi:
- **User scope** `~/.claude/` → dùng được ở **mọi project** (khuyến nghị).
- **Project scope** `<project>/.claude/` → chỉ trong project đó.

### Cách A — Cài global (mọi project) ✅ khuyến nghị

**macOS / Linux:**
```bash
git clone https://github.com/kienzx203/android-security-handbook-agents.git
cd android-security-handbook-agents
mkdir -p ~/.claude/skills ~/.claude/agents
cp -r .claude/skills/* ~/.claude/skills/
cp -r .claude/agents/* ~/.claude/agents/
```

**Windows (PowerShell):**
```powershell
git clone https://github.com/kienzx203/android-security-handbook-agents.git
cd android-security-handbook-agents
New-Item -ItemType Directory -Force "$HOME\.claude\skills","$HOME\.claude\agents" | Out-Null
Copy-Item -Recurse -Force .claude\skills\* "$HOME\.claude\skills\"
Copy-Item -Recurse -Force .claude\agents\* "$HOME\.claude\agents\"
```

### Cách B — Cài vào một project cụ thể

Thay `<project>` bằng đường dẫn project của bạn:

```bash
git clone https://github.com/kienzx203/android-security-handbook-agents.git
mkdir -p <project>/.claude/skills <project>/.claude/agents
cp -r android-security-handbook-agents/.claude/skills/* <project>/.claude/skills/
cp -r android-security-handbook-agents/.claude/agents/* <project>/.claude/agents/
```

### Cách C — Mở thẳng repo làm project

```bash
git clone https://github.com/kienzx203/android-security-handbook-agents.git
cd android-security-handbook-agents
claude
```
Repo đã có sẵn `.claude/skills` và `.claude/agents` nên Claude Code nhận ngay khi mở trong thư mục này.

## 3. Kiểm tra đã cài

Trong Claude Code:
- Gõ `/agents` → thấy danh sách `ash-01-…-expert` … `ash-81-…-expert`.
- Skills tự nạp theo trigger; hoặc kiểm tra thủ công:

```bash
ls ~/.claude/skills | grep ash- | wc -l    # kỳ vọng 82
ls ~/.claude/agents | grep ash- | wc -l    # kỳ vọng 81
```

## 4. Cách dùng

- **Để skill tự kích hoạt:** hỏi đúng chủ đề, skill khớp trigger sẽ tự nạp. Ví dụ hỏi về
  `AndroidManifest exported` → `ash-32-manifest` tự vào.
- **Gọi thẳng một expert:** yêu cầu Claude Code dùng subagent, ví dụ:
  > "Dùng agent `ash-53-frida-expert`: viết Frida hook cho một Java method và giải thích."
- **Chưa rõ chương nào phụ trách:** hỏi router — "Theo `ash-handbook`, chủ đề *certificate pinning
  bypass* thuộc chương nào?" → nó chỉ đúng expert (ở đây là `ash-36-certificate-pinning-expert`).

### 11 nhóm chủ đề

Foundations (01–05) · Platform Internals (06–11) · Runtime & Low-level (12–19) · Security
Architecture (20–26) · App Components (27–33) · Crypto & Network (34–36, 43–44) · Hardening &
Anti-analysis (37–42) · Identity & Keys (45–50) · Tooling (51–60) · Advanced Offense (61–70) ·
Reference/Meta (71–81).

## 5. Cập nhật / Gỡ

**Cập nhật:**
```bash
cd android-security-handbook-agents && git pull
# rồi copy lại theo Cách A hoặc B
```

**Gỡ (global):**
```bash
# macOS/Linux
rm -rf ~/.claude/skills/ash-* ~/.claude/agents/ash-*-expert.md
```
```powershell
# Windows PowerShell
Remove-Item "$HOME\.claude\skills\ash-*" -Recurse -Force
Remove-Item "$HOME\.claude\agents\ash-*-expert.md" -Force
```

## 6. Cấu trúc repo

```
.claude/
├── skills/
│   ├── ash-handbook/SKILL.md            # router: mục lục 81 chương + ai phụ trách gì
│   └── ash-<nn>-<slug>/SKILL.md         # 81 skill: nguyên văn kiến thức chương
└── agents/
    └── ash-<nn>-<slug>-expert.md        # 81 expert agent (persona nạp skill)
```

## 7. Nguồn & giấy phép

Nội dung các chương trích từ **Android Security Handbook (FlyPhantomFly)** —
<https://github.com/FlyPhantomFly/android-security-handbook> (nội dung **CC BY 4.0**, code **MIT**).
Mỗi `SKILL.md` giữ dòng attribution riêng. Xem [`ATTRIBUTION.md`](./ATTRIBUTION.md). Repo này chỉ
dùng cho học tập / security testing hợp pháp.
