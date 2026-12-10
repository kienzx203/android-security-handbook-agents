# Routing — Android Security Handbook Agents

Fast dispatch table: pick the chapter that **owns** a topic, then load its skill `ash-<nn>-<slug>` or call its expert `ash-<nn>-<slug>-expert`. When unsure, use the router skill **`ash-handbook`**.

> 81 chapters · 11 domains. Each chapter = 1 skill (verbatim knowledge) + 1 expert agent.


## Foundations

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 01 | Computer Science Basics | `ash-01-computer-science-basics-expert` | binary, hex, endianness, bits, bytes, stack |
| 02 | Linux Basics | `ash-02-linux-basics-expert` | linux, permission, file descriptor, process, syscall, shell |
| 03 | Programming Fundamentals | `ash-03-programming-fundamentals-expert` | compiler, data structure, control flow, algorithm, recursion, pointer |
| 04 | Java | `ash-04-java-expert` | JVM, bytecode, class, reflection, ClassLoader, generics |
| 05 | Kotlin | `ash-05-kotlin-expert` | kotlin, coroutine, null-safety, data class, kotlin bytecode, suspend |

## Platform Internals

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 06 | Android Architecture | `ash-06-android-architecture-expert` | HAL, framework, system_server, layers, binder, init |
| 07 | AOSP | `ash-07-aosp-expert` | AOSP, source tree, repo, soong, cs.android.com, platform build |
| 08 | Build System | `ash-08-build-system-expert` | Gradle, soong, blueprint, make, android build, bp |
| 09 | Android App Internals | `ash-09-android-app-internals-expert` | Application, lifecycle, process, Zygote fork, ActivityThread, app startup |
| 10 | APK Internals | `ash-10-apk-internals-expert` | APK, ZIP, AndroidManifest, signing, v1 v2 v3, zipalign |
| 11 | Android Runtime | `ash-11-android-runtime-expert` | runtime concept, class loading, JIT AOT idea, Zygote, ClassLoader hierarchy, hidden API |

## Runtime & Low-level Internals

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 12 | DEX Internals | `ash-12-dex-internals-expert` | DEX, classes.dex, header_item, LEB128, MUTF-8, smali |
| 13 | ART | `ash-13-art-expert` | ART, OAT, VDEX, dex2oat, ArtMethod, entry-point patching |
| 14 | Dalvik | `ash-14-dalvik-expert` | Dalvik VM, Smali syntax, register vs stack machine, smali reference |
| 15 | Native Code | `ash-15-native-code-expert` | native, .so, ELF, NDK, native method, JNI_OnLoad |
| 16 | JNI | `ash-16-jni-expert` | JNI, JNIEnv, jobject, local global ref, RegisterNatives, native bridge |
| 17 | Libraries | `ash-17-libraries-expert` | third-party library, dependency, SDK, maven, gradle dependency |
| 18 | ARM | `ash-18-arm-expert` | ARM, AArch64, instruction set, registers, calling convention, assembly |
| 19 | Memory | `ash-19-memory-expert` | memory, heap scan, /proc/pid/maps, memory dump, mmap, address space |

## Security Architecture

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 20 | Security Architecture | `ash-20-security-architecture-expert` | trust boundary, defense in depth, threat model, security layers |
| 21 | App Sandbox | `ash-21-app-sandbox-expert` | sandbox, UID, isolation, process boundary, app isolation, seccomp |
| 22 | SELinux | `ash-22-selinux-expert` | SELinux, sepolicy, domain, context, avc denial, enforcing |
| 23 | Permissions | `ash-23-permissions-expert` | permission, runtime permission, protection level, signature permission, grant |
| 24 | IPC | `ash-24-ipc-expert` | IPC, inter-process, shared memory, socket, pipe, ashmem |
| 25 | Binder | `ash-25-binder-expert` | Binder, driver, transaction, AIDL, servicemanager, parcel |
| 26 | Intent | `ash-26-intent-expert` | intent, implicit explicit, intent redirection, deep link, pending intent |

