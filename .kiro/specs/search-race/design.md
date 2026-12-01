# SearchRace — Technical Design

**Status: DRAFT — READY FOR HUMAN REVIEW (not approved)**
**Gate / activity:** G1 / G1-02 STEP 04
**Revision:** D4 (applies D3 consistency adjustments D3-H01 to D3-H07; change logs in sections 21, 22 and 23)
**Previous revision:** D3, SHA-256 `00c6f317823f54e330b0c5b009a8529df03fbcc1db9edfc3b5ba0fe9a1614c9a`
**Requirements baseline:** `.kiro/specs/search-race/requirements.md`, R2, APPROVED — OFFICIAL BASELINE
**Scope of this document:** technical design only. No executable code, no `tasks.md`, no implementation, no experimental runs.

---

## 1. Introduction and Baseline

### 1.1 Purpose

This document defines how SearchRace (the G1 experimental fixture), its capture harness, its evidence lifecycle and its verifier are built so that the 38 approved requirements are met. It is detailed enough for task planning without leaving major architectural decisions open. Remaining decisions that need a human are in section 19.

### 1.2 Requirements baseline check

| Item | Value |
|---|---|
| Approved R2 SHA-256 | `b26c95d773010e5278455b46309f7c6b9e053a2de87834bf44aa29573f9aa32d` |
| SHA-256 verified before starting | identical to the approved value |
| Administrative header update applied | line 3: `**Status: DRAFT — READY FOR HUMAN REVIEW (not approved)**` replaced by `**Status: APPROVED — OFFICIAL BASELINE**`; line 6: `**Revision:** R2 (R1 and R2 human technical reviews applied; see sections 12 and 13). Proposed decisions remain subject to human approval.` replaced by `**Revision:** R2` |
| SHA-256 after the administrative update | `a4fe92badcd0df410d29be91d219fd076d86560bf905f4de4c570b563d749465` |
| Check | The approved text, restored on those two lines in a temporary copy, hashes to the approved value. Only those two lines differ. No requirement, criterion, matrix, assumption, risk or revision log was changed. |

The hash of `requirements.md` therefore changes from the approved value to `a4fe92ba…9465` solely because of the status and revision header lines. Reviewers who compare against the approved hash should expect this.

### 1.3 Inputs inspected

- Approved requirements (38 requirements, sections 2.1 to 2.6, OQ-01 to OQ-17).
- Steering files (product, tech, structure, evidence-policy, development-workflow).
- Repository state: git baseline `ff4a260aa840308e30ee581878c737d9d36a903f`, only `lab/g1/` G1-A01 artifacts, `package.json` (CommonJS, one dev dependency `@playwright/test` 1.65.1), `package-lock.json`.
- Installed Playwright 1.65.1 type definitions (read-only): `exposeBinding`, `waitForFunction`, `tracing.start/stop`, network events.
- The existing `lab/g1/evidence/chromium-smoke.zip`, read-only, only to learn the trace container layout (entries `trace.trace`, `trace.network`, `trace.stacks`, `screencast/*.jpeg`, `src/*`, deflate-compressed). It is not used as experimental evidence.
- G0 planning records outside the repository (section 15).

### 1.4 Terms

Terms are those of the Requirements glossary (section 1.1) and sections 2.4 to 2.6. This document adds identifiers: `CMP-nn` for components, `VC-xx` for verifier checks, `Txnn` for tests.

---

## 2. Architecture

### 2.1 Overview

SearchRace is one process per run. A harness process starts a per-run fixture server on a free `127.0.0.1` port, launches a fresh Chromium, opens the page, and drives the scenario through the real UI. The server holds the two search responses at explicit release gates. The harness releases them only after causal proofs observed from real application events and Playwright. Every observable stage is written to a separate raw log by the component that observed it. After the run, the harness finalizes, hashes and seals the per-run evidence. A separate verifier reads the sealed evidence and classifies the run.

Nothing in this design requires a framework, a bundler or a new dependency. Node.js standard library and the installed Playwright 1.65.1 are used.

### 2.2 Components

| ID | Component | Responsibility | Depends on |
|---|---|---|---|
| CMP-01 | Profile registry | Single source of configuration: profiles, factors, expected outcomes, experiment constants, timeouts, schema versions. | none |
| CMP-02 | Fixture server | Serves the page, answers search and secondary requests, holds search responses at release gates, writes the server log. Exposes an in-process control API (not an HTTP endpoint). | CMP-01, CMP-10 |
| CMP-03 | SearchRace page | UI, asynchronous search requests, Guard, secondary request, state, StateCommit and application events, DOM render. | CMP-01 (via injected config) |
| CMP-04 | Run harness | One run: environment checks, directory creation, browser, scenario, finalize, hash, seal. | all others |
| CMP-05 | Gate controller | Release sequence and proofs P1 to P5, timeouts, timeout diagnostics. | CMP-02, CMP-06 |
| CMP-06 | Recorders | Ingest application events, record Playwright network events, console, harness log, page buffer. | CMP-10 |
| CMP-07 | Evidence writer and lifecycle | Create-only file I/O, exclusive directory creation, finalize, hash, manifest, seal receipt, read-only marking. | CMP-10 |
| CMP-08 | Verifier | Checks, classification, exit codes, verification reports, negative check, independent oracle check (11.9), trace inspection (11.10). | CMP-01, CMP-10 |
| CMP-09 | Batch runner | N repetitions, ordering, no silent retry, batch journal, mandatory verification phase, batch result (13.5). | CMP-04, CMP-08 (as a separate process) |
| CMP-10 | Shared libraries | IDs, schemas and validators, event bus, hashing, fingerprint computation, minimal ZIP reader, exit codes, environment and baseline checks. | none |
| CMP-11 | Normalization, preliminary analysis and claims | Minimal normalization of sealed raw events, preliminary first-divergent-decision and first-incorrect-transition analysis (11.8), claims register checker (SHOULD). G1-05 and G1-06. | CMP-08, CMP-10 |

Dependency rules: CMP-01 and CMP-10 depend on nothing. The page (CMP-03) never imports server or harness code. The verifier (CMP-08) never imports the harness (CMP-04). It reads only sealed evidence, CMP-01 and CMP-10, so a harness bug cannot hide itself from the verifier.

### 2.3 Component diagram

```mermaid
flowchart LR
  subgraph Process["One harness process per run (Node.js 24.22.1)"]
    H["CMP-04 Run harness"]
    G["CMP-05 Gate controller"]
    R["CMP-06 Recorders"]
    S["CMP-02 Fixture server\n127.0.0.1:free port"]
    W["CMP-07 Evidence writer\nfinalize / hash / seal"]
  end
  subgraph Browser["Fresh Chromium context (Playwright 1.65.1)"]
    P["CMP-03 SearchRace page\nGuard, StateCommit, events"]
  end
  CFG["CMP-01 Profile registry"]
  LIB["CMP-10 Shared libraries"]
  V["CMP-08 Verifier"]
  B["CMP-09 Batch runner"]
  EV[("lab/g1/evidence/runId/\nraw artifacts")]
  MF[("lab/g1/manifests/\nmanifest, seal receipt,\nverification, batches")]

  B -->|spawns one process per run| H
  CFG --> H
  CFG --> S
  CFG -.->|injected JSON config| P
  H --> G
  H --> R
  H --> W
  G -->|release A or B| S
  G -->|waits on events| R
  P -->|HTTP search, secondary| S
  P -->|exposed binding\nno HTTP| R
  R -->|Playwright network, console,\nDOM observation| P
  S -->|server log| R
  R --> W
  W --> EV
  W --> MF
  V -->|read only| EV
  V -->|read only| MF
  V -->|new report files| MF
  LIB --- H
  LIB --- V
```

### 2.4 Sequence of one run

```mermaid
sequenceDiagram
  autonumber
  participant H as Harness (CMP-04/05)
  participant S as Server (CMP-02)
  participant P as Page (CMP-03)
  participant R as Recorders (CMP-06)
  H->>H: checks, exclusive run dir, metadata.start
  H->>S: listen(127.0.0.1, port 0)
  H->>P: open page, start tracing
  H->>P: fill "kiro", click Search (UI)
  P->>R: app request.issued (A)
  P->>S: GET /api/search?q=kiro (A)
  S-->>R: server request.held (A)
  H->>P: fill "kiroween", click Search (UI)
  P->>R: app request.issued (B)
  P->>S: GET /api/search?q=kiroween (B)
  P->>R: app secondary.issued
  P->>S: GET /api/secondary
  S-->>P: 429 or 200 (immediate, not gated)
  P->>R: app secondary.processed
  S-->>R: server request.held (B)
  Note over H: wait on conditions: A held, B held, secondary processed
  H->>R: harness response.released (B) written first
  H->>S: release(B)
  S-->>P: 200 Response B
  R->>R: P1 network response.received (B)
  P->>R: app response.processed, decision accepted, state.commit mutated, dom.updated (B)
  H->>P: waitForFunction results show kiroween + commitSeq
  H->>R: dom.observed, P2 to P5 recorded
  H->>H: checkpoint screenshot (SHOULD)
  H->>R: harness response.released (A) with proofRefs and appHighWater, written first
  H->>S: release(A)
  S-->>P: 200 Response A
  P->>R: app response.processed, decision, state.commit, dom.updated only if accepted
  H->>P: read final DOM, final screenshot, page buffer
  H->>H: stop tracing, close, finalize
  H->>H: hash, manifest, seal receipt
```

On a gate timeout, the sequence stops after the failed proof. A is not released. Section 6.6 defines what is kept.

### 2.5 Process and isolation model

- One harness process executes exactly one run, then exits. The batch runner (CMP-09) starts runs one at a time as child processes.
- Each run gets its own server instance, its own browser process, its own browser context and its own run directory. No state survives between runs except files, which are never reused.
- Concurrency is not supported in G1. The batch runner refuses a concurrency option above 1 (exit 2). This satisfies SR-FUN-012 criterion 4 by not sharing anything.
- The server binds `127.0.0.1` with port 0 (the OS picks a free port). The port is recorded. No port is hard-coded.

---

## 3. Technology and Module Layout

### 3.1 Technology

- JavaScript, CommonJS (`.cjs` for Node files). The page script is a classic browser script that also exports its pure functions when loaded under Node, so unit tests can load it without a browser.
- Node.js standard library only: `node:http`, `node:fs`, `node:crypto`, `node:zlib`, `node:child_process`, `node:path`, `node:os`, `node:test` and `node:assert`.
- Playwright 1.65.1 as already installed (`require('playwright')`, as used by `chromium-smoke.cjs`).
- No change to `package.json`, `package-lock.json` or dependencies. Tests are run directly with `node --test <path>` and need no `package.json` script.
- The future TypeScript/ESM product architecture is untouched. Nothing under `lab/g1` is imported by product code.

### 3.2 File layout (proposed; created in later activities, not now)

Code lives under `lab/g1/scripts/searchrace/`, which follows the repository convention that scripts live in `scripts/`.

```text
lab/g1/
  scripts/searchrace/
    config/
      profiles.cjs          CMP-01  profile registry and expected outcomes
      experiment.cjs        CMP-01  terms, fixture data ids, timeouts, pins, schema versions
    fixture/
      server.cjs            CMP-02  HTTP server, gates, server log
      fixture-data.cjs      CMP-02  labeled fixture result sets for "kiro" and "kiroween"
      public/index.html     CMP-03  page markup and injected config slot
      public/app.js         CMP-03  page logic, Guard, StateCommit, events
    harness/
      run-one.cjs           CMP-04  single run entry point (CLI)
      run-batch.cjs         CMP-09  batch entry point (CLI)
      gates.cjs             CMP-05  release sequence, proofs P1 to P5, timeouts
      recorders.cjs         CMP-06  app ingest, network, console, harness log
      lifecycle.cjs         CMP-07  finalize, hash, manifest, seal, read-only
    verifier/
      verify-run.cjs        CMP-08  CLI: verify, negative-check
      verify-batch.cjs      CMP-08  CLI: batch summary and equivalence
      checks/               CMP-08  one module per check group (integrity, capture,
                                    instrumentation, preconditions, outcome)
      classify.cjs          CMP-08  precedence and exit codes
    lib/
      ids.cjs  fsx.cjs  hash.cjs  schemas.cjs  eventbus.cjs
      zipread.cjs  trace-inspect.cjs  oracle.cjs  fingerprint.cjs  exit-codes.cjs  env-check.cjs  baseline.cjs  clock.cjs
    analysis/               CMP-11  G1-05, preliminary lab analysis (section 11.8)
      normalize.cjs         minimal normalization of sealed raw events
      first-transition.cjs  first divergent decision and first incorrect state transition
      verify-analysis.cjs   independent recomputation of the analysis output
    tools/
      seal-interrupted.cjs  CMP-07  operator-run sealing of an interrupted run (SHOULD)
      claims-check.cjs      CMP-11  claims register checker (SHOULD, G1-05/06)
    tests/                  unit, integration and fault tests; synthetic inputs labeled FIXTURE
  evidence/<runId>/         raw artifacts of one run (section 10)
  manifests/                G1-A01-environment.txt (original, untouched)
                            <runId>.manifest.json, <runId>.seal.json
                            verification/<runId>.<verificationId>.report.json
                            batches/<batchId>.batch.json, <batchId>.journal.jsonl
                            oracle-reference.json (new file created in G1-03, create-only; section 11.9)
  normalized/<normalizationId>/   G1-05 outputs (normalized events, alignment, first-transition); not created by capture activities
```

Nothing named above exists yet. Exact file names are a proposal that the tasks may refine, without changing the rules in this document (this resolves OQ-07 and OQ-14 at design level).

### 3.3 Size budget

SR-NFR-008 targets about 300 lines for application and server code (excluding harness). Proposed budget: `server.cjs` about 150, `app.js` about 110, `index.html` about 30, `fixture-data.cjs` about 20. The harness, verifier and libraries are outside that budget.

---

## 4. Experimental Profiles and Configuration

### 4.1 Single source of configuration

`config/profiles.cjs` exports a deep-frozen object. The server, the page (through an injected JSON block), the harness, the batch runner and the verifier all derive profile settings from it. No other file contains a Guard value, a secondary status or an expected outcome.

```text
PROFILES = {
  FAIL:     { mandatory: true,  guard: 'OFF', secondaryStatus: 429, expected: {...} },
  PASS:     { mandatory: true,  guard: 'ON',  secondaryStatus: 200, expected: {...} },
  CONTROL:  { mandatory: true,  guard: 'ON',  secondaryStatus: 429, expected: {...} },
  ABLATION: { mandatory: false, guard: 'OFF', secondaryStatus: 200, expected: {...} }   // SHOULD
}
```

`expected` uses these fields, which are the columns of Requirements section 2.2:

| Field | FAIL | PASS | CONTROL | ABLATION |
|---|---|---|---|---|
| `processingOrder` | B, A | B, A | B, A | B, A |
| `decisionForA` | accepted | rejected | rejected | accepted |
| `lastEffectiveStateChange` (request label) | A | B | B | A |
| `lastRecordedDecision` | A accepted | A rejected | A rejected | A accepted |
| `finalTerm` | `kiro` | `kiroween` | `kiroween` | `kiro` |
| `finalCorrect` | false | true | true | false |

The expected values are copied literally from the approved Requirements. They are never derived from observed runs. A unit test (TU01) holds an independent literal copy of the Requirements table and fails if `profiles.cjs` differs. Changing an expected value therefore requires changing both the registry and the test, which exposes any attempt to tune expectations to make runs pass. At run time the same comparison is enforced against the approved matrix itself by the independent oracle of section 11.9, so the verifier does not accept an expectation only because the harness shares it.

### 4.2 Experiment constants (`experiment.cjs`)

| Constant | Value or rule |
|---|---|
| Terms | label A: `kiro`; label B: `kiroween`; issue order A then B |
| Secondary request | issued after the request with `issueSeq` 2 is issued (B) and before any gate release |
| Fixture dataset | `sr-fixture-v1`, labeled as controlled fixture data in metadata and in every search response body (`"fixture": true`) |
| Environment pins | Node `v24.22.1`, npm `11.19.1`, Playwright `1.65.1`, Chromium `159.0.8154.6` (same values as `lab/g1/manifests/G1-A01-environment.txt`, cross-checked by TU15) |
| Browser context | viewport 1280x720, `deviceScaleFactor` 1, locale `en-US`, timezone `UTC`, reduced motion, service workers blocked, headless |
| Schema versions | `sr.event/1`, `sr.state-commit/1`, `sr.metadata.start/1`, `sr.metadata.end/1`, `sr.manifest/1`, `sr.seal/1`, `sr.verification/1`, `sr.batch/1` |
| Default timeouts (provisional) | per proof 5000 ms; server-held wait 5000 ms; secondary wait 5000 ms; post-release settle 5000 ms; persistence drain 5000 ms (section 9.4); verifier process 120000 ms (section 13.5); run deadline 60000 ms; browser launch 30000 ms. Confirmed or changed after measurement in G1-03, with the reason recorded. |

Timeouts only bound how long the harness waits for a condition before declaring failure. They are never used to decide that something has finished.

### 4.3 Fixture data

`fixture-data.cjs` holds two result sets:

- `kiro`: item ids `kiro-ide`, `kiro-cli`, `kiro-docs`.
- `kiroween`: item ids `kiroween-2026`, `kiroween-rules`, `kiroween-gallery`.

The sets are disjoint, so the DOM shows unambiguously which response rendered. Every response includes `"fixture": true` and `"dataset": "sr-fixture-v1"`. The data is controlled fixture data. It is never presented as experimental evidence of anything but the behavior of this fixture.

### 4.4 Canonical configuration fingerprint

**Definition.** The fingerprint is computed by one pure function in `lib/fingerprint.cjs`. Its input `fpInput` is a canonical JSON object (keys sorted, no whitespace, UTF-8) with these components. Each component is also hashed on its own, so a difference can be attributed.

| Component | Content |
|---|---|
| `terms` | terms, labels, issue order, secondary issue point |
| `gates` | gate release sequence, the proof set P1 to P5 and the identifiers of their wait conditions (not the timeout values) |
| `fixtureData` | dataset id and the SHA-256 of each result set |
| `browserContext` | viewport, device scale factor, locale, timezone, reduced motion, service workers, headless |
| `launchArgs` | Chromium launch arguments |
| `timeouts` | the effective capture timeouts: per proof, server-held wait, secondary wait, post-release settle, persistence drain, run deadline and browser launch. The verifier process timeout is not included, because it does not act during capture. |
| `runtime` | detected versions of Node, npm, Playwright and Chromium (they equal the pins, otherwise exit 3) |
| `schemas` | schema versions |
| `sources` | a map from path to SHA-256 for every source file under `scripts/searchrace/` except `tests/` and `analysis/` (the analysis tools run after capture and do not take part in it). It includes `config/profiles.cjs` and `config/experiment.cjs`. |

**What may differ and what may not.** SR-FUN-015 allows only Guard and the secondary status to differ across profiles. Every difference between runs belongs to one of three categories:

| Category | Content | In `fpInput` | Rule |
|---|---|---|---|
| A. Authorized experimental factors | Guard and secondary status (429 or 200) | no, because they select the profile | Must equal the registry values of the profile (VC-P1). They are the only experimental values that differ across profiles. |
| B. Logistic metadata | `runId`, timestamps, repetition index, N, batch id, run order and seed, port, purpose, output paths, verification and batch identifiers, git working-tree state, operating system and host identifiers | no | Changes from run to run by necessity. Recorded in `metadata.start.logistics` and never compared. |
| C. Equivalent experimental configuration | Everything in the component table above: terms, data, order, gates, browser, context, launch arguments, capture timeouts, runtime versions, schemas and source hashes | yes | Must be equal in every experiment run. An unauthorized difference is INVALID_PRECONDITION (VC-P3), not only a finding. |

`fp` is the SHA-256 of the canonical `fpInput`, which contains category C only. Timeouts belong to category C because a different timeout can turn the same behavior into a gate timeout or not, and so can change the classification. Test hooks and fault injections (`--inject`, `--verifier-path`) are refused for purpose `experiment` (14.1), so no option that changes behavior stays outside category C. Anything that cannot change what the run does is category B and stays out of the fingerprint.

**No stored constant.** Because `sources` holds file hashes, the fingerprint changes whenever code or configuration changes. It is never written as a constant in `profiles.cjs`, `experiment.cjs` or any other source file. A reference value is established at run time from the files on disk, as described below.

**Where a fingerprint is recorded.**

| Record | Content | Written when |
|---|---|---|
| `batch.started` journal event | `fingerprintReference` (`fp` and components), computed by `run-batch` at preflight | before any run of the batch |
| `metadata.start` of a run | `fingerprint` (`fp`, components and the full `fpInput`), `fpExpected` (the value passed by `--expect-fp`, or null), `batchId` | at run start |
| manifest of a run | `fingerprintAtSeal`, recomputed from the files on disk at seal time | at seal |
| verification report | `fingerprintRecomputed`, computed at verification time, and the result of each comparison below | at verification |

**Separate operations.** They use the same function and are kept apart on purpose.

