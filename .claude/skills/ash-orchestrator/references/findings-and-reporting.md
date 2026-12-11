# Findings & reporting contract

Every finding the orchestrator emits must be a **card** with these fields. No bare grep hits.

## Finding card

```
Title       : <vuln> tại <component/function> dẫn đến <impact ngắn>
Location     : file:line / class.method / .so+offset / content:// URI
Evidence     : <verbatim code / command output / manifest snippet>   # exact, không diễn giải
Severity     : <Critical|High|Medium|Low|Info>  (CVSS: <vector + score>)
Confidence   : confirmed | needs-dynamic-confirmation
Owner chapter : ash-<nn>  (expert đã xác nhận)
PoC          : <adb command | Frida hook | malicious intent | request>
Remediation  : <3–5 gạch đầu dòng hành động được>
```

## Severity / CVSS
- Dùng hướng dẫn chấm điểm offline: `vendor/Android-Pentesting-Skill/references/cvss-scoring-guide.md`
  và `cvss-calculator.md`. Chuẩn CVSS 4.0 (hoặc 3.1 nếu khách yêu cầu).
- Mẫu finding card gốc: `vendor/Android-Pentesting-Skill/references/finding-template-cards.md`.

## Final report
- **Tiếng Việt:** chuyển các card sang báo cáo bằng skill **`security-report-writer`** — cấu trúc
  4 phần *Description → Impact → Reproduce → Solution*, tiêu đề chuẩn, Impact theo góc nghiệp vụ,
  Solution kèm tham chiếu CWE/OWASP.
- **Tiếng Anh / template khác:** `vendor/Android-Pentesting-Skill/references/reporting-templates.md`.

## Quality rules (bắt buộc)
1. Không báo cáo khi chưa truy được source → sink (hoặc đánh dấu rõ *needs-dynamic*).
2. Gộp các phát hiện cùng gốc rễ thành một; không nhân bản.
3. Luôn kèm bằng chứng verbatim + PoC cụ thể.
4. Ngôn ngữ mệnh lệnh, nêu rõ điều kiện khai thác (version/ABI/cấu hình).
5. False positive tệ hơn bỏ sót — nghi ngờ thì hạ confidence, đừng thổi phồng.