## App Components

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 27 | ContentProviders | `ash-27-content-providers-expert` | content provider, content://, SQL injection, path traversal, grantUriPermission |
| 28 | Services | `ash-28-services-expert` | service, bound started service, exported service, foreground service |
| 29 | BroadcastReceivers | `ash-29-broadcast-receivers-expert` | broadcast, receiver, ordered broadcast, exported receiver |
| 30 | Activities | `ash-30-activities-expert` | activity, task, launchMode, activity hijack, exported activity, taskAffinity |
| 31 | Fragments | `ash-31-fragments-expert` | fragment, fragment injection, backstack, FragmentManager |
| 32 | Manifest | `ash-32-manifest-expert` | AndroidManifest, exported, permission declaration, intent-filter, component |
| 33 | Storage | `ash-33-storage-expert` | storage, SharedPreferences, SQLite, scoped storage, external storage, file |

## Crypto & Network

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 34 | Cryptography | `ash-34-cryptography-expert` | crypto, AES, RSA, IV, ECB, hardcoded key |
| 35 | SSL | `ash-35-ssl-expert` | SSL, TLS, handshake, trust manager, cleartext, certificate |
| 36 | CertificatePinning | `ash-36-certificate-pinning-expert` | pinning, bypass pinning, OkHttp pin, BoringSSL, cert pin |
| 43 | WebView | `ash-43-webview-expert` | WebView, addJavascriptInterface, loadUrl, JS bridge, file://, XSS webview |
| 44 | NetworkSecurityConfig | `ash-44-network-security-config-expert` | NetworkSecurityConfig, NSC xml, cleartextTraffic, trust-anchors |

## Hardening & Anti-analysis

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 37 | RootDetection | `ash-37-root-detection-expert` | root detection, su binary, Magisk detect, bypass root, root check |
| 38 | TamperDetection | `ash-38-tamper-detection-expert` | tamper detection, integrity check, signature check, anti-tamper |
| 39 | EmulatorDetection | `ash-39-emulator-detection-expert` | emulator detection, qemu props, sandbox detect, goldfish |
| 40 | Obfuscation | `ash-40-obfuscation-expert` | obfuscation, packer, string encryption, anti-decompile, hidden DEX, unpack |
| 41 | ProGuard | `ash-41-proguard-expert` | ProGuard, keep rule, shrink, rename, mapping.txt |
| 42 | R8 | `ash-42-r8-expert` | R8, optimize, inline, dedup, D8, shrinker |

## Identity, Keys & Hardware

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 45 | OAuth | `ash-45-oauth-expert` | OAuth, authorization code, PKCE, redirect_uri, token theft, oauth flow |
| 46 | Tokens | `ash-46-tokens-expert` | token, JWT, access refresh token, token storage, bearer |
| 47 | Authentication | `ash-47-authentication-expert` | authentication, login flow, session, MFA, credential |
| 48 | Biometrics | `ash-48-biometrics-expert` | biometric, BiometricPrompt, CryptoObject, fingerprint bypass |
| 49 | KeyStore | `ash-49-keystore-expert` | KeyStore, AndroidKeyStore, key alias, setUserAuthenticationRequired, key |
| 50 | HardwareBackedSecurity | `ash-50-hardware-backed-security-expert` | TEE, StrongBox, Titan M, attestation, hardware backed, trustzone |