| Operation | What it does | Done by | Outcome |
|---|---|---|---|
| R-1 Recompute | Computes `fp` and the components from the configuration and sources currently on disk and the detected runtime. It compares nothing. | `lib/fingerprint.cjs` | a fingerprint |
| R-2 Recorded against reference | Compares the `fp` recorded in `metadata.start` with the batch reference. | VC-P3 | a difference is INVALID_PRECONDITION |
| R-3 Across the runs of a batch | Groups the runs by recorded `fp`, compares each group with the batch reference and with each other. | `verify-batch`, and VC-P3 per run | per-run attribution and a group report |
| R-4 Change during capture | Compares the fingerprint recorded at start with the one recomputed at seal; and the batch checks before and after each run. | VC-C7, `run-one`, `run-batch` | FAILED_CAPTURE, refusal, journal events |
| R-5 Drift since capture | Compares the fingerprint recomputed now (R-1) with the recorded one. | VC-F1 | a finding, never a class |

**Semantics of the checks.**

- VC-P3 (R-2). (a) Internal consistency: the SHA-256 of the recorded canonical `fpInput` equals the recorded `fp`, and the component hashes match. (b) The recorded `fp` equals `fpExpected` when it is present. (c) When `batchId` is set, the recorded `fp` equals `fingerprintReference` in the first `batch.started` event of the batch journal (read-only). (d) Differences are listed by component and by source path. Any failure is INVALID_PRECONDITION. For a standalone run without `fpExpected` and `batchId`, there is no reference, so only (a) is checked and the check records the finding `no-batch-reference`. A standalone run can be compared with others only through `verify-batch` with a reference run that a human names, and that choice is recorded.
- VC-C7 (R-4). The recorded `fp` and the `fingerprintAtSeal` must match component by component. A mismatch means code or configuration changed while the run was being captured, so it cannot be established what ran: FAILED_CAPTURE.
- VC-F1 (R-5). The code of a project evolves after the runs. A difference between the recomputed and the recorded fingerprint is reported as `source-drift` with the differing components and paths. It never changes the classification. What ran is established by the recorded fingerprint, the per-file hashes in the manifest, and the recorded `gitCommit` and working-tree state.
- Across a batch (R-3). The expected result is one group equal to the batch reference. Runs outside it were already classified INVALID_PRECONDITION by VC-P3. The batch report lists each group with its run ids and differing components and states that the comparison is not valid.

**Detecting change during a batch.**

1. Preflight: `run-batch` computes the reference (R-1) and writes it in `batch.started`.
2. Before each run: it recomputes and compares with the reference and writes `fingerprint.check`. On a mismatch it writes `fingerprint.drift` (with the differing components), the run becomes `refused(fingerprint-drift)`, and no further run is started, because mixing configurations would invalidate the comparison. Runs already finished keep their records. The batch result is then evaluated by the function of 13.5.
3. At run start: `run-one --expect-fp <reference>` recomputes the fingerprint itself and refuses with exit 6, before creating a directory, if it differs.
4. At seal: the manifest records `fingerprintAtSeal`, which VC-C7 compares with the recorded one.
5. After each run: `run-batch` recomputes again. A mismatch is written as `fingerprint.drift-during-run` for that run.

Limits: the fingerprint covers the listed files and detected versions. It does not cover operating system libraries or a Chromium binary that reports the same version, and it cannot see a change that is made and reverted between two checks.

---

## 5. Fixture Application

### 5.1 Page (CMP-03)

Markup, in one file:

- `<form id="search-form">` with `<input id="q" name="q">` and `<button id="submit" type="submit">`.
- `<section id="results" data-term="" data-request-id="" data-commit-seq="" data-render-seq="">` containing a `<ul>` of `<li data-item-id>`.
- `<div id="secondary-status" data-status="">`, outside `#results`.
- `<script id="sr-config" type="application/json">` generated by the server per run: `runId`, `profile`, `guard`, `schemaVersions`, `secondary.afterIssueSeq`, and an optional `fault` (only for fault-injection runs, section 14).

The input stays enabled while a search is pending, so a second search can be submitted.

### 5.2 Application behavior

State: `{ term, requestId, issueSeq, itemIds, version }`, initially `{ null, null, null, [], 0 }`. The page also keeps `latestIssuedSeq`.

On submit with term T:

1. `issueSeq = ++latestIssuedSeq`; `requestId = "rq-" + issueSeq`; label from the experiment constants (`1 → A`, `2 → B`).
2. Emit `request.issued`.
3. Start `fetch('/api/search?q=T', { cache: 'no-store', headers: { 'X-SR-Request-Id': requestId, 'X-SR-Run-Id': runId } })`.
4. If `issueSeq === secondary.afterIssueSeq`, in the same synchronous handler, emit `secondary.issued` and start `fetch('/api/secondary', …)` with `requestId = "rq-s1"`. This is the fixed point of SR-FUN-005 criterion 3.

When a search response arrives, a single synchronous handler runs. It has no `await`, no promise callback, no timer and no other emission between its steps:

1. Emit `response.processed` (with the `X-SR-Release-Id` header value).
2. Decide with a pure function `decide(guard, latestIssuedSeq, request)`:
   - Guard OFF: `accepted`, reason `guard-off`.
   - Guard ON and `issueSeq < latestIssuedSeq`: `rejected`, reason `obsolete`.
   - Guard ON and `issueSeq === latestIssuedSeq`: `accepted`, reason `current`.
3. Emit `decision`.
4. Reserve the numbers of the commit and, for an accepted response, of the render (section 5.2.1).
5. If accepted: mutate the state (`version + 1`), emit `state.commit` with `mutated: true`, render the DOM, read the DOM back, emit `dom.updated`.
6. If rejected: leave the state untouched and emit `state.commit` with `mutated: false`. No render, no `dom.updated`.

The decision function depends only on Guard, `issueSeq` and `latestIssuedSeq`. It has no input that comes from the secondary request.

When the secondary response arrives, the handler emits `secondary.processed` with the status and the state `version` observed before and after (equal), then writes the status text into `#secondary-status`. It does not touch the search state, `#results`, `latestIssuedSeq` or any search request. There is no retry logic. If any fetch rejects (for example when the server aborts a held request after a stop), the page emits `request.failed` with the `requestId` and does nothing else: no state change and no StateCommit.

Because the handler is synchronous, the events of one response form a contiguous run of application sequence numbers, and the DOM already reflects the state when the last event is emitted. This is what lets the harness prove "rendered" from an event and an independent DOM observation without timing assumptions.

### 5.2.1 Numbering of events, commits and renders

Three numbers are involved. They are defined once here, and the rest of the document uses these definitions.

| Number | Source | Assigned | Written to |
|---|---|---|---|
| `seq` | the page's event counter `seqCounter`, strictly increasing, one value per emitted event | at emission, or earlier by reservation (below) | every event |
| `commitSeq` | the page's commit counter, one value per StateCommit (accepted or rejected) | at reservation | `state.commit.data`, `dom.updated.data`, and `#results[data-commit-seq]` after an accepted commit |
| `renderSeq` | not a separate counter: the `seq` reserved for the future `dom.updated` event | at reservation | `#results[data-render-seq]`, `dom.updated.data.renderSeq`, and equal to `dom.updated.seq` |

Exact order for one search response, all inside the synchronous handler:

| Step | Action | Numbers involved |
|---|---|---|
| 0 | `response.processed` and `decision` are emitted in the ordinary way | `seq = s` and `s + 1` |
| 1 | **Reservation.** Accepted: `commitEventSeq = ++seqCounter`, `renderEventSeq = ++seqCounter` (two consecutive values), `commitSeq = ++commitCounter`. Rejected: `commitEventSeq = ++seqCounter` and `commitSeq = ++commitCounter`. No render number is reserved. | `s + 2`, `s + 3` (accepted) |
| 2 | **State mutation** (accepted only): build `stateAfter` with `version + 1` and assign it as the current state | none |
| 3 | **StateCommit:** emit `state.commit` with `seq = commitEventSeq` | `seq = s + 2` |
| 4 | **Render** (accepted only): write the DOM, including `data-commit-seq = commitSeq` and `data-render-seq = renderEventSeq` | `renderEventSeq = s + 3` |
| 5 | **DOM read-back** (accepted only): read the attributes and the items from the DOM that was just written | values read |
| 6 | **Emit `dom.updated`** with `seq = renderEventSeq`. Its data holds `commitSeq`, `renderSeq` and the read-back values. A self-check compares the read-back `data-render-seq` with `seq`; a difference emits `app.error` | `seq = s + 3` |

Why the numbers cannot disagree:

- The DOM receives the number that is reserved before it is written, and the event that later uses that same number is the one emitted at step 6. Nothing else consumes `seqCounter` between reservation and emission, because the handler is synchronous.
- An accepted response yields four contiguous sequence numbers (processed, decision, commit, `dom.updated`). A rejected response yields three. The verifier checks `dom.updated.seq = state.commit.seq + 1` for accepted responses (VC-N9).

**Reservation ledger and the emission rule.** Every reservation is recorded in `window.__SR__.ledger` as `{ seq, role, handlerId, state }`, with `role` `commit` or `render` and `state` `reserved`, `emitted` or `void`. There is one emission rule:

- `emit` accepts a number only if it is a fresh number that `emit` takes from `seqCounter` itself, or an open reservation (`state: reserved`) with the right role, and in both cases the number is greater than every number emitted so far.
- Numbers need not be consecutive at emission time. Contiguity is a property that the verifier checks afterwards with explicit accounting for every missing number, not a precondition of `emit`.

This rule does not contradict the handling of failures, because failure diagnostics always use fresh numbers, which are greater than any number already used.

| Situation | What the page does | Evidence left |
|---|---|---|
| Normal path | consumes the reservations in increasing order | contiguous numbers |
| `emit` called with a number that is not an open reservation, has the wrong role, or is not greater than the last emitted number | refuses it, takes a fresh number, emits `instrumentation.error` carrying the refused number and the reason, and voids the reservation if there was one | refused number absent, `instrumentation.error` present |
| Exception in the handler before any reservation | the `catch` emits `app.error` (kind `handler-exception`, with `phase`, `message`, `handlerId`) with a fresh number | no gap; the missing decision or commit is reported by VC-N5 and VC-N6 |
| Exception after a reservation | the `catch` marks every open reservation of that handler `void` and emits one `app.error` (kind `handler-exception`, with `phase`, `message`, `handlerId` and `voided`, the list of voided numbers) with a fresh number | a gap at the voided numbers, explained by the `app.error`. Events already emitted keep their numbers. |
| Reservation never emitted and no exception | at the freeze of 9.4, `closeReservations` voids it and emits `app.error` (kind `unemitted-reservation`) | same as above |
| The `app.error` cannot be delivered | the buffer and the console still hold it | the verifier sees it in the buffer but not in the persisted file (VC-N4), or an undeclared gap (VC-N2) |

Voided numbers are never reused, never renumbered and never emitted. The page never rewrites an emitted event. Example of the persisted order after a failure in the render step of an accepted response: `s` processed, `s + 1` decision, `s + 2` commit, `s + 4` `app.error` with `voided: [s + 3]`.

**What the verifier does with a gap.** VC-N2 requires `seq` to start at 1, never repeat and never go backwards, and it accounts for each missing number. A number listed in an `app.error` `voided` list is a declared void and gives the finding `sequence-void` with the diagnostic. A missing number that nobody declared gives `sequence-gap`. Both are INSTRUMENTATION_DEFECT: a voided reservation means the handler did not finish its steps, so the run is not a trustworthy source of StateCommit and render evidence. VC-N13 reports every `app.error` and `instrumentation.error` with its diagnostic. The diagnostic is evidence and is never removed or merged. The channels are compared over the set of emitted numbers, so a declared void is not a disagreement between channels (VC-N4). The drain of 9.4 expects the emitted numbers only, so a void does not stall the barrier.

The `decision` is emitted before the reservation because a rejected response reserves fewer numbers, and the decision has to be known first. This ordering keeps OR-2 (mutation precedes DOM update) true by sequence number.

