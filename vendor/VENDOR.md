# Vendored third-party skill packs

These are **unmodified snapshots** of third-party repositories, bundled here so this project
works offline without fetching external GitHub links. Each keeps its **own `LICENSE`** file and
remains the copyright of its original authors. We redistribute them under the terms of those
licenses (MIT / Apache-2.0), which permit redistribution with the license and copyright notice
retained.

Vendored on **2026-12-11**.

| Folder | Upstream | License | Commit |
|--------|----------|---------|--------|
| [`reverse-skill/`](./reverse-skill/) | https://github.com/zhaoxuya520/reverse-skill | MIT | `b972ad0e90f26d8f044828f004da22a4a585da12` |
| [`android-reverse-engineering-skill/`](./android-reverse-engineering-skill/) | https://github.com/SimoneAvogadro/android-reverse-engineering-skill | Apache-2.0 | `0c7cf89830993df7dfc178498f69952262808bea` |
| [`Android-Pentesting-Skill/`](./Android-Pentesting-Skill/) | https://github.com/DragonJAR/Android-Pentesting-Skill | Apache-2.0 | `4dc5374d72064e7e3aeba5240cd2a546dec9f7dd` |
| [`android-agent-skills/`](./android-agent-skills/) | https://github.com/krutikJain/android-agent-skills | MIT | `c5bf6731b8441019418784484cca1578413e6ad3` |

## Not vendored (reference only)

- **dweinstein/mobile-security-skills** — <https://github.com/dweinstein/mobile-security-skills>
  has **no LICENSE** (default: all rights reserved), so it cannot be legally redistributed here.
  It is listed in [`../RESOURCES.md`](../RESOURCES.md) as a link only. To use it, clone it
  yourself or ask the author for a license.

## Notes

- These snapshots are **not** part of this project's own skill namespace (`ash-*`); they live
  under `vendor/` so licensing and provenance stay clear. They are not auto-loaded by Claude
  Code (Claude Code only scans `.claude/skills` and `.claude/agents`). To actually use one,
  copy the skill you want into a `.claude/skills/` directory, respecting its license.
- They are provided for authorized security research / pentest / CTF / defensive use only.
- Treat vendored scripts as untrusted: read before running; do not execute blindly.

## Updating a snapshot

```bash
git clone --depth 1 <upstream-url> /tmp/x && rm -rf /tmp/x/.git
rm -rf vendor/<folder> && cp -r /tmp/x vendor/<folder>
# then update the commit hash in this file
```
