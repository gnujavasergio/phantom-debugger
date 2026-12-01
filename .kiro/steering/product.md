---
inclusion: always
---

# Product: Phantom Debugger — Prove the First Divergence

Kiroween 2026 entry. Phantom Debugger is a visual investigation tool for divergences between real executions of an application. It finds the first significant divergence, presents verifiable evidence, and lets the user run controlled experiments to test hypotheses.

## Initial scenario: SearchRace
A race condition between asynchronous search responses. Runs are real executions labeled PASS, FAIL and CONTROL.

## Scope
- Real PASS, FAIL and CONTROL executions.
- Explicit `StateCommit` instrumentation.
- Capture of real Playwright traces.
- Event normalization and alignment.
- Identification of the first divergence.
- Refutation of HTTP 429 as a sufficient cause.
- Controlled experiment: Guard OFF / Guard ON.
- Time Rift and Ghost DOM Diff.
- Evidence export verifiable with SHA-256.

## Status
- Gate G0: approved. Gate G1 (technical feasibility lab): in progress.
- Do not implement features that belong to later gates. Do not reduce scope without explicit approval.