These rules do not change P1 to P5 or OR-1 to OR-6. They fix how the numbers used by P4 (the commit's `commitSeq`), P5 (the DOM's `data-commit-seq`) and OR-5 (the DOM's `data-render-seq`) are assigned.

### 5.3 Fixture server (CMP-02)

One instance per run. Static and API surface, all other paths return 404:

| Path | Behavior |
|---|---|
| `GET /` | Serves `index.html` with the injected `sr-config` block. |
| `GET /app.js` | Serves the page script. |
| `GET /api/search?q=<term>` | Reads `X-SR-Request-Id`. Logs `request.arrived`, holds the response at a gate keyed by request id, logs `request.held`. After `release(requestId)`, logs `response.sent` and replies 200 with the fixture result set and header `X-SR-Release-Id`. An unknown term gets 404. This endpoint never returns 429. |
| `GET /api/secondary` | Replies immediately, with no gate, with the status from the profile (429 or 200) and a small JSON body. Logs `request.arrived` and `response.sent`. |

Common properties: only these files are served (no path traversal), `Cache-Control: no-store`, bound to `127.0.0.1` only, no outbound connections.

In-process control API (not reachable from the browser): `onHeld(requestId)` returns a promise resolved from the server's own record of the held request; `release(requestId, releaseId)`; `abortHeld(reason)` destroys sockets of still-held requests and logs `gate.aborted` for each; `close()`; `events` (the server log). Keeping the control surface in-process means the page can never open or release a gate, and no control traffic appears in the trace.

---

## 6. Deterministic Gates

### 6.1 Principle

Order is enforced by holding responses and releasing them on proof, not by delays. The harness waits on conditions and uses timers only as failure deadlines.

### 6.2 Event bus

`eventbus.cjs` is the one synchronization primitive. It stores every ingested event (from all sources) in arrival order and offers `waitFor(predicate, { timeoutMs, label })`. `waitFor` first scans the history, then subscribes, so an event that arrived before the call is not missed. It resolves when a matching event exists and rejects with a `GateTimeout` carrying the label and elapsed time when the deadline passes. It never polls. Playwright-side conditions (`waitForFunction`) use `polling: 'raf'`, which evaluates the actual DOM condition. Their wait is condition-based.

### 6.3 Run sequence (S0 to S12)

| Step | Action | Condition that must hold before the next step |
|---|---|---|
| S0 | Checks, exclusive run directory, `metadata.start`, server listen, tracing start, page open | page emitted `app.ready`; harness has the binding in place (`app.ready` also reports `bindingPresent`) |
| S1 | Submit A through the UI (fill, click) | app `request.issued` for A and server `request.held` for A (A is pending at the server) |
| S2 | Submit B through the UI | app `request.issued` for B, then app `secondary.issued` (fixed point), server `request.held` for B |
| S3 | Wait for the secondary response to be handled, then observe `#results` | app `secondary.processed` and the network observation of the secondary response. Then the harness reads `#results` and logs `dom.observed` with checkpoint `pre-release`, which must show an empty region (no commit yet). After this, nothing about the secondary request is pending, in every profile. |
| S4 | Write-ahead log `response.released` for B, then `server.release(B)` | server `response.sent` for B (joined by `releaseId`) |
| S5 | P1 | network observation `response.received` for B (Playwright `response` event, joined by the `X-SR-Request-Id` request header) |
| S6 | P2 | app `response.processed` for B with the matching `releaseId` |
| S7 | P3 | app `decision` B accepted and `state.commit` B with `kind: accepted` |
| S8 | P4 | `state.commit` B with `mutated: true` and `stateAfter.term === 'kiroween'` |
| S9 | P5 | app `dom.updated` for B and Playwright `waitForFunction` confirming `#results[data-term="kiroween"]` and `data-commit-seq` equal to the P4 commit sequence; then `dom.observed` (harness) |
| S10 | Optional checkpoint screenshot (SHOULD), logged as `checkpoint` | file written, or a recorded finding if it fails |
| S11 | Write-ahead log `response.released` for A with `proofRefs` (P1 to P5) and `appHighWater`, then `server.release(A)` | network `response.received` for A and the A chain below |
| S12 | Settle: wait for app `state.commit` for A (every decision has exactly one), and for `dom.updated` A when it was accepted. Then read the DOM (`dom.observed` final), take the final screenshot, and run the persistence barrier of section 9.4, which also reads the page buffer. | barrier finished, complete or recorded as incomplete |

`appHighWater` is the highest application sequence number the harness had ingested when it released A. Section 7.5 explains why it matters.

### 6.4 Proof recording

Each proof is written to the harness log as `gate.proof` with `proof` (`P1` to `P5`), the basis (source, sequence numbers of the events it relies on), `elapsedMs` and `timeoutMs`. All five proofs are written before the `response.released` event of A, and the release event lists them in `proofRefs`. The verifier does not trust these records. It recomputes each proof from the raw logs (check VC-P6).

### 6.5 Timeouts

Each wait has its own configured timeout and the run has an overall deadline. All values come from `experiment.cjs`, can be overridden by CLI flags (`--timeout-proof`, `--run-deadline`, and so on), and are recorded in `metadata.start` and in the fingerprint (4.4, category C), so a different timeout between runs of a batch is an unauthorized difference. Elapsed times of each wait are recorded in `metadata.end` and in `gate.proof` events (SR-NFR-004 criterion 2). The default values are provisional (section 4.2).

### 6.6 Failure handling when a gate is not met

When any wait in S3 to S9 times out, or any proof fails:

1. The harness does not release A (and not B, if the failure was before S4).
2. It writes `gate.timeout` to the harness log: failed step or proof, configured timeout, elapsed time, the list of unmet proofs, the last ingested application sequence number, and the last server sequence number.
3. It writes diagnostics into the run directory, create-only: `diagnostics/gate-timeout.json` (same fields plus a snapshot of pending server requests), `diagnostics/page.png`, `diagnostics/page.html`.
4. It marks the run `runStatus: stopped_precondition` with the failing step, then continues to the common finalization path (6.7). The run is retained, sealed and later classified INVALID_PRECONDITION (EL-8).

A failure after A has been released, for example an expected event that never arrives, is not a precondition failure. The harness records a `settle.timeout`, writes the same diagnostics, and the verifier reports missing required events as INSTRUMENTATION_DEFECT.

### 6.7 Cleanup (always executed, in this order)

1. `server.abortHeld('run-stopped')` so no socket stays open. Any held request logs `gate.aborted`.
2. Run the persistence barrier (section 9.4): wait for held requests to be reported as failed after the abort, freeze the page sequence, drain the binding and console channels, confirm acknowledgements, `fsync`, and read the page buffer. It runs on every path, including stops and aborts, and is bounded by its own deadline.
3. `context.tracing.stop({ path: <runDir>/trace.zip })` after verifying the path does not exist. If it throws, record it, keep whatever exists.
4. Close the page, the context and the browser, each in its own `try`. Errors are collected in `cleanupErrors` and never thrown over the evidence.
5. `server.close()`.
6. Flush and close all log file descriptors (`fsync` then `close`).
7. Write `metadata.end` (create-only).
8. Hash and seal (section 10).

Signal handlers for SIGINT and SIGTERM set an `aborting` flag and run the same path with `runStatus: aborted`. SIGKILL and power loss cannot be handled. Their result is section 10.6.

---

## 7. Event Model

### 7.1 Sources and sequences

| Source | Written by | File | Sequence | Time fields |
|---|---|---|---|---|
| `app` | the page (emitted) and the harness (ingested, written as received) | `app-events.jsonl` (all), `state-commits.jsonl` (the `state.commit` lines, byte-identical) | `seq`, assigned inside the page, starting at 1, strictly increasing (a gap is allowed only as a declared void and is a failure, section 5.2.1) | `tsWallMs` (`Date.now()`), `tsPerfMs` (`performance.now()`) |
| `harness` | harness | `harness-events.jsonl` | `hseq`, starting at 1 | `wallIso`, `monoNs` |
| `server` | fixture server | `server-events.jsonl` | `sseq`, starting at 1 | `wallIso`, `monoNs` |
| `network` | Playwright event listeners in the harness | `network.jsonl` | `nseq`, starting at 1 | `wallIso`, `monoNs` |
| `console` | harness (`page.on('console')`) | `console.jsonl` | `cseq`, starting at 1 | `wallIso`, `monoNs` |

Harness, server and network records come from one Node process and share the `monoNs` clock (`process.hrtime.bigint()`, written as a decimal string). The page has its own clock. The two clock domains are not mixed for ordering.

### 7.2 Envelope

All lines are one JSON object per line (JSONL), UTF-8, keys in a fixed order.

```text
{ "schemaVersion": "sr.event/1",
  "source": "app" | "harness" | "server" | "network" | "console",
  "runId": "<runId>",
  "seq": <int>,                // seq | hseq | sseq | nseq | cseq according to source
  "type": "<event type>",
  "stage": 1..8 | null,
  "ts": { ... per source ... },
  "corr": { "requestId": "rq-1", "label": "A", "issueSeq": 1, "releaseId": "rel-2" },   // as applicable
  "data": { ... type-specific ... } }
```

For the `app` source the sequence field is named `seq`; the file name tells the source.

### 7.3 Event catalogue

| Stage | Type | Source | Required data fields |
|---|---|---|---|
| 1 Issue | `request.issued` | app | `term`, `url` |
| 1 Issue (secondary) | `secondary.issued` | app | `url`, `afterIssueSeq` |
| 2 Release | `response.released` | harness | `requestId`, `releaseId`, `proofRefs` (A only), `appHighWater` |
| 2 Release | `response.sent` | server | `requestId`, `releaseId`, `status`, `bodySha256` |
| 2 Hold | `request.arrived`, `request.held` | server | `requestId`, `path`, `query` |
| 3 Network arrival | `net.request`, `net.response`, `net.requestfinished`, `net.requestfailed` | network | `requestId` (from header), `method`, `path`, `status`, `releaseId` (response header) |
| 3 Network arrival | `response.received` | harness | `requestId`, `nseq` of the `net.response` |
| 4 Processing | `response.processed` | app | `releaseId`, `status` |
| 4 Processing (secondary) | `secondary.processed` | app | `status`, `versionBefore`, `versionAfter` |
| 5 Decision | `decision` | app | `decision`, `reason`, `guard`, `latestIssuedSeq` |
| 6 Mutation | `state.commit` | app | see section 8 |
| 7 DOM update | `dom.updated` | app | `commitSeq`, `renderSeq`, `term`, `itemIds`, `readBack` |
| 8 DOM observation | `dom.observed` | harness | `checkpoint` (`pre-release`, `b-rendered` or `final`), `term`, `itemIds`, `commitSeq`, `renderSeq`, `regionSha256` |
| support | `gate.proof`, `gate.timeout`, `settle.timeout`, `gate.aborted`, `checkpoint`, `run.started`, `run.stopped`, `run.finalized`, `app.ready`, `app.error`, `instrumentation.error`, `request.failed` (app), `persistence.barrier`, `persistence.timeout` | harness, server or app | per type |

### 7.4 Identifiers and correlation

- `runId`: `SR-<PROFILE>-<UTC yyyymmddThhmmssZ>-r<NN>-<6 hex>`. The hex part comes from `crypto.randomBytes`. Used as directory name and in every file and event.
- `requestId`: `rq-1` (A), `rq-2` (B), `rq-s1` (secondary), set by the page and sent as `X-SR-Request-Id`. The server logs it. The network recorder reads it from request headers. This joins app, server and network records without timestamps.
- `releaseId`: `rel-<n>`, issued by the harness, passed to `server.release`, returned by the server in `X-SR-Release-Id`, read by the page into `response.processed`, and seen by the network recorder in response headers. It joins the harness release, the server send, the network arrival and the application processing of the same response.
- `commitSeq`: 1, 2, 3 within a run, assigned by the page at reservation. `renderSeq` is the `seq` reserved for the `dom.updated` event and equals it. Both are written to `#results` as data attributes before `dom.updated` is emitted, so the DOM itself carries the identifier of the commit that produced it. The exact order of reservation, mutation, StateCommit, render, DOM read-back and `dom.updated` is in section 5.2.1.
- Verification identifiers: `V-<UTC>-<6 hex>`. Batch identifiers: `B-<UTC>-<6 hex>`.

### 7.5 Proving causal order across sources without relying on clocks

Order across files is established from these facts, in decreasing strength. Timestamps are used only to look for contradictions.

1. **Strictly increasing per-source sequences.** Within a source, order is the sequence number. The page assigns `seq` at emission, so the order is the emission order even if delivery to the harness were reordered. The verifier checks that `seq` starts at 1, never repeats and never goes backwards in file order, and accounts for every missing number: declared in an `app.error` (`sequence-void`) or undeclared (`sequence-gap`). Both are failures (5.2.1).
2. **Identifier joins.** `requestId` and `releaseId` link records of different sources about the same request or release (7.4).
3. **Write-ahead release.** The harness appends `response.released` before it calls `server.release`. Within the harness log, a release therefore precedes every network arrival the harness records for that response.
4. **High-water mark.** The release event of A records `appHighWater`, the highest app `seq` ingested at that moment. Because the harness waited for the `dom.updated` of B (and for the DOM observation) before releasing A, `appHighWater` is at least the `seq` of that `dom.updated`. The response of A is sent only after the release. The page can process A only after receiving it, and the page counter only increases. Hence every application event that belongs to the **response** of A, that is `response.processed`, `decision`, `state.commit` and, for an accepted response, `dom.updated`, has `seq > appHighWater >= seq(dom.updated B)`. The inequality does **not** apply to `request.issued` of A (nor to `secondary.*` events): A is issued before B by design (VC-P4), so its `request.issued` necessarily has a lower `seq` than everything in B's chain. The verifier checks the two cases separately from the raw files: the issue of A before the issue of B, and the response chain of A after `appHighWater`. This gives "B was rendered before A was processed" from a causal argument, not from time.
5. **DOM linkage.** The DOM observation of B reports `commitSeq` and `renderSeq` read from the DOM. They must equal the `commitSeq` of the accepted B commit and the `seq` of its `dom.updated`. The harness's DOM observation is therefore tied to a specific application event.
6. **Monotonic clock as a consistency check.** For harness, server and network records, which share `monoNs`, the verifier checks that `monoNs` does not contradict the causal order. A contradiction is reported as a finding. A page timestamp is never compared with a `monoNs` value.

Limits: the application's own events are the application's claims. They are corroborated by independent observations (server log, Playwright network events, DOM read by Playwright, the trace), not proven by themselves. The order in which B and the secondary request reach the server is not controlled (section 12.4).

### 7.6 Integrity validations on events

Applied by the verifier (VC-N1 to VC-N5, VC-N10): every line parses and validates against the schema of its `type`; `schemaVersion` is known; `runId` equals the directory's `runId`; sequences are strictly increasing per source and every gap is accounted for (5.2.1); every `state.commit` has exactly one `decision` with the same `requestId` and the same outcome; each join key has a partner in the other sources; no event type outside the catalogue; no field missing.

---

## 8. StateCommit

### 8.1 Schema `sr.state-commit/1`

The StateCommit is an `app` event of type `state.commit` with this `data`:

| Field | Meaning |
|---|---|
| `commitSeq` | 1, 2, … within the run |
| `requestId`, `label`, `issueSeq`, `term` | the request the decision applies to |
| `kind` | `accepted` or `rejected` |
| `mutated` | boolean, `true` only for `accepted` |
| `reason` | `current`, `guard-off` (accepted) or `obsolete` (rejected) |
| `guard` | `ON` or `OFF` as configured |
| `latestIssuedSeq` | value used by the decision |
| `stateBefore`, `stateAfter` | `{ term, requestId, issueSeq, itemIds, version }` |

Rules enforced by the application and checked by the verifier (VC-N7, VC-N8):

- Accepted: `mutated = true`, `stateAfter.version = stateBefore.version + 1`, `stateAfter` reflects the response.
- Rejected: `mutated = false`, `stateBefore` deep-equals `stateAfter` (including `version`), a reason is present, and no `dom.updated` exists for that request.
- Exactly one StateCommit per search-response decision, none for the secondary request.
- Continuity: `stateAfter` of commit n deep-equals `stateBefore` of commit n+1, and the first `stateBefore` is the initial state. A hidden mutation breaks the chain.
- `version` changes if and only if `mutated` is true, so a mutation cannot be hidden behind a `rejected` record.

The application emits StateCommit explicitly in its own code (SR-FUN-008 criterion 7). Playwright generates nothing of this.

### 8.2 Last effective state change versus last recorded decision

The verifier computes two independent values from the raw logs and stores both in the verification report:

- `lastEffectiveStateChange` = the last `state.commit` with `mutated: true` (its request label and `stateAfter`).
- `lastRecordedDecision` = the last `decision` event of any kind (its request label and decision).

Expected rows compare each value separately. In PASS and CONTROL they differ (B and A rejected). In FAIL and ABLATION they are the same request (A). A verifier that conflates them would fail TU10.

### 8.3 Consistency with the final DOM

The final `dom.observed` (harness) and the page buffer's `finalState` must agree with `lastEffectiveStateChange.stateAfter`:

| Compared | Must equal |
|---|---|
| DOM `data-term` | `stateAfter.term` |
| DOM `<li data-item-id>` list | `stateAfter.itemIds` |
| DOM `data-commit-seq` | `commitSeq` of the last effective commit |
| DOM `data-render-seq` | `seq` of the `dom.updated` of that commit |
| Page buffer `finalState` | `stateAfter` of the last effective commit |

Any mismatch is INSTRUMENTATION_DEFECT (OR-5). In PASS and CONTROL the DOM must also be unchanged between the checkpoint observation and the final observation (same `renderSeq`), which shows the rejected response did not touch the DOM.

---

## 9. Event Persistence

### 9.1 Chosen mechanism

**Primary:** a Playwright context binding. The harness calls `context.exposeBinding('__sr_emit', handler)` before the page loads. The page calls `window.__sr_emit(event)` for every event. The binding runs over the browser's debugging channel, not HTTP, so it adds no request to the application traffic or the trace. The handler, in the harness process, validates the envelope minimally, appends the line to `app-events.jsonl` through an exclusively created file descriptor (and to `state-commits.jsonl` for `state.commit`), and publishes the event on the event bus.

**Complementary channels:**

1. Console: the page also calls `console.debug('SRLOG ' + JSON.stringify(event))`. The harness records every message with that prefix in `console.jsonl`.
2. Page buffer: the page keeps all emitted events and its current state in `window.__SR__`. At finalize, the harness reads it once and writes `page-buffer.json`.

### 9.2 Guarantees

- Ordering identity comes from the page's `seq`, not from arrival order.
- A binding call fails loudly if the binding is missing: the page then emits `instrumentation.error` to the buffer and console, and the verifier reports INSTRUMENTATION_DEFECT.
- After the persistence barrier (section 9.4) the verifier requires the three channels to agree event by event on `seq` and content over the emitted numbers of the closed sequence `1..E` (VC-N4): `app-events.jsonl` (persisted), `page-buffer.json` and the parsed console lines. Any difference over `1..E`, including events that the barrier could not drain before its deadline, is INSTRUMENTATION_DEFECT with the missing sequence numbers named.
- Appends use an open descriptor with `fsync` at finalize, so a harness crash loses at most the last unsynced lines, which the page buffer comparison would have shown had the run completed.

### 9.3 Limitations

- All three channels originate in the page's own code. They detect transport loss and corruption. They do not prove that the application describes its behavior truthfully. That is why independent observations (server log, network recorder, DOM read, trace) are required and cross-checked.
- Console messages can be dropped if the page closes early. The console channel is therefore complementary and never the only source (this matches SR-EVD-005 criterion 2).
- Whether the binding exists before `app.js` runs is an assumption to verify in G1-03 (section 17.5). The page checks for it at startup and reports `bindingPresent` in `app.ready`.
- Delivery through the binding and the console is asynchronous. Without a barrier, a late delivery would look like a loss. Section 9.4 defines how that is avoided without arbitrary waits.

### 9.4 Emission, confirmation, persistence and finalization barrier

**Page side, per event.** Inside the handler, synchronously: (1) take the `seq` (ordinary or reserved, section 5.2.1); (2) append the envelope to `window.__SR__.events` and set `lastSeq`; (3) `console.debug('SRLOG ' + json)`; (4) call `window.__sr_emit(envelope)` without awaiting it. The promise returned by the binding has a single reaction that adds the acknowledged `seq` to `window.__SR__.ackedSet` and counts rejections in `bindingErrors`. That reaction emits nothing, starts nothing and touches no application state. It is diagnostic only: the authority on persistence is the reconciliation of the persisted channels (see "Authority and acknowledgements" below). No decision, StateCommit or render step waits on the binding. The cost of the binding call is the same in every profile, and the order of A and B is fixed by the gates and not by timing, so this cost cannot reorder them.

**Harness side, receipt and persistence.** The binding handler `ingest(envelope)`: (a) validates the envelope minimally; (b) detects a duplicate or out-of-order `seq` and records `ingest.anomaly`; (c) writes the line to `app-events.jsonl` (and to `state-commits.jsonl` for a StateCommit) with `fs.writeSync`; (d) publishes the event on the event bus and adds `seq` to the `ingestedSet`; (e) returns `{ seq, persisted: true }` to the page. The acknowledgement is returned only after step (c) has completed, so an acknowledged event has been handed to the operating system. Durable `fsync` happens at the end of the barrier. The console recorder keeps its own set of `seq` values from the `SRLOG` lines.

**Finalization barrier.** It runs once on every path (normal end, gate stop, abort), before tracing is stopped and before the page is closed:

| Step | Action | Condition |
|---|---|---|
| B1 Quiesce | Normal runs: S12 already waited for the last expected event. Stop paths: after `server.abortHeld`, wait for the page's `request.failed` event of each aborted request. | bus condition per request, bounded by the drain deadline; requests not reported are recorded as `unobserved` |
| B2 Freeze | `page.evaluate(() => __SR__.freeze())` first runs `closeReservations` (5.2.1), which voids any reservation that was never emitted and emits `app.error` for it. It then sets `frozen` and returns `{ lastSeq, pending, voided }`, where `voided` is the set of reserved numbers that were never emitted. `E = lastSeq`. After the freeze, `emit` takes no sequence number and records only a `postFreeze` count and event types. | the sequence is closed at `E`; the numbers that must arrive are `{1..E}` minus `voided` |
| B3 Drain | Wait until the binding channel and the console channel have each received every number of `{1..E}` minus `voided`. | event-driven on the bus, no polling and no sleep |
| B4 Ack diagnostic | `page.waitForFunction(() => __SR__.ackedAll())`, true when `ackedSet` holds every emitted number. The result is recorded as `ackStatus` (`ok` or `incomplete`). It never changes `status`. | condition-based, after B3, bounded by `drainTimeoutMs` measured from its own start. Expiry records `ackStatus: incomplete` and a diagnostic, not `persistence.timeout` |
| B5 Persist | `fsync` of `app-events.jsonl`, `state-commits.jsonl` and `console.jsonl` | after B3 |
| B6 Read | `page.evaluate` returns events, state, counters, `postFreeze` and `bindingErrors`, written to `page-buffer.json` | after B3 |
| B7 Record | Write the harness event `persistence.barrier` with `expectedSeq` (`E`), `voided`, the number of values received per channel, `ackedCount`, `ackStatus`, `postFreezeCount`, `bindingErrors`, `elapsedMs`, `status` (`complete` or `incomplete`, decided only by B1 and B3) and the missing sequence numbers per channel. Mirror `status` in `metadata.end.persistenceStatus`. | |

B1 and B3 share the deadline `drainTimeoutMs` (provisional default 5000 ms, calibrated in G1-03). B4 uses the same value, measured from its own start, and only produces a diagnostic. A deadline only bounds failure. The barrier never decides that delivery is complete because time passed.

**Timeout and loss.** If B1 or B3 reach the deadline, the harness writes `persistence.timeout` and `diagnostics/persistence-timeout.json` (missing sequence numbers per channel, the last ingested numbers), sets `persistenceStatus: incomplete`, and continues finalization so nothing hangs and the evidence is kept. The verifier then reports INSTRUMENTATION_DEFECT with the finding `persistence-incomplete`. A delivery that arrives before the deadline is not a defect, because the barrier waits for it. A delivery that arrives after the deadline cannot be told apart from a loss and is treated as one. This is the reason the deadline is configurable and measured.

**Authority and acknowledgements.** The authoritative criterion for "the events were persisted" is the reconciliation of the persisted channels over the emitted numbers (binding file, console file and page buffer, VC-N4), together with a barrier whose B1 and B3 completed. The acknowledgement is not part of that criterion. Its return path (the binding promise, `ackedSet`, `bindingErrors`) is a diagnostic. If the channels reconcile and an acknowledgement is missing, or the binding promise was rejected after the line had been written, then the barrier status stays `complete`, no `persistence.timeout` is written, the verifier records the finding `ack-diagnostic` (with `ackStatus`, `ackedCount` and `bindingErrors`), and the classification does not change. A missing acknowledgement matters only when it comes with a missing event, and in that case the missing event, not the acknowledgement, is the defect (B3 and VC-N4). Justification: an acknowledgement only says that the harness handler returned. It does not say that the line is intact, and the persisted file that the verifier reads directly is a stronger source. No sleep or fixed wait is involved, because B4 is a condition on page state.

**What the verifier uses.** VC-N4 compares the channels over the emitted numbers of the closed sequence `1..E` (from `page-buffer.json` and the barrier record). VC-N12 requires `status: complete` (decided by B1 and B3), no `persistence.timeout` and `postFreezeCount = 0`. `ackStatus`, `ackedCount` and `bindingErrors` are not criteria: they are reported as the finding `ack-diagnostic` when they show a problem while the persisted channels reconcile.

---

## 10. Evidence Lifecycle

Lifecycle: **capture → finalize → hash → seal → verify** (Requirements section 2.6).

### 10.1 Locations

| Kind | Location | Written by |
|---|---|---|
| Raw run artifacts | `lab/g1/evidence/<runId>/` | harness, Playwright (trace only) |
| Original screenshots | `lab/g1/evidence/<runId>/screenshots/` | harness |
| Original trace | `lab/g1/evidence/<runId>/trace.zip` | Playwright |
| Gate diagnostics | `lab/g1/evidence/<runId>/diagnostics/` | harness (captured before finalize) |
| Per-run manifest | `lab/g1/manifests/<runId>.manifest.json` | seal step |
| Seal receipt | `lab/g1/manifests/<runId>.seal.json` | seal step |
| Verification reports | `lab/g1/manifests/verification/<runId>.<verificationId>.report.json` | verifier |
| Batch journal and record | `lab/g1/manifests/batches/<batchId>.journal.jsonl`, `<batchId>.batch.json` | batch runner |
| Normalized artifacts | `lab/g1/normalized/<normalizationId>/` | G1-05, not created by capture activities |
| Original G1-A01 environment manifest | `lab/g1/manifests/G1-A01-environment.txt` | untouched |

Verification reports go in `lab/g1/manifests/verification/` because the repository requires `manifests/` to stay tracked by git, and a report is not raw evidence and does not belong inside a per-run directory. A new top-level directory for reports is avoided (D-05).

### 10.2 Per-run directory

```text
lab/g1/evidence/<runId>/
  metadata.start.json         written after launch, before first navigation
  metadata.end.json           written at finalize
  harness-events.jsonl
  server-events.jsonl
  network.jsonl
  app-events.jsonl
  state-commits.jsonl
  console.jsonl
  page-buffer.json            read from the page at finalize
  trace.zip                   Playwright, unmodified
  screenshots/checkpoint-b-rendered.png   SHOULD
  screenshots/final.png
  dom/final-page.html         page content at the end
  dom/final-state.json        DOM observation of #results and #secondary-status
  diagnostics/…               only on a stop, error or interrupted finalize
```

Required set by phase: a `completed` run requires everything except `diagnostics/` and the checkpoint screenshot. A `stopped_precondition` run requires `metadata.*`, the five logs, `state-commits.jsonl` (may be empty), `console.jsonl`, `page-buffer.json` when the page was alive, `trace.zip`, and `diagnostics/gate-timeout.json` with `diagnostics/page.png`. The verifier derives the phase from the logs (section 11.3), not only from the declared status.

### 10.3 Steps

**Capture.**
1. Pre-checks: unknown profile, ABLATION not enabled, environment pins, G1-A01 and lockfile hashes. Any failure exits with its pre-run code and writes nothing (CL-7).
2. Compute `runId`. Create `lab/g1/evidence/<runId>/` with `fs.mkdirSync(path, { recursive: false })`, which fails if it exists (EEXIST gives exit 4). Create subdirectories the same way.
3. Open every harness-written file with flag `wx` (create-only). Playwright writes only `trace.zip`, to a path the harness has just verified does not exist. Screenshots and DOM files are captured to memory and written by the harness with `wx`.
4. The metadata, scenario and gate sequence of section 6 run.

**Finalize.** After cleanup (6.7): flush and `fsync`, close descriptors, write `metadata.end.json`. After this point nothing writes into the directory (EL-1). A final `run.finalized` event is the last line of `harness-events.jsonl`, written before `metadata.end.json`.

**Hash.** Compute SHA-256, by streaming, for every file in the run directory (sorted by relative path), every source file under `scripts/searchrace/` (excluding `tests/`), and `package-lock.json`. Hashing happens only after finalize.

**Seal.**
1. Build the manifest (`sr.manifest/1`): `runId`, `createdUtc`, `captureStatus` (from `metadata.end`), `files[]` (`path`, `size`, `sha256`), `sources[]`, `fingerprintAtSeal` (recomputed from the files on disk at seal time, 4.4), `lockfile`, `gitCommit`, `workingTree` summary, tool versions, and the SHA-256 of the registry. The manifest is stored outside the run directory and does not list itself. It never contains its own hash. This removes the circular self-hash (EL-5).
2. Write it to `lab/g1/manifests/<runId>.manifest.json` with `wx`, `fsync`, then read it back and compute its SHA-256 over the bytes on disk.
3. Write the seal receipt `lab/g1/manifests/<runId>.seal.json` with `wx`: `schemaVersion`, `runId`, manifest path, `manifestSha256`, `manifestSize`, `sealedUtc`, `sealerSourceSha256`, `state: "sealed"`.
4. Best effort, set files to mode `0444` and directories to `0555` (SHOULD, OQ-16). This guards against accidents by the same user. It is not a security boundary.

**Verify.** The verifier recomputes hashes and writes a new report (section 11). It never edits the run, manifest or receipt.

Chain of hashes: files → manifest (`files[]`) → receipt (`manifestSha256`) → verification report (records the receipt and manifest hashes it saw) → batch record. The receipt itself is covered by reports and batch records, not by itself.

### 10.4 Retention

Every run is kept, whatever its classification: completed, stopped by a gate timeout, unexpected, instrumentation defect, partial or interrupted (EL-2). Nothing is deleted, renamed or replaced. A retry is a new run with a new `runId`. Diagnostic runs (calibration, fault injection) are real runs with a `purpose` field and are kept too. Tool tests run under a temporary root outside the repository (section 14.1).

### 10.5 No-overwrite rules

- Directory creation is exclusive. File creation uses `wx`. `lib/fsx.cjs` is the only module that opens evidence files for writing, and it exposes only create-only operations (`createDir`, `createFile`, `appendHandle`, `createFileFromBuffer`). There is no overwrite operation to call by mistake.
- Before handing a path to Playwright, `fsx.assertAbsent(path)` is called.
- Verification reports, batch journals, manifests, receipts and corrections are always new files. A correction references the file it corrects by path and SHA-256.
- A unit test (TU07) checks that every writer refuses an existing target and leaves it unchanged, and a static check (T-INSPECT-1) searches scripts for `writeFile`, `createWriteStream` or `openSync` with a write flag outside `fsx.cjs`.

### 10.6 Interrupted captures and unsealed directories

| Situation | State left | Verifier result |
|---|---|---|
| SIGINT or SIGTERM | harness finalizes with `runStatus: aborted`, `captureStatus: partial`, hashes and seals what exists | FAILED_CAPTURE |
| Tracing stop fails, or a mandatory file cannot be written | same path, `captureStatus: partial`, error recorded | FAILED_CAPTURE |
| SIGKILL, power loss or crash during capture | no `metadata.end`, no manifest, no receipt. Directory kept as is. | FAILED_CAPTURE (not sealed) |
| Crash between manifest and receipt | manifest without receipt, kept | FAILED_CAPTURE (not sealed) |

Optional operator tool `tools/seal-interrupted.cjs` (SHOULD): given a `runId` whose directory has no seal receipt (an orphan manifest may exist and is kept), it creates one new file `diagnostics/interrupted-finalize.json` (create-only, listing files present and the last harness sequence), then runs hash and seal with `captureStatus: interrupted`. If an orphan manifest exists, the new manifest gets a new unique name (`<runId>.manifest.r<k>.json`). The receipt names its manifest by path, so the verifier locates the manifest from the receipt and not by naming convention. It never edits existing files and is never run automatically. The run is still classified FAILED_CAPTURE, because `metadata.end` is absent. Its purpose is to make partial evidence tamper-evident, not to rescue the run (EL-7).

**Seal states.** The seal step writes the manifest first and the receipt last. The presence of the receipt therefore means that the seal completed. The verifier determines the seal state before it runs any check, from the files present only:

| Seal state | Files present | Meaning | VC-C1 | VC-I2 to VC-I5 | Primary class if nothing else fails |
|---|---|---|---|---|---|
| S0 unsealed | no receipt, no manifest | capture stopped before sealing | fail | not-applicable | FAILED_CAPTURE |
| S1 orphan manifest | manifest, no receipt | crash between manifest and receipt, or the receipt was removed | fail | not-applicable; the manifest is compared with the files as an informational finding `orphan-manifest`, without a class | FAILED_CAPTURE |
| S2 orphan receipt | receipt, no manifest | a completed seal lost its manifest | pass (the seal completed) | VC-I2 fails | INTEGRITY_FAILURE |
| S3 sealed | receipt and the manifest it names | seal completed | pass | applicable | decided by the checks |

Consequences:

- A run that was interrupted before sealing (S0, S1) is FAILED_CAPTURE on account of its seal state. Its seal state alone cannot make it INTEGRITY_FAILURE, because the seal integrity checks have nothing to verify. An independent condition still applies: if VC-I1 (G1-A01 and lockfile hashes) is violated, the run is INTEGRITY_FAILURE and FAILED_CAPTURE is listed as a secondary finding. A removed receipt is indistinguishable from a crash before the receipt was written. This limitation is stated, and the orphan manifest is kept and reported.
- A sealed run (S2, S3) whose receipt, manifest or content fails an integrity check is INTEGRITY_FAILURE. It cannot be FAILED_CAPTURE for the same condition, because VC-C1 passes.
- A sealed run with partial capture (S3, integrity checks pass, `captureStatus` not `complete`) is FAILED_CAPTURE through VC-C2.
- VC-I1 (G1-A01 and lockfile hashes) is independent of the seal state and applies in all states.
- If two conditions are really present, for example S3 with an altered file and `captureStatus: partial`, the precedence applies and the lower-precedence one is listed as a secondary finding (11.4).

### 10.7 Original evidence protection

- `baseline.cjs` reads the G1-A01 hashes by parsing the "Baseline G1-A01 hashes" section of `.kiro/steering/evidence-policy.md` (read-only), so the values live in one place. If the section cannot be parsed, the tool refuses to run (exit 5) instead of using stale values.
- The check runs before a run (refusal if it fails, exit 5) and after the run (a mismatch makes the run INTEGRITY_FAILURE).
- The tools never open anything under `lab/g1/evidence/` that is not inside the current `runId`, and never write to `lab/g1/manifests/G1-A01-environment.txt` or `lab/g1/scripts/chromium-smoke.cjs`.

---

## 11. Verification Engine

### 11.1 Inputs and outputs

Input: a `runId` (or batch). The verifier reads only the run directory, its manifest and receipt, the registry (CMP-01) and the shared libraries. It never imports the harness.

Output: one report per verification, `sr.verification/1`, new file, containing `verificationId`, `runId`, hashes of the manifest, receipt and verifier sources, the check results, `primaryClassification`, `secondaryFindings`, the derived values (`lastEffectiveStateChange`, `lastRecordedDecision`, decision for A, final DOM state), the expected row and the exit code. It also prints a human-readable line per check. If the oracle check (VC-B1) refuses, no report is written and the exit code is 5.

### 11.2 Checks

Each check has an identifier, a class (the classification it produces when it fails) and the requirements it supports. Each observable condition is owned by exactly one check, and each check by exactly one class, so the same state cannot produce two contradictory classes.

Every check ends with one status:

| Status | Meaning |
|---|---|
| `pass` | the condition holds |
| `fail` | the condition is present and violated. Only `fail` contributes a class. |
| `not-applicable` | the check has nothing to verify in this seal state or phase (for example integrity checks in an unsealed run) |
| `skipped` | an input needed by an applicable check is missing, for a reason that is itself reported by another check |
| `not-evaluated` | withheld by a rule of 11.4 (outcome checks when a higher class exists) |

The seal state (section 10.6) is determined first. The oracle check VC-B1 runs before any classification. All other checks run when their inputs exist, so a missing file does not hide other findings.

| Check | Verifies | Class on failure |
|---|---|---|
| VC-B1 | Oracle check before classification: the matrix parsed from the approved Requirements equals the expected values and settings in `profiles.cjs` and the reference digest, and the SHA-256 of `requirements.md` is consistent with the active reference file under its drift policy (11.9) | none: refusal, exit 5, no classification |
| VC-I1 | G1-A01 baseline hashes and `package-lock.json` hash unchanged. Applies in every seal state | INTEGRITY_FAILURE |
| VC-I2 | Applicable if the seal receipt exists. The receipt is valid, the manifest it names exists, and the bytes of that manifest hash to `manifestSha256` | INTEGRITY_FAILURE |
| VC-I3 | Applicable if sealed (S3). Every manifest file exists with the recorded size and SHA-256 | INTEGRITY_FAILURE |
| VC-I4 | Applicable if sealed (S3). No file in the run directory is unlisted in the manifest | INTEGRITY_FAILURE |
| VC-I5 | Applicable if sealed (S3). Manifest and receipt schemas valid, manifest does not list itself, `runId` consistent across directory name, manifest, receipt and those metadata files that exist and are listed in the manifest. A missing metadata file is a capture matter (VC-C2, VC-C3), not an integrity matter. | INTEGRITY_FAILURE |
| VC-C1 | The seal completed: the seal receipt exists. No receipt (S0 or S1) fails this check | FAILED_CAPTURE |
| VC-C2 | `metadata.end` exists and `captureStatus` is `complete` | FAILED_CAPTURE |
| VC-C3 | Required artifacts for the reached phase exist, are readable and parse | FAILED_CAPTURE |
| VC-C4 | `trace.zip` opens with the minimal ZIP reader (11.10), every entry reads and passes its CRC-32, and `trace.trace` and `trace.network` are present | FAILED_CAPTURE |
| VC-C5 | `trace.network` parses and contains an entry for each of A, B and the secondary request, each with an HTTP status field, for the phases reached (11.10). This check is mandatory and is not replaced by `network.jsonl` | FAILED_CAPTURE |
| VC-C6 | Final screenshot is a valid PNG (signature and size). A missing checkpoint screenshot is a finding only. | FAILED_CAPTURE |
| VC-C7 | The fingerprint recorded in `metadata.start` equals `fingerprintAtSeal` in the manifest, component by component: neither code nor configuration changed while the run was captured (4.4, R-4) | FAILED_CAPTURE |
| VC-F1 | Drift since capture (4.4, R-5): the fingerprint recomputed at verification time against the recorded one, by component and by path. Ends `pass` with the finding `source-drift` when they differ | none: finding only, never a class |
| VC-N1 | Every line parses and validates against its schema | INSTRUMENTATION_DEFECT |
| VC-N2 | Per-source sequences start at 1, never repeat and never go backwards, and every missing number is accounted for: `sequence-void` if declared in an `app.error` `voided` list, `sequence-gap` if not (5.2.1). Both fail | INSTRUMENTATION_DEFECT |
| VC-N3 | Every event carries the run's `runId` | INSTRUMENTATION_DEFECT |
| VC-N4 | After the persistence barrier (9.4), persisted events, page buffer and console agree event by event over the emitted numbers of the closed sequence `1..E` | INSTRUMENTATION_DEFECT |
| VC-N5 | Required events of every stage present for the reached phase | INSTRUMENTATION_DEFECT |
| VC-N6 | Each decision has exactly one StateCommit and the stage order of OR-2 holds per request | INSTRUMENTATION_DEFECT |
| VC-N7 | StateCommit semantics (`kind`, `mutated`, `version`, equality for rejected) | INSTRUMENTATION_DEFECT |
| VC-N8 | State continuity across commits and page-buffer `finalState` equals last effective `stateAfter` | INSTRUMENTATION_DEFECT |
| VC-N9 | Final DOM consistent with the last effective state change (OR-5). `data-render-seq` equals the `seq` of the `dom.updated` of that commit, `data-commit-seq` equals its `commitSeq`, and `dom.updated.seq = state.commit.seq + 1` for accepted responses (5.2.1) | INSTRUMENTATION_DEFECT |
| VC-N10 | Joins: every network response joins a server `response.sent` and, for releases, a harness release by `requestId` and `releaseId`, with equal status. The statuses in the trace entries, in `network.jsonl` and in the server log agree | INSTRUMENTATION_DEFECT |
| VC-N11 | Declared `runStatus` and stop reason agree with the logs | INSTRUMENTATION_DEFECT |
| VC-N12 | Persistence barrier: `persistence.barrier` status `complete` (decided by B1 and B3), no `persistence.timeout`, `postFreezeCount = 0`. Acknowledgement problems (`ackStatus`, `bindingErrors`) end `pass` with the finding `ack-diagnostic` (9.4) | INSTRUMENTATION_DEFECT |
| VC-N13 | No `app.error` and no `instrumentation.error` in the application log. Each one is reported with its diagnostic (5.2.1) | INSTRUMENTATION_DEFECT |
| VC-P1 | Profile settings in `metadata.start`, `app.ready`, server log and secondary response equal the registry for the profile | INVALID_PRECONDITION |
| VC-P2 | Environment pins in metadata equal the pinned versions | INVALID_PRECONDITION |
| VC-P3 | Fingerprint of the run (4.4, R-2): internally consistent, equal to `fpExpected` when present, and equal to the batch reference in the journal when the run belongs to a batch. An unauthorized difference in the experimental configuration (category C of 4.4, timeouts included) is listed by component and path and fails the check. Guard and secondary status are the only authorized differences and are checked by VC-P1. Logistic metadata (category B) is not compared. Without a reference, only internal consistency is checked and the finding `no-batch-reference` is recorded (SR-FUN-015) | INVALID_PRECONDITION |
| VC-P4 | A issued before B, and A held at the server before B was issued | INVALID_PRECONDITION |
| VC-P5 | Secondary request exists, issued after B's `request.issued` and before any release, handled before B's release, with the profile's status | INVALID_PRECONDITION |
| VC-P6 | P1 to P5 recomputed from raw logs and each satisfied before A's release | INVALID_PRECONDITION |
| VC-P7 | Causal chain OR-6, including `appHighWater`: every event of the response chain of A (`response.processed`, `decision`, `state.commit` and, if accepted, `dom.updated`) has `seq > appHighWater >= seq(dom.updated B)`. `request.issued` of A is not part of this condition: it precedes B (VC-P4) | INVALID_PRECONDITION |
| VC-P8 | No `gate.timeout` and no `run.stopped` with a precondition reason | INVALID_PRECONDITION |
| VC-P9 | No non-localhost request, no `net.requestfailed` for A or B, search endpoint never returned 429 | INVALID_PRECONDITION |
| VC-P10 | Secondary independence checks of section 12.3 | INVALID_PRECONDITION |
| VC-O1 | Decision for A equals the expected row | UNEXPECTED |
| VC-O2 | Last effective state change equals the expected row | UNEXPECTED |
| VC-O3 | Last recorded decision equals the expected row | UNEXPECTED |
| VC-O4 | Final DOM and state equal the expected row (`finalTerm`, `finalCorrect`) | UNEXPECTED |

### 11.3 Reached phase

The verifier derives how far the run got from the logs: `run.started` only; secondary handled; B released; proofs complete; A released; settled; finalized. The declared status in `metadata.end` is cross-checked (VC-N11). A mismatch is a finding, not a trust source. Required artifacts and required events are computed from the derived phase, so a run stopped by a gate timeout is not penalized for events that the stop made impossible, and a run that claims to have stopped but shows A released is flagged.

### 11.4 Classification and precedence

The six classifications and their precedence are those of Requirements section 2.5:

| Precedence | Classification | Exit code |
|---|---|---|
| 1 (highest) | INTEGRITY_FAILURE | 15 |
| 2 | FAILED_CAPTURE | 14 |
| 3 | INSTRUMENTATION_DEFECT | 13 |
| 4 | INVALID_PRECONDITION | 12 |
| 5 | UNEXPECTED | 11 |
| 6 | EXPECTED | 0 |

Rules:

- CL-1: the primary classification is the highest-precedence class among checks with status `fail`. Precedence is applied only to conditions that are really present: checks that are `not-applicable`, `skipped` or `not-evaluated` never contribute a class. All other failed checks are listed as secondary findings.
- CL-2: outcome checks (VC-O) are evaluated and can fail only if no failed check of higher precedence exists. If a higher class exists, VC-O results are recorded as `not-evaluated` and the outcome values are still printed for information.
- EXPECTED requires every check to pass or be legitimately skipped. A skip is legitimate only when the derived phase makes the check inapplicable.
- CL-8: one condition, one class. The seal state of 10.6 decides whether the seal integrity checks (VC-I2 to VC-I5) apply. A missing receipt is, by itself, FAILED_CAPTURE (VC-C1) and is never a seal integrity condition, and a present receipt is never FAILED_CAPTURE for a seal condition. This does not prevent an independent condition that applies in every seal state, such as VC-I1 on the G1-A01 baseline and the lockfile, from producing INTEGRITY_FAILURE. When both conditions are really present, INTEGRITY_FAILURE is primary (CL-1) and FAILED_CAPTURE is listed as a secondary finding (TS06).
- The result of a batch is defined in 13.5. It is not the classification of any single run, and a sealed run that has not been verified has no classification.
- Classification is a property of a verification, not stored inside the sealed run (CL-4). Each verification writes a new report.

### 11.5 Exit codes

| Code | Meaning | Emitted by |
|---|---|---|
| 0 | `run-one`: executed and sealed, **not verified** (it prints `SEALED_UNVERIFIED`). `verify-run`: EXPECTED, or negative check detected the wrong expectation, or hash verification clean. `run-batch`: every planned run verified EXPECTED and the batch record written (13.5). | run-one, verifier, batch |
| 1 | Internal tool error (a bug). Any run directory already created is kept. | all tools |
| 2 | Usage error: unknown profile, ABLATION not enabled, invalid arguments, concurrency above 1, `--no-verify` or an expectation override outside its permitted mode | all tools |
| 3 | Environment pin mismatch (Node, npm, Playwright, Chromium) | run-one, batch |
| 4 | Target already exists (run directory, manifest, receipt, report) | all tools that write |
| 5 | Baseline or oracle check failed: G1-A01 or lockfile hashes differ, the baseline source or the approved matrix is unparsable, the matrix differs from `profiles.cjs` or from the reference digest (11.9) | run-one, batch, verifier |
| 6 | Invalid configuration (N, timeouts, root override outside tool-test, fingerprint different from `--expect-fp`) | run-one, batch |
| 7 | Batch incomplete or with pending verifications. At least one planned experiment run is pending (`executed-unsealed` or `sealed-unverified`, no verification attempted yet), `unverified(...)` (a verification was attempted and is not valid) or missing (refused or never started), **and no verified run has a classification other than EXPECTED**. Other runs may already be verified EXPECTED. A classification 11 to 15 always takes priority over 7 (13.5). | batch, verify-batch |
| 8 | Negative check failed: the verifier accepted a deliberately wrong expectation | verifier |
| 9 | Run executed but not sealed (finalize or seal failed, or the process was interrupted before the receipt) | run-one |
| 10 | Analysis input not eligible or alignment ambiguous (11.8) | analysis tools |
| 11 | UNEXPECTED | verifier, batch (maximum) |
| 12 | INVALID_PRECONDITION | verifier, batch (maximum) |
| 13 | INSTRUMENTATION_DEFECT | verifier, batch (maximum) |
| 14 | FAILED_CAPTURE | verifier, batch (maximum) |
| 15 | INTEGRITY_FAILURE | verifier, batch (maximum) |

Codes 2 to 6 never create a run directory and never write evidence (CL-7). Code 9 leaves a run directory, which is kept and later verified (it becomes FAILED_CAPTURE). Exit 0 from `run-one` is never an EXPECTED classification. TU13 checks that codes are unique and that run-classification codes rise with precedence.

### 11.6 Negative check

Two layers, so a verifier that always passes cannot be accepted:

1. **Unit layer (G1-03, before any real run exists).** TU09, TU10, TU11, TU14 run the verifier logic on small synthetic evidence sets built in the test code. They are labeled `FIXTURE` in their content and location, stored under `scripts/searchrace/tests/`, never under `evidence/`, never hashed as evidence and never cited in claims. They include a deliberately wrong expectation, for example a FAIL-shaped evidence set checked against the PASS expected row, which must yield UNEXPECTED.
2. **Real-run layer (G1-04).** `verify-run.cjs negative-check <runId> --as <PROFILE>` verifies a real sealed run against another profile's expected row, in memory. The correct outcome is UNEXPECTED (exit 11 in the report). The command exits 0 if the verifier detected it, and 8 if the verifier reported EXPECTED. The report is a new file marked `negativeCheck: true` and is never counted as a verification of the run's own profile.
3. **Oracle layer (G1-03).** Tests TO02 and TO03 show that a changed expected value, in the registry or in a copy of the Requirements matrix, is refused by the independent oracle of 11.9 before any run is classified. TO01, TO04a, TO04b and TO05 to TO10 cover the rest of the oracle.

### 11.7 Cross-profile equivalence

The per-run check VC-P3 (section 4.4, operation R-2) compares each run's recorded fingerprint with the batch reference, so an unintended difference is attributed to the specific run (INVALID_PRECONDITION, SR-FUN-015 criterion 3). `verify-batch.cjs` adds the cross-run comparison R-3: it groups the experiment runs of the batch by recorded fingerprint and expects a single group equal to the batch reference. Runs of different profiles differ only in Guard and secondary status, which are not part of the fingerprint and are checked by VC-P1. It also requires the same issue order, gate release sequence and response body hashes (`bodySha256` in `response.sent` events for A and B). The batch report lists every group with its run ids and differing components, and states that a comparison with discrepancies is not valid. Differences of category C (4.4, including timeouts) were already classified INVALID_PRECONDITION by VC-P3. Differences of category B are expected and are not compared. Drift since capture (VC-F1) is reported and does not invalidate the comparison.

### 11.8 Preliminary first-transition analysis (G1-05)

This procedure produces G1-A07 (normalization with references) and G1-A08 (first incorrect transition) of the G0 plan. It is a lab procedure for this scenario. It is not the product's first-divergence engine.

| Concept | Meaning here |
|---|---|
| First divergent decision | The first aligned `decision` event, in processing order, whose outcome (`accepted` or `rejected`) differs between FAIL and a protected profile (PASS or CONTROL) |
| First incorrect state transition | In one run, the first `state.commit` with `mutated: true` that violates the invariant INV-1 |
| Preliminary lab algorithm | The procedure of this section: fixed scenario, two searches and one secondary request, alignment by request label and stage, one invariant |
| Full product engine | General event alignment, noise normalization, many invariants, ranking, confidence and the investigation UI. Reserved for later gates. Nothing in this section implements or anticipates it. |

**Invariant INV-1.** The visible search state shall not be replaced by the results of a request that is older than a later issued request. Formally, for every `state.commit` with `mutated: true`: `issueSeq >= latest`, where `latest` is the highest `issueSeq` among the `request.issued` events with a lower `seq` than the commit. The tool computes `latest` from the `request.issued` events themselves and compares it with the `latestIssuedSeq` that the commit reports. A disagreement is reported as an analysis error, because the commit then contradicts the log.

**Inputs.** One sealed run per profile (FAIL, PASS, CONTROL), named explicitly in the input file together with the reason for the choice. Each run must have a valid seal and a valid verification report with primary classification EXPECTED. The tool recomputes the hashes of the files it reads before using them and records the receipt and report hashes. The correspondence between application, server and network events is not recomputed by the analysis. It depends on the checks VC-N10 (every network response joins the server log and the releases with equal status and `releaseId`) and VC-N6 having status `pass` in the cited verification report. The tool reads that report and records its path, its SHA-256 and the status of VC-N6 and VC-N10. A report in which either check is missing or is not `pass` makes the input ineligible (exit 10). An ineligible input is refused with exit 10 and nothing is written.

**Steps.**

1. **Read**, read-only, the inputs of the analysis: the sealed raw files `app-events.jsonl` and `state-commits.jsonl`, and the cited verification reports. `server-events.jsonl`, `harness-events.jsonl` and `network.jsonl` are not inputs of the analysis. Raw files are never opened for writing (10.5).
2. **Normalize** the minimum fields, deterministically, into new files under `lab/g1/normalized/<normalizationId>/`. For each application event of stages 1 and 4 to 7: `profile`, `runId`, `sourceSeq`, `type`, `stage`, `label` (A, B or S), `issueSeq`, `decision`, `reason`, `kind`, `mutated`, `term`, `versionBefore`, `versionAfter`, and a reference `ref = { file, line, lineSha256 }` to the exact raw line. Timestamps, `runId` (as a key), ports and numeric `releaseId` values are dropped from the alignment key. The transformation is versioned (`sr.norm/1`) and documented. The originals are untouched.
3. **Align** by the key `(label, stage, type)`, never by timestamps. The key must be unique within a run, otherwise the alignment is ambiguous and the tool exits 10. Each aligned event must have its causal predecessor in the same label chain (processed, then decision, then commit, then render) with a lower `seq`. The order of comparison is the processing order of the scenario: B chain, then A chain. The secondary chain (S) is compared separately. The analysis does not join the application events with the server and network records itself. It carries `requestId` and `releaseId` from the application events into the normalized records so that a reader can join them, and it relies on VC-N10 in the cited report for the fact that those joins hold.
4. **Evaluate INV-1** on every mutating commit of every run.
5. **Find the first divergent decision** for FAIL against PASS and FAIL against CONTROL: scan the aligned `decision` events in processing order and take the first pair whose outcome differs. Differences in `reason` (for example `guard-off` against `current` for B) are recorded as informational and attributed to the Guard setting. They do not count as a divergent decision.
6. **Find the first incorrect state transition** in each run: the first mutating commit that violates INV-1. As corroboration, report the first aligned commit at which FAIL and the protected profile differ in `stateAfter`.
7. **Record** for each finding: `runId`, `requestId`, label, `seq`, `commitSeq`, `stateBefore`, `stateAfter`, the computed `latest`, and the `ref` of every raw line used.
8. **Write the output** `first-transition.json` (`sr.first-transition/1`) with the inputs (run ids, receipt and verification report hashes, and the status of VC-N6 and VC-N10 in each report), the normalization version, the invariant, the findings, and a `limits` block. Also write `normalization-manifest.json` with the SHA-256 of every input and output and of the tool sources. All files are created with `wx`.

**Expected shape of the result (a prediction to check, not a result).** FAIL: the first divergent decision is the one for A (accepted against rejected). The first incorrect state transition is the commit of A, with `stateBefore` showing the `kiroween` results and `stateAfter` showing `kiro`. PASS and CONTROL: no violation of INV-1. PASS against CONTROL: no divergence in the search chain, and a difference only in the secondary chain (status 200 against 429) without any state effect. If the data shows otherwise, the tool reports what it finds.

**Verification of the analysis.** `verify-analysis.cjs` recomputes the analysis from the sealed raw files `app-events.jsonl` and `state-commits.jsonl`, re-reads the cited reports to confirm their hashes and the status of VC-N6 and VC-N10, compares it byte for byte with the stored output, and checks that every `ref` resolves to an existing raw line with the recorded SHA-256. The result is a new report. This makes the output reproducible and its references checkable.

**Mapping to G0 evidence.** G1-A07 is the normalized events with references and the normalization manifest. G1-A08 is `first-transition.json`. G1-A09 is the set of hashes in the manifests and the normalization manifest. The mapping to G1-A02 to A06 and A10 stays as in H-5.

**What this does not show.** It identifies where the recorded state first violates the invariant in these runs. In combination with the Guard OFF/ON comparison it supports the statement that the stale response was accepted when the guard was off. It does not show a cause beyond that controlled comparison, it does not generalize to other applications, and it does not evaluate any other invariant. It does not itself establish that the application events correspond to what the server sent and the network carried: that is accredited by VC-N10 in the cited verification report.

### 11.9 Independent oracle for expected outcomes

**Problem.** The harness and the verifier both read `profiles.cjs`. If an expected value were changed there, both would agree and a wrong run could be accepted.

**Design.** `profiles.cjs` remains the only operational configuration of profiles. The expected outcomes used to classify runs come from a separate oracle: the approved matrix in `requirements.md` section 2.2, read in place. No second configuration of profiles is created.

| Item | Rule |
|---|---|
| Oracle source | The four rows of the table in Requirements 2.2, parsed by `lib/oracle.cjs` (read-only). |
| Canonical row | `{ profile, guard, secondaryStatus, processingOrder, decisionForA, lastEffectiveRequest, lastRecordedDecisionRequest, lastRecordedDecision, finalTerm, finalCorrect }`. Cell mapping: a cell with a request letter and a term in parentheses (for example the last effective state change of FAIL) gives that request and that term; a cell with a request letter and a decision word gives that request and that decision; a cell with `Correct` or `Incorrect` and a term in parentheses gives `finalCorrect` and `finalTerm`; the profile cell is reduced to its first word. |
| Matrix digest | SHA-256 of the canonical JSON of the four rows in the order FAIL, PASS, CONTROL, ABLATION (keys sorted, no whitespace, UTF-8). For the approved R2 matrix it is `b40abcff0e7d266daedb3d980a0dca4b66c229bba5ddc2613f0bdc003e0340f6`. This value was computed once, during this review, by an independent calculation outside the project tools. TO01 reproduces it in G1-03. |
| Reference file | `lab/g1/manifests/oracle-reference.json`, a new tracked file created once in G1-03 with `wx`. It holds the requirements path, `requirementsSha256` (`a4fe92badcd0df410d29be91d219fd076d86560bf905f4de4c570b563d749465`), the matrix digest, the canonical rows, the approval reference (`P09-G1-SR-REQ R2`) and the mandatory field `requirementsDriftPolicy` (`strict` or `permissive`, decision H-11). The harness never reads it for configuration. Only the oracle check reads it. It is never edited. A later baseline revision is a new file `oracle-reference.<k>.json` that names the one it supersedes by path and SHA-256 and carries its own approval reference. The active reference is the one that nothing supersedes. The tools refuse (exit 5) a reference without `requirementsDriftPolicy`, a broken chain, or two files that supersede the same one. |
| What is compared | (1) The rows parsed from `requirements.md` against the `expected` values and the `guard` and `secondaryStatus` settings in `profiles.cjs`, field by field. (2) The digest of the parsed rows against the digest in the active reference file. (3) The SHA-256 of the whole `requirements.md` against the `requirementsSha256` of the active reference file. |
| Where classification takes its expectations | The verifier takes the expected row from the parsed oracle rows, after (1) and (2) hold. It uses `profiles.cjs` only for settings that VC-P1 checks against the evidence. |
| If (1) or (2) fails | The check VC-B1 refuses: exit 5, no classification, no report. The same check runs before `run-one` and `run-batch` start (pre-run refusal, exit 5). A run therefore cannot start, and no run can be verified, while the expected values disagree with the approved matrix. In a batch, a refusal by the verifier makes the run `unverified(oracle-refusal)` (13.5). |
| If only (3) fails | The whole file differs while the matrix matches. The result depends on `requirementsDriftPolicy`: under `strict`, VC-B1 refuses (exit 5) until a superseding reference file is authorized; under `permissive`, it is recorded as the finding `baseline-drift` in every verification report and in the batch record and does not block. |
| What is recorded | `metadata.start` and each verification report record `requirementsSha256`, the computed matrix digest, the SHA-256 of the active reference file, its `requirementsDriftPolicy` and the result. |
| Negative detection | TO02 and TO03 change one expected value (in an in-memory copy of `profiles.cjs` and in a temporary copy of `requirements.md`) and require exit 5. TU14 and TN01 give the verifier a deliberately wrong expectation for a run and require UNEXPECTED. TO06 requires that an expectation override is refused outside `negative-check` mode. |

**Drift policy alternatives (decision H-11, not approved).**

| | Strict | Permissive |
|---|---|---|
| Rule | Any unauthorized change of the SHA-256 of the whole `requirements.md` blocks (exit 5). An authorized change is a superseding reference file that a human approved. | A change outside the matrix is a recorded finding and does not block. Only a change of the matrix (digest or rows) blocks. |
| Advantage | The approved baseline is immutable in practice. A silent edit, even editorial, stops work until a person authorizes it. Simple rule to audit. | An editorial fix to Requirements does not stop experiments. |
| Cost | Each editorial change needs a new reference file and approval before any run or verification. | A change outside the matrix, such as a criterion or a definition, could pass with only a finding. |
| Tests | TO04a | TO04b |

**Recommendation: strict**, because Requirements R2 is declared official and immutable, and the cost of an approved reference file is small compared with running experiments on a baseline that changed silently. This is a recommendation. The design does not adopt either alternative until a human decides H-11. The reference file cannot be created without the field `requirementsDriftPolicy`, so the choice has to be made before G1-03 creates it.

Limitation: this detects an inconsistent change. A person with write access who edits `requirements.md`, `profiles.cjs` and the reference file together, consistently, is detected only through the git history, the recorded hashes in run metadata and the human approval of baseline changes. The design aims at making an accidental or convenient change visible. It does not claim to prevent a deliberate one.

### 11.10 Mandatory trace inspection

SR-FUN-011 requires the real trace to be inspected for A, B and the secondary request with their HTTP status. The design keeps this mandatory.

**Procedure.** The verifier opens `trace.zip` with the chosen reader, lists the entries, reads `trace.network` (newline-delimited JSON), and extracts, for each request, the URL path and the response status. It requires one entry for each of A (`/api/search?q=kiro`), B (`/api/search?q=kiroween`) and the secondary request (`/api/secondary`) for the phases reached, each with a status. The exact field names in Playwright 1.65.1 are assumption V2 and are fixed in G1-03 against a real trace. Statuses are compared with `network.jsonl` and with the server log by VC-N10.

**Failure handling.** If the ZIP cannot be read, an entry fails its CRC, `trace.network` is missing or unparsable, or a required request has no entry:

- the run is classified FAILED_CAPTURE (VC-C4 or VC-C5), unless a higher-precedence condition exists;
- the run directory and every captured file are kept, and the run is sealed like any other when possible;
- the diagnostic is recorded in the verification report (`trace.inspection`: entries found, parse errors, missing requests) and, as a SHOULD, in `diagnostics/trace-self-check.json` written by the harness right after tracing stops, using the same library, before finalize;
- the run is not counted as a valid experimental result (CL-5).

`network.jsonl` is evidence for diagnosis and for corroboration (VC-N10). It does not replace VC-C4 or VC-C5. Relaxing SR-FUN-011 criterion 3 would be a change to the approved baseline and needs a formal human decision (H-6). The design does not include that fallback.

**Comparison of the two inspection alternatives.**

| Criterion | A. Own minimal reader with `node:zlib` | B. System `unzip` |
|---|---|---|
| Effort | Roughly 100 lines: find the end-of-central-directory record, read the central directory, read each local header, inflate with `zlib.inflateRawSync`, check CRC-32 (`zlib.crc32`, to confirm on Node 24.22.1, V6). Plus unit tests (TU12, TC01 to TC06). | Lowest to write: spawn `unzip -p trace.zip trace.network` and `unzip -t`. Output parsing and exit-code handling still needed. |
| Portability | Same on any platform that runs the pinned Node. No external process. | Depends on the operating system package. Not in Node or Playwright. |
| Environment dependency | None beyond the pinned Node. | New runtime dependency on a system tool. The G1-A01 manifest contains `unzip -t` style output for the smoke archive, which shows `unzip` was available on this machine in G1-01. It does not record a version and does not declare it as a pinned requirement (SR-NFR-006 criterion 1 says no additional dependencies unless approved). |
| Error handling | Typed errors for truncated archive, bad CRC, unsupported method, ZIP64 or encryption. Fully under test, deterministic. | Exit codes and messages vary by version and locale (for example warnings return non-zero). Needs parsing of text. |
| Security | In-process, no shell, no path from the archive reaches the file system (entries are read into memory). | Must use argument arrays to avoid shell injection, and must not extract to disk. |
| Reproducibility | The reader's source is hashed into the manifest with the other sources. | The tool's version and behavior are outside the manifest unless extra metadata is recorded. |
| Risks | A defect in our reader. Mitigated by tests against synthetic archives and the existing smoke archive (read-only) and by a human cross-check with an independent lister during G1-03 development. | Tool absent or different on another machine, which would make every run unverifiable. Behavior change across versions. |

**Recommendation: A.** It adds no dependency, is deterministic and portable inside the pinned environment, and its failures are typed and testable. `unzip` stays acceptable as a manual, independent cross-check during development, in the way G1-01 used it, and is not a runtime dependency of the verifier. No tool was executed for this comparison.

---

## 12. Independence of the HTTP 429

### 12.1 When it is issued and when it completes

- Issued by the application in the same synchronous handler that issues B, immediately after B's request starts (section 5.2). The point is defined by `secondary.afterIssueSeq = 2`, identical in all profiles.
- The server answers it immediately with 429 or 200, with no gate.
- The harness waits for the application to handle the secondary response (S3), and for its network observation, before releasing B (S4). The secondary request is therefore completely finished before any search response is released, in every profile.
- The secondary response is never held by the A or B gates.

### 12.2 What the secondary response must not do

| It must not | How the design prevents it | How it is verified |
|---|---|---|
| change the search state | the handler has no code path to the state object | StateCommit has no entry for `rq-s1`; `versionBefore === versionAfter` in `secondary.processed`; VC-N8 continuity |
| cancel A or B | no abort logic, separate request | no `net.requestfailed` for A or B; both receive 200 (VC-P9) |
| change Guard behavior | `decide()` takes only Guard, `issueSeq` and `latestIssuedSeq` | TU02 tests `decide()` has no other parameter; `decision` events show the same inputs across profiles |
| change gates | secondary has no gate; gates keyed by request id | gate events and release sequence identical across profiles (VC-P3, 11.7) |
| introduce unplanned differences | only the status differs | fingerprint equality; `response.sent` body hashes for A and B equal across profiles |

### 12.3 Independence checks (VC-P10)

1. The secondary request has `requestId` `rq-s1`, a path different from the search path, and no state commit.
2. Its `secondary.issued` event comes after B's `request.issued` and before any release (app `seq`, with the release position given by `appHighWater` and the harness `hseq` order).
3. Its status in app, server and network records equals the profile's.
4. `secondary.processed` records the same state `version` before and after.
5. The `pre-release` DOM observation, taken after the secondary response was handled and before any release, shows `#results` still empty (no `data-commit-seq`, no items). The secondary response therefore rendered nothing into the results.
6. The search endpoint never returned 429 in any record.

### 12.4 Known nondeterminism

The order in which B and the secondary request reach the server is not controlled and may vary between runs. It does not affect gating, because the secondary response is immediate and B is held. The server log records both arrivals, and the batch report counts the observed orders. It is reported as nondeterminism, as the evidence policy requires, and is not a classification input.

### 12.5 What the design does not claim

CONTROL (Guard ON, 429) ending correct, together with FAIL (Guard OFF, 429) ending incorrect, supports the statement that, in this fixture and under these conditions, the 429 response was not sufficient to cause the failure and that Guard OFF was associated with it under a controlled comparison. It does not show that any 429 is harmless, that necessity of 429 is excluded (that needs ABLATION), or anything about other applications.

---

## 13. Reproducibility and Batches

### 13.1 Single run

`run-one.cjs --profile <FAIL|PASS|CONTROL|ABLATION> [--purpose experiment|calibration|fault-injection|tool-test] [--rep <NN>] [--batch <batchId>] [--n <N>]`. Default purpose is `experiment`. Defaults are drawn from `experiment.cjs`. The command writes one run. It exits with a pre-run refusal code of section 11.5, with 9 if the run was executed but not sealed, or with 0 if the run was sealed. Exit 0 from `run-one.cjs` means "sealed, not verified" and is never a classification. The command prints `SEALED_UNVERIFIED <runId>`. `--verify` (optional for a single run) runs the verifier afterwards and exits with the verifier's code. Stages and the batch rule are in section 13.5.

### 13.2 N repetitions

`run-batch.cjs --profiles FAIL,PASS,CONTROL[,ABLATION] --n <N> --order <sequential|interleaved|shuffled> [--seed <S>] --purpose experiment`.

- N is configurable. The initial validation target is 20 per mandatory profile (SR-FUN-013). Whether 20 is kept depends on a calibration step: one run per profile, `purpose: calibration`, measuring wall time per run. The measured time, the chosen N and the reason are recorded in the batch record (`nDecision`). If a run takes about 5 seconds, 60 runs take about 5 minutes, but that figure is an estimate to be measured, not a result.
- ABLATION runs only if explicitly enabled (`--profiles` includes it), as required by SR-FUN-006.
- `shuffled` uses a seeded pseudo-random order, and the seed is recorded, so the order can be reproduced. `interleaved` repeats profiles in rounds. Both support the isolation test (SR-NFR-002).
- Every repetition is a separate process, a new browser, a new context and new server state.
- There are no silent retries. A failed or invalid run is kept, counted, and the batch continues unless `--stop-on-class <name>` is given. A retry is a new run started by an explicit command.
- Verification is mandatory and automatic for experiment batches (13.5). `--no-verify` is refused for purpose `experiment` (exit 2).

### 13.3 Records

- `batches/<batchId>.journal.jsonl`: append-only, created with `wx`, one line per event: `batch.started` (with the plan, its hash and the fingerprint reference), `run.started`, `run.executed` (exit code), `run.sealed` (receipt hash), `verify.started`, `verify.finished` (report path, report hash, classification, exit code) or `verify.failed` (reason), `fingerprint.check` (before and after each run), `fingerprint.drift` and `fingerprint.drift-during-run` (with the differing components), and `batch.finished`. Survives a batch crash.
- `batches/<batchId>.batch.json`: written at the end with `wx`: arguments, seed, order, calibration, `nDecision`, run list with receipt hashes, the per-run states of 13.5, the verification report paths and hashes, the batch result and its exit code. It is written only after the verification phase has finished or has been recorded as failed. A batch without this file is incomplete.
- `verify-batch.cjs` writes a new batch summary report: per profile, count by classification (EXPECTED, UNEXPECTED, INVALID_PRECONDITION, INSTRUMENTATION_DEFECT, FAILED_CAPTURE, INTEGRITY_FAILURE), proportion EXPECTED, observed nondeterminism, and the equivalence result. Only runs with `purpose: experiment` enter the experiment counts. Calibration and fault-injection runs are listed separately and never counted toward outcomes.

### 13.4 Limits stated by the design

A result of 20 of 20 EXPECTED per profile supports the statement that these 20 runs behaved as expected in this environment. It does not prove determinism in general, on other machines, or for natural timing (the holds are artificial). Failures are reported as found. Parameters are not changed to obtain a pass (SR-NFR-001 criterion 3).

### 13.5 Stages, batch verification and batch result

**Stages.** Five stages are kept apart. A later stage never follows from an earlier one.

| Stage | Meaning | Done by | Output |
|---|---|---|---|
| Execution | The scenario ran and the process ended, or stopped | `run-one` | run directory; exit 0, 9 or a refusal code |
| Sealing | Finalize, hash, manifest and receipt written (receipt presence means sealed) | `run-one` | manifest, receipt |
| Verification | The verifier ran on the run and produced a valid report | `verify-run`, as a separate process | verification report |
| Classification | The primary class recorded in a valid report | the verifier | `primaryClassification` |
| Batch result | The aggregate over all planned runs | `run-batch` | batch record and exit code |

**Per-run states** (recorded in the journal): `refused(<code>)`, `executed-unsealed`, `sealed-unverified`, `verified(<class>)`, `unverified(<reason>)`. Only `verified(EXPECTED)` counts as EXPECTED. A run in `sealed-unverified` is never counted as EXPECTED, UNEXPECTED or anything else. `executed-unsealed` and `sealed-unverified` are **pending** states: no verification has been attempted yet (`sealed-unverified` is a sealed run, `executed-unsealed` an unsealed one). Once a verification has been attempted and has not produced a valid report, for any reason including that the verifier could not start, the state is `unverified(<reason>)`, for example `unverified(cannot-start)`. A run that was refused because of a fingerprint drift is `refused(fingerprint-drift)` and no further run is started (4.4). Pending, unverified, refused and missing runs all block success.

**Verification is mandatory and automatic.** For purpose `experiment`, `run-batch` starts `verify-run` as a separate child process immediately after each run ends, whether it was sealed or not, because an unsealed directory is itself classified by the verifier (FAILED_CAPTURE). After all planned runs, a mandatory batch-level verification phase checks plan completeness, cross-profile equivalence (11.7) and counts. `verify-batch <batchId>` can run again later and always writes a new file. The batch result is emitted only after both phases have finished or have been recorded as failed.

**A verification is valid** only if all of these hold: the child exited with 0 or one of 11 to 15; the report file exists, parses, and has schema `sr.verification/1`; its `runId` matches; the receipt and manifest hashes it records equal the files on disk (or it records their absence for an unsealed run); its `verifierSourceSha256` equals the current verifier sources; its `exitCode` equals the process exit code and agrees with its `primaryClassification`; and its oracle block is `ok`. Otherwise the run is `unverified(<reason>)`.

**When verification fails:**

| Situation | Run state | Effect |
|---|---|---|
| Verifier cannot start (spawn error, missing or not executable) | `unverified(cannot-start)` | counted as unverified, batch continues and records each one |
| Verifier crashes or exits 1 | `unverified(verifier-error)` | same |
| Verifier exits with a code outside 0 and 11 to 15 (for example 8) | `unverified(unexpected-exit)` | same |
| Verifier exits normally but writes no report | `unverified(no-report)` | same |
| Report fails the validity rules | `unverified(invalid-report)`; the file is kept | same |
| Verifier refuses on the oracle check (exit 5) | `unverified(oracle-refusal)` | same |
| Verifier exceeds `verifyTimeoutMs` | process killed, `unverified(timeout)`; any partial file is kept | same |

There is no silent retry of a verification. An operator can run `verify-run` again, which writes a new report, or `verify-batch`, which writes a new summary. The original batch record is not edited.

**Batch result function.** It is the definition behind exit code 7 in 11.5, and it is evaluated in this order:

1. **A classification other than EXPECTED.** If any planned experiment run is `verified(<class>)` with a class other than EXPECTED, the exit code is the highest class code among them (15 down to 11). This holds even if other runs are pending, unverified, missing or verified EXPECTED.
2. **Incomplete or pending.** Otherwise, if any planned experiment run is pending, `unverified(...)` or missing (refused, never started, or the batch was interrupted), the exit code is 7. This holds even if all the other runs are already `verified(EXPECTED)`.
3. **Batch-level verification.** Otherwise, if the batch-level verification is invalid or incomplete (plan not complete, comparison of 11.7 not valid, batch record not written), the exit code is 7.
4. **Success.** Otherwise the exit code is 0.

| Verified EXPECTED | Verified with a class other than EXPECTED | Pending, unverified or missing | Batch exit code |
|---|---|---|---|
| all planned runs | none | none | 0, if step 3 holds |
| some | none | some | 7 |
| none | none | some or all | 7 |
| some | some, highest class `c` | none | `c` |
| some | some, highest class `c` | some | `c`, and the pending runs are listed in the record |

**A batch exits with 0 only if** the preflight passed (including the oracle check), every planned required run exists, is verified with a valid report, is classified EXPECTED, the batch-level verification is valid, and the batch record has been written. A planned run that is pending blocks success. Preflight failures (codes 2 to 6) occur before any run starts.

---

## 14. Test Strategy

Tests are designed here and not executed in this activity.

### 14.1 Principles

- Tests of tools run with `node --test`. No new dependency.
- Synthetic inputs are labeled `FIXTURE` and live only under `scripts/searchrace/tests/`. They are never evidence.
- Tests that need a browser run under a temporary evidence root outside the repository (`--evidence-root <tmp>`, only allowed with `purpose: tool-test`, otherwise exit 6). Their output is not experimental evidence and is never cited.
- Fault-injection runs for the experiment record (G1-04, G1-06) use the repository evidence root, `purpose: fault-injection`, and are retained.
- Test hooks (`--verifier-path`, `--inject delay-ingest=<ms>`, `--inject drop-ingest=<seq>`, `--inject delay-console=<ms>`, and similar) are accepted only with purpose `tool-test` or `fault-injection`, are recorded in metadata, and are refused for purpose `experiment`. A delay used by a hook exists to provoke a late delivery in a test. It is never used to decide that something finished.
- Seal-state tests use synthetic run directories labeled `FIXTURE`, or copies of sealed runs in the temporary root. Nothing in the repository's evidence is altered.
- Faults are injected through documented flags (`--inject <fault>`), only accepted with a non-experiment purpose, recorded in metadata and in events (`fault` in `app.ready`). They cannot be confused with experimental runs. Tamper tests act on copies in the temporary root, never on repository evidence.

### 14.2 Matrix

| ID | Area | What it checks | Level | Requirements |
|---|---|---|---|---|
| TU01 | Profiles | Registry equals an independent literal copy of Requirements 2.2 | unit | SR-FUN-006, 016, SR-NFR-001 |
| TU02 | Functional | `decide()`: Guard OFF accepts all; Guard ON rejects obsolete, accepts current; no other inputs | unit (page script under Node) | SR-FUN-004, 009 |
| TU03 | Functional | Server holds and releases by id, never 429 on search, whitelist and 404, localhost bind, per-instance state | unit (in-process) | SR-FUN-001, 002, 003, 005, 012, SR-NFR-006 |
| TU04 | Secondary | `/api/secondary` returns 429 or 200 per profile, immediate, ungated | unit | SR-FUN-005 |
| TU05 | Events | Schema validators accept valid and reject invalid lines | unit | SR-FUN-008, SR-EVD-004, 005 |
| TU06 | Events | Detection of gap, duplicate and reordered sequences | unit | SR-NFR-003 |
| TU07 | Evidence | Every writer refuses an existing target and leaves it unchanged; exclusive directory creation; exit 4 | unit | SR-EVD-001, 010, 013 |
| TU08 | Evidence | Manifest sorted and deterministic, no self-listing, receipt hash correct | unit | SR-EVD-009 |
| TU09 | Verifier | Precedence between every pair of classes on synthetic sets | unit | SR-FUN-014, SR-NFR-007 |
| TU10 | StateCommit | Accepted and rejected semantics, version rule, continuity, last effective versus last decision | unit | SR-FUN-008, 009, 014 |
| TU11 | Gates | Causal chain checker that distinguishes issue from response: a `request.issued` of A with a `seq` below B's chain is correct and is not a violation; a `response.processed`, `decision`, `state.commit` or `dom.updated` of A with `seq <= appHighWater` (A processed before B was rendered) gives INVALID_PRECONDITION | unit | SR-FUN-003, SR-NFR-004 |
| TU12 | Trace | Minimal ZIP reader on synthetic ZIPs and read-only on the existing `chromium-smoke.zip` | unit | SR-FUN-011, SR-EVD-002 |
| TU13 | Exit codes | Codes unique; classification codes rise with precedence | unit | SR-NFR-007 |
| TU14 | Negative | A deliberately wrong expectation yields UNEXPECTED; an always-pass verifier is detected | unit | SR-FUN-014 |
| TU15 | Environment | Pins in `experiment.cjs` match `G1-A01-environment.txt`; baseline parser reads the steering hashes | unit | SR-FUN-010, SR-EVD-010, SR-NFR-006 |
| TU16 | Equivalence | A difference in one fingerprint component or in one source file is detected and attributed to that component or path | unit | SR-FUN-015 |
| TI01 | Profiles | One run per profile seals and verifies EXPECTED | integration (real browser) | SR-FUN-001 to 015 |
| TI02 | Trace | Trace network entries contain A, B and the secondary request with statuses | integration | SR-FUN-011, SR-EVD-002, 003 |
| TI03 | Channels | Binding file, page buffer and console agree | integration | SR-EVD-004, 005 |
| TI04 | DOM | Final DOM consistent with last effective change, `commitSeq` and `renderSeq` linkage | integration | SR-FUN-007, SR-EVD-006 |
| TI05 | Screenshots | Checkpoint taken after P5 and before A's release; final PNG valid | integration | SR-EVD-007 |
| TI06 | Network | No non-localhost traffic; search never 429 | integration | SR-NFR-006, 009 |
| TI07 | Portability | Run and verify from two different working directories | integration | SR-NFR-006 |
| TI08 | Isolation | Shuffled and sequential small batches give identical classifications | integration | SR-FUN-012, SR-NFR-002 |
| TI09 | Independence | VC-P10 passes in all profiles; secondary leaves state untouched | integration | SR-FUN-005 |
| TI-INSPECT-1 | Evidence | No write calls outside `fsx.cjs`; no `package.json` change; no dependency added | inspection | SR-EVD-010, SR-NFR-008 |
| TF01 | Gates | B withheld: P1 timeout, A never released, diagnostics kept, INVALID_PRECONDITION | fault | SR-FUN-003, SR-NFR-004 |
| TF02 | Gates | Page skips render: P5 timeout, INVALID_PRECONDITION | fault | SR-FUN-003 |
| TF03 | Instrumentation | Page skips a StateCommit: INSTRUMENTATION_DEFECT | fault | SR-FUN-008, SR-NFR-003 |
| TF04 | Secondary | Page skips the secondary request: INVALID_PRECONDITION | fault | SR-FUN-005 |
| TF05 | Gates | Harness releases A early: INVALID_PRECONDITION | fault | SR-FUN-003 |
| TF06 | Instrumentation | Page buffer diverges from persisted events: INSTRUMENTATION_DEFECT | fault | SR-EVD-005 |
| TF07 | Capture | SIGKILL during capture: directory kept unsealed, FAILED_CAPTURE | fault | SR-EVD-010, SR-NFR-007 |
| TF08 | Capture | SIGTERM: finalized and sealed as aborted, FAILED_CAPTURE | fault | SR-EVD-010 |
| TF09 | Capture | Trace stop skipped: FAILED_CAPTURE | fault | SR-FUN-011 |
| TF10 | Integrity | On a copy: modify, delete or add a file, edit the manifest: INTEGRITY_FAILURE | fault | SR-EVD-009, SR-NFR-005 |
| TF11 | Precedence | Integrity tamper plus missing capture: INTEGRITY_FAILURE primary, the other listed as secondary | fault | SR-NFR-007 |
| TF12 | Refusal | Existing run directory, manifest or report: exit 4, nothing written | fault | SR-EVD-001, 010 |
| TF13 | Refusal | Unknown profile or ABLATION not enabled: exit 2, no directory | fault | SR-FUN-006 |
| TF14 | Refusal | Pinned version mismatch (simulated in a test override): exit 3, no directory | fault | SR-FUN-010 |
| TF15 | Equivalence | A run whose recorded fingerprint differs from the batch reference (for example a changed viewport, a different capture timeout or a modified copy of a source file, in a tool-test root): INVALID_PRECONDITION through VC-P3, attributed to the component | fault | SR-FUN-015 |
| TN01 | Negative (real) | `negative-check` on a real sealed run | real | SR-FUN-014 |
| TR01 | Reproducibility | Calibration measures runtime per profile and records `nDecision` | real | SR-FUN-013 |
| TR02 | Reproducibility | Batch does not retry silently; classes counted and none dropped | integration | SR-FUN-013, SR-NFR-007 |
| TR03 | Reproducibility | Proportion EXPECTED reported per profile over N | real | SR-NFR-001 |
| TU17 | Numbering | Response handler under Node with a fake DOM and an emit spy: an accepted response gives four contiguous `seq` (processed, decision, commit, `dom.updated`), `data-render-seq` equals the `dom.updated` seq, `data-commit-seq` equals `commitSeq`; a rejected response gives three and reserves no render number | unit | SR-FUN-008, 009, SR-EVD-006 |
| TU18 | Numbering | `emit` refuses a number that is not an open reservation, has the wrong role or is not greater than the last emitted number; the refusal emits `instrumentation.error` with a fresh number and voids the reservation | unit | SR-FUN-008, SR-NFR-003 |
| TI-INSPECT-2 | Numbering | Static check that the response handler body has no `await`, promise callback or timer, and no emission outside the ordered steps of 5.2.1 | inspection | SR-FUN-003, SR-NFR-004 |
| TS01 | Seal state | Directory with neither manifest nor receipt and an intact baseline (synthetic `FIXTURE`): FAILED_CAPTURE, VC-I1 `pass`, VC-I2 to VC-I5 `not-applicable` | unit | SR-EVD-009, 010, SR-NFR-007 |
| TS02 | Seal state | Manifest present, receipt absent: FAILED_CAPTURE, integrity checks `not-applicable`, finding `orphan-manifest` without a class | unit | SR-EVD-009, 010, SR-NFR-007 |
| TS03 | Seal state | Manifest and receipt present, `manifestSha256` wrong (copy): INTEGRITY_FAILURE through VC-I2, VC-C1 passes | unit | SR-EVD-009, SR-NFR-005 |
| TS04 | Seal state | A file altered after sealing (copy of a sealed run): INTEGRITY_FAILURE through VC-I3, no FAILED_CAPTURE for that condition | unit and integration | SR-EVD-009, SR-NFR-005 |
| TS05 | Seal state | Sealed run with `captureStatus: partial` (synthetic and, in G1-04, the SIGTERM run of TF08): integrity checks pass, FAILED_CAPTURE through VC-C2 | unit and real | SR-EVD-009, 010, SR-NFR-007 |
| TS06 | Seal state | Receipt without manifest: INTEGRITY_FAILURE. Sealed run that is both altered and partial: INTEGRITY_FAILURE primary, FAILED_CAPTURE secondary. Unsealed run with altered G1-A01 baseline hash (simulated): INTEGRITY_FAILURE primary, FAILED_CAPTURE secondary | unit | SR-NFR-005, 007 |
| TB01 | Batch | Verifier cannot start (test hook `--verifier-path` to a missing file): the verification was attempted, so the runs are `unverified(cannot-start)` and not `sealed-unverified`; batch exit 7; none counted EXPECTED | integration | SR-FUN-013, 014, SR-NFR-007 |
| TB02 | Batch | Verifier crashes (exit 1): `unverified(verifier-error)`, exit 7, no retry | integration | SR-FUN-013, 014 |
| TB03 | Batch | Verifier exits 0 but writes no report: `unverified(no-report)`, exit 7 | integration | SR-FUN-014 |
| TB04 | Batch | Report invalid (wrong schema, wrong `runId`, receipt hash differs from disk, exit code disagrees with classification): `unverified(invalid-report)`, file kept | integration | SR-FUN-014, SR-EVD-009 |
| TB05 | Batch | Verifier exceeds `verifyTimeoutMs`: killed, `unverified(timeout)` | integration | SR-FUN-014 |
| TB06 | Batch | All runs EXPECTED but one unverified: exit 7, never 0 | integration | SR-FUN-013, SR-NFR-001 |
| TB07 | Batch | One run UNEXPECTED and one unverified: exit 11, the unverified run listed | integration | SR-FUN-013, SR-NFR-007 |
| TB08 | Batch | Batch process killed midway: journal only, no batch record; `verify-batch` reports incomplete with the missing planned runs, exit 7 | integration | SR-FUN-013, SR-NFR-007 |
| TB09 | Batch | `--no-verify` with purpose `experiment`: exit 2, nothing started | integration | SR-FUN-013 |
| TB10 | Batch | Oracle refusal during verification: `unverified(oracle-refusal)`, exit 7 | integration | SR-FUN-014 |
| TB11 | Batch | `run-one` exit 0 prints `SEALED_UNVERIFIED` and a batch summary never shows that run as EXPECTED before its report exists | integration | SR-FUN-013, 014 |
| TB12 | Batch | Success path: every planned run sealed, verified with a valid report, EXPECTED, batch-level verification valid, batch record written: exit 0 | integration | SR-FUN-013, SR-NFR-001 |
| TP01 | Persistence | Delayed binding delivery (hook): the barrier waits, `persistenceStatus: complete`, no INSTRUMENTATION_DEFECT | integration | SR-EVD-004, 005, SR-NFR-003 |
| TP02 | Persistence | Missing event (hook drops one `seq`): barrier reaches its deadline, `persistence.timeout` and diagnostics written, INSTRUMENTATION_DEFECT with the missing `seq` named | integration | SR-EVD-005, SR-NFR-003 |
| TP03 | Persistence | Delayed console delivery (hook): barrier waits, complete | integration | SR-EVD-005 |
| TP04 | Persistence | Console lines missing: INSTRUMENTATION_DEFECT naming the console channel | integration | SR-EVD-005 |
| TP05 | Persistence | Event emitted after the freeze (injected): counted in `postFreeze`, VC-N12 fails | integration | SR-EVD-005, SR-NFR-003 |
| TP06 | Persistence | Acknowledgement path broken (acknowledgements not returned, or the binding promise rejected after the line was written) while the persisted channels reconcile: barrier `complete`, `ackStatus: incomplete`, no `persistence.timeout`, finding `ack-diagnostic` only, classification unchanged | integration | SR-EVD-005 |
| TP07 | Persistence | Expected-set tracker with out-of-order, duplicate and missing deliveries (a voided number is excluded from the expected set); stop path drains `request.failed` of aborted requests | unit and integration | SR-NFR-003 |
| TO01 | Oracle | Parser reads the real approved `requirements.md` (read-only) and yields the four canonical rows. Digest equals the value in 11.9 | unit | SR-FUN-006, 016, SR-NFR-001 |
| TO02 | Oracle | In-memory copy of `profiles.cjs` with one expected value changed: comparison fails, exit 5 | unit | SR-FUN-014 |
| TO03 | Oracle | Temporary copy of `requirements.md` with one matrix cell changed: digest mismatch, exit 5 | unit | SR-FUN-014 |
| TO04a | Oracle | Strict policy: a temporary copy of `requirements.md` with an edit outside the matrix: exit 5 | unit | SR-FUN-014 |
| TO04b | Oracle | Permissive policy: the same copy: `baseline-drift` finding only, no refusal | unit | SR-FUN-014 |
| TO05 | Oracle | Matrix missing a row or with an ambiguous cell: exit 5, no classification | unit | SR-FUN-014 |
| TO06 | Oracle | Expectation override outside `negative-check` mode: exit 2 | unit | SR-FUN-014 |
| TO07 | Oracle | Deliberately wrong expectation: UNEXPECTED, tool exit 0. A simulated verifier defect that says EXPECTED: tool exit 8 | unit | SR-FUN-014 |
| TO08 | Oracle | `metadata.start` and the verification report record the oracle fields | integration | SR-EVD-008 |
| TC01 | Trace | Unreadable ZIP (truncated): FAILED_CAPTURE, directory kept, diagnostic in the report | unit and fault | SR-FUN-011, SR-EVD-002 |
| TC02 | Trace | ZIP without `trace.network`: FAILED_CAPTURE | unit | SR-FUN-011 |
| TC03 | Trace | `trace.network` without the secondary request (or without A or B): FAILED_CAPTURE | unit | SR-FUN-011 |
| TC04 | Trace | Complete `network.jsonl` with an unreadable trace: still FAILED_CAPTURE and not counted as an outcome | integration | SR-FUN-011 |
| TC05 | Trace | Status in the trace entry differs from `network.jsonl` or the server log: INSTRUMENTATION_DEFECT through VC-N10 | unit | SR-EVD-003 |
| TC06 | Trace | Reader errors are typed: bad CRC, unsupported method, ZIP64 or encryption, truncated central directory | unit | SR-FUN-011 |
| TA01 | Analysis | Normalization is deterministic and does not change the raw files (hashes before and after) | unit | SR-EVD-011 |
| TA02 | Analysis | Alignment key unique per run; ambiguous key exits 10; causal predecessor required | unit | SR-EVD-011, 012 |
| TA03 | Analysis | INV-1 predicate on synthetic `FIXTURE` FAIL-shaped and PASS-shaped logs: violation only in the FAIL-shaped one | unit | SR-EVD-012 |
| TA04 | Analysis | First divergent decision is the decision for A, and a `reason` difference on B is informational only | unit | SR-EVD-012 |
| TA05 | Analysis | Ineligible input (unsealed, not EXPECTED, hash mismatch, or a report in which VC-N6 or VC-N10 is missing or not `pass`): exit 10, nothing written | unit | SR-EVD-010, 012 |
| TA06 | Analysis | Re-running the analysis gives byte-identical content in a new directory; `verify-analysis` agrees | integration | SR-EVD-012, SR-NFR-001 |
| TA07 | Analysis | Every `ref` resolves to an existing raw line with the recorded SHA-256 | integration | SR-EVD-012 |
| TA08 | Analysis | PASS against CONTROL: no divergence in the search chain, a status difference only in the secondary chain | integration | SR-FUN-005, 015 |
| TU19 | Fingerprint | Recomputation is deterministic: same inputs, same `fp` and components; canonicalization independent of key order; profile factors and logistic metadata (timestamps, repetition, port, identifiers) excluded; capture timeouts, every source file and each runtime version included | unit | SR-FUN-015 |
| TU20 | Fingerprint | The three comparisons are separate: recorded against batch reference (INVALID_PRECONDITION), recorded against seal (FAILED_CAPTURE), recorded against recomputed now (finding `source-drift`, no class); a standalone run records `no-batch-reference` | unit | SR-FUN-015, SR-EVD-008 |
| TU21 | Numbering | Exception injected after reservation: one `app.error` with a `voided` list and a fresh number, the voided number never reused, earlier events keep their numbers, the gap is reported as `sequence-void` | unit | SR-FUN-008, SR-NFR-003 |
| TU22 | Numbering | Exception before any reservation: no gap, `app.error` emitted, the missing decision or commit reported by VC-N5 and VC-N6 | unit | SR-FUN-008, SR-NFR-003 |
| TU23 | Numbering | A missing number with no declaration gives `sequence-gap`; a declared one gives `sequence-void`; both are INSTRUMENTATION_DEFECT with distinct findings; VC-N13 lists every `app.error` | unit | SR-NFR-003 |
| TU24 | Numbering | `closeReservations` at the freeze voids a reservation that was never emitted and emits `app.error` (kind `unemitted-reservation`); the expected set of the drain excludes voided numbers | unit | SR-FUN-008, SR-EVD-005 |
| TP09 | Persistence | A run with a declared void: the barrier completes without a false `persistence.timeout`, and the run is INSTRUMENTATION_DEFECT only through `sequence-void` | integration | SR-EVD-005, SR-NFR-003 |
| TF16 | Instrumentation | Hook `--inject throw-in-render` on a real run (fault-injection purpose): INSTRUMENTATION_DEFECT with `sequence-void`, diagnostic kept, barrier complete | fault | SR-FUN-008, SR-NFR-003 |
| TB13 | Batch | Several runs `verified(EXPECTED)` and one `sealed-unverified`: exit 7, never 0, and the verified runs stay EXPECTED in the record | integration | SR-FUN-013, SR-NFR-007 |
| TB14 | Batch | A source file changes between runs (modified copy, tool-test): the next run is `refused(fingerprint-drift)`, `fingerprint.drift` is journaled, no further run starts, exit 7 | integration | SR-FUN-013, 015 |
| TB15 | Batch | A source file changes during a run (hook, tool-test): VC-C7 gives FAILED_CAPTURE and `fingerprint.drift-during-run` is journaled | integration | SR-FUN-015, SR-EVD-010 |
| TB16 | Batch | `verify-batch` groups runs by recorded fingerprint against the batch reference: one group in a clean batch; a deviating run appears in its own group and is INVALID_PRECONDITION | integration | SR-FUN-015 |
| TO09 | Oracle | A reference file without `requirementsDriftPolicy`: exit 5 | unit | SR-FUN-014 |
| TO10 | Oracle | Reference chain: a valid superseding file is accepted under the strict policy; a broken chain, a fork, or a supersede with a wrong hash is refused with exit 5 | unit | SR-FUN-014 |

---

## 15. G1 Activity Reconciliation

### 15.1 Records found

Sources inspected, read-only, outside the repository (hashes computed during this activity):

| Source | SHA-256 | What it says |
|---|---|---|
| `P09 — PLAN DE ARRANQUE TÉCNICO Y GATE G0` (v0.2.0, header "DRAFT — PENDING APPROVAL") section 14.5 | `267b3c73…190c` | G1-01 Verificar entorno 0.75 h; G1-02 Preparar SearchRace 1.25 h; G1-03 Capturar red, DOM y StateCommit 1.50 h; G1-04 Ejecutar PASS, FAIL y CONTROL 0.75 h; G1-05 Normalizar y comparar eventos 1.00 h; G1-06 Repetir, verificar y documentar 0.75 h. Total 6 h. Evidence G1-A01 to A10 (14.6), PASS criteria (14.7, 12 items, "repeat the full matrix at least twice"), NO-GO (14.8), ZIP exclusion (14.9). |
| `P09-G1-HANDOFF` v1.0.0 (17 Nov 2026), sections 2 and 5 | `3c236c6b…b1ca` | Records "Gate G0 v0.2.0 APPROVED — READY FOR G1", "Gate G1 AUTHORIZED — IN PROGRESS", and states approvals prevail administratively over historical DRAFT headers. Activity names: G1-02 Preparación de SearchRace; G1-03 Instrumentación y captura; G1-04 Ejecuciones; G1-05 Normalización y comparación; G1-06 Reproducción y documentación. |
| `21.1 --- CHAT 15-G1 — PHANTOM DEBUGGER` section 6 | `ffe7716f…2589` | Same six activities with time boxes 45, 75, 90, 45, 60, 45 minutes (360 minutes total). |
| `P09 — INFORME DE REVISIÓN DEL PLAN DE ARRANQUE TÉCNICO Y GATE G0.md` | `e58ceff9…21ba` | Review report: G0 "documentally apt for approval", activity table as above. Decision D2 (formalize G0) is recorded as pending in the report itself. |
| Requirements R2 sections 9 and 10.2 (approved) | `b26c95d7…` (approved text) | Proposed distribution G1-02 to G1-06 (assignment marked as a proposal, OQ-12). |
| Instructions in this repository session (R1 review) | not a file | G1-03 instrumentation and capture; G1-04 experimental executions; G1-05 normalization and preliminary comparison; G1-06 reproducibility and documentation. |

Not found: a document that breaks G1-02 into "implementation" and "functional validation" substeps. The record searched covered the repository, its git history, and the planning folder `0Concursos/kiroween/PRONTS/21.1`, and a text search for "G1-02" over the whole `0Concursos/kiroween` tree. The earlier breakdown mentioned in the instructions may exist outside those places. It is recorded here as unlocated and pending human confirmation.

### 15.2 Contradictions and gaps

| ID | Observation |
|---|---|
| C-1 | G0 names G1-02 "Preparar SearchRace" (1.25 h) and the handoff "Preparación de SearchRace". Neither says whether preparing means writing specifications only, or also building the fixture. Requirements R2 treats G1-02 as specification only and puts the fixture in G1-03. The unlocated earlier breakdown reportedly included implementation and functional validation in G1-02. |
| C-2 | G1-03 in G0 is "Capturar red, DOM y StateCommit" (1.50 h). Requirements R2 assigns to it also the fixture, gates, hashing and verifier tooling. That adds scope to the 1.50 h box if the fixture is not built in G1-02. |
| C-3 | G0 evidence G1-A08 ("primera transición incorrecta") and PASS criterion 7 require identifying the first incorrect transition within G1. Requirements 9.2 reserves the algorithm that identifies the first significant divergence for a later gate. |
| C-4 | G0 requires at least two repetitions of the full matrix. The target N = 20 per profile in Requirements is a target subject to measurement. These are compatible, but they are not the same gate criterion. |
| C-5 | G0 evidence IDs G1-A02 to G1-A10 are by artifact type. SearchRace evidence is by `runId`. A mapping between the two is not defined anywhere. |
| C-6 | The G0 plan header still reads "DRAFT — PENDING APPROVAL". The approval is recorded in the handoff, which states that later approvals prevail administratively over historical headers. The review report lists D2 as pending. The approval source is therefore the handoff plus the user's explicit statement. |

### 15.3 Authority

- For the six G1 activities, their time boxes, PASS and NO-GO criteria and evidence IDs: the G0 plan v0.2.0, approved as recorded in the handoff (C-6). Time boxes of 6 hours total are a gate condition.
- For SearchRace requirements: Requirements R2, approved by the user. Its section 9 assignment of requirements to activities was marked as a proposal (OQ-12). The approval statement preserved "all observations", so the assignment is treated here as proposed, not final.
- For what G1-03 to G1-06 mean in this repository: the user's instruction of the R1 review, which agrees with the handoff names.

### 15.4 Reconciliation proposal (no scope reduced, G0 plan not modified)

1. Keep the G0 names, time boxes, evidence IDs and PASS and NO-GO criteria unchanged.
2. Partition the design by artifact so either assignment is possible without redesign: fixture side (CMP-01, 02, 03: registry, server, page, Guard, secondary request, StateCommit emission) and capture side (CMP-04 to 09: harness, gates, recorders, lifecycle, verifier, batch).
3. Option A (Requirements R2): G1-02 is specification only; fixture and capture side are built in G1-03.
4. Option B (the earlier breakdown, if it is confirmed): G1-02 includes the fixture side and its functional validation (tests TU01 to TU05); G1-03 builds the capture side and the verifier.
5. The traceability table (section 16) shows the R2 activity and, where it differs, the Option B activity.
6. For C-3: G1-05 performs a preliminary, lab-grade identification of the first incorrect transition over the three captured runs, enough for G1-A08 and PASS criterion 7. The product-grade first-divergence engine remains reserved for later gates, as Requirements 9.2 states. The procedure is defined in section 11.8.
7. For C-4: the G1 PASS condition remains "at least two repetitions of the full matrix". N = 20 is the documented target of the design, measured in G1-04 and G1-06.
8. For C-5: a mapping file (new, in `manifests/`, created in G1-04 and G1-05) assigns G1-A02 to the chosen FAIL run, G1-A03 to PASS, G1-A04 to CONTROL, G1-A05 and G1-A06 to their log artifacts, and so on, each by `runId` and SHA-256. Evidence is never renamed.

### 15.5 Decisions that need human approval

- H-1: Option A or Option B for G1-02 versus G1-03 (C-1, C-2).
- H-2: Whether the unlocated earlier breakdown should be provided, and which document holds approval authority if it differs from the G0 plan.
- H-3: Whether the time boxes of G1-02 (1.25 h) and G1-03 (1.50 h) are enough for the scope in this design. Section 17 flags this as a risk. The design does not shorten scope to fit. If the boxes do not fit, a gate-level decision is needed.
- H-4: Acceptance of the G1-05 preliminary first-transition identification (C-3).
- H-5: The evidence ID mapping approach (C-5).

This question does not block the design.

---

## 16. Requirement Traceability

Columns: component, design section, verification (test IDs of section 14.2), proposed activity per Requirements R2, and the Option B activity where it differs (section 15).

| Requirement | Component | Design § | Verification | Activity (R2) | Option B |
|---|---|---|---|---|---|
| SR-FUN-001 Search interface | CMP-03, 02 | 5.1, 5.3 | TU03, TI01 | G1-03 | G1-02 |
| SR-FUN-002 Asynchronous requests | CMP-03, 02 | 5.2, 5.3 | TU03, TI01, TI02 | G1-03 | G1-02 |
| SR-FUN-003 Controlled ordering (gates) | CMP-05, 02 | 6, 7.5 | TU11, TF01, TF02, TF05, TI01 | G1-03, verified G1-04 | |
| SR-FUN-004 Guard OFF/ON | CMP-03, 01 | 4.1, 5.2 | TU02, TI01 | G1-03 | G1-02 |
| SR-FUN-005 Secondary request / 429 | CMP-03, 02 | 5.2, 5.3, 12 | TU04, TI09, TF04 | G1-03 | G1-02 |
| SR-FUN-006 Profile selection | CMP-01, 04 | 4.1, 13.1 | TU01, TF13 | G1-03 | G1-02 |
| SR-FUN-007 Observable state | CMP-03 | 5.1, 8.3 | TI04 | G1-03 | G1-02 |
| SR-FUN-008 StateCommit | CMP-03, 08 | 5.2.1, 8 | TU05, TU10, TU17, TU18, TU21 to TU24, TF03, TF16 | G1-03 | G1-02 |
| SR-FUN-009 Accept/reject observability | CMP-03, 08 | 5.2, 7.3, 8 | TU02, TU10, TI01 | G1-03 | G1-02 |
| SR-FUN-010 Real Playwright execution | CMP-04 | 2.5, 6.3, 10.3 | TU15, TF14, TI01 | G1-03, runs G1-04 | |
| SR-FUN-011 Real traces | CMP-04, 08, 10 | 6.7, 10.2, 11.2 (VC-C4, C5), 11.10 | TU12, TI02, TF09, TC01 to TC06 | G1-03, runs G1-04 | |
| SR-FUN-012 Isolation per execution | CMP-04, 09, 07 | 2.5, 10.3, 13.2 | TU03, TU07, TI08 | G1-03, verified G1-04 | |
| SR-FUN-013 Repeatable experiments | CMP-09 | 13, 13.5, 4.4 | TR01, TR02, TR03, TB01 to TB16 | G1-04 | |
| SR-FUN-014 Executable verification | CMP-08, 10 | 11, 11.9, 13.5 | TU09, TU10, TU14, TN01, TO01 to TO03, TO04a, TO04b, TO05 to TO10, TS01 to TS06, TB01 to TB16 | G1-03 (tool), applied G1-04 | |
| SR-FUN-015 Equivalence across profiles | CMP-01, 08, 09, 10 | 4.4, 11.7 | TU16, TU19, TU20, TF15, TB14 to TB16 | G1-04, comparison G1-05 | |
| SR-FUN-016 ABLATION (SHOULD) | CMP-01, 04, 08 | 4.1, 13.2 | TU01, TI01 (ABLATION enabled) | G1-03 support, G1-04 where enabled | |
| SR-EVD-001 Unique run IDs | CMP-07, 10 | 7.4, 10.3, 10.5 | TU07, TF12 | G1-03 | |
| SR-EVD-002 Raw trace ZIP | CMP-04, 07 | 6.7, 10.2 | TI02, TU12 | G1-03, runs G1-04 | |
| SR-EVD-003 HTTP requests and responses | CMP-06 | 7.1, 7.3, 11.2 (VC-N10) | TI02, TI06 | G1-03 | |
| SR-EVD-004 Application and harness events | CMP-03, 06 | 7, 9 | TU05, TU06, TI03 | G1-03 | |
| SR-EVD-005 StateCommit events | CMP-06, 03 | 8, 9, 9.4 | TU05, TU24, TI03, TF06, TP01 to TP07, TP09 | G1-03 | |
| SR-EVD-006 Final DOM state | CMP-04, 08 | 8.3, 10.2 | TI04 | G1-03 | |
| SR-EVD-007 Screenshots | CMP-04 | 6.3 (S10, S12), 10.2 | TI05 | G1-03 | |
| SR-EVD-008 Execution metadata | CMP-04, 07 | 10.2, 10.3, 4.2 | TI01, VC-P2, VC-P3 | G1-03 | |
| SR-EVD-009 SHA-256 integrity | CMP-07, 08 | 10.3, 10.6, 11.2 (VC-I) | TU08, TF10, TS01 to TS06 | G1-03 (tool), recorded G1-04, re-checked G1-06 | |
| SR-EVD-010 Immutable original evidence | CMP-07, 10 | 10.3, 10.5 to 10.7 | TU07, TU15, TF07, TF08, TF12, TI-INSPECT-1 | G1-03 | |
| SR-EVD-011 Raw/normalized separation | CMP-07, 11 | 10.1, 11.8 | TI-INSPECT-1 (layout), TA01, TA02 | G1-03 raw side, G1-05 normalization | |
| SR-EVD-012 Claim-to-evidence traceability | CMP-11 | 10.3 (hash chain), 11.8, 12.5, 15.4 | claims-check test in G1-05, TA01 to TA08 | G1-05, G1-06 | |
| SR-EVD-013 Location and naming | CMP-07 | 10.1, 10.2 | TU07, TI-INSPECT-1 | G1-03 | |
| SR-NFR-001 Reproducibility | CMP-09, 08 | 13.2 to 13.4 | TR03 | G1-06 (from G1-04 runs) | |
| SR-NFR-002 Experimental isolation | CMP-04, 09 | 2.5, 13.2 | TI08 | G1-04 | |
| SR-NFR-003 Observability | CMP-03, 06, 08 | 5.2.1, 7.6, 8, 9.4, 11.2 | TU06, TU18, TU21 to TU23, TF03, TF16, TP01 to TP07, TP09 | G1-03, verified G1-04 | |
| SR-NFR-004 Deterministic ordering | CMP-05, 08 | 6, 7.5, 11.2 (VC-P6, P7) | TU11, TF01, TF02, TF05 | G1-03, verified G1-04 | |
| SR-NFR-005 Evidence integrity | CMP-07, 08 | 10.3, 10.7, 11.2 | TF10, TF11 | G1-04, G1-06 | |
| SR-NFR-006 Portability | CMP-02, 04, 10 | 2.5, 3.1, 5.3 | TI06, TI07, TU15 | G1-03, G1-06 | |
| SR-NFR-007 Failure reporting | CMP-08, 10 | 11.4, 11.5 | TU09, TU13, TF07, TF12, TF13 | G1-03 | |
| SR-NFR-008 Minimal fixture complexity | CMP-02, 03 | 3.3 | TI-INSPECT-1 | G1-03 | G1-02 |
| SR-NFR-009 Security and secrets | CMP-02, 04 | 5.3, 6.7 | TI06, TI-INSPECT-1 | G1-03 | |

All 38 requirements (16 SR-FUN, 13 SR-EVD, 9 SR-NFR) appear once. None is omitted or renumbered.

---

## 17. Decisions, Alternatives, Risks

### 17.1 Architectural decisions

| ID | Decision | Reason |
|---|---|---|
| D-01 | One process per run, one browser, fresh context | strongest isolation at low cost; no state sharing to reason about |
| D-02 | Per-run in-process server with an in-process control API | the page cannot open gates; no control traffic in the trace |
| D-03 | Explicit release gates with causal proofs | removes dependence on timing; matches SR-FUN-003 |
| D-04 | Application events through a context binding, plus console and page buffer | no extra HTTP, ordering by page sequence, three-way cross-check |
| D-05 | Verification reports in `lab/g1/manifests/verification/` | `manifests/` is guaranteed tracked; no new top-level directory; reports are not raw evidence |
| D-06 | Manifest and receipt outside the run directory | no circular hash; the run directory is complete at finalize |
| D-07 | Verifier independent of the harness | a harness defect cannot hide itself |
| D-08 | A single registry for profiles and expected outcomes, plus an independent literal test copy | prevents tuning of expectations |
| D-09 | Page script written as a classic script that exports pure functions under Node | unit tests without a browser, no module-type change |
| D-10 | Minimal ZIP reader using `node:zlib` (recommended over system `unzip`, section 11.10) | reads the trace without a new dependency or a system tool; typed, testable errors |
| D-11 | Secondary status shown in `#secondary-status`, outside `#results` | visible in screenshots and DOM diffs, cannot affect search state (OQ-13) |
| D-12 | Only a status text, no retry or other behavior, on the secondary response | keeps the 429 independent |
| D-13 | Trace without `sources` | the sources are hashed independently into the manifest; smaller trace |
| D-14 | Concurrency not supported in G1 | no shared state to defend; the batch refuses it |
| D-15 | Seal state is determined by the receipt, which is written last (10.6) | removes the overlap between integrity and capture checks; one condition, one class |
| D-16 | Verification is mandatory and automatic in experiment batches; exit 0 requires every planned run verified EXPECTED (13.5) | a sealed run is not a classified run |
| D-17 | Expected outcomes are taken from the approved Requirements matrix through an independent oracle, not only from `profiles.cjs` (11.9) | prevents a shared configuration from validating a wrong expectation without a second operational configuration |
| D-18 | Event delivery has a freeze and drain barrier with a deadline, and acknowledgements that are corroboration only (9.4) | avoids false defects from late delivery without waits and without awaiting in the race path |
| D-19 | Render and commit numbers are reserved before the mutation and used at emission (5.2.1) | the DOM and the events carry the same numbers by construction |
| D-20 | Trace inspection is mandatory and has no `network.jsonl` fallback without a baseline decision (11.10) | keeps SR-FUN-011 criterion 3 |
| D-21 | The fingerprint is recomputed from files, never stored as a constant; the batch reference is established at preflight and journaled (4.4) | a fixed value cannot include source hashes; a reference from the batch plan attributes a difference to a specific run |
| D-22 | `emit` requires strictly increasing numbers, not consecutive ones; gaps are accounted for by the verifier with explicit voids (5.2.1) | allows failure diagnostics without renumbering or hiding the gap |
| D-23 | Exit code 7 is the pending and incomplete result and yields to any classification 11 to 15 (13.5) | one definition for 11.5 and 13.5 |

### 17.2 Alternatives considered

| Alternative | Why not chosen |
|---|---|
| Fixed server delays (A slower than B) | order depends on timing; fails SR-FUN-003 and SR-NFR-004 |
| Playwright `route.fulfill` to hold responses | the response would not be a real server response; mixes the test tool into the system under test; may change trace content |
| HTTP control endpoint to release gates | exposes control to the page, adds traffic to the trace |
| Persist events with `fetch` to the fixture server | adds HTTP requests to the application traffic; risks confusing the HTTP evidence |
| Console-only capture | lossy; not allowed as sole source (SR-EVD-005) |
| Derive StateCommit from the trace or HAR | forbidden by SR-FUN-008 criterion 7 |
| Self-describing run directory with manifest inside it | needs the manifest to hash itself or to be excluded in an ad hoc way; breaks "nothing written after finalize" |
| Rewriting an in-place status file for run state | edits existing evidence; replaced by write-ahead append-only logs and `metadata.start` and `metadata.end` |
| Playwright Test runner as the harness | adds reporter output and automatic retry behavior to control; fixture needs custom process and file control |
| TypeScript or ESM for the fixture | needs installs or a `package.json` module change; excluded by Steering and OQ-06 |
| Zip utility from the OS | not portable within the pinned environment; a minimal reader is small and testable |
| Shared browser with new contexts across runs | weaker isolation; saves about a second per run, which does not matter at N = 20 |
| `await` the binding acknowledgement inside the handler | would add an asynchronous step between decision, StateCommit and render, which can change the race; the acknowledgement is handled out of band (9.4) |
| Fixed sleep before closing the page to let events arrive | arbitrary wait; replaced by the drain barrier |
| A second profile configuration file used as the oracle | two operational sources can drift together; the oracle is the approved Requirements matrix, read in place (11.9) |
| Let `run-one` exit 0 stand for success of a run | confuses sealing with verification and classification; exit 0 means sealed and unverified (13.5) |
| Fall back to `network.jsonl` when the trace is unreadable | changes SR-FUN-011 criterion 3 without a baseline decision (H-6) |

### 17.3 Compromises and limitations

- The fixture is artificial by construction: gated responses and controlled data. Conclusions apply to this fixture only (SR-NFR-001, R-02).
- Application events are the application's claims. They are corroborated, not independently proven (section 7.5).
- SHA-256 detects change. It does not prove authorship or time. Anyone able to rewrite the manifest, the receipt and the report together could replace a run consistently. The batch record and later commits add protection only once committed to git, which is outside this activity.
- Read-only file modes are a guard against accidents by the same user.
- The B-versus-secondary arrival order at the server is not controlled (section 12.4).
- The verifier reads Playwright's trace container format, which is not a stable public API. The existing smoke trace shows the entries `trace.trace` and `trace.network` for 1.65.1, but the content of `trace.network` with real requests is to be validated in G1-03 (V2). If the trace turns out to be unreadable or to lack the required entries, runs are FAILED_CAPTURE and are not valid results. There is no silent fallback to `network.jsonl`. A change to SR-FUN-011 criterion 3 would be a formal decision on the baseline (H-6). Per G0 section 14.9, the parser of a universal ZIP is outside P0, which concerns the product and does not relax the lab's requirement.

### 17.4 Risks

| ID | Risk | Mitigation |
|---|---|---|
| RD-01 | Scope in this design exceeds the G1 time boxes (1.25 h and 1.50 h for G1-02 and G1-03) | surfaced as H-3; scope not reduced silently; parts can be sequenced by option A or B; verifier and lifecycle tooling are the largest items |
| RD-02 | The binding is not available before `app.js` runs | page checks and reports; verification in G1-03 (V1); fallback: re-emit from the page buffer at `app.ready` |
| RD-03 | Trace network content differs from expectations or the reader fails | validate in G1-03 (V2, V6); typed reader errors; runs become FAILED_CAPTURE and are kept; no fallback without decision H-6 |
| RD-04 | Page events lost at close | page-buffer comparison; settle wait on the last expected event before reading |
| RD-05 | Slow machine causes gate timeouts | condition-based waits; configurable timeouts; INVALID_PRECONDITION with retained diagnostics; timeouts calibrated by measurement |
| RD-06 | Playwright 'response' event timing against processing order | proofs P1 to P5 are separate; processing order comes from app events |
| RD-07 | `process.hrtime` shared clock only within a process | single process per run; page clock never mixed |
| RD-08 | Repository growth: 60 or more runs with traces | measured in calibration; sizes are unknown now; whether to commit all runs is a human decision (H-7) |
| RD-09 | Fault-injection flags misused to change experiment results | accepted only with non-experiment purposes; recorded in metadata and events; excluded from experiment counts |
| RD-10 | External network traffic from Chromium | launch argument to block external resolution (to validate, V3) plus VC-P9 check of all recorded requests |
| RD-11 | Over-reading results | statements limited by sections 12.5 and 13.4; no universal claim |
| RD-12 | The drain deadline is too short and a slow delivery is treated as loss | deadline configurable and measured in G1-03 (V7); the barrier records exactly which sequence numbers were missing, so a false defect is recognizable |
| RD-13 | The oracle parser breaks if the Requirements table format changes | refusal with exit 5 (not a silent pass); TO05; a new reference file after a human-approved baseline change |
| RD-14 | The verifier is a single point of failure for batch results | unverified runs block success (exit 7); verification can be repeated and always writes new files |
| RD-15 | The preliminary analysis is specific to this two-search scenario and could be mistaken for the product engine | stated in 11.8; the product engine is reserved for later gates |
| RD-16 | The fingerprint does not cover everything that could influence a run (operating system libraries, a Chromium binary that reports the same version) | stated in 4.4; `gitCommit`, working-tree state and environment versions recorded; the comparison is limited to what the fingerprint covers |
| RD-17 | A failed handler leaves a voided reservation and a corrupted picture of state and render | the void is declared, the run is INSTRUMENTATION_DEFECT, the diagnostic is kept (5.2.1) |

### 17.5 Assumptions to validate in G1-03 (not yet verified)

- V1: the context binding is present before page scripts run.
- V2: real-request entries in `trace.network` and their fields in Playwright 1.65.1.
- V3: the Chromium argument that blocks non-local name resolution works in this build, and which requests (for example none) Chromium issues on its own.
- V4: custom `X-SR-*` headers are visible through `request.headers()` and `response.headers()` in Playwright 1.65.1.
- V5: `tracing.stop({ path })` writes only to the requested path, and its temporary files stay outside the repository.
- V6: `zlib.crc32` is available in Node 24.22.1 (otherwise a small CRC-32 routine is added to the reader).
- V7: typical delivery latency of the binding and console channels, to set `drainTimeoutMs`.

---

## 18. Resolution of Open Questions OQ-01 to OQ-17

"Established" means settled by the approved Requirements R2 text. "Proposed here" means a new proposal in this design, subject to approval.

| OQ | Status | Resolution |
|---|---|---|
| OQ-01 | Established (proposal accepted in R2) plus detail here | FAIL, PASS, CONTROL mandatory. ABLATION SHOULD, expected row defined (R2). Design: ABLATION enabled only explicitly (section 13.2). Whether to run it in G1-04 stays a human decision (H-8). |
| OQ-02 | Established (gates, P1 to P5), details proposed here | Mechanism in section 6. Wait for B's processing, acceptance, mutation and DOM update before releasing A (R2). Timeouts: per proof 5000 ms, persistence drain 5000 ms and run deadline 60000 ms as provisional defaults (proposed here, OQ-15). Timeout behavior in 6.6 and 9.4. Playwright DOM observation: `waitForFunction` with `polling: 'raf'` and a read through `page.evaluate`. |
| OQ-03 | Established | Secondary request always issued, 200 when absent (R2). |
| OQ-04 | Established (N configurable, target 20), details proposed here | Calibration step and `nDecision` record. All runs retained, no subset (proposed here; commit policy is H-7). |
| OQ-05 | Established (structured events primary, console complementary), mechanism proposed here | `context.exposeBinding` primary, console and page buffer complementary, with a freeze and drain barrier (section 9, 9.4). |
| OQ-06 | Established | CommonJS, no `package.json` change. |
| OQ-07 | Established (`lab/g1`), layout proposed here | Section 3.2. |
| OQ-08 | Established (fixed point after B issued, before releases), arrival proposed here | Issued in B's handler. Response immediate, ungated. Handled before B's release in every profile (S3). Server-side arrival order against B recorded as nondeterminism (12.4). |
| OQ-09 | Established | Sequential specification workflow with human approval. This design is the second document. |
| OQ-10 | Proposed here | `dom.updated` emitted from the render function after a read-back of the DOM it just wrote, with `data-render-seq` and `data-commit-seq` in the DOM. The numbers are reserved before the mutation and used at emission (5.2.1). Independent confirmation by Playwright's DOM observation. No MutationObserver. |
| OQ-11 | Proposed here | Section 11.5, including codes 7, 9 and 10 added in D2. |
| OQ-12 | Proposed in R2, reconciled here | Section 15 and the traceability table. The assignment stays a proposal until approved (H-1). |
| OQ-13 | Proposed here | The app writes a status text into `#secondary-status`, outside `#results`, and has no other behavior. Independence verified by VC-P10. If the reviewer prefers log-only, remove the text write and keep the events. No other change. |
| OQ-14 | Proposed here | Section 10.1 and 10.2. |
| OQ-15 | Proposed here | Per-proof timeout plus overall deadline, configurable, provisional defaults to be measured (4.2, 6.5). Elapsed waits recorded. |
| OQ-16 | Proposed here | Files `0444`, directories `0555` after seal, best effort, SHOULD. Playwright finishes writing the trace at `tracing.stop`, which happens before seal, so there is no conflict. Tests that need to copy runs for tamper tests copy to a temporary root. |
| OQ-17 | Proposed here | The checkpoint screenshot is taken after all five proofs and before A's release, from memory then written with `wx`. It adds a fixed cost of one screenshot to the gate sequence, identical in all profiles. A failure to take it is a recorded finding. It never alters classification unless a mandatory artifact is missing. |

---

## 19. Items Needing Human Decision

| ID | Decision |
|---|---|
| H-1 | G1-02 versus G1-03 assignment of fixture work: Option A or Option B (section 15). |
| H-2 | Provide the earlier operational breakdown if it exists, and state which document has authority if it differs from the G0 plan. |
| H-3 | Whether the G1-02 and G1-03 time boxes hold for this scope, or a gate-level adjustment is needed. |
| H-4 | Acceptance of the preliminary first-transition analysis defined in 11.8 for G1-A07 and G1-A08 (C-3). |
| H-5 | Mapping of G1-A02 to G1-A10 evidence IDs to `runId`s (C-5). |
| H-6 | Whether SR-FUN-011 criterion 3 (inspection of the real trace) should ever be relaxed. The design does not include a fallback: an unreadable or incomplete trace makes the run FAILED_CAPTURE (11.10). Any relaxation needs a formal baseline decision. |
| H-7 | Whether every run directory, including calibration and fault-injection runs, is committed to git, and when (size measured in calibration). |
| H-8 | Whether ABLATION is enabled in G1-04. |
| H-9 | Whether OQ-13 stays as proposed (status text in `#secondary-status`) or becomes log-only. |
| H-10 | Whether `tools/seal-interrupted.cjs` is wanted or an interrupted run stays unsealed. |
| H-11 | Creation of the new tracked file `lab/g1/manifests/oracle-reference.json` and its drift policy (11.9). **Strict:** any unauthorized change of the SHA-256 of the whole `requirements.md` blocks with exit 5, and an authorized change is a superseding reference file approved by a human. **Permissive:** a change outside the matrix is a recorded finding and does not block, and only a matrix change blocks. **Recommendation: strict**, because the baseline is official and immutable and a silent edit should stop work until a person authorizes it. Not approved. The reference file cannot be created without choosing, and the tools refuse a file without `requirementsDriftPolicy`. |
| H-12 | Confirmation of the recommendation to inspect the trace with the own `node:zlib` reader (alternative A of 11.10). |
| H-13 | Confirmation of the destination `lab/g1/normalized/<normalizationId>/` for G1-05 outputs and of exit code 10 for ineligible analysis input. |
| H-14 | Confirmation that verification is mandatory and automatic in experiment batches, and that a batch exits 0 only when every planned run is verified EXPECTED (13.5). |

---

## 20. Planning Status and Gate Risk

| Item | Status |
|---|---|
| G1-01 Verificar entorno | completed, PASS (as reported in the project status) |
| G1-02 Preparar SearchRace | in progress: step 01, steps 02-A, 02-B, 02-C and step 03 (requirements, R2 approved) completed; step 04 (this design, D1 then D2) in review; tasks not started |
| G1-03 to G1-06 | not started |
| Planned time (G0 plan v0.2.0, section 14.5) | G1-01 45 min, G1-02 75 min, G1-03 90 min, G1-04 45 min, G1-05 60 min, G1-06 45 min. Total 360 min (6 h) |
| Real time spent | **NOT MEASURED.** No reliable time record was found in the repository or in the planning files inspected. This design does not declare compliance or non-compliance with the six hours. |
| Risk of exceeding the Gate | Present and not quantified. Scope drivers in this design: the verifier with 41 checks, the evidence lifecycle and seal states, the mandatory batch verification phase, the trace reader, the persistence barrier, the independent oracle, and the preliminary analysis of G1-05. The requirements and design activities alone may already use a large part of the G1-02 box. A numeric estimate needs real hours. |
| Scope | Not reduced to fit any estimate. Neither the Requirements nor this design remove anything to meet the time boxes. |

Decisions that return to Chat 15: H-1 (Option A or B), H-2 (earlier breakdown and authority), H-3 (time boxes against scope, with real hours), H-4 (preliminary analysis), H-5 (evidence IDs), H-7 (commit policy), H-8 (ABLATION), H-11 to H-14 (oracle reference file, trace reader, analysis destination, mandatory batch verification). H-6, H-9 and H-10 concern this specification and can be settled in the design review.

---

## 21. Design Revision D2 Change Log

Base: D1, SHA-256 `2ed537579e649b74c5690d865bc1e358e9bfe780f077f12722acc4b4520ceea3`. Requirements are unchanged (R2, `a4fe92ba…9465`). The 38 requirements, the 17 open questions, the experimental matrix and the activity reconciliation (section 15) are preserved.

| Finding | Change | Sections |
|---|---|---|
| D-H01 Unsealed runs | Seal state decided first from the files present, with the receipt written last. VC-C1 and VC-I2 to VC-I5 now have non-overlapping applicability. Check statuses `pass`, `fail`, `not-applicable`, `skipped`, `not-evaluated`. Precedence applies only to `fail`. Rule CL-8, one condition one class. Tests TS01 to TS06. | 10.6, 11.2, 11.4, 14.2 |
| D-H02 Batch verification | Five stages (execution, sealing, verification, classification, batch result). Per-run states. Automatic mandatory verification, validity rules for reports, behavior when the verifier fails, batch result function. Exit codes 7, 9 and 10 defined, and meaning of `run-one` exit 0. Tests TB01 to TB12. | 11.4, 11.5, 13.1 to 13.5, 14.2 |
| D-H03 First transition | New procedure for G1-A07 and G1-A08 with invariant INV-1, alignment by label and stage, first divergent decision and first incorrect transition kept apart from each other and from the product engine. New component files and tests TA01 to TA08. | 11.8, 2.2, 3.2, 14.2 |
| D-H04 Persistence barrier | Emission, receipt, acknowledgement, persistence, freeze, drain, confirm and record steps. Deadline, timeout and loss handling. `request.failed`, `persistence.barrier`, `persistence.timeout`. VC-N12. Tests TP01 to TP07. | 9.2, 9.4, 6.3, 6.7, 7.3, 11.2, 14.2 |
| D-H05 Independent oracle | Matrix parsed from the approved Requirements, compared with `profiles.cjs`, protected by a matrix digest and a reference file. VC-B1, exit 5. Digest value recorded. Tests TO01 to TO08. No second operational configuration. | 4.1, 11.9, 11.2, 11.6, 14.2 |
| D-H06 Numbering | Reservation of `commitEventSeq`, `renderEventSeq` and `commitSeq` before the mutation. Exact order of the six steps. Enforced emission order. P1 to P5 and OR-1 to OR-6 unchanged. Tests TU17, TU18, TI-INSPECT-2. | 5.2, 5.2.1, 7.4, 11.2 (VC-N9) |
| D-H07 Mandatory trace | No fallback to `network.jsonl`. Failure handling, retained diagnostics, FAILED_CAPTURE. Comparison of own reader and `unzip`, recommendation A. Tests TC01 to TC06. H-6 reworded. | 11.10, 17.3, 17.4, 19 |
| Planning | New brief section. Real time recorded as not measured. | 20 |

Check count after D2: see section 11.2 (VC-B1, VC-I1 to I5, VC-C1 to C7, VC-N1 to N12, VC-P1 to P10, VC-O1 to O4).

---

## 22. Design Revision D3 Change Log

Base: D2, SHA-256 `983b717e2e6371cc19668b9bc2627c15f0d9c96c34448b369dd8e8ee64f76587`. Requirements are unchanged (R2, `a4fe92ba…9465`). The 38 requirements, the 17 open questions and H-1 to H-14 are preserved. Planning (section 20, the six hours of G0) and the activity reconciliation (section 15) are unchanged, and the planning decision stays pending.

| Finding | Change | Sections |
|---|---|---|
| D2-H01 Fingerprint | Definition by components, including source hashes. No constant in `profiles.cjs` or elsewhere. Reference established at batch preflight and journaled. Five separate operations: recompute, recorded against reference, across runs, change during capture, drift since capture. VC-P3 and VC-C7 rewritten, VC-F1 added. Drift detection before, during and after each run. Tests TU16 (revised), TU19, TU20, TF15 (revised), TB14 to TB16. | 4.4, 2.2, 3.2, 10.3, 11.2, 11.7, 13.3, 14.2 |
| D2-H02 Sequence gaps | One emission rule: strictly increasing numbers, not consecutive. Reservation ledger. Table of failure situations. Failure diagnostics use fresh numbers, voided numbers are never reused. Verifier accounts for each gap (`sequence-void`, `sequence-gap`). VC-N2 and VC-N4 revised, VC-N13 added. The drain of the persistence barrier uses the expected set instead of a contiguous range. Tests TU18 (revised), TU21 to TU24, TP07 (revised), TP09, TF16. | 5.2.1, 7.1, 7.5, 7.6, 9.2, 9.4, 11.2, 14.2 |
| D2-H03 Exit code 7 | One definition in 11.5 and 13.5: pending, unverified or missing runs give 7 when no verified run has a class other than EXPECTED, even if other runs are verified EXPECTED. A class 11 to 15 takes priority. Truth table. Pending states named. Tests TB13 and the existing TB06 and TB07. | 11.5, 13.5, 14.2 |
| H-11 | Strict and permissive alternatives documented, strict recommended and not approved. The reference file requires an explicit `requirementsDriftPolicy`. Chain of reference files. Tests TO04a, TO04b, TO09, TO10. | 11.9, 19, 14.2 |

Check count after D3: 41 (VC-B1; VC-I1 to I5; VC-C1 to C7; VC-F1; VC-N1 to N13; VC-P1 to P10; VC-O1 to O4).

---

## 23. Design Revision D4 Change Log

Base: D3, SHA-256 `00c6f317823f54e330b0c5b009a8529df03fbcc1db9edfc3b5ba0fe9a1614c9a`. Requirements are unchanged (R2, `a4fe92ba…9465`). This revision is a set of consistency corrections only. It adds no component, no check and no test. The counts are unchanged: 38 requirements, 17 open questions, H-1 to H-14, 41 checks and 110 tests. H-1 to H-14 remain pending, and the G0 plan and its six hours are untouched.

| Finding | Change | Sections |
|---|---|---|
| D3-H01 Causal order | `seq > appHighWater` applies to the response chain of A (`response.processed`, `decision`, `state.commit`, `dom.updated`) and not to `request.issued` of A. TU11 distinguishes the two cases. OR-6 and P1 to P5 unchanged. | 7.5, 11.2 (VC-P7), 14.2 (TU11) |
| D3-H02 Acknowledgements | One semantics: the reconciliation of the persisted channels is authoritative, and the acknowledgement is diagnostic. B4 becomes "Ack diagnostic", never changes `status` and never writes `persistence.timeout`. Finding `ack-diagnostic`. VC-N12 no longer counts `bindingErrors`. No sleeps. | 9.4, 11.2 (VC-N12), 14.2 (TP06) |
| D3-H03 Equivalence | Differences are classified in three categories: authorized factors, logistic metadata, equivalent experimental configuration. Capture timeouts join the fingerprint. An unauthorized difference in category C is INVALID_PRECONDITION. Logistic metadata is excluded. `runtimeOptions` replaced by `logistics`. | 4.4, 6.5, 11.2 (VC-P3), 11.7, 14.2 (TU19, TF15) |
| D3-H04 Integrity and seal | CL-8 states that the missing receipt alone is FAILED_CAPTURE and that VC-I1 can still produce INTEGRITY_FAILURE with higher precedence. 10.6 and TS01 aligned with TS06. | 11.4, 10.6, 14.2 (TS01) |
| D3-H05 Test references | Explicit references where ids are not continuous: `TP01 to TP07, TP09` (TP08 was never defined and is not created), and `TO01 to TO03, TO04a, TO04b, TO05 to TO10`. Validation script extended: discontinuous ranges, letter suffixes, undefined references. No test renumbered. | 11.6, 16 |
| D3-H06 TB01 | `unverified(cannot-start)` for a verifier that was attempted and could not start. `sealed-unverified` and `executed-unsealed` mean that no verification has been attempted yet. Exit code 7 unchanged. | 13.5, 11.5, 14.2 (TB01) |
| D3-H07 Analysis and network | Inputs of the analysis are `app-events.jsonl`, `state-commits.jsonl` and the cited reports. Correspondence between application, server and network depends on VC-N6 and VC-N10 being `pass` in the cited report. `network.jsonl` is not an input. TA05 extended. The algorithm is unchanged. | 11.8, 14.2 (TA05) |

Note on history. Sections 21 and 22 describe the state of the document at D2 and D3 and are kept as written. In them, "TO01 to TO08" and "TP01 to TP07" were contiguous when written. In D3 the identifier TO04 was replaced by TO04a and TO04b, and TP08 has never existed. The reference validation applies to sections 1 to 20 and excludes the revision logs.

---

**Document state: DRAFT — READY FOR HUMAN REVIEW. Not approved. `tasks.md` shall not be created and implementation shall not start until explicit human approval.**
