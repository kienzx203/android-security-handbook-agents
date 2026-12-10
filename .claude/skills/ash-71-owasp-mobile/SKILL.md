---
name: ash-71-owasp-mobile
description: >
  Full verbatim knowledge of OWASP Mobile — chapter 71 of the Android Security
  Handbook, kept in the original English. Trigger: OWASP, MASVS, MASTG, M1 M10, mobile top 10.
---

> Source: Android Security Handbook (FlyPhantomFly), chapter `71-OWASP-Mobile`. Notion page_id:
> `43090399737081b49dd9c46821061040` · GitHub: https://github.com/FlyPhantomFly/android-security-handbook/tree/main/71-OWASP-Mobile

> **Source.** Android Security Handbook (FlyPhantomFly) — folder `71-OWASP-Mobile`. Content CC BY 4.0 · code MIT. GitHub: [https://github.com/FlyPhantomFly/android-security-handbook/tree/main/71-OWASP-Mobile](https://github.com/FlyPhantomFly/android-security-handbook/tree/main/71-OWASP-Mobile)


# 71 — OWASP Mobile (MASVS, MASTG, MASWE)

> After this chapter you will be able to scope an assessment against a recognised standard, map every finding you produce to a control a client's auditor will accept, and explain honestly where the standard is silent or wrong.

**Prerequisites:** [51-DynamicAnalysis](../51-DynamicAnalysis/README.md), [52-StaticAnalysis](../52-StaticAnalysis/README.md) **Applies to:** MASVS v2.x, MASTG v1.x/v2.x — verify current versions at [https://mas.owasp.org/](https://mas.owasp.org/)

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Deep Internal Working](#3-deep-internal-working)
4. [Source Code Walkthrough](#4-source-code-walkthrough)
5. [Security Perspective](#5-security-perspective)
6. [Reverse Engineering Perspective](#6-reverse-engineering-perspective)
7. [Dynamic Analysis](#7-dynamic-analysis)
8. [Static Analysis](#8-static-analysis)
9. [Examples](#9-examples)
10. [Common Interview Questions](#10-common-interview-questions)
11. [Common Mistakes](#11-common-mistakes)
12. [Hands-on Labs](#12-hands-on-labs)
13. [Summary](#13-summary)
14. [References](#14-references)

---

## 1. Introduction

Imagine two building inspectors examining the same house. The first walks through, notices some things, and writes a letter describing what struck them. The second works from a checklist that every inspector in the country uses, ticks each item, and produces a report the bank, the insurer and the next inspector can all read.

Both may be equally skilled. Only the second produces something anyone can *act on with confidence*, compare against last year's inspection, or use to prove compliance.

Security testing has the same divide, and OWASP's Mobile Application Security project is the checklist that made the second kind possible for mobile.

### The problem it solves

Before a shared standard existed, three things went wrong constantly.

**Scope was undefined.** A client asked for "a security test of our app". The tester spent four days on the areas they personally found interesting. Whether the app's biometric implementation was examined depended entirely on whether that tester happened to care about biometrics.

**Reports were incomparable.** Two firms tested the same app and produced findings with no overlap in structure, naming or severity philosophy. The client could not tell whether the second firm had found more issues or used different words.

**"Secure" meant nothing.** Without a stated bar, "the app passed the security test" is an assertion about the tester's mood, not the app.

> **Definition** **MASVS** (Mobile Application Security Verification Standard) states *what* must be true for an app to be considered secure, at a chosen level of rigour. **MASTG** (Mobile Application Security Testing Guide) explains *how* to test each of those requirements. **MASWE** (Mobile Application Security Weakness Enumeration) catalogues the *specific weaknesses* that violate them.

Think of it as three layers: MASVS is the law, MASWE is the list of offences, and MASTG is the police procedure manual.

### Why a standard is not a substitute for skill

This chapter would be dishonest if it stopped there, so let us be clear about the limits.

A standard is a **floor, not a ceiling**. Every genuinely interesting finding I have seen in a decade of mobile work — the intent redirection chain that reached a non-exported admin activity, the OAuth implementation whose server never verified PKCE, the biometric gate that protected a token also sitting in plaintext in SharedPreferences — was found by someone reasoning about the specific application, not by ticking a box. The standard tells you where to look. It does not tell you what you will see.

A standard also **lags the platform**. Android ships behaviour changes annually. A control written against Android 11 assumptions may be irrelevant, or actively misleading, on Android 15.

And a standard **cannot rate your finding**. MASVS tells you a control was violated. Whether that violation is Critical or Informational depends on a threat model the standard knows nothing about.

> **Mental Model** Use the standard to guarantee **coverage** — that you did not forget to test an entire category. Use your own judgement to find the things the standard could not anticipate. A report that is only checklist output is a compliance artefact. A report that is only intuition is unrepeatable. You owe the client both.

### What would happen without it

If the standard vanished tomorrow, three things would degrade immediately. Clients would lose the ability to compare vendors or track improvement across years. Regulated industries — finance, healthcare, government — would lose the mapping that lets them demonstrate due diligence to auditors. And junior testers would lose the scaffolding that stops them from testing only what they already know how to test, which is the single biggest cause of shallow reports.

---

## 2. High-Level Architecture

### How the three documents relate

```mermaid
flowchart TD
    subgraph Standard["MASVS — what must be true"]
        A["MASVS-STORAGE"]
        B["MASVS-CRYPTO"]
        C["MASVS-AUTH"]
        D["MASVS-NETWORK"]
        E["MASVS-PLATFORM"]
        F["MASVS-CODE"]
        G["MASVS-RESILIENCE"]
        H["MASVS-PRIVACY"]
    end

    subgraph Weaknesses["MASWE — what goes wrong"]
        W1["Specific weakness entries<br/>e.g. sensitive data in logs"]
    end

    subgraph Guide["MASTG — how to test"]
        T1["Tests<br/>step-by-step procedures"]
        T2["Techniques<br/>reusable tooling steps"]
        T3["Tools & Apps<br/>reference material"]
        T4["Demos<br/>worked examples"]
    end

    subgraph Output["Your engagement"]
        R1["Scoped test plan"]
        R2["Findings mapped to controls"]
        R3["Report a client's auditor accepts"]
    end

    A & B & C & D & E & F & G & H --> W1
    W1 --> T1
    T1 --> T2
    T2 --> T3
    T1 --> T4
    T1 --> R1
    R1 --> R2
    R2 --> R3
```

Read the diagram top to bottom. You start from a MASVS control ("sensitive data must not be exposed through unintended mechanisms"), find the MASWE weaknesses that would violate it ("sensitive data written to the system log"), and then follow the MASTG test that tells you exactly how to check for that weakness on Android. Your engagement plan is the set of tests you selected; your report maps each finding back up the chain to the control it violates.

The upward direction is what makes a report defensible. When a client asks "why does this matter?", you can answer with a control they have already agreed to be measured against, rather than with your opinion.

### The verification levels

MASVS historically defined tiers of rigour. The current structure separates the *category* of control from the *depth* of verification you apply to it.

```mermaid
flowchart LR
    subgraph L1["Baseline"]
        A1["Applies to every app<br/>Standard security hygiene"]
    end
    subgraph L2["Defence in depth"]
        A2["Apps handling sensitive data<br/>Finance · health · identity"]
    end
    subgraph R["Resilience"]
        A3["Apps where the USER may be the attacker<br/>Anti-tamper · anti-hooking · obfuscation"]
    end

    A1 --> A2
    A2 -.->|"orthogonal, not a higher tier"| A3

    style A3 fill:#f9d0d0
```

The critical structural insight — and the one people most often get wrong — is that **resilience is not a higher security level**. It is an *orthogonal* concern. An app can be perfectly compliant with every storage, crypto, network and authentication control and have zero resilience measures, and that may be entirely correct for its threat model. Resilience controls only matter when the device owner is part of your threat model: banking, DRM, gaming, licensing.

> **Warning** Recommending obfuscation and root detection for an app whose threat model does not include a hostile user is bad advice. It costs the client engineering effort, complicates their crash reporting and support, and buys nothing. Only recommend resilience controls when you can name the adversary they defend against.

### Where each control area maps in this repository

```mermaid
flowchart LR
    S["MASVS-STORAGE"] --> S1["Ch 33 Storage"]
    S --> S2["Ch 09 App Internals"]
    C["MASVS-CRYPTO"] --> C1["Ch 34 Cryptography"]
    C --> C2["Ch 49 KeyStore"]
    A["MASVS-AUTH"] --> A1["Ch 45 OAuth"]
    A --> A2["Ch 46 Tokens"]
    A --> A3["Ch 47 Authentication"]
    A --> A4["Ch 48 Biometrics"]
    N["MASVS-NETWORK"] --> N1["Ch 35 SSL"]
    N --> N2["Ch 36 Pinning"]
    N --> N3["Ch 44 Network Config"]
    P["MASVS-PLATFORM"] --> P1["Ch 24-32 IPC & Components"]
    P --> P2["Ch 43 WebView"]
    P --> P3["Ch 23 Permissions"]
    CO["MASVS-CODE"] --> CO1["Ch 17 Libraries"]
    CO --> CO2["Ch 52 Static Analysis"]
    R["MASVS-RESILIENCE"] --> R1["Ch 37-42 Hardening"]
    R --> R2["Ch 67 Bypassing"]
    PR["MASVS-PRIVACY"] --> PR1["Ch 33 Storage"]
    PR --> PR2["Ch 23 Permissions"]
```

This is the practical value of the mapping: when a client asks for "MASVS-NETWORK coverage", you now know that means chapters 35, 36 and 44 of this repository, and you can scope the time accordingly.

---

## 3. Deep Internal Working

### The control categories, explained

Each MASVS category is a *theme*, not a checklist item. Here is what each actually asks, what a tester must produce as evidence, and where this repository teaches the underlying mechanism.

#### MASVS-STORAGE — data at rest

**What it asks:** sensitive data must not be stored where it can be recovered by another app, by someone with the device, or by a backup mechanism — and must not leak through incidental channels like logs, caches and screenshots.

**Why it exists:** the device is not a trusted environment. Phones are lost, stolen, resold, backed up to clouds, and shared. Anything written to disk should be assumed recoverable by someone eventually.

**What you must produce as evidence:** a complete inventory of what the app writes, where, and in what form — obtained by snapshotting the data directory before and after exercising every feature, not by reading the source and assuming.

**Common violations:** session tokens in plaintext `SharedPreferences`; credentials in SQLite; PII in external storage; `allowBackup="true"` on an app with sensitive local state; sensitive values passed to `Log.d`; screenshots in the recents thumbnail without `FLAG_SECURE`; WebView caches and cookies on disk.

**Chapters:** [33-Storage](../33-Storage/README.md), [09-Android-App-Internals](../09-Android-App-Internals/README.md)

#### MASVS-CRYPTO — cryptography

**What it asks:** cryptography must use current algorithms, correct modes and parameters, properly generated randomness, and keys managed so that compromise of the app's storage does not compromise the keys.

**Why it exists:** cryptography fails silently. An app using ECB mode with a hardcoded key looks exactly like an app using AES-GCM with a hardware-backed key, from the outside. Only inspection reveals the difference.

**What you must produce as evidence:** the actual algorithm, mode, key source, IV source and key storage for every cryptographic operation the app performs — obtained by hooking the JCA at runtime, not by grepping for `"AES"`.

**Common violations:** hardcoded keys; ECB mode; static or zero IVs; IV reuse under GCM; `java.util.Random` for key or token generation; MD5 or SHA-1 for integrity; a key derived from a constant; `SecretKeySpec` built from a byte array in the code, which never touches the KeyStore at all.

**Chapters:** [34-Cryptography](../34-Cryptography/README.md), [49-KeyStore](../49-KeyStore/README.md)

#### MASVS-AUTH — authentication and authorization

**What it asks:** authentication must be enforced server-side, sessions must be managed correctly, and local authentication (biometrics, PIN) must be cryptographically bound rather than decorative.

**Why it exists:** the client is attacker-controlled. Every check performed only on the device can be removed by someone with the device.

**What you must produce as evidence:** proof that the *server* enforces each authorization decision — obtained by replaying every captured request with a downgraded or absent session, not by reading the app's UI logic.

**Common violations:** an `isLoggedIn` boolean in `SharedPreferences` gating access; logout that only clears local state while the server-side session stays valid; OTP returned in the API response; a biometric prompt whose success callback is a plain boolean with no `CryptoObject`; IDOR on the backend.

**Chapters:** [45-OAuth](../45-OAuth/README.md), [46-Tokens](../46-Tokens/README.md), [47-Authentication](../47-Authentication/README.md), [48-Biometrics](../48-Biometrics/README.md)

#### MASVS-NETWORK — data in transit

**What it asks:** all network traffic must be encrypted with correctly validated TLS, and the app must not weaken validation.

**Why it exists:** mobile devices roam across untrusted networks by design — cafés, airports, hotels, cellular networks in jurisdictions with interception mandates.

**What you must produce as evidence:** a full traffic capture showing every endpoint the app contacts, including non-HTTP protocols, plus the result of deliberately presenting an invalid certificate.

**Common violations:** cleartext HTTP endpoints; an empty `checkServerTrusted`; a `HostnameVerifier` returning `true`; `onReceivedSslError` calling `handler.proceed()`; a debug trust configuration shipped to production; an expired `<pin-set>`, which silently disables pinning entirely.

**Chapters:** [35-SSL](../35-SSL/README.md), [36-CertificatePinning](../36-CertificatePinning/README.md), [44-NetworkSecurityConfig](../44-NetworkSecurityConfig/README.md)

#### MASVS-PLATFORM — platform interaction

**What it asks:** the app must use platform features safely: IPC exposed deliberately and guarded, WebViews configured safely, permissions minimal and justified.

**Why it exists:** Android is a multi-app operating system where every exposed component is reachable by every other app on the device.

**What you must produce as evidence:** an exported-component inventory and the result of invoking each one **from an unprivileged app**, not from `adb shell`.

**Common violations:** unintentionally exported components; intent redirection; SQL injection or path traversal in a `ContentProvider`; a `FileProvider` with `root-path`; `addJavascriptInterface` exposing sensitive methods; `setAllowUniversalAccessFromFileURLs(true)`; mutable `PendingIntent`s; task hijacking; over-broad permissions.

**Chapters:** [24-IPC](../24-IPC/README.md) through [32-Manifest](../32-Manifest/README.md), [43-WebView](../43-WebView/README.md), [23-Permissions](../23-Permissions/README.md)

#### MASVS-CODE — code quality and dependencies

**What it asks:** the app must be built with current tooling and dependencies, free of known vulnerable components, and must not ship debug artefacts or handle untrusted input unsafely.

**Why it exists:** most of the code in a modern app was not written by the team that ships it.

**What you must produce as evidence:** a dependency inventory with versions, obtained by fingerprinting the shipped APK when build files are unavailable.

**Common violations:** outdated libraries with known issues; `android:debuggable="true"` in release; `setWebContentsDebuggingEnabled(true)`; a shipped `<instrumentation>` tag; a mapping file included in the APK; unvalidated deserialization.

**Chapters:** [17-Libraries](../17-Libraries/README.md), [52-StaticAnalysis](../52-StaticAnalysis/README.md), [08-Build-System](../08-Build-System/README.md)

#### MASVS-RESILIENCE — defence against a hostile user

**What it asks:** where the threat model includes the device owner, the app should raise the cost of tampering, instrumentation, and reverse engineering.

**Why it exists:** for banking, payments, DRM and gaming, the person holding the device may be the adversary.

**What you must produce as evidence:** the set of protections present, the effort required to defeat each, and — critically — whether anything server-side depends on them.

**Common violations:** no obfuscation on an app with meaningful client-side logic; root detection that a single Frida hook defeats; integrity checks whose result is only used locally; reliance on Play Integrity verdicts checked on the client rather than the server.

**Chapters:** [37-RootDetection](../37-RootDetection/README.md) through [42-R8](../42-R8/README.md), [67-BypassingProtections](../67-BypassingProtections/README.md)

> **Pentester's Note** Resilience is the category where honest reporting matters most. You *will* bypass the protections — that is your job, and it proves nothing by itself. The finding is never "I bypassed root detection". The finding is either "these protections are absent or trivially defeated, and here is the business risk that creates" or "having bypassed them, here is what I found". Say which.

#### MASVS-PRIVACY — user data handling

**What it asks:** the app must minimise collection, be transparent about it, and handle user data according to stated policy and applicable law.

**Why it exists:** regulation (GDPR, CCPA and their equivalents) and platform policy now make privacy a compliance obligation, not a courtesy.

**What you must produce as evidence:** an inventory of what leaves the device, to whom, and whether the user was told — obtained from traffic capture, including third-party SDK traffic.

**Common violations:** identifiers collected without disclosure; analytics SDKs transmitting more than the privacy policy states; location collected at higher precision than needed; data shared with third parties not named in the policy; sensitive data in crash reports.

**Chapters:** [33-Storage](../33-Storage/README.md), [23-Permissions](../23-Permissions/README.md), [17-Libraries](../17-Libraries/README.md)

### Scoping an engagement against the standard

The practical question is always: given N days, what do you test?

```mermaid
flowchart TD
    A["Understand the app's<br/>threat model"] --> B{"Does the app handle<br/>sensitive data?"}
    B -->|No| C["Baseline coverage across<br/>STORAGE CRYPTO NETWORK<br/>PLATFORM CODE PRIVACY"]
    B -->|Yes| D["Defence-in-depth coverage<br/>on all categories"]
    D --> E{"Is the device owner<br/>part of the threat model?<br/>banking · DRM · gaming"}
    C --> E
    E -->|No| F["Skip RESILIENCE<br/>Note the decision in the report"]
    E -->|Yes| G["Add RESILIENCE coverage"]
    F --> H["Allocate days per category<br/>by data sensitivity"]
    G --> H
    H --> I["Write the test plan as a list of<br/>MASTG tests you will run"]
    I --> J["Record anything you<br/>consciously did NOT test"]
```

That last step is the professional one and it is almost always skipped. A report that says "we did not assess the resilience controls because the agreed threat model did not include a hostile device owner" is far more valuable than one that silently omits them, because the client can revisit the decision.

---

## 4. Source Code Walkthrough

The MAS project is itself open source, and reading it is worthwhile.

| Resource | What it contains |
| --- | --- |
| `OWASP/owasp-mastg` on GitHub | The full testing guide, tests, techniques, and demos in Markdown |
| `OWASP/owasp-masvs` on GitHub | The standard itself, plus translations |
| MASTG *Tests* | Individual, referenceable procedures with an ID you cite in reports |
| MASTG *Techniques* | Reusable tool procedures (e.g. how to bypass pinning) referenced by many tests |
| MASTG *Demos* | Worked examples against real sample apps, with expected output |
| MASTG *Apps* | The deliberately vulnerable apps, including the UnCrackable series |
| MAS Checklist | A spreadsheet mapping every MASVS control to its MASTG tests — the artefact clients actually want |

> **Under the Hood** The MASTG restructured significantly between v1 and v2, moving from long narrative chapters to atomic, individually-identified tests. If you inherit an older report citing chapter-style references, or a client's compliance team is working from an older checklist, expect the identifiers not to line up. State which version you tested against in the report's methodology section.

### Reading a MASTG test

Each test follows a consistent shape, and knowing the shape lets you consume them quickly:

1. **Overview** — what weakness this detects and why it matters
2. **Steps** — the exact procedure, usually with specific tooling
3. **Observation** — what output you should collect
4. **Evaluation** — how to decide whether the app passes or fails

The **Evaluation** section is the one to read carefully, because it is where the standard states the pass criterion. It is also where you will most often disagree with it for a specific app — and where you should say so explicitly rather than silently deviating.

---

## 5. Security Perspective

### How the standard is misused

**As a substitute for thinking.** A tester runs MobSF, maps its output to MASVS controls, and ships it. The report is structurally correct and worthless: it contains no finding that required a human.

**As a shield.** "The app is MASVS-compliant" said as though it means "the app is secure". It means the app satisfies a set of controls that a committee considered a reasonable baseline in a particular year. It says nothing about the business logic flaw in the payment flow.

**As a ceiling.** A tester stops when the checklist is complete, with two days left in the engagement, instead of spending those days on the app's actual novel functionality.

**Selectively.** Claiming coverage of a category after testing one control in it.

### How the standard genuinely helps

It stops you forgetting whole categories, which is the most common cause of a shallow report. It gives you language a client's compliance team already understands. It makes year-over-year comparison possible. It gives a junior tester a defensible structure while they build judgement. And it gives you something to point at when a client disputes that a finding matters.

### The relationship to other standards

| Standard | Relationship |
| --- | --- |
| OWASP Mobile Top 10 | The awareness-level list. Useful for communicating with executives; too coarse for testing. MASVS superseded it for actual verification work. |
| OWASP ASVS | The web/API equivalent. Use it for the app's **backend**, which is where most high-severity findings actually live. |
| PCI MPoC / PCI DSS | Payment-specific requirements. Overlaps heavily with MASVS-CRYPTO, AUTH and RESILIENCE, with additional mandatory controls. |
| NIST SP 800-163 | US federal mobile app vetting. More process-oriented. |
| ISO 27001 / SOC 2 | Organisational, not application-level. Your report becomes evidence within them. |

> **Pentester's Note** On most mobile engagements the highest-severity findings are on the **API**, not in the app. The app is a convenient way to discover the API's endpoints and expected requests. Scope ASVS coverage for the backend explicitly, or state explicitly that it was out of scope — otherwise a client will reasonably assume "you tested our mobile product" included it.

### Forensic and defensive uses

Defenders use MASVS as a design checklist during development rather than after it, which is where it delivers the most value per unit effort. A development team that reads MASVS-STORAGE before choosing where to put the session token avoids the finding entirely.

---

## 6. Reverse Engineering Perspective

The standard shapes what you look for when reading an app, and gives you a systematic sweep rather than an opportunistic one.

| While reading in JADX, look for… | Violating control |
| --- | --- |
| `SharedPreferences` / `SQLiteDatabase` writes near login code | MASVS-STORAGE |
| `SecretKeySpec`, `IvParameterSpec`, `Cipher.getInstance` | MASVS-CRYPTO |
| `new Random()` used near key or token generation | MASVS-CRYPTO |
| `checkServerTrusted` with an empty body, `HostnameVerifier` | MASVS-NETWORK |
| `onReceivedSslError` calling `proceed()` | MASVS-NETWORK |
| `addJavascriptInterface`, `setAllowUniversalAccessFromFileURLs` | MASVS-PLATFORM |
| `getIntent().getParcelableExtra(...)` passed to `startActivity` | MASVS-PLATFORM |
| `PendingIntent.getActivity` without `FLAG_IMMUTABLE` | MASVS-PLATFORM |
| `onAuthenticationSucceeded` with no `CryptoObject` | MASVS-AUTH |
| `isLoggedIn` boolean read from preferences | MASVS-AUTH |
| `Log.d`/`Log.v` with variables named token, key, password | MASVS-STORAGE / PRIVACY |
| Absence of any name mangling in a release build | MASVS-RESILIENCE |
| Known-vulnerable library versions in `strings` or class signatures | MASVS-CODE |

Running that table as a search list against a decompiled app is a solid first hour, and it maps every hit directly to a control.

---

## 7. Dynamic Analysis

The MASTG's practical value is that most controls can only be verified at runtime. Static reading tells you what the code *can* do; only execution tells you what it *does*.

### A control-driven dynamic pass

```bash
# host — MASVS-STORAGE: snapshot, exercise, snapshot, diff
adb shell "su -c 'tar czf /sdcard/before.tgz -C /data/data/$PKG .'"
# ...log in, use every feature...
adb shell "su -c 'tar czf /sdcard/after.tgz -C /data/data/$PKG .'"
adb pull /sdcard/before.tgz && adb pull /sdcard/after.tgz
mkdir -p b a && tar xzf before.tgz -C b && tar xzf after.tgz -C a && diff -rq b a
```

```bash
# host — MASVS-STORAGE / PRIVACY: log leakage during the same session
adb logcat -c
adb logcat --pid=$(adb shell pidof -s $PKG) -v threadtime \
  | grep -iE "token|password|secret|key|auth|session|jwt|email|phone"
```

```bash
# host — MASVS-CRYPTO: what cryptography actually runs
frida -U -f $PKG -l ../34-Cryptography/scripts/frida-jca-universal-hook.js
```

```bash
# host — MASVS-PLATFORM: exported surface, exercised from an unprivileged context
adb shell dumpsys package $PKG | grep -n "exported=true"
# then invoke each from a test app, NOT from adb shell — see section 11
```

```bash
# host — MASVS-NETWORK: full capture including non-HTTP
adb shell "su -c 'tcpdump -i any -s 0 -w /sdcard/cap.pcap'" &
# ...exercise the app...
adb pull /sdcard/cap.pcap && wireshark cap.pcap
```

Each command produces the *evidence* a control requires, not merely an opinion about it. That distinction is what makes a report defensible.

---

## 8. Static Analysis

Static analysis maps cleanly onto the categories, and the triage sweep in [52-StaticAnalysis](../52-StaticAnalysis/README.md) can be organised by control:

| Artefact | Controls it informs |
| --- | --- |
| `AndroidManifest.xml` | PLATFORM, CODE, STORAGE (`allowBackup`), NETWORK (`usesCleartextTraffic`) |
| `network_security_config.xml` | NETWORK |
| `res/values/strings.xml`, `assets/` | CRYPTO, CODE (embedded secrets) |
| Gradle files, when available | CODE (dependencies), RESILIENCE (`minifyEnabled`) |
| `classes*.dex` | all categories |
| `lib/*/*.so` | CRYPTO, RESILIENCE, CODE |
| `META-INF/` signature block | CODE (signing scheme), RESILIENCE |
| `mapping.txt` if present | RESILIENCE (a finding in itself) |

> **Warning** Automated tools that claim to "check MASVS compliance" produce a mapping, not a verdict. A tool cannot determine whether the data an app stores is *sensitive*, which is the entire question for MASVS-STORAGE. Treat automated MASVS mapping as a coverage tracker and nothing more. See [55-MobSF](../55-MobSF/README.md) for the false-positive discussion.

---

## 9. Examples

### Simple — using the checklist to scope

A client asks for a three-day assessment of an internal expense-reporting app. No payments, no sensitive personal data beyond names and receipts, corporate-managed devices.

Reasoning: the device owner is an employee on a managed device, not an adversary, so RESILIENCE is out of scope — and you say so in the report. Baseline coverage across STORAGE, CRYPTO, NETWORK, PLATFORM, CODE and PRIVACY. Weight the days towards PLATFORM (it is an internal app, likely with rough IPC hygiene) and AUTH (it talks to an internal API).

### Intermediate — mapping a finding

You find that the app writes the OAuth refresh token to `SharedPreferences` in plaintext.

```markdown
**Finding:** Refresh token stored unencrypted in SharedPreferences
**MASVS:** MASVS-STORAGE-1 (sensitive data must not be stored unprotected)
**MASWE:** the corresponding weakness entry for insecure local storage of credentials
**MASTG:** the test covering local storage of sensitive data on Android
**Severity:** Medium — requires device access or root, but the refresh token has a 30-day
  lifetime and no device binding, so it yields persistent account access from any device.
**Evidence:** /data/data/com.example/shared_prefs/auth.xml, key "refresh_token"
```

the severity argument does the real work. The control violation is a fact; the severity comes from the token's lifetime and the absence of device binding, which no standard could have told you.

### Advanced — where the standard is silent

You discover that the app's server accepts an OAuth authorization code exchange **without** the PKCE `code_verifier`, even though the app always sends one. No MASVS control states "the authorization server must reject requests lacking a verifier" — it is a server-side behaviour, and the app is technically doing everything right.

The finding is real and serious: PKCE provides no protection whatsoever if the server does not enforce it, so an attacker who intercepts an authorization code can redeem it.

Report it under MASVS-AUTH as the closest fit, state plainly that it is a server-side control outside the strict letter of the mobile standard, and cross-reference OWASP ASVS and RFC 7636. **Do not drop a real finding because it does not map cleanly.** A note in the report explaining the gap is more professional than silence.

### Real application — a full engagement plan

Ten days on a retail banking app.

| Days | Focus | Categories |
| --- | --- | --- |
| 1 | Recon, static triage, manifest audit, environment setup | CODE, PLATFORM |
| 2 | Storage sweep across full feature exercise | STORAGE, PRIVACY |
| 3 | Interception setup, pinning bypass, full traffic capture | NETWORK, RESILIENCE |
| 4–5 | Authentication, session, OAuth, token handling, biometrics | AUTH |
| 6 | Cryptography and KeyStore audit via runtime hooks | CRYPTO |
| 7 | IPC and component surface, from a test app | PLATFORM |
| 8 | Backend authorization testing across every captured endpoint | AUTH (+ASVS) |
| 9 | Resilience assessment and native code review | RESILIENCE |
| 10 | Verification, severity review, reporting | — |

Day 8 is deliberately a full day, because it is reliably where the highest-severity findings are.

### Enterprise — programme-level use

A large organisation with forty mobile apps does not want forty independent reports; it wants to know where its systemic weaknesses are.

Test every app against the same subset of controls, record pass/fail per control per app, and produce a heatmap. What emerges is almost always a small number of *systemic* issues — a shared internal networking library with weak TLS defaults, an internal SDK that logs verbosely, a copy-pasted authentication pattern. Fixing the shared component fixes twenty apps at once.

> **Mental Model** At programme scale, the standard's real value is not per-app assurance. It is that a **consistent measurement across many apps reveals the shared causes**, which is where remediation effort actually pays off.

---

## 10. Common Interview Questions

### Beginner

**Q: What is the difference between MASVS and MASTG?** MASVS is the standard stating what must be true; MASTG is the guide explaining how to test it. MASVS defines requirements, MASTG defines procedures. MASWE catalogues the specific weaknesses that violate the requirements.

**Q: What are the MASVS control categories?** Storage, Crypto, Auth, Network, Platform, Code, Resilience and Privacy. Be able to give a one-sentence description and an example violation for each.

**Q: Is the OWASP Mobile Top 10 the same thing?** No. The Top 10 is an awareness list, useful for communicating risk categories to non-specialists. MASVS is a verification standard used for actual testing. They serve different audiences.

### Intermediate

**Q: An app has no obfuscation and no root detection. Is that a MASVS failure?** Only if the threat model includes a hostile device owner. Resilience controls are orthogonal to the other categories, not a higher tier. For an internal enterprise app on managed devices, recommending them is bad advice — it costs engineering effort and buys nothing. State the threat model in your report and justify the scoping decision either way.

**Q: How would you handle a real finding that does not map to any MASVS control?** Report it anyway, under the closest category, and state explicitly that it falls outside the strict letter of the standard. Cross-reference another standard where one fits — ASVS for backend issues, an RFC for protocol issues. Dropping a real finding because of a taxonomy gap is a failure of judgement, not of rigour.

**Q: A client says "make us MASVS compliant". What is your response?** Clarify what they actually need. Compliance with which categories, at what depth, and against which threat model? And be honest that satisfying the controls is a floor, not a guarantee of security — business logic flaws and novel attack chains live outside any checklist.

### Senior

**Q: Where does MASVS mislead a tester, and how do you compensate?** Several places. It cannot rate severity, because it knows nothing about the threat model — so you must supply that reasoning yourself. It lags platform changes, so a control may be irrelevant on current Android. It says little about backend authorization, which is where most high-severity mobile findings actually live. And it can create a false sense of completion that stops a tester from investigating the app's novel functionality. Compensate by treating it as a coverage guarantee, scoping ASVS for the backend explicitly, and reserving deliberate unstructured time for the application's actual business logic.

**Q: How would you use MASVS across a portfolio of forty apps?** Consistent per-control measurement across all apps, producing a heatmap rather than forty reports. The value is identifying systemic causes — a shared library, an internal SDK, a copy-pasted pattern — because fixing the shared component remediates many apps at once. Also track control pass rates over time as a programme health metric.

### Staff Engineer

**Q: Design a process that embeds MASVS into a development lifecycle rather than bolting it on.** Expect: MASVS-derived requirements in the definition of done for relevant features; automated checks in CI for the mechanically checkable controls (manifest flags, cleartext config, dependency versions, `minifyEnabled`); a threat-model review at design time that decides the resilience scoping once, at the product level; secure defaults provided as internal libraries so developers get compliance without thinking about it; and periodic deep manual assessment for the controls automation cannot judge — which is most of the important ones.

**Q: Argue against over-reliance on the standard.** The controls describe known failure modes. Every novel attack, by definition, is not in the list. An organisation optimising purely for control pass rates will systematically underinvest in the adversarial thinking that finds novel issues, and will get a false assurance signal. The standard should be the floor of the assurance programme and never its ceiling.

### Principal Engineer

**Q: MASVS controls are largely binary. Real risk is continuous. How would you reconcile that?** A strong answer discusses that binary controls exist because they are auditable and comparable, and that the loss of nuance is the price of those properties. It proposes layering a risk model on top — weighting control failures by data sensitivity, exposure and compensating controls — while keeping the underlying binary measurement intact so comparability survives. It acknowledges the failure mode of any weighted model: the weights become the thing people game.

**Q: What would you change about the standard?** Reasonable answers include: stronger and more explicit treatment of backend authorization, since that is where the severe findings concentrate; faster tracking of platform behaviour changes; clearer guidance on scoping resilience by threat model rather than leaving it as an implicit judgement; and explicit acknowledgement in the document itself that the standard is a floor. A good answer also notes that OWASP is volunteer-driven and that "someone should" is not a plan — contributing is.

---

## 11. Common Mistakes

### Developer mistakes

- Treating MASVS as a post-hoc audit rather than a design input, so violations are discovered when they are expensive to fix.
- Implementing resilience controls (obfuscation, root detection) while leaving baseline controls (plaintext token storage) unaddressed — hardening the door of an unlocked building.
- Assuming a control is satisfied because a library claims it. "We use EncryptedSharedPreferences" means nothing if the sensitive value is also written to a plain preferences file elsewhere.
- Reading the control text without reading the *evaluation* criterion in the corresponding test.

### Pentester mistakes

- **Reporting checklist output as an assessment.** If every finding came from a tool mapped to a control, you have produced a compliance artefact, not a security assessment.
- **Stopping when the checklist is complete** while engagement days remain.
- **Claiming category coverage after testing one control in it.**
- **Reproducing platform findings only from ****`adb shell`****.** `shell` is UID 2000 with developer privileges an app does not have. A MASVS-PLATFORM finding requires reproduction from an unprivileged app UID. This is the single most common false positive in mobile reports.
- **Recommending resilience controls without naming the adversary** they defend against.
- **Dropping a real finding because it does not map cleanly** to a control.
- **Not stating which version of MASVS/MASTG you tested against**, making the report non-reproducible once the standard moves.
- **Not recording what you deliberately did not test.**

### Reverse engineer mistakes

- Concluding a control is satisfied from static reading alone. The code path you read may never execute; the one that does may be in a native library.
- Assuming an unused vulnerable code path is not a finding — it may be reachable through a component you have not enumerated.
- Missing that a value found encrypted on disk is plaintext in memory, and reporting the storage control as satisfied.

---

## 12. Hands-on Labs

Full lab material lives in [`labs/`](labs/).

| Lab | Objective | Difficulty |
| --- | --- | --- |
| Lab 01 — Build the checklist | Take the current MAS Checklist and produce a scoped test plan for a given app and threat model, justifying every inclusion and exclusion | Beginner |
| Lab 02 — Map a known app | Run a full MASVS-mapped assessment against a deliberately vulnerable app (OVAA or InsecureBankv2) and produce a control-by-control result table | Intermediate |
| Lab 03 — Find the gap | Deliberately locate one real finding in a target app that does *not* map cleanly to any MASVS control, and write it up defensibly | Advanced |
| Lab 04 — Portfolio heatmap | Assess three different vulnerable apps against the same control subset and produce a heatmap identifying systemic themes | Advanced |

**Assignment.** Take a report you have written previously — or a public sample report — and map every finding to a MASVS control. Then answer two questions honestly: which categories did you not cover at all, and which findings did you produce that no checklist would have led you to? The first tells you your blind spots; the second tells you your actual value.

---

## 13. Summary

### Key points

- MASVS states what must be true, MASTG explains how to test it, MASWE catalogues the weaknesses.
- The categories are Storage, Crypto, Auth, Network, Platform, Code, Resilience and Privacy.
- **Resilience is orthogonal, not a higher tier.** It applies only when the device owner is part of the threat model.
- The standard guarantees **coverage**; it does not produce **insight**. You must supply the second.
- The standard cannot assign severity, because severity depends on a threat model the standard does not know.
- Most high-severity mobile findings are on the **backend**. Scope ASVS for it explicitly or state that it is out of scope.
- Reproduce every MASVS-PLATFORM finding from an unprivileged app UID, never from `adb shell` alone.
- Record what you deliberately did not test, and why.
- State which version of the standard you tested against.

### Mind map

```mermaid
mindmap
  root((OWASP MAS))
    The three documents
      MASVS — what must be true
      MASWE — what goes wrong
      MASTG — how to test it
      MAS Checklist — the client artefact
    Categories
      STORAGE — data at rest
      CRYPTO — algorithms and keys
      AUTH — sessions and local auth
      NETWORK — data in transit
      PLATFORM — IPC and WebView
      CODE — dependencies and build
      RESILIENCE — hostile user only
      PRIVACY — collection and disclosure
    Scoping
      Start from the threat model
      Sensitive data raises depth
      Hostile owner adds resilience
      Write the plan as MASTG tests
      Record what you excluded
    Value
      Guarantees coverage
      Shared language with auditors
      Year over year comparison
      Scaffolding for juniors
      Portfolio heatmaps find systemic causes
    Limits
      Cannot assign severity
      Lags platform changes
      Weak on backend authorization
      A floor never a ceiling
      Cannot judge what is sensitive
    Traps
      Checklist output is not an assessment
      Stopping when the list ends
      shell is not an app
      Resilience without a named adversary
      Dropping unmappable real findings
```

### Condensed cheat sheet

| Category | Test it by | Chapters |
| --- | --- | --- |
| STORAGE | Data-dir diff across a full feature exercise; log sweep | [33](../33-Storage/README.md) |
| CRYPTO | Runtime JCA hook; key property dump | [34](../34-Cryptography/README.md), [49](../49-KeyStore/README.md) |
| AUTH | Replay every endpoint with a downgraded session; check CryptoObject | [45](../45-OAuth/README.md)–[48](../48-Biometrics/README.md) |
| NETWORK | Full capture; present an invalid certificate | [35](../35-SSL/README.md), [36](../36-CertificatePinning/README.md), [44](../44-NetworkSecurityConfig/README.md) |
| PLATFORM | Invoke every exported component from an unprivileged app | [24](../24-IPC/README.md)–[32](../32-Manifest/README.md), [43](../43-WebView/README.md) |
| CODE | Dependency fingerprinting; debug artefact sweep | [17](../17-Libraries/README.md), [52](../52-StaticAnalysis/README.md) |
| RESILIENCE | Enumerate protections; measure bypass cost | [37](../37-RootDetection/README.md)–[42](../42-R8/README.md), [67](../67-BypassingProtections/README.md) |
| PRIVACY | Traffic inventory including third-party SDKs | [17](../17-Libraries/README.md), [23](../23-Permissions/README.md) |

### Quick revision

- What is the difference between MASVS, MASWE and MASTG?
- Name the eight control categories.
- Why is RESILIENCE not a higher security level?
- What can the standard not tell you about a finding you have confirmed?
- Where do most high-severity mobile findings actually live, and which standard covers that?
- Why must a MASVS-PLATFORM finding be reproduced from an app rather than from `adb shell`?
- What should a report say about categories you chose not to test?

---

## 14. References

### Primary sources

- OWASP MAS project — [https://mas.owasp.org/](https://mas.owasp.org/)
- OWASP MASVS — [https://mas.owasp.org/MASVS/](https://mas.owasp.org/MASVS/)
- OWASP MASTG — [https://mas.owasp.org/MASTG/](https://mas.owasp.org/MASTG/)
- OWASP MASWE — [https://mas.owasp.org/MASWE/](https://mas.owasp.org/MASWE/)
- MAS Checklist — [https://mas.owasp.org/checklists/](https://mas.owasp.org/checklists/)
- MASTG GitHub repository — [https://github.com/OWASP/owasp-mastg](https://github.com/OWASP/owasp-mastg)
- MASVS GitHub repository — [https://github.com/OWASP/owasp-masvs](https://github.com/OWASP/owasp-masvs)

### Adjacent standards

- OWASP ASVS (for the backend) — [https://owasp.org/www-project-application-security-verification-standard/](https://owasp.org/www-project-application-security-verification-standard/)
- OWASP Mobile Top 10 — [https://owasp.org/www-project-mobile-top-10/](https://owasp.org/www-project-mobile-top-10/)
- NIST SP 800-163 Rev.1, Vetting the Security of Mobile Applications — [https://csrc.nist.gov/pubs/sp/800/163/r1/final](https://csrc.nist.gov/pubs/sp/800/163/r1/final)
- PCI Mobile Payments on COTS — [https://www.pcisecuritystandards.org/](https://www.pcisecuritystandards.org/)
- FIRST CVSS v3.1 — [https://www.first.org/cvss/v3-1/specification-document](https://www.first.org/cvss/v3-1/specification-document)

### Android documentation

- App security best practices — [https://developer.android.com/privacy-and-security/security-tips](https://developer.android.com/privacy-and-security/security-tips)
- Android security overview — [https://source.android.com/docs/security](https://source.android.com/docs/security)
- Behaviour changes by release — [https://developer.android.com/about/versions](https://developer.android.com/about/versions)

### Related chapters

- [51-DynamicAnalysis](../51-DynamicAnalysis/README.md) — the methodology behind the runtime tests
- [52-StaticAnalysis](../52-StaticAnalysis/README.md) — the methodology behind the static tests
- [55-MobSF](../55-MobSF/README.md) — automated mapping and its false positives
- [72-RealWorldFindings](../72-RealWorldFindings/README.md) — findings written up against these controls
- [80-Appendix](../80-Appendix/README.md) — severity rubric and report templates

---

## 📄 Cheat Sheet

# 71 — OWASP MAS · Cheat Sheet

Printable. Tables only. The condensed version lives in [README §13](README.md#13-summary); **this is the full version** — every category with every control, the identifier schemes, the citation forms, the retired-identifier problem, and a finding-to-control lookup sized for a report write-up.

> **Provenance.** Control *titles* below are paraphrases written for testers, not quotations of the standard. Identifier **prefixes** and **structure** are stable and safe to rely on. Before any identifier reaches a client report, resolve it at [https://mas.owasp.org/](https://mas.owasp.org/) and record the document version you resolved it against — see [Citation forms](#5-citation-forms) and [Retired identifiers](#6-retired-identifiers-and-how-to-survive-them).

---

## 1. The four artefacts

| Artefact | Answers | Shape | You use it to |
| --- | --- | --- | --- |
| **MASVS** | *What must be true?* | 8 category groups, \~two dozen controls, one page each | Scope, and give a finding a control to violate |
| **MASWE** | *What specifically goes wrong?* | Numbered weakness entries grouped under MASVS categories | Name the failure precisely, between the control and the test |
| **MASTG** | *How do I test it?* | Tests, Techniques, Tools, Apps, Demos, Best Practices | Produce evidence; hand a junior a procedure |
| **MAS Checklist** | *Did we cover everything?* | Spreadsheet joining controls to tests | Scope tracking, and the deliverable a compliance team asks for |

| Direction | Chain |
| --- | --- |
| Planning (top-down) | MASVS control → MASWE weaknesses → MASTG tests → your test plan |
| Reporting (bottom-up) | Observation → evidence → MASWE weakness → MASVS control → business impact |

---

## 2. MASVS categories at a glance

| Category | One line | Applies when | Evidence type | Repo chapters |
| --- | --- | --- | --- | --- |
| **MASVS-STORAGE** | Data at rest, plus incidental leakage | Always | Filesystem diff + log capture | `33-Storage`, [09](../09-Android-App-Internals/README.md), [21](../21-App-Sandbox/README.md) |
| **MASVS-CRYPTO** | Algorithms, modes, keys, randomness | Any app that encrypts, signs or hashes | Runtime JCA trace | [34](../34-Cryptography/README.md), [49](../49-KeyStore/README.md) |
| **MASVS-AUTH** | Server-enforced authN/authZ, local auth binding | Any app with accounts | Replayed requests with downgraded session | [45](../45-OAuth/README.md), `46-Tokens`, `47-Authentication`, `48-Biometrics` |
| **MASVS-NETWORK** | Transport security and endpoint identity | Always | Full capture + deliberate bad certificate | `35-SSL`, `36-CertificatePinning`, `44-NetworkSecurityConfig` |
| **MASVS-PLATFORM** | IPC, WebView, UI surfaces | Always | Invocation **from an unprivileged app** | [24](../24-IPC/README.md), [27](../27-ContentProviders/README.md), [32](../32-Manifest/README.md), `43-WebView` |
| **MASVS-CODE** | Platform version, updates, dependencies, input handling | Always | Dependency inventory with versions | [17](../17-Libraries/README.md), [08](../08-Build-System/README.md), `52-StaticAnalysis` |
| **MASVS-RESILIENCE** | Cost of tamper, hooking, static and dynamic RE | **Only** when the device owner is in the threat model | Protection inventory + measured bypass cost | [37](../37-RootDetection/README.md), [40](../40-Obfuscation/README.md), `38`, `39`, `41`, `42`, `67` |
| **MASVS-PRIVACY** | Minimisation, non-identification, transparency, control | Any app touching user data (i.e. all of them) | Egress inventory incl. third-party SDKs | `23-Permissions`, [17](../17-Libraries/README.md), `33-Storage` |

---

## 3. Every control, and what it actually requires

Eight groups. The **Requires in practice** column is the operative one: it is what you must be able to say you did before you claim the control was assessed.

### MASVS-STORAGE

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| STORAGE-1 | Sensitive data is stored securely | Enumerate every write to the private data dir, shared storage, KeyStore and any SDK cache; classify each value | Session token in plain `shared_prefs` |
| STORAGE-2 | Sensitive data does not leak by unintended channels | Logs, IPC, clipboard, backups, recents thumbnail, crash reporters, WebView cache, autofill | `Log.d(TAG, "token=" + t)` in a release build |

### MASVS-CRYPTO

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| CRYPTO-1 | Strong, correctly-used cryptography | Algorithm, mode, padding, IV source and reuse, and RNG for every operation — captured at runtime | AES/ECB; static IV; `java.util.Random` |
| CRYPTO-2 | Sound key management | Where each key is generated, stored, and what protects it; hardware backing; `setUserAuthenticationRequired` | `SecretKeySpec` over a hardcoded byte array |

### MASVS-AUTH

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| AUTH-1 | Secure authN/authZ protocols, enforced server-side | Replay every captured endpoint unauthenticated, and as a lower-privileged user | IDOR; authorization decided in the UI |
| AUTH-2 | Local authentication done properly | Biometric/PIN result must gate a `CryptoObject`-backed key operation, not a boolean | `onAuthenticationSucceeded` sets `unlocked = true` |
| AUTH-3 | Sensitive operations get additional authentication | Step-up auth on payment, transfer, credential change, export | Step-up prompt shown client-side only |

### MASVS-NETWORK

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| NETWORK-1 | All traffic secured to current best practice | Full capture including non-HTTP; present expired/self-signed/wrong-host certificates and record each result | Empty `checkServerTrusted`; `usesCleartextTraffic` |
| NETWORK-2 | Identity pinning for developer-controlled endpoints | Which endpoints are pinned, by what mechanism, with what expiry and backup pin | Expired `<pin-set>` — silently no pinning at all |

### MASVS-PLATFORM

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| PLATFORM-1 | IPC used securely | Full exported inventory; invoke each **from an unprivileged app UID** | Exported provider; intent redirection; mutable `PendingIntent` |
| PLATFORM-2 | WebViews used securely | Every `WebView` config: JS, file access, universal access, JS bridges, content debug | `addJavascriptInterface`  • attacker-controlled URL |
| PLATFORM-3 | The user interface used securely | Overlay handling, screenshot/recents, clipboard, keyboard, deep-link consent | No `FLAG_SECURE` on a screen displaying an OTP |

### MASVS-CODE

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| CODE-1 | An up-to-date platform version is required | `minSdk`, `targetSdk`, and every legacy behaviour a low value re-enables | `targetSdk` 27 in 2026 — cleartext, implicit export, legacy storage |
| CODE-2 | The app can enforce its own update | Is there a version gate, and is it enforced by the **server**? | Update prompt dismissible; server serves old clients forever |
| CODE-3 | No components with known vulnerabilities | Dependency inventory with versions, fingerprinted from the APK when Gradle files are absent | Ancient bundled HTTP or image-parsing library |
| CODE-4 | Untrusted input validated and sanitised | Every entry point: intents, deep links, provider args, WebView messages, push payloads, files | Path traversal in a provider `openFile` |

### MASVS-RESILIENCE

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| RESILIENCE-1 | Platform integrity is validated | Root/bootloader/attestation checks — and whether the **server** consumes the verdict | Play Integrity verdict checked on the client |
| RESILIENCE-2 | Anti-tampering | Signature/DEX/native integrity checks; measure how many and how deep | Single signature check, one Frida hook defeats it |
| RESILIENCE-3 | Anti-static-analysis | Name mangling, string/class encryption, native packing; measure what survives `jadx` | Release build with full symbol names |
| RESILIENCE-4 | Anti-dynamic-analysis | Debugger, emulator, hooking-framework and memory-tamper detection | No detection at all, or one that only logs |

### MASVS-PRIVACY

| Control | Titled, roughly | Requires in practice | Typical failure |
| --- | --- | --- | --- |
| PRIVACY-1 | Minimise access to sensitive data and resources | Permission-by-permission justification against actual code use | `QUERY_ALL_PACKAGES` requested and never used |
| PRIVACY-2 | Prevent identification of the user | Which identifiers are collected/derived; resettable vs permanent; cross-SDK linkage | SSAID or hardware ID joined to an account ID |
| PRIVACY-3 | Transparency about collection and use | Compare captured egress against the published privacy policy, line by line | SDK transmits contacts; policy never mentions it |
| PRIVACY-4 | User control over their data | Delete/export/opt-out paths exist and actually work end to end | "Delete account" clears local state only |

---

## 4. Identifier schemes

| Prefix | Names | Stable? | Where it appears in your work |
| --- | --- | --- | --- |
| `MASVS-<CATEGORY>` | A control group | Yes | Scope statement, finding header |
| `MASVS-<CATEGORY>-<n>` | An individual control | Yes within a major version | Finding header, coverage table |
| `MASWE-<nnnn>` | A specific weakness | Numbered; entries added over time | The "what went wrong" line of a finding |
| `MASTG-TEST-<nnnn>` | A test procedure | **Renumbered between v1 and v2** | Methodology; steps-to-reproduce provenance |
| `MASTG-TECH-<nnnn>` | A reusable technique (e.g. bypassing pinning) | v2 onward | Methodology appendix |
| `MASTG-TOOL-<nnnn>` | A tool reference page | v2 onward | Tooling appendix |
| `MASTG-APP-<nnnn>` | A deliberately vulnerable / demo app | v2 onward | Lab material, training plans |
| `MASTG-DEMO-<nnnn>` | A worked example with expected output | v2 onward | Sanity-checking your own procedure |
| `MASTG-BEST-<nnnn>` | A best-practice/remediation page | v2 onward | Remediation section of a finding |
| `MSTG-<CATEGORY>-<n>` | **Retired** v1 requirement ID | No — do not use for new work | Only when reading historical reports |

> **Never type a four-digit ID from memory.** Numbers are assigned by the project and change across restructures. Resolve every one on the site or in the GitHub repository at the time of writing, and record the version.

---

## 5. Citation forms

| Situation | Write this | Not this |
| --- | --- | --- |
| Finding maps to a control cleanly | `MASVS-STORAGE-1` plus the MASTG test ID you actually followed | `OWASP MASVS` |
| You are unsure of the exact test number | Name the category and describe the procedure in one clause | An invented `MASTG-TEST-0123` |
| Standard version matters (it always does) | "Assessed against MASVS v2.x and MASTG v2.x, resolved 2026-08-05" | "Assessed against OWASP" |
| Finding has no clean control | Closest category + one sentence saying it falls outside the letter of the standard + an external anchor (RFC, ASVS) | Silently forcing it into a control |
| A control is out of scope | "MASVS-RESILIENCE not assessed: agreed threat model excludes a hostile device owner" | Omitting the category |
| Reading an old report | "cited as `MSTG-STORAGE-2` under MASVS v1; the equivalent area is MASVS-STORAGE" | Assuming the number still resolves |

**Minimum viable finding header:**

| Field | Example |
| --- | --- |
| Severity | High — argued from threat model, not from the control |
| MASVS | `MASVS-STORAGE-1` |
| MASWE | the weakness entry, resolved and pasted |
| MASTG | the test you followed, resolved and pasted |
| Standard version | MASVS v2.x / MASTG v2.x, resolved *date* |
| Affected build | package, versionName, versionCode, APK SHA-256 |
| Device | model, build fingerprint, patch level |

Severity and the rest of the finding body belong to [80-Appendix §5 and §6](../80-Appendix/README.md#5-severity-cvss-and-business-impact) — do not restage them here.

---

## 6. Retired identifiers, and how to survive them

| Fact | Consequence for you |
| --- | --- |
| v1 requirement IDs were `MSTG-<CATEGORY>-<n>`; v2 controls are `MASVS-<CATEGORY>-<n>` | A v1 ID pasted into a modern search resolves to nothing, or worse, to a different control |
| v1 had an **ARCH** group (architecture, design, threat modelling). v2 has no ARCH category | Historical ARCH findings must be re-homed by *meaning*, usually into CODE, PRIVACY or the report's methodology section |
| v1 defined verification levels **L1 / L2 / R** inside the standard; v2 removed them from the standard body | "L2 compliant" is a v1 sentence. If a client says it, ask what they mean before agreeing |
| MASTG v1 was narrative chapters; v2 is atomic `MASTG-TEST-<nnnn>` pages, renumbered | A v1 test reference does not map one-to-one; some v1 tests split, some merged |
| Counts of controls per category changed between major versions | Never state "we tested all N controls" without naming the version |

**Reading a historical assessment — the four-step drill:**

| Step | Do |
| --- | --- |
| 1 | Find the version statement. If there is none, date the report and infer; say you inferred |
| 2 | Translate by **category**, never by number. `MSTG-STORAGE-*` is the STORAGE area; that is all you may safely conclude |
| 3 | Re-read the finding text. The meaning is authoritative; the identifier is a pointer that has rotted |
| 4 | In your own report write both: "previously reported as MSTG-…; assessed here as MASVS-…" |

---

## 7. Levels, profiles and depth

| Concept | Where it lives | What it actually controls |
| --- | --- | --- |
| L1 (baseline) | MASVS v1; carried on in checklist/profile form | Which controls are in scope at all |
| L2 (defence in depth) | MASVS v1; ditto | Adds controls for apps handling sensitive data |
| R (resilience) | MASVS v1; MASVS-RESILIENCE in v2 | **Orthogonal.** Applies only when the device owner is the adversary |
| Depth of verification | Your scope statement, not the standard | How hard you look at a control that is in scope |

| Question | Answer that survives review |
| --- | --- |
| "Are we L1 or L2?" | "Which data does the app handle?" — the data decides, not the label |
| "Do we need R?" | "Name the adversary you want it to stop." No name, no R |
| "Is the control in scope?" | It is in scope if a failure of it would matter under the agreed threat model |
| "Did you test every control?" | Say exactly which, and list the exclusions with reasons |

---

## 8. Finding → control lookup

For report write-up. Find the finding, take the category, then resolve the exact control and test IDs on the site before pasting them. Chapter column is where the *technique* is taught — chapter 71 owns the mapping, not the method.

### Storage and leakage

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| Session/refresh token in plaintext `SharedPreferences` | STORAGE | STORAGE-1 | `33-Storage` |
| Credentials or PII in an unencrypted SQLite database | STORAGE | STORAGE-1 | `33-Storage` |
| Sensitive files on shared/external storage | STORAGE | STORAGE-1 | `33-Storage`, [21](../21-App-Sandbox/README.md) |
| `android:allowBackup="true"` with sensitive local state | STORAGE | STORAGE-1 | [32](../32-Manifest/README.md) |
| Secrets in `Log.d` / `Log.v` / crash reports | STORAGE (+ PRIVACY) | STORAGE-2 | `33-Storage` |
| Sensitive screen in recents thumbnail (no `FLAG_SECURE`) | PLATFORM (+ STORAGE) | PLATFORM-3 | `33-Storage` |
| Sensitive value left on the clipboard | PLATFORM (+ STORAGE) | PLATFORM-3 / STORAGE-2 | `33-Storage` |
| WebView cache / cookie DB retains authenticated content | STORAGE | STORAGE-2 | `43-WebView` |
| Key material recoverable from memory long after use | STORAGE / CRYPTO | STORAGE-1 / CRYPTO-2 | [49](../49-KeyStore/README.md) |

### Cryptography

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| Hardcoded symmetric key in DEX or `.so` | CRYPTO | CRYPTO-2 | [34](../34-Cryptography/README.md) |
| `AES/ECB/*` | CRYPTO | CRYPTO-1 | [34](../34-Cryptography/README.md) |
| Static or all-zero IV; IV reuse under GCM | CRYPTO | CRYPTO-1 | [34](../34-Cryptography/README.md) |
| `java.util.Random` for key, token or nonce | CRYPTO | CRYPTO-1 | [34](../34-Cryptography/README.md) |
| MD5 / SHA-1 used for integrity or signatures | CRYPTO | CRYPTO-1 | [34](../34-Cryptography/README.md) |
| Key derived from a constant or device-guessable value | CRYPTO | CRYPTO-2 | [34](../34-Cryptography/README.md) |
| KeyStore key without `setUserAuthenticationRequired` where the design implies it | CRYPTO (+ AUTH) | CRYPTO-2 / AUTH-2 | [49](../49-KeyStore/README.md) |
| Software key where hardware backing was available and warranted | CRYPTO | CRYPTO-2 | [49](../49-KeyStore/README.md) |

### Authentication and authorization

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| IDOR / missing server-side object authorization | AUTH | AUTH-1 | `47-Authentication` (+ OWASP ASVS) |
| `isLoggedIn` boolean in preferences gating access | AUTH | AUTH-1 | `47-Authentication` |
| Logout clears local state; server session stays valid | AUTH | AUTH-1 | `46-Tokens` |
| OTP or password returned in an API response | AUTH | AUTH-1 | `47-Authentication` |
| Biometric success is a boolean, no `CryptoObject` | AUTH | AUTH-2 | `48-Biometrics` |
| No step-up authentication on a money movement | AUTH | AUTH-3 | `47-Authentication` |
| JWT with no expiry, or `alg: none` accepted | AUTH | AUTH-1 | `46-Tokens` |
| PKCE sent by the app but not enforced by the server | AUTH (imperfect fit — see §9) | AUTH-1 | [45](../45-OAuth/README.md) |

### Network

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| Cleartext HTTP endpoint in use | NETWORK | NETWORK-1 | `44-NetworkSecurityConfig` |
| `checkServerTrusted` empty / all-trusting `TrustManager` | NETWORK | NETWORK-1 | `35-SSL` |
| `HostnameVerifier` returning `true` | NETWORK | NETWORK-1 | `35-SSL` |
| `onReceivedSslError` → `handler.proceed()` | NETWORK (+ PLATFORM) | NETWORK-1 / PLATFORM-2 | `43-WebView` |
| `<debug-overrides>` or user trust anchors in a release build | NETWORK | NETWORK-1 | `44-NetworkSecurityConfig` |
| Expired `<pin-set>`, or pinning with no backup pin | NETWORK | NETWORK-2 | `36-CertificatePinning` |
| Non-HTTP protocol (raw socket, MQTT) unencrypted | NETWORK | NETWORK-1 | `35-SSL` |

### Platform

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| Unintentionally exported activity/service/receiver | PLATFORM | PLATFORM-1 | [32](../32-Manifest/README.md) |
| Exported provider leaking rows | PLATFORM | PLATFORM-1 | [27](../27-ContentProviders/README.md) |
| SQL injection or path traversal in a provider | PLATFORM (+ CODE) | PLATFORM-1 / CODE-4 | [27](../27-ContentProviders/README.md) |
| `FileProvider` with `root-path` | PLATFORM | PLATFORM-1 | [27](../27-ContentProviders/README.md) |
| Intent redirection (extra `Intent` re-launched) | PLATFORM | PLATFORM-1 | [24](../24-IPC/README.md) |
| Mutable `PendingIntent` handed to a third party | PLATFORM | PLATFORM-1 | [24](../24-IPC/README.md) |
| `addJavascriptInterface` reachable with attacker-controlled content | PLATFORM | PLATFORM-2 | `43-WebView` |
| `setAllowUniversalAccessFromFileURLs(true)` | PLATFORM | PLATFORM-2 | `43-WebView` |
| `setWebContentsDebuggingEnabled(true)` in release | PLATFORM (+ CODE) | PLATFORM-2 / CODE-1 | `43-WebView` |
| Unverified deep link performing a state change | PLATFORM (+ CODE) | PLATFORM-1 / CODE-4 | `26-Intent` |
| Task hijacking via `taskAffinity` / `singleTask` | PLATFORM | PLATFORM-1 / PLATFORM-3 | `30-Activities` |
| Tapjacking / overlay not defended on a consent screen | PLATFORM | PLATFORM-3 | `30-Activities` |
| `sharedUserId` with a weaker sibling app | PLATFORM | PLATFORM-1 | [21](../21-App-Sandbox/README.md) |
| Custom permission at `normal` guarding a sensitive component | PLATFORM | PLATFORM-1 | `23-Permissions` |

### Code and build

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| `android:debuggable="true"` in a release build | CODE | CODE-1 | [32](../32-Manifest/README.md) |
| Low `targetSdk` re-enabling legacy behaviours | CODE | CODE-1 | [32](../32-Manifest/README.md), [80 §2](../80-Appendix/README.md#2-the-android-version-matrix) |
| Bundled library with known vulnerabilities | CODE | CODE-3 | [17](../17-Libraries/README.md) |
| No enforced minimum client version server-side | CODE | CODE-2 | [08](../08-Build-System/README.md) |
| `mapping.txt` or source maps shipped inside the APK | CODE (+ RESILIENCE) | CODE-1 / RESILIENCE-3 | [40](../40-Obfuscation/README.md) |
| Shipped `<instrumentation>` or test-only build | CODE | CODE-1 | [32](../32-Manifest/README.md) |
| Unsafe deserialisation of attacker-reachable data | CODE | CODE-4 | [04](../04-Java/README.md) |
| Native memory-safety bug in a bundled `.so` | CODE | CODE-4 | [15](../15-Native-Code/README.md) |

### Resilience — only when the device owner is in the threat model

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| No root/integrity check at all | RESILIENCE | RESILIENCE-1 | [37](../37-RootDetection/README.md) |
| Integrity verdict evaluated client-side only | RESILIENCE | RESILIENCE-1 | [37](../37-RootDetection/README.md) |
| Signature check defeated by one hook | RESILIENCE | RESILIENCE-2 | `38-TamperDetection` |
| Release build with no name mangling | RESILIENCE | RESILIENCE-3 | [40](../40-Obfuscation/README.md) |
| Secrets recoverable as plain strings from the APK | RESILIENCE (+ CRYPTO) | RESILIENCE-3 / CRYPTO-2 | [40](../40-Obfuscation/README.md) |
| No debugger/hooking detection on a high-value flow | RESILIENCE | RESILIENCE-4 | `39-EmulatorDetection`, `67-BypassingProtections` |

### Privacy

| Finding | Category | Likely control | Chapter |
| --- | --- | --- | --- |
| Permission requested and never used | PRIVACY | PRIVACY-1 | `23-Permissions` |
| Precise location where coarse would do | PRIVACY | PRIVACY-1 | `23-Permissions` |
| Persistent hardware/device identifier collected | PRIVACY | PRIVACY-2 | `23-Permissions` |
| Advertising ID joined to an authenticated user ID | PRIVACY | PRIVACY-2 | [17](../17-Libraries/README.md) |
| Third-party SDK transmits data the policy never names | PRIVACY | PRIVACY-3 | [17](../17-Libraries/README.md) |
| PII inside crash-reporter payloads | PRIVACY (+ STORAGE) | PRIVACY-3 / STORAGE-2 | [17](../17-Libraries/README.md) |
| Account deletion does not delete server-side | PRIVACY | PRIVACY-4 | `47-Authentication` |
| No opt-out for analytics where one is required | PRIVACY | PRIVACY-4 | [17](../17-Libraries/README.md) |

---

## 9. Findings that do not map cleanly

The category exists because it is common, not because it is rare. Handle it, do not hide it.

| Finding shape | Why it does not fit | Write it as |
| --- | --- | --- |
| Server does not enforce PKCE although the app sends it | Server-side behaviour; the app is compliant | Closest: AUTH. Anchor to RFC 7636 and OWASP ASVS. State the gap |
| Business-logic flaw (negative quantity, refund replay) | No control describes your client's business | Closest: AUTH or none. Anchor to threat model. Severity from impact only |
| Race condition between two correct components | Controls are per-component, not per-interaction | Describe the chain; cite each component's control as context, not as the finding |
| Chain of individually-Low findings producing a High | Controls are scored individually | Report the chain as one finding with its own severity; list the constituent controls |
| Weakness in a platform/OEM component the app depends on | Not the app's control surface | Report as an environmental finding; cite the platform advisory, not a MASVS control |
| Privacy harm that is lawful and disclosed but still harmful | PRIVACY-3 is satisfied by disclosure | Report as an observation with explicit reasoning; do not force a control |

| Rule |  |
| --- | --- |
| A finding without a control is still a finding | Lab 03 exists to prove this |
| A control without a finding is still coverage | Record it as tested-and-passed, with the evidence |
| Never delete a finding to make a coverage table tidy | The tidiness is the tell |

---

## 10. Evidence that satisfies each category

The claim "we assessed MASVS-X" is worth exactly what you can show. One artefact per category, minimum.

| Category | Minimum artefact | Command family |
| --- | --- | --- |
| STORAGE | Before/after tarball diff of the data dir across a full feature exercise, plus a filtered logcat | `tar`  • `diff -rq`; `adb logcat --pid=` |
| CRYPTO | A runtime trace of every `Cipher`/`KeyGenerator`/`SecureRandom` call with parameters | Frida JCA hook — [34](../34-Cryptography/README.md) |
| AUTH | Request/response pairs for every endpoint, replayed unauthenticated and as a low-privileged user | Burp / `mitmproxy` |
| NETWORK | Full pcap including non-HTTP, plus results for expired / self-signed / wrong-host certificates | `tcpdump`, `mitmproxy` |
| PLATFORM | Exported inventory + invocation results **from a probe app**, not `adb shell` | [21 probe app](../21-App-Sandbox/labs/lab-03-attacker-app.md) |
| CODE | Dependency inventory with versions, from the shipped APK | `apkid`, class-signature fingerprinting — [17](../17-Libraries/README.md) |
| RESILIENCE | Protection inventory with measured time-to-bypass for each | [37](../37-RootDetection/README.md), [40](../40-Obfuscation/README.md) |
| PRIVACY | Egress inventory by destination host, mapped against the published policy | pcap + host attribution |

---

## 11. Scoping decision table

| Signal about the app | Effect on scope |
| --- | --- |
| Handles money, health, identity or credentials | Full depth on all categories; AUTH and CRYPTO weighted |
| Internal app on managed devices | RESILIENCE out; say so explicitly and record who agreed |
| Consumer app with a hostile-user incentive (banking, DRM, gaming, licensing) | RESILIENCE in; name the adversary in the scope statement |
| Heavy third-party SDK footprint | PRIVACY and CODE weighted; budget a full day for egress attribution |
| WebView-first or hybrid architecture | PLATFORM-2 weighted; treat the web content as its own target |
| Backend in scope | Add OWASP ASVS explicitly; this is where severity concentrates |
| Backend **not** in scope | Say so in the scope statement in one unambiguous sentence |
| Source code provided | CODE and CRYPTO get cheaper; PLATFORM does not — still test from a probe app |
| No rooted device available | RESILIENCE and parts of STORAGE become unverifiable; record the limitation |

---

## 12. Common mechanical errors

| Error | Correction |
| --- | --- |
| `adb shell` used to prove an exported component is reachable | UID 2000 holds privileges no app has. Re-test from a probe app |
| "MASVS compliant" written without a version or a scope | Name version, categories assessed, and exclusions |
| Category ticked after testing one control in it | Coverage is per control, not per category |
| Tool output mapped to controls and shipped | A tool cannot judge what is *sensitive*. That judgement is the assessment |
| Severity taken from the control | Severity comes from the threat model — [80 §5](../80-Appendix/README.md#5-severity-cvss-and-business-impact) |
| Resilience recommended with no named adversary | Delete the recommendation or name the adversary |
| Static-only conclusion that a control passes | The path you read may never run; the one that does may be native |
| Retired `MSTG-*` ID copied forward from an old report | Translate by category and show both |
| Exclusions omitted from the report | An exclusion the client cannot see is an exclusion they cannot revisit |

---

## 13. Chapter tooling

| File | Use |
| --- | --- |
| [`scripts/mas-coverage.py`](scripts/mas-coverage.py) | Findings list → per-control coverage, gaps, and a multi-app heatmap |
| [`scripts/scope-checklist.py`](scripts/scope-checklist.py) | App profile → controls in scope, **and a written reason for every exclusion** |
| [`examples/assessment-result-table.md`](examples/assessment-result-table.md) | A worked control-by-control result table in report shape |
| [`examples/finding-mapped-twice.md`](examples/finding-mapped-twice.md) | One finding mapped mechanically, then mapped thoughtfully, with the difference explained |
| [`examples/findings-ovaa.csv`](examples/findings-ovaa.csv) | Findings fixture for `mas-coverage.py` |
| [`examples/portfolio-findings.csv`](examples/portfolio-findings.csv) | Three-app fixture for the heatmap mode |
| [`examples/profile-banking.json`](examples/profile-banking.json) / [`profile-internal-tool.json`](examples/profile-internal-tool.json) | App profiles for `scope-checklist.py` |

---

> More in this chapter on GitHub (faq, mindmap, labs, references, code examples): [https://github.com/FlyPhantomFly/android-security-handbook/tree/main/71-OWASP-Mobile](https://github.com/FlyPhantomFly/android-security-handbook/tree/main/71-OWASP-Mobile)