## Tooling

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 51 | DynamicAnalysis | `ash-51-dynamic-analysis-expert` | dynamic analysis, runtime instrumentation, hooking, tracing |
| 52 | StaticAnalysis | `ash-52-static-analysis-expert` | static analysis, decompile, grep, taint, source review |
| 53 | Frida | `ash-53-frida-expert` | Frida, Java.use, Interceptor, frida-server, spawn attach, frida script |
| 54 | Objection | `ash-54-objection-expert` | Objection, objection explore, pinning disable, memory dump |
| 55 | MobSF | `ash-55-mobsf-expert` | MobSF, scan, static report, mobsf api |
| 56 | JADX | `ash-56-jadx-expert` | JADX, decompile, java output, deobfuscate, jadx-gui |
| 57 | Ghidra | `ash-57-ghidra-expert` | Ghidra, decompiler, p-code, ghidra script, headless |
| 58 | IDA | `ash-58-ida-expert` | IDA Pro, IDApython, FLIRT, disassembler |
| 59 | radare2 | `ash-59-radare2-expert` | radare2, r2, rizin, aaa, cutter |
| 60 | ADB | `ash-60-adb-expert` | ADB, adb shell, pm, am, logcat, adb install |

## Advanced Offense

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 61 | Fastboot | `ash-61-fastboot-expert` | fastboot, bootloader unlock, flash, fastboot oem |
| 62 | Magisk | `ash-62-magisk-expert` | Magisk, module, zygisk, systemless root, denylist |
| 63 | LSPosed | `ash-63-lsposed-expert` | LSPosed, Zygisk hook, scope, lsposed module |
| 64 | Xposed | `ash-64-xposed-expert` | Xposed, XposedBridge, hookMethodNative, EdXposed |
| 65 | Hooking | `ash-65-hooking-expert` | hooking, inline hook, PLT GOT hook, trampoline, method hook |
| 66 | Instrumentation | `ash-66-instrumentation-expert` | instrumentation, JVMTI, method trace, deopt, listener |
| 67 | BypassingProtections | `ash-67-bypassing-protections-expert` | bypass chain, anti-hook, combine bypass, protection bypass |
| 68 | ReverseEngineering | `ash-68-reverse-engineering-expert` | reverse engineering, RE methodology, workflow, triage |
| 69 | MalwareAnalysis | `ash-69-malware-analysis-expert` | malware, triage, packer unpack, IOC, C2, android malware |
| 70 | VulnerabilityResearch | `ash-70-vulnerability-research-expert` | vulnerability research, fuzzing, bug hunting, exploit dev, CVE |

## Reference & Meta

| Ch | Topic | Expert agent | Triggers |
|---:|---|---|---|
| 71 | OWASP Mobile | `ash-71-owasp-mobile-expert` | OWASP, MASVS, MASTG, M1 M10, mobile top 10 |
| 72 | RealWorldFindings | `ash-72-real-world-findings-expert` | real world finding, disclosed bug, write-up, case finding |
| 73 | Labs | `ash-73-labs-expert` | lab, hands-on, CTF, practice target |
| 74 | CaseStudies | `ash-74-case-studies-expert` | case study, real-world analysis |
| 75 | InterviewQuestions | `ash-75-interview-questions-expert` | interview, Q&A, interview prep, questions |
| 76 | CheatSheets | `ash-76-cheat-sheets-expert` | cheat sheet, quick reference, lookup |
| 77 | UsefulCommands | `ash-77-useful-commands-expert` | command reference, one-liner, adb frida snippet |
| 78 | Diagrams | `ash-78-diagrams-expert` | diagram, mermaid, flow, architecture diagram |
| 79 | Glossary | `ash-79-glossary-expert` | glossary, terminology, definition, acronym |
| 80 | Appendix | `ash-80-appendix-expert` | appendix, extra resources, reference material |
| 81 | Android Runtime Internals | `ash-81-android-runtime-internals-expert` | capstone, injection stack, ArtMethod deep, runtime internals advanced |

---

## How an AI agent should route

1. Identify the single topic the user is really asking about.
2. Find the owning chapter in the table above (match on Topic/Triggers).
3. Load skill `ash-<nn>-<slug>` for verbatim knowledge, or delegate to `ash-<nn>-<slug>-expert`.
4. If the question spans chapters, handle the primary one and name the others' experts.
5. If no chapter fits, say so — do not fabricate.

