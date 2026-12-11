# Audit playbooks — phased multi-expert chains

Each playbook = ordered phases with a gate. Run a phase, check its gate, then continue. Brief
each expert per `delegation-protocol.md`. Pull deep tool detail from the vendored DragonJAR pack
(`vendor/Android-Pentesting-Skill/references/`) when needed.

## A. Full APK audit

| Phase | Experts | Output / gate |
|---|---|---|
| Intake | — | APK path confirmed; authorization confirmed |
| Unpack & identify | `ash-10-apk-internals` | signature scheme, SDK, packer flag (→ if packed, `ash-40-obfuscation`) |
| Static surface | `ash-32-manifest`, `ash-56-jadx` | exported components, secrets, endpoints |
| Component abuse | `ash-26-intent`, `ash-27-content-providers`, `ash-28-services`, `ash-30-activities` | per-component risk |
| Crypto & network | `ash-34-cryptography`, `ash-35-ssl`, `ash-36-certificate-pinning`, `ash-44-network-security-config` | crypto misuse, cleartext, pinning posture |
| Hardening | `ash-37-root-detection`, `ash-38-tamper-detection`, `ash-39-emulator-detection` | protections present + bypass feasibility |
| Dynamic confirm (if allowed) | `ash-53-frida`, `ash-54-objection` | findings → confirmed |
| Report | `security-report-writer` | Vietnamese finding cards |

## B. Certificate-pinning bypass
`ash-35-ssl` (TLS/trust model) → `ash-36-certificate-pinning` (how this app pins) →
`ash-53-frida` (write the hook) → `ash-67-bypassing-protections` (combine with anti-hook defenses).

## C. Native library RE
`ash-15-native-code` (.so/ELF/JNI_OnLoad) → `ash-16-jni` (RegisterNatives mapping) →
`ash-18-arm` (AArch64 reading) → `ash-57-ghidra` or `ash-59-radare2` (decompile/disassemble).

## D. "Frida Java hook does not fire"
`ash-53-frida` (symptom, spawn vs attach) → `ash-13-art` (inlining / deopt / entry-point —
the real cause) → `ash-66-instrumentation` (force deopt) .

## E. Malware triage
`ash-69-malware-analysis` (triage/IOC) → `ash-40-obfuscation` (unpack) →
`ash-12-dex-internals` / `ash-13-art` (hidden/dynamically-loaded payload) → `ash-15-native-code`.

## F. Deep-link / intent-redirection
`ash-26-intent` (implicit/explicit, redirection) → `ash-30-activities` (exported, taskAffinity) →
`ash-43-webview` (if a WebView consumes the link).

> Adapt freely: drop phases that don't apply, add an expert when a finding points at another
> chapter. The gate, not the list, is what matters — don't advance on unverified output.
