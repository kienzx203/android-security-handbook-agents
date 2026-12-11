# Delegation protocol — briefing a chapter expert

Each `ash-<nn>-<slug>-expert` is a subagent with **fresh context** — it cannot see this
conversation. A delegation only works if the brief is self-contained.

## Brief template (fill every slot)

```
ROLE:    You are {expert}. Answer only within chapter {nn} ({topic}).
CONTEXT: {what the overall task is} · {target: APK path / package / file} ·
         {relevant code or output pasted verbatim} · {findings from earlier experts it needs}.
ASK:     {one precise question this expert owns}.
RETURN:  Concise. Give: (1) verdict, (2) verbatim evidence (code/offset/command),
         (3) confidence [confirmed | needs-dynamic], (4) PoC if applicable,
         (5) anything that belongs to another chapter (name the chapter).
LIMITS:  Do not speculate outside chapter {nn}. Quote values exactly. Authorized testing only.
```

## Parallel vs pipeline

- **Parallel** — independent sub-questions. Issue several Agent calls in one turn, then merge.
  Keep to a few per turn: every result returns to the orchestrator's context.
- **Pipeline** — dependent sub-questions. Run expert A, extract the fields you need from its
  RETURN block, paste them into the CONTEXT of expert B. Repeat.

## Handing one expert's output to the next (example)

1. `ash-56-jadx-expert` → returns: decompiled `ApiClient.java` + a hardcoded base URL + a
   custom `TrustManager`.
2. Feed that class + URL into `ash-36-certificate-pinning-expert`: "Given this TrustManager,
   how is pinning enforced and how would a test bypass it?"
3. Feed its bypass idea into `ash-53-frida-expert`: "Write the Frida hook that implements this
   bypass for the class above."

## Anti-patterns
- Calling an expert without the artifact/code it needs ("fresh context" means it has nothing).
- Asking an expert something outside its chapter — route it instead.
- Fanning out to many experts "just in case" — pick the 2–6 that own the sub-questions.
- Letting experts return whole chapters — always ask for the concise RETURN block.
