# Related projects & resources

Other AI-agent skill packs for Android / mobile security & reverse engineering, with what
this project borrows from each. Star counts are approximate (checked 2026-12-11).
Packs marked **vendored** are bundled offline under [`vendor/`](./vendor/) — see
[`vendor/VENDOR.md`](./vendor/VENDOR.md).

| ★ | Project | License | Bundled | What we take from it |
|--:|---------|---------|---------|----------------------|
| 46k | [zhaoxuya520/reverse-skill](https://github.com/zhaoxuya520/reverse-skill) | MIT | ✅ `vendor/reverse-skill/` | Multi-layer routing (`MASTER-ROUTING`), `README_AI.md` agent bootstrap, on-demand toolchain idea |
| 8.9k | [SimoneAvogadro/android-reverse-engineering-skill](https://github.com/SimoneAvogadro/android-reverse-engineering-skill) | Apache-2.0 | ✅ `vendor/android-reverse-engineering-skill/` | Tool-driven RE workflow (jadx/apktool/frida) |
| 439 | [DragonJAR/Android-Pentesting-Skill](https://github.com/DragonJAR/Android-Pentesting-Skill) | Apache-2.0 | ✅ `vendor/Android-Pentesting-Skill/` | `allowed-tools` discipline, progressive-disclosure `references/`, phased workflow, CVSS reporting, `benchmarks/` |
| 15 | [krutikJain/android-agent-skills](https://github.com/krutikJain/android-agent-skills) | MIT | ✅ `vendor/android-agent-skills/` | Multi-client `install.sh` + `--scope user/project`, fixture apps, benchmarks |
| 61 | [dweinstein/mobile-security-skills](https://github.com/dweinstein/mobile-security-skills) | **none** | ❌ link only | Action/audit skills mapped to OWASP MASVS v2 — not bundled (no license to redistribute) |

## How this project is positioned

- **Depth over breadth.** Where `reverse-skill` spans 45 security domains with only `apk-reverse`
  / `mobile-reverse` for Android, this project is **81 chapters of Android internals + security**,
  verbatim, each with a dedicated expert agent.
- **Knowledge + action.** `ash-*` skills are the *knowledge layer* (what/why, exact internals);
  the audit-style packs above are the *action layer* (run a scan, score it). They compose well —
  an auditor skill can defer to `ash-<nn>-<slug>-expert` for depth.
- **Localised.** Expert personas and the router are written for a Vietnamese-speaking operator,
  with English technical terms and English verbatim knowledge.

## Standards referenced by the ecosystem

- OWASP **MASTG** — Mobile Application Security Testing Guide — <https://github.com/OWASP/mastg>
- OWASP **MASVS** — Mobile Application Security Verification Standard — <https://github.com/OWASP/masvs>

## Upstream content

This project's chapter knowledge comes from the **Android Security Handbook (FlyPhantomFly)** —
<https://github.com/FlyPhantomFly/android-security-handbook> (content CC BY 4.0, code MIT). See
[`ATTRIBUTION.md`](./ATTRIBUTION.md).
