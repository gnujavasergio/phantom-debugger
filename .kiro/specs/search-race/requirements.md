# SearchRace — Requirements Specification

**Status: APPROVED — OFFICIAL BASELINE**
**Gate / activity:** G1 / G1-02 STEP 03
**Git baseline:** ff4a260aa840308e30ee581878c737d9d36a903f
**Revision:** R2
**Scope of this document:** requirements only. No design, no tasks, no implementation.

---

## 1. Introduction

SearchRace is the initial experimental fixture of Phantom Debugger. It is a small web application that reproduces a real asynchronous race condition between two search requests, under controlled and repeatable conditions, so that real executions (PASS, FAIL, CONTROL) can be captured with Playwright and used as evidence.

Scenario:

- Request A (older search, term `kiro`) starts first.
- Request B (newer search, term `kiroween`) starts second.
- Response B arrives before Response A and updates the application state.
- With the guard OFF, the late Response A overwrites the correct state.
- With the guard ON, the obsolete Response A is discarded and the state is not overwritten.

The fixture exists to support a later claim about HTTP 429: whether an independent HTTP 429 response is sufficient to cause the observed failure under the defined conditions. This document does not assert that conclusion. It defines what must be built and recorded so the claim can be tested.

### 1.1 Glossary

| Term | Meaning |
|---|---|
| Run | One real execution of one profile in a fresh browser context. |
| Profile | One of FAIL, PASS, CONTROL. |
| Guard | Application mechanism that discards a response if it belongs to a request that is no longer the latest. |
| Obsolete response | A response whose request is older than the latest issued search request. |
| Secondary request | An HTTP request, separate from Requests A and B, to an endpoint distinct from the search endpoint. It is issued in every profile. |
| Independent 429 factor | The status of the secondary request: **present** = HTTP 429, **absent** = HTTP 200. |
| Release gate | A server-side hold on a search response. The response is sent only when the harness releases its gate. |
| Response arrival (network) | The browser has received the HTTP response. Observable through Playwright network events, the trace, and server logs. |
| Application processing | The application's response handler starts handling a received response. Observable only through application events. |
| Decision | The application's accept or reject choice for a response. |
| State mutation | An effective change of the search state. Occurs only for accepted decisions. |
| DOM update | The results region is re-rendered from the search state. Observable in the DOM and through an application event. |
| DOM observation | A Playwright observation, recorded by the harness, that the results region displays the expected content. |
| Sealed run | A run whose per-run directory has been finalized, hashed and covered by a manifest and a seal receipt (section 2.6). |
| Last effective state change | The last StateCommit with `mutated: true` in a run. |
| Last recorded decision | The last decision of any kind (accepted or rejected) in a run. |
| ABLATION | Optional complementary profile (SHOULD): Guard OFF, secondary request returns 200. Not part of the mandatory baseline matrix. |
| StateCommit | Domain-level event explicitly emitted by the application code for every decision on a search response. Kind `accepted`: the search state is modified (`mutated: true`). Kind `rejected`: the decision is recorded but the search state is not modified (`mutated: false`). Playwright does not generate it. |
| Raw artifact | Unmodified output of a capture (trace ZIP, screenshot, raw event log). |
| Normalized artifact | Output of a documented, reproducible transformation of raw artifacts. Produced in G1-05, not in capture activities. |
| Original G1-A01 artifacts | The files listed under "Baseline G1-A01 hashes" in the evidence-policy steering. |

### 1.2 Requirement format

- ID prefixes: `SR-FUN` functional, `SR-EVD` evidence, `SR-NFR` non-functional.
- Priority: **MUST** (mandatory), **SHOULD** (recommendation, expected unless justified), **MAY** (optional).
- Verification methods: **Test** (executable check), **Inspection** (review of artifact or source), **Analysis** (reasoning or computation over recorded data), **Demonstration** (observed manual or scripted run).
- Acceptance criteria use EARS patterns: ubiquitous ("The X shall…"), event-driven ("When…"), state-driven ("While…"), unwanted behavior ("If…, then…"), optional ("Where…").

---

## 2. Experimental Design

### 2.1 Factors

| Factor | Levels |
|---|---|
| Guard | OFF, ON |
| Independent HTTP 429 (status of the secondary request) | present (HTTP 429), absent (HTTP 200) |

The secondary request is issued in every profile. Only its status differs.

### 2.2 Profiles

FAIL, PASS and CONTROL are mandatory. ABLATION is optional (SHOULD, SR-FUN-016). When ABLATION is enabled, it follows the same selection, verification and classification rules as the other profiles.

| Profile | Guard | Secondary request status | Processing order | Decision for A | Last effective state change | Last recorded decision | Final DOM and state |
|---|---|---|---|---|---|---|---|
| FAIL | OFF | 429 | B then A | accepted | A (`kiro`) | A accepted | Incorrect (`kiro`) |
| PASS | ON | 200 | B then A | rejected | B (`kiroween`) | A rejected | Correct (`kiroween`) |
| CONTROL | ON | 429 | B then A | rejected | B (`kiroween`) | A rejected | Correct (`kiroween`) |
| ABLATION (SHOULD, when enabled) | OFF | 200 | B then A | accepted | A (`kiro`) | A accepted | Incorrect (`kiro`) |

In PASS and CONTROL the last effective state change (B) and the last recorded decision (A rejected) are different events. The verifier shall not treat them as the same.

In every profile, Response B is accepted and produces an effective state change before Response A is released (SR-FUN-003).

The ABLATION row is a prediction derived from the Guard-OFF behavior, not a result. If an ABLATION run ends differently, it is classified UNEXPECTED and reported as found. Parameters shall not be tuned to match it.

Held constant across profiles: search terms and their order, the issue order of A, B and the secondary request, the gate release sequence, fixture data, application build, browser, viewport, and Playwright configuration. Only Guard and the 429 factor may vary, and only as shown above.

### 2.3 What the matrix supports and does not support

- FAIL vs CONTROL differ only in Guard. With 429 present in both, a different outcome is evidence that Guard, not 429, accounts for the difference under these conditions.
- PASS vs CONTROL differ only in the 429 factor. With Guard ON in both, equal outcomes are evidence that 429 alone did not change the outcome under these conditions.
- CONTROL (429 present, correct state) is the observation that tests "429 is sufficient to cause the failure". If CONTROL ends in the correct state, sufficiency of 429 is refuted for this fixture and these conditions.
- The three mandatory profiles cover three of the four combinations of Guard and the 429 factor. The fourth combination (Guard OFF, secondary 200) is covered only by ABLATION, when enabled (SR-FUN-016, SHOULD). Without ABLATION, the evidence cannot show whether 429 is necessary for the failure, or whether the race alone produces the failure without 429.
- FAIL vs ABLATION, when ABLATION is enabled, differ only in the 429 factor. If both end in the incorrect state, that supports that 429 was not necessary for the failure under these conditions. ABLATION complements the baseline matrix and does not replace any profile. See OQ-01.
- Conclusions apply only to this fixture, these conditions, and the number of repetitions actually executed. No universal causal claim is permitted.

### 2.4 Event model and observable ordering

A response passes through distinct stages. They shall be recorded as separate events and shall not be conflated.

| Stage | Event | Source | Meaning |
|---|---|---|---|
| 1. Issue | `request.issued` | application | The application sends the request. |
| 2. Release | `response.released` | harness log (and server log) | The release gate opens and the server starts sending the response. |
| 3. Network arrival | `response.received` | Playwright network observation (harness log) and trace | The browser has received the response. |
| 4. Application processing | `response.processed` | application | The handler starts handling the response. |
| 5. Decision | `decision` | application | Accepted or rejected, with a reason. |
| 6. State mutation | StateCommit with `mutated: true` | application | The search state changes. Only for accepted decisions. |
| 7. DOM update | `dom.updated` | application | The results region is re-rendered. |
| 8. DOM observation | `dom.observed` | Playwright DOM observation (harness log) | The results region is observed to display the expected content. |

Ordering rules:

- OR-1: Events of stages 1 and 4 to 7 come from the page's single application event log. Their per-run sequence number is the authoritative order for those stages. Stages 2, 3 and 8 come from the harness log, which has its own sequence and timestamps. Order across the two logs is not inferred from timestamps. It is established by causal dependency (the harness records its observations of B before it records the release of A) and checked against the application sequence (the processing of A has a higher application sequence number than the DOM update of B). Timestamp comparisons across sources are approximate and shall be labeled as such.
- OR-2: For each request, issue precedes processing, and processing precedes decision. For an accepted decision, the decision precedes the state mutation, the mutation precedes the DOM update, and the DOM update precedes the DOM observation. For a rejected decision, a StateCommit with `mutated: false` is recorded, and no state mutation and no DOM update for that request occur.
- OR-3: Release, network arrival, application processing, decision, state mutation, DOM update and DOM observation are verified separately. No stage is treated as proof of a later stage. In particular, network arrival or release does not prove processing, mutation or DOM update.
- OR-4: Mutation order is derived only from the sequence of StateCommit events with `mutated: true`.
- OR-5: The final DOM state shall be consistent with the state after the last effective state change. An inconsistency is an instrumentation defect (section 2.5).
- OR-6: In every profile, the precondition is the following chain, in this order: release of B, arrival of B, processing of B, acceptance of B, mutation by B, DOM update for B, DOM observation of B, release of A, arrival of A, processing of A. The proofs required before the release of A are defined in SR-FUN-003 (P1 to P5). If the chain is not met, or a proof times out, the run is INVALID_PRECONDITION (section 2.5), unless a condition of higher precedence applies.

### 2.5 Run classifications and precedence

Each run receives exactly one primary classification. Conditions are listed from highest to lowest precedence.

| Prec. | Classification | Applies when |
|---|---|---|
| 1 | INTEGRITY_FAILURE | A sealed run has an artifact that is missing, altered, or not listed in its manifest, its manifest or seal receipt is missing or inconsistent, or the G1-A01 baseline hashes differ. |
| 2 | FAILED_CAPTURE | A required raw artifact (trace ZIP, event log, screenshot, DOM snapshot, metadata) was not captured or is unreadable at capture time, or the run was never sealed (section 2.6). Partial evidence is retained. |
| 3 | INSTRUMENTATION_DEFECT | Captured events are incomplete or inconsistent: a state mutation without a StateCommit, a StateCommit that contradicts the observed state, a missing required event, or a final DOM inconsistent with the last effective state change (OR-5). |
| 4 | INVALID_PRECONDITION | The experiment did not start from the defined conditions: OR-6 not met (including a timeout of a gate precondition proof, SR-FUN-003), the secondary request missing, or an unintended configuration difference between profiles (SR-FUN-015). |
| 5 | UNEXPECTED | Evidence is intact and preconditions hold, but the outcome differs from the expected row of section 2.2 for the run's profile. |
| 6 | EXPECTED | Evidence is intact, preconditions hold, and the outcome matches the expected row of section 2.2 for the run's profile. |

Rules:

- CL-1: The primary classification is the highest-precedence condition that applies. All other detected conditions are listed as secondary findings in the verification report.
- CL-2: EXPECTED or UNEXPECTED may be assigned only when no condition of higher precedence applies, because an outcome comparison is meaningful only on intact, captured, instrumented and valid runs.
- CL-3: FAILED_CAPTURE refers to a failure to capture or to seal. INTEGRITY_FAILURE refers to a sealed run (a manifest exists) whose artifacts or manifest later fail verification.
- CL-4: Classification is a result of a verification, not a property stored inside a sealed run. It is re-evaluated at each verification. Each result is written to a new verification report, uniquely named, referencing the `runId` and stored outside the sealed per-run directory (section 2.6). Earlier reports, manifests and receipts are not edited or overwritten.
- CL-5: Only EXPECTED and UNEXPECTED runs count toward outcome statements. Runs of every other class are counted and reported separately and are never dropped.
- CL-6: A batch exits non-zero unless every run is EXPECTED. Each classification has a distinct exit code. The exit code of a batch is the one of the highest-precedence classification present. Numeric values are defined in design.
- CL-7: Refusals that occur before a run exists (unknown profile, version mismatch, target path already exists) are not run classifications. They exit non-zero with a distinct code and write no evidence.

### 2.6 Evidence lifecycle

Every run follows the lifecycle: **capture → finalize → hash → seal → verify**.

| Stage | What happens | What is written |
|---|---|---|
| Capture | The per-run directory is created exclusively. The browser run executes. Playwright and the harness write artifacts into that directory. | Trace ZIP, screenshots, application and harness event logs, DOM snapshot, as available. |
| Finalize | Tracing stops and the browser context closes. The harness closes its files and writes the final metadata file (end time, capture status, gate checkpoint results). After this stage nothing writes to the directory. | Run metadata. |
| Hash | SHA-256 is computed over every file in the per-run directory, over the fixture, harness and verifier sources, and over `package-lock.json`. | Nothing (in memory). |
| Seal | The per-run manifest and a seal receipt are written as new files outside the per-run directory. Captured files should be set read-only. | Per-run manifest, seal receipt. |
| Verify | Hashes are recomputed and compared with the manifest. Classification of section 2.5 is assigned. | A new verification report per verification. |

Rules:

- EL-1: The stages occur in this order. Hashing occurs only after finalize. No artifact is written to the per-run directory after finalize.
- EL-2: All executions are retained, including failed, invalid, unexpected and aborted ones. Nothing is deleted or replaced. A retry is a new run with a new `runId`.
- EL-3: Each run uses a unique directory, created exclusively, with the `runId` in its name.
- EL-4: Artifacts, manifest, seal receipt and verification reports are traceable by `runId`.
- EL-5: The per-run manifest is stored outside the per-run directory and never contains its own hash. This avoids a circular self-hash. The SHA-256 of the manifest is recorded in the seal receipt and in verification reports.
- EL-6: Verification reports, seal receipts and any correction are new files. No file overwrites an earlier artifact. A correction references the file it corrects.
- EL-7: If capture fails, the available partial evidence is preserved. The harness finalizes, hashes and seals what exists, with a capture status of failed and the failure reason. The run is classified FAILED_CAPTURE and is never presented as a successful run. No artifact is created to fill a gap. If the harness cannot seal (for example it terminates abnormally), the directory is kept unsealed and a later verification reports it as FAILED_CAPTURE.
- EL-8: If a gate precondition times out (SR-FUN-003), the diagnostic evidence is finalized, hashed and sealed like any other run, and the run is classified INVALID_PRECONDITION.
- EL-9: Locations. The sealed raw artifacts of a run are in `lab/g1/evidence/<runId>/`. The per-run manifests and seal receipts are new files in `lab/g1/manifests/`, next to the immutable G1-A01 environment manifest, which is never modified. Verification reports are new files outside any per-run directory. Normalized artifacts are in a separate location (SR-EVD-011). Exact subdirectory and file names are decided in design.

---

## 3. Functional Requirements

### SR-FUN-001 — Search interface
**Objective:** As an investigator, I want a minimal search page so that searches can be issued and their results observed in the DOM.
**Acceptance criteria:**
1. The fixture shall provide a page with a text input, a submit control, and a results region.
2. When a search is submitted with term T, the application shall issue one asynchronous HTTP search request for T.
3. The results region shall expose the term whose results it currently displays in a DOM attribute or text readable by Playwright.
4. The page shall not require user credentials or external network access.
**Verification:** Test (Playwright locator assertions), Inspection.
**Priority:** MUST

### SR-FUN-002 — Asynchronous search requests
**Objective:** As an investigator, I want searches to be truly asynchronous so that the race is real.
**Acceptance criteria:**
1. The application shall send search requests over real HTTP to a local fixture server (not stubbed inside the page).
2. While Request A is pending, the application shall allow Request B to be issued.
3. The fixture shall issue Request A for `kiro` before Request B for `kiroween` in every profile.
4. The fixture shall assign each request an identifier (`requestId`) and a monotonically increasing issue sequence number.
**Verification:** Test, Inspection of recorded requests.
**Priority:** MUST

### SR-FUN-003 — Controlled response ordering (explicit release gates)
**Objective:** As an investigator, I want responses released in a controlled order, with proof that B is fully applied before A is released, so that the race is deterministic by construction and not by timing luck.
**Acceptance criteria:**
1. The fixture server shall hold the search responses of Request A and Request B at explicit release gates and shall send each response only after the harness releases its gate.
2. The harness shall release the gate of B first and the gate of A second in every run of every profile, and shall record each release as a `response.released` event with `runId`, request identifier, sequence number and timestamp.
3. The harness shall not release the gate of A until it has recorded all of the following proofs for Response B:
   - P1: B reached the browser (Playwright network observation, `response.received`).
   - P2: B was processed by the application (application event `response.processed`).
   - P3: B was accepted (application event `decision` with `accepted`, and a StateCommit with `kind: accepted`).
   - P4: B produced an effective state change (StateCommit with `mutated: true` whose state after shows the `kiroween` results).
   - P5: B was rendered in the results DOM (application event `dom.updated`, and a Playwright DOM observation `dom.observed` that the results region displays the `kiroween` results).
4. The proofs shall come from real application events and a real Playwright observation. They shall not be inferred from the server's release of B, from a fixed delay, or from a sleep. The harness shall not use an arbitrary delay to infer completion. Waiting shall be condition-based, and a maximum timeout only bounds the wait for failure.
5. The harness shall record the proofs with their source and sequence number before it records the release of A.
6. If any of P1 to P5 is not satisfied within the configured timeout, then the harness shall not release the gate of A, shall stop the run, and shall retain the diagnostic evidence (trace, events recorded so far, the unmet proofs, the configured timeout and the elapsed time). The run shall be sealed (section 2.6, EL-8), classified INVALID_PRECONDITION (section 2.5), and shall not count as a FAIL, PASS, CONTROL or ABLATION outcome.
7. After A is released, the verifier shall check the chain of OR-6, including that the application sequence of A's processing is higher than that of B's DOM update.
8. The ordering mechanism, proof conditions and timeouts shall be recorded in run metadata.
**Verification:** Test, Analysis of recorded events.
**Priority:** MUST
### SR-FUN-004 — Guard OFF/ON configuration
**Objective:** As an investigator, I want to switch the guard per run so that its effect can be isolated.
**Acceptance criteria:**
1. The application shall support Guard OFF and Guard ON, selected before the run starts.
2. Where Guard is ON and a response belongs to a request that is not the latest issued, the application shall discard the response and shall not write it to the search state.
3. Where Guard is OFF, the application shall write every received search response to the search state in arrival order.
4. The Guard setting shall be the only application-logic difference between FAIL and CONTROL.
5. The Guard setting in effect shall be recorded in run metadata and visible in application events.
**Verification:** Test, Inspection of source diff between configurations.
**Priority:** MUST

### SR-FUN-005 — Independent HTTP 429 behavior (secondary request)
**Objective:** As an investigator, I want a secondary request that exists in every profile and differs only in its status, so that the 429 hypothesis can be tested separately from the search responses.
**Acceptance criteria:**
1. The application shall issue the secondary HTTP request in every profile, to an endpoint distinct from the search endpoint.
2. Where the 429 factor is present, the fixture server shall answer the secondary request with HTTP 429. Where the factor is absent, the server shall answer it with HTTP 200.
3. The application shall issue the secondary request at a fixed point in the sequence: after Request B is issued and before any search response gate is released. The point shall be the same in every profile.
4. The secondary response shall not be the response of Request A or Request B, and the search endpoint shall not return 429 in any profile.
5. The secondary endpoint shall not be held by the A or B gates, and the secondary request shall not alter the content, release or order of Responses A and B.
6. The application shall not write the search state when handling the secondary response. Any other effect of handling it (for example a status indicator) shall be identical in all profiles apart from the status shown, shall be documented, and shall be recorded as application events.
7. The recorded run shall show the status code of the secondary response in every profile.
**Verification:** Test, Inspection of recorded HTTP traffic.
**Priority:** MUST
### SR-FUN-006 — Execution profile selection
**Objective:** As an investigator, I want to select a profile by name so that profiles are executed consistently.
**Acceptance criteria:**
1. The harness shall always accept the profile names FAIL, PASS and CONTROL.
2. Where ABLATION is enabled by explicit harness configuration (SR-FUN-016), the harness shall also accept the profile name ABLATION. Where it is not enabled, a request for ABLATION shall be refused as in criterion 3, with a message stating that ABLATION is not enabled.
3. If an unknown or not enabled profile name is given, then the harness shall exit non-zero with an error message and shall create no evidence files (CL-7).
4. The harness shall derive Guard and 429 settings only from the profile definition in section 2.2, in the same way for all profiles.
5. The profile name, and whether ABLATION was enabled, shall be recorded in run metadata.
**Verification:** Test.
**Priority:** MUST (FAIL, PASS, CONTROL), SHOULD (ABLATION handling)
### SR-FUN-007 — Observable application state
**Objective:** As an investigator, I want the search state to be observable so that correctness can be judged from real behavior.
**Acceptance criteria:**
1. The application shall expose its current search state (at minimum: displayed term and result list) in the DOM.
2. The expected correct final state shall be defined as displaying the results for `kiroween`.
3. The final DOM state shall be readable after both responses have been processed.
4. The fixture data returned for `kiro` and `kiroween` shall be distinguishable and shall be labeled as fixture data in documentation and metadata.
**Verification:** Test, Inspection.
**Priority:** MUST

### SR-FUN-008 — Explicit StateCommit instrumentation
**Objective:** As an investigator, I want the application itself to emit domain-level StateCommit events so that state writes and rejected writes are evidence, not inference.
**Acceptance criteria:**
1. The application code shall emit exactly one StateCommit event for every decision on a search response, explicitly and from its own code.
2. For an accepted decision, the StateCommit shall have `kind: accepted` and `mutated: true`, and the search state shall be modified.
3. For a rejected decision, the StateCommit shall have `kind: rejected` and `mutated: false`, the search state shall not be modified, and `stateBefore` shall equal `stateAfter`.
4. Each StateCommit shall contain at least: `schemaVersion`, `runId`, per-run sequence number, `requestId`, the request's term, `kind`, `mutated`, `stateBefore`, `stateAfter`, `reason` (for rejected), and a timestamp.
5. If the search state changes without a StateCommit with `mutated: true`, or a StateCommit with `mutated: false` is accompanied by a state change, then the run shall be classified INSTRUMENTATION_DEFECT.
6. The verifier shall compute two distinct values for each run: the last effective state change (last StateCommit with `mutated: true`) and the last recorded decision (last decision of any kind). The verifier shall not treat them as equal.
7. The fixture shall not rely on Playwright, the trace or a HAR to synthesize StateCommit events.
8. The StateCommit schema shall be versioned and documented.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-FUN-009 — Observable acceptance or rejection of obsolete responses
**Objective:** As an investigator, I want each decision on a response to be visible so that the guard's action can be verified.
**Acceptance criteria:**
1. When a search response is processed, the application shall emit a `response.processed` event and then a `decision` event recording `requestId`, term, processing sequence and the decision (`accepted` or `rejected`).
2. The `decision` event shall be consistent with the StateCommit of the same `requestId` (same decision, same kind).
3. When Guard is ON and Response A is processed after Response B, the decision for A shall be `rejected` and the reason shall be recorded (for example `obsolete`).
4. When Guard is OFF and Response A is processed after Response B, the decision for A shall be `accepted`.
5. A `rejected` decision shall produce a StateCommit with `mutated: false` and shall produce no DOM update of the results region.
**Verification:** Test.
**Priority:** MUST
### SR-FUN-010 — Real execution through Playwright
**Objective:** As an investigator, I want every run to be a real browser execution so that evidence is not simulated.
**Acceptance criteria:**
1. The harness shall execute each run with Playwright 1.65.1 and the pinned Chromium build.
2. The harness shall drive the real page against the real local fixture server.
3. The harness shall not replay, synthesize or edit recorded events to produce a run.
4. If the Playwright or Chromium version differs from the pinned versions, then the harness shall refuse to run and report the mismatch.
**Verification:** Test, Inspection of run metadata.
**Priority:** MUST

### SR-FUN-011 — Capture of real Playwright traces
**Objective:** As an investigator, I want a Playwright trace per run so that later analysis can use real captured data.
**Acceptance criteria:**
1. The harness shall start Playwright tracing before the first search is issued and stop it after the final state is read.
2. The harness shall save the raw trace as a ZIP file per run.
3. In every profile, the trace shall be inspected to confirm that it contains network entries for Request A, Request B and the secondary request, including the secondary request's status (429 or 200 according to the profile).
4. If tracing fails or the trace lacks a required entry, then the run shall be classified FAILED_CAPTURE and shall not be counted as an outcome.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-FUN-012 — Evidence isolation per execution
**Objective:** As an investigator, I want each run's evidence isolated so that runs cannot contaminate each other.
**Acceptance criteria:**
1. Each run shall use a fresh browser context with no shared cookies, storage or cache.
2. Each run shall write all its artifacts to a directory unique to its `runId` (section 2.6, EL-3).
3. Fixture server state (counters, gates, logs) shall be reset or instantiated per run.
4. Concurrent runs, if supported, shall not share server state, ports or output directories.
5. The evidence of a run shall be retained regardless of its classification (EL-2).
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-FUN-013 — Repeatable experiments
**Objective:** As an investigator, I want to repeat each profile N times so that consistency can be reported.
**Acceptance criteria:**
1. The harness shall support executing a profile for a configurable number of repetitions N, each as an independent run with its own `runId`.
2. N = 20 per profile shall be the initial validation target. The value shall be confirmed or adjusted after measuring the runtime of a single run, and any change shall be recorded with its reason (OQ-04).
3. The harness shall report, per profile, the count of runs by classification of section 2.5.
4. The harness shall not discard, hide or silently retry runs with a classification other than EXPECTED.
5. The value of N used shall be recorded in run metadata and in the batch report.
**Verification:** Test, Analysis.
**Priority:** MUST
### SR-FUN-014 — Executable verification of expected and unexpected outcomes
**Objective:** As an investigator, I want an automated check of each run against its profile's expectation so that results are not judged by eye.
**Acceptance criteria:**
1. The verifier shall compare each run against the expected row of section 2.2 for the run's profile (FAIL, PASS, CONTROL, and ABLATION where enabled): decision for A, last effective state change, last recorded decision, and final DOM and state.
2. The verifier shall check the ordering rules OR-1 to OR-6, including the gate proofs P1 to P5 of SR-FUN-003, using application event sequence for stages 1 and 4 to 7 and the harness log for stages 2, 3 and 8.
3. The verifier shall assign each run exactly one primary classification using the precedence of section 2.5, and shall list secondary findings. It shall apply the same rules to every profile, including ABLATION.
4. The verifier shall exit non-zero if any run is not EXPECTED, using the distinct exit code of section 2.5 (CL-6), and shall print the classification of each run.
5. The verifier shall be able to detect a deliberately wrong expectation (negative check) so that a verifier that always passes is not accepted.
6. The verifier shall write each report as a new file outside the sealed per-run directory, and shall not edit earlier reports (CL-4, EL-6).
**Verification:** Test.
**Priority:** MUST
### SR-FUN-015 — Equivalence of conditions across profiles
**Objective:** As an investigator, I want proof that profiles differ only in the intended factors.
**Acceptance criteria:**
1. The harness shall record, per run, the full experimental configuration (terms, issue order, gate release sequence, fixture data identifiers, build identifier, browser, viewport, Guard, 429 factor).
2. The verifier shall compare configurations across profiles and report any difference other than Guard and the 429 factor as a violation.
3. If an unintended difference is found, then the affected runs shall be classified INVALID_PRECONDITION (section 2.5) and the comparison shall not be reported as valid.
**Verification:** Test, Analysis.
**Priority:** MUST
### SR-FUN-016 — ABLATION profile (Guard OFF, secondary request 200)
**Objective:** As an investigator, I want the fourth combination of the factors so that necessity of 429 can also be examined, as a complement to the baseline matrix.
**Acceptance criteria:**
1. Where the optional profile is enabled, the harness shall support a profile named ABLATION with Guard OFF and the secondary request answered with HTTP 200, labeled distinctly from FAIL, PASS and CONTROL.
2. ABLATION shall not replace, rename or weaken any mandatory profile. FAIL, PASS and CONTROL remain mandatory.
3. ABLATION shall use the same issue order, gate release sequence, gate proofs and fixture data as the other profiles.
4. The expected outcome of ABLATION is the row of section 2.2: B processed before A, A accepted and overwriting the latest search state, final state displaying `kiro`.
5. The verifier shall classify ABLATION runs with the same rules and precedence as other profiles (section 2.5). A run whose outcome differs from its expected row is UNEXPECTED and is reported as found.
6. ABLATION runs shall follow the same evidence lifecycle (section 2.6) and shall be retained.
**Verification:** Test.
**Priority:** SHOULD (decision pending, OQ-01)
---

## 4. Evidence Requirements

### SR-EVD-001 — Unique execution identifiers
**Objective:** As an auditor, I want each run uniquely identifiable so that claims can reference it.
**Acceptance criteria:**
1. The harness shall assign each run a `runId` that includes the profile name and a component that is unique across runs (for example a UUID or UTC timestamp plus repetition index).
2. If the per-run directory for a `runId` already exists, then the harness shall abort without writing (SR-EVD-010).
3. Every artifact of a run shall reference its `runId` in its filename, directory name or content.
4. The manifest, seal receipt and every verification report of a run shall reference its `runId`.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-EVD-002 — Raw Playwright trace ZIP
**Objective:** As an auditor, I want the unmodified Playwright trace of each run.
**Acceptance criteria:**
1. The harness shall store one raw trace ZIP per run, as produced by Playwright, without post-processing.
2. The trace shall be configured to include network and DOM snapshots and screenshots (exact options per design).
3. The ZIP shall be stored in the per-run evidence directory (section 2.6, EL-9), separate from any normalized-artifact location.
**Verification:** Inspection, Test.
**Priority:** MUST

### SR-EVD-003 — Observable HTTP requests and responses
**Objective:** As an auditor, I want the HTTP traffic of each run recorded.
**Acceptance criteria:**
1. For each run in every profile, the evidence shall contain method, URL, status and ordering for Request A, Request B and the secondary request. The secondary request shall appear in every profile with status 429 or 200 according to the profile.
2. The record shall come from a real capture (Playwright trace network entries, Playwright network events, or a server-side log of real requests), not from the fixture's declared intentions.
3. The record shall allow verifying release order and network arrival order of Responses A and B (OR-3).
4. The HTTP record shall be documented as evidence of network behavior only. It shall not be presented as proof of application processing order or state mutation order, which come from application events (SR-EVD-004, SR-EVD-005).
**Verification:** Inspection, Analysis.
**Priority:** MUST
### SR-EVD-004 — Application-level and harness events
**Objective:** As an auditor, I want the application's and the harness's events recorded per run.
**Acceptance criteria:**
1. The application shall emit structured events for the stages of section 2.4 that it observes: `request.issued`, `response.processed`, `decision`, `dom.updated`, and the issue and response handling of the secondary request.
2. The harness shall record its own structured events: `response.released`, `response.received`, `dom.observed`, gate proofs P1 to P5, the checkpoint, and timeout diagnostics.
3. Each event shall carry `schemaVersion`, `runId`, a per-log sequence number and a timestamp.
4. The raw event logs shall be persisted as raw artifacts per run and shall not be modified after finalize.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-EVD-005 — StateCommit events
**Objective:** As an auditor, I want StateCommit events stored as evidence.
**Acceptance criteria:**
1. The raw StateCommit events of each run shall be persisted as a raw artifact, in emission order, as structured records.
2. Structured persistence outside the page shall be the primary channel. Console output captured by Playwright shall be a complementary channel, where useful for cross-checking. The persistence mechanism is a design decision (OQ-05).
3. The persisted events shall conform to the schema of SR-FUN-008.
4. If the persisted structured events and the complementary channel disagree, then the run shall be classified INSTRUMENTATION_DEFECT.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-EVD-006 — Observable final DOM state
**Objective:** As an auditor, I want the final DOM state recorded.
**Acceptance criteria:**
1. The harness shall save, per run, the final value of the observable state (displayed term and results) read from the DOM after both responses have been processed.
2. The harness shall save a DOM snapshot (HTML) of the results region or page at the end of the run as a raw artifact.
3. The verifier shall check that the final DOM state is consistent with the state after the last effective state change (OR-5).
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-EVD-007 — Screenshots
**Objective:** As a reviewer, I want a visual record of the final state and of the state at the gate checkpoint.
**Acceptance criteria:**
1. The harness shall save at least one final-state screenshot (PNG) per run.
2. Where taken, the checkpoint screenshot shall be taken after the proofs P1 to P5 for B are recorded and before the release of A, and the harness shall record that event in its log. It shall show B's rendered state.
3. A screenshot shall support, and shall not replace, the application events and DOM observations as evidence of state.
4. If the checkpoint screenshot cannot be taken, then the failure shall be recorded as a finding. It shall not change the classification of the run unless a mandatory artifact is missing.
**Verification:** Inspection.
**Priority:** MUST (final screenshot), SHOULD (checkpoint screenshot)
### SR-EVD-008 — Execution metadata
**Objective:** As an auditor, I want enough metadata to reproduce or question a run.
**Acceptance criteria:**
1. Each run shall have a metadata file containing: `runId`, profile, Guard, 429 factor, repetition index, N, start and end UTC timestamps, gate configuration and timeouts, fixture data identifiers, Node, npm, Playwright and Chromium versions, OS identifier, source SHA-256 of the fixture, harness and verifier scripts, SHA-256 of `package-lock.json`, git commit hash, and a flag stating whether the working tree was clean.
2. The metadata shall state that fixture data is controlled fixture data and that the response holds are artificial.
3. The metadata shall record nondeterminism observed.
**Verification:** Inspection, Test.
**Priority:** MUST
### SR-EVD-009 — SHA-256 integrity verification
**Objective:** As an auditor, I want integrity hashes for every artifact without a circular self-hash.
**Acceptance criteria:**
1. The harness shall compute SHA-256 for every file in the per-run directory, for the fixture, harness and verifier source files, and for `package-lock.json`, only after the finalize stage (EL-1).
2. The per-run manifest shall list, for each file, its relative path, size and SHA-256. It shall be written as a new file outside the per-run directory, shall not contain its own hash, and shall not list itself (EL-5).
3. At seal time, the harness shall write a seal receipt as a new file containing the `runId` and the SHA-256 of the manifest.
4. Sealing shall apply to every run, including failed and invalid runs. The manifest shall record the capture status of the run.
5. A separate verification script shall recompute hashes and report match or mismatch per file, including missing and unlisted files and the manifest hash. On any inconsistency in a sealed run, it shall classify the run INTEGRITY_FAILURE (section 2.5) and exit non-zero. The report shall be a new file.
6. Documentation shall state that SHA-256 verifies integrity only, and is not a signature and does not prove authorship or time.
**Verification:** Test, Inspection.
**Priority:** MUST
### SR-EVD-010 — Immutable original evidence
**Objective:** As an auditor, I want existing evidence never overwritten, while still allowing Playwright to write its own captures.
**Acceptance criteria:**
1. Before any capture, the harness shall create the per-run evidence directory with exclusive creation (non-recursive, failing if it exists). If creation fails because the path exists, then the harness shall abort before starting the browser and shall write nothing.
2. During the capture stage only, Playwright may write its native outputs (for example the trace ZIP and screenshots) directly into the freshly created per-run directory, using paths that the harness has verified do not exist.
3. Files written by the harness itself (events, metadata, DOM snapshots, manifests, receipts, reports) shall be opened in create-only mode and shall abort if the target exists.
4. After finalize, nothing shall write to the per-run directory (EL-1). After seal, captured files should be set read-only.
5. Scripts shall never write to, delete or replace any file of a previous run, any manifest, seal receipt or verification report, or any original G1-A01 artifact. All runs shall be retained, including failed and invalid ones. A partial run directory left by a failure shall be kept and the run classified FAILED_CAPTURE (EL-7).
6. Corrections shall be new files that reference the file they correct.
7. The original G1-A01 artifacts shall keep the SHA-256 values recorded in the evidence-policy steering, and a check shall confirm this before and after any run.
**Verification:** Test, Inspection.
**Priority:** MUST (criteria 1 to 3 and 5 to 7), SHOULD (criterion 4, read-only mode)
### SR-EVD-011 — Separation of raw and normalized artifacts
**Objective:** As an auditor, I want raw data kept apart from derived data.
**Acceptance criteria:**
1. Raw artifacts shall be stored in directories that contain no normalized artifacts.
2. Normalization shall read raw artifacts only and shall write to a different directory.
3. Each normalized artifact shall reference the SHA-256 of its source raw artifacts and the version of the transformation.
4. The normalization transformation itself belongs to G1-05 (section 9). This requirement only fixes the separation rule that capture activities must respect.
**Verification:** Inspection.
**Priority:** MUST
### SR-EVD-012 — Traceability between claim and evidence
**Objective:** As a reviewer, I want each claim linked to artifacts that support it.
**Acceptance criteria:**
1. The project shall keep a claims register in which each claim has an ID, text, type (observation, correlation, causal inference), supporting `runId`s and artifact paths with SHA-256, and a statement of what the evidence does not show.
2. A claim of cause shall be recorded as such only if supported by the Guard OFF/ON comparison under equivalent conditions (SR-FUN-015).
3. The claim "HTTP 429 is not sufficient to cause the failure" shall cite CONTROL runs and shall state its limits (this fixture, these conditions, N runs).
4. A claim without supporting artifacts shall be marked unsupported.
**Verification:** Inspection.
**Priority:** MUST

### SR-EVD-013 — Evidence location and naming
**Objective:** As a maintainer, I want new evidence to follow repository conventions and a clear relation between run directories and manifests.
**Acceptance criteria:**
1. Sealed raw artifacts of each run shall be stored in a per-run directory under `lab/g1/evidence/`, named with the `runId` (EL-9).
2. Per-run manifests and seal receipts shall be stored as new files under `lab/g1/manifests/`, named with the `runId`. They shall not be stored inside the per-run directory. The original G1-A01 environment manifest in that directory shall not be modified.
3. Verification reports shall be new files outside any per-run directory, named with the `runId` and a unique verification identifier.
4. No existing evidence, manifest, receipt or report filename shall be reused.
5. `lab/g1/evidence/` and `lab/g1/manifests/` shall remain tracked by git (staging is out of scope for this activity).
6. Exact subdirectory and file naming is decided in design.
**Verification:** Inspection.
**Priority:** MUST
---

## 5. Non-Functional Requirements

### SR-NFR-001 — Reproducibility
**Objective:** Independent executions in the pinned environment should give the same classification.
**Acceptance criteria:**
1. Where N repetitions per profile are executed, the harness shall report the proportion of EXPECTED runs per profile.
2. The initial validation target shall be 100% EXPECTED over N = 20 per profile, subject to runtime measurement (SR-FUN-013, OQ-04).
3. If any run is not EXPECTED, then the result shall be reported as found, without altering parameters to obtain a pass.
**Verification:** Test, Analysis.
**Priority:** MUST
### SR-NFR-002 — Experimental isolation
**Acceptance criteria:**
1. No run shall read state produced by a previous run (verified by running profiles in shuffled order and comparing outcomes).
2. Each run shall use a fresh browser context and a per-run server state.
**Verification:** Test.
**Priority:** MUST

### SR-NFR-003 — Observability
**Objective:** Every relevant stage of a run should be observable.
**Acceptance criteria:**
1. Every decision on a search response shall have exactly one StateCommit event, and every state mutation shall have a StateCommit with `mutated: true`.
2. Every HTTP request listed in SR-EVD-003 shall appear in the captured record.
3. The events of every stage in section 2.4 that the application observes shall be present in each run.
4. The verifier shall report a missing event or request as a defect (INSTRUMENTATION_DEFECT or FAILED_CAPTURE, per section 2.5).
**Verification:** Test.
**Priority:** MUST
### SR-NFR-004 — Deterministic response ordering
**Objective:** The order of responses should be deterministic by construction.
**Acceptance criteria:**
1. In 100% of valid runs, the chain of OR-6 holds: B is released, arrives, is processed, accepted, applied to the state, rendered and observed before A is released.
2. Ordering shall be enforced by release gates and condition-based waits, not by relative delays or fixed sleeps. For each proof P1 to P5, the elapsed wait and the configured timeout shall be recorded per run.
3. If a proof times out or the chain is not met, then the run shall be INVALID_PRECONDITION (SR-FUN-003), with its diagnostic evidence retained.
**Verification:** Test, Analysis.
**Priority:** MUST
### SR-NFR-005 — Evidence integrity
**Acceptance criteria:**
1. The integrity check of SR-EVD-009 shall report zero inconsistencies immediately after seal and after any later re-check.
2. The G1-A01 original artifacts shall have unchanged hashes before and after the experiment.
**Verification:** Test.
**Priority:** MUST
### SR-NFR-006 — Portability within the pinned environment
**Objective:** The fixture and harness should run in the pinned environment from any working directory.
**Acceptance criteria:**
1. The fixture and harness shall run with Node.js 24.22.1, npm 11.19.1, Playwright 1.65.1 and Chromium 159.0.8154.6 without additional dependencies unless approved.
2. The G1 experimental fixture shall be written in JavaScript CommonJS (`.cjs` for Node files, classic scripts for the browser page) under `lab/g1`, without changing `package.json`. This does not constrain the TypeScript/ESM product architecture.
3. Scripts shall resolve paths from the script location or the repo root, and shall work from any current working directory.
4. The fixture server shall bind to localhost only and shall not need external network access.
5. The fixture server shall not hard-code a port in a way that fails when the port is busy (use a free port or fail with a clear message).
**Verification:** Test (run from two different working directories), Inspection.
**Priority:** MUST
### SR-NFR-007 — Failure reporting
**Objective:** Failures should be reported distinctly and as found.
**Acceptance criteria:**
1. Each run classification of section 2.5 (INTEGRITY_FAILURE, FAILED_CAPTURE, INSTRUMENTATION_DEFECT, INVALID_PRECONDITION, UNEXPECTED) shall have a distinct non-zero exit code. Pre-run refusals (CL-7, including refusal to overwrite) shall also have distinct non-zero codes.
2. Failure messages shall name the run, the artifact or check, and the observed versus expected value.
3. The harness shall not retry a failed run silently. Any retry shall be a new run with a new `runId`, and the original shall be kept.
**Verification:** Test.
**Priority:** MUST
### SR-NFR-008 — Minimal fixture complexity
**Acceptance criteria:**
1. The fixture shall contain only what the scenario needs (one page, one search endpoint, one secondary endpoint, one control mechanism for ordering).
2. The fixture shall not require a framework or build step unless the design justifies it.
3. The fixture shall be small enough to be reviewed in one sitting (target: under about 300 lines of application and server code, excluding harness).
**Verification:** Inspection.
**Priority:** SHOULD

### SR-NFR-009 — Security and secrets
**Acceptance criteria:**
1. The fixture, harness and evidence shall contain no credentials or secrets.
2. The fixture shall not send data outside localhost.
**Verification:** Inspection.
**Priority:** MUST

---

## 6. Assumptions

- A-01: The pinned environment from `lab/g1/manifests/G1-A01-environment.txt` is the execution environment.
- A-02: Artificial response holds (release gates) and controlled fixture data are allowed and will be declared as such.
- A-03: Vue, Vite and TypeScript are not installed. SearchRace shall not assume them. The G1 fixture uses JavaScript CommonJS under `lab/g1` (SR-NFR-006).
- A-04: Playwright traces capture network activity and DOM snapshots, but not domain-level StateCommit. StateCommit is emitted by the fixture's own code.
- A-05: The fixture is a test subject, not the product's final source layout. The product layout (TypeScript/ESM, Vue 3 + Vite) belongs to a later spec.
- A-06: "Correct final state" means the results for the latest issued search (`kiroween`) are displayed and committed last.
- A-07: The activity meanings used in this document are G1-03 instrumentation and capture, G1-04 experimental executions, G1-05 normalization and preliminary comparison, and G1-06 reproducibility and documentation.

## 7. Open Questions (for human decision)

Items marked "Proposed" carry a proposed resolution from review R1 or R2. They are not approved.

- OQ-01 (Proposed): Keep FAIL, PASS and CONTROL mandatory and ABLATION (Guard OFF, secondary 200, expected final state `kiro`) as SHOULD, complementary to the baseline matrix. Whether to enable it in G1-04 is pending approval.
- OQ-02 (Proposed, partly open): Explicit release gates with the proofs P1 to P5 before releasing A are defined in SR-FUN-003. Still open at design level: the timeout values (OQ-15) and the Playwright DOM observation mechanism.
- OQ-03 (Proposed): The secondary request is always issued. It returns 200 when the 429 factor is absent. Pending approval.
- OQ-04 (Proposed, partly open): N is configurable, with 20 per profile as the initial validation target, subject to runtime measurement. Still open: whether every run or a subset is stored as the evidence set.
- OQ-05 (Proposed, partly open): Structured application events persisted outside the page are the primary raw evidence, with console capture as a complementary channel. Still open: the persistence mechanism (for example an exposed binding or a server endpoint) and its effect on the captured HTTP traffic.
- OQ-06 (Proposed): The G1 fixture uses JavaScript CommonJS, without changing `package.json`.
- OQ-07 (Proposed, partly open): The fixture lives under `lab/g1`. The exact layout is determined in design.
- OQ-08 (Proposed): The secondary request is issued at a fixed point after B is issued and before any gate is released. Still open: where its response arrival falls relative to the gate releases (it should be identical in all profiles and recorded).
- OQ-09 (Proposed): Continue the sequential specification workflow (requirements, design, tasks) with explicit human approval at each step. The native Kiro Spec session is not required.
- OQ-10: How `dom.updated` is produced (render callback or MutationObserver) so that it reflects an actual DOM change.
- OQ-11: Numeric exit code assignment for each classification (to be fixed in design, SR-NFR-007).
- OQ-12: Exact assignment of each requirement to G1-03 to G1-06 in the table of section 10 is a proposal to be confirmed.
- OQ-13: Whether the application's handling of the secondary response (for example a visible status indicator) is allowed, given SR-FUN-005 criterion 6, or the handler should only log.
- OQ-14: Naming and exact layout of per-run directories, manifests, seal receipts and verification reports within `lab/g1` (design, SR-EVD-013, EL-9).
- OQ-15: Timeout value for each gate proof, or a single overall timeout, and how elapsed waits are recorded.
- OQ-16: Whether setting captured files read-only (SR-EVD-010 criterion 4) is practical in the pinned environment, and how it interacts with Playwright writing the trace at stop.
- OQ-17: Cost and timing of the checkpoint screenshot (SR-EVD-007) in the gate sequence, given it is taken before A is released.

## 8. Constraints

- C-01: No new dependencies and no edits to `package.json` or `package-lock.json` without explicit approval.
- C-02: Original G1-A01 artifacts and manifest are immutable.
- C-03: Evidence-generating scripts must refuse to overwrite existing evidence files.
- C-04: Synthetic data may exist only as labeled fixture data and shall never be presented as experimental evidence.
- C-05: Only the currently authorized gate (G1) and activity may be worked on.
- C-06: Correlation and causation shall be distinguished. Cause may be claimed only with controlled-experiment support.

## 9. Activity and Gate Boundaries

### 9.1 G1 activities (technical feasibility lab)

| Activity | Covers | Requirements mainly concerned |
|---|---|---|
| G1-02 | Specification (requirements, design, tasks). This document. No implementation. | all (definition only) |
| G1-03 | Instrumentation and capture: fixture, gates, Guard, secondary request, StateCommit and application events, Playwright capture, hashing tooling, verifier tooling. | SR-FUN-001 to 012, 014; SR-EVD-001 to 010, 013; SR-NFR-003, 004, 006 to 009 |
| G1-04 | Experimental executions: real runs of FAIL, PASS and CONTROL (and ABLATION where enabled), N repetitions, classification. | SR-FUN-013, 015, 016; execution of the rest; SR-NFR-002, 005 |
| G1-05 | Normalization and preliminary comparison of the captured runs. | SR-EVD-011, 012; comparison part of SR-FUN-015 |
| G1-06 | Reproducibility and documentation. | SR-NFR-001; documentation of SR-EVD-009, 012 |

The assignment of individual requirements is in section 10 and is a proposal (OQ-12).

### 9.2 Outside G1 (full product capabilities reserved for later gates)

The G1-05 normalization and preliminary comparison is a lab feasibility step. It is not the product capability. The following remain reserved for later gates, to be assigned:

- Product-grade event normalization and alignment across runs.
- The algorithm that identifies the first significant divergence.
- Time Rift and Ghost DOM Diff.
- The visual investigation UI in Vue 3 + Vite.
- The controlled-experiment UI for Guard OFF/ON (here, Guard is selected by harness configuration).
- The evidence export package verifiable with SHA-256. Here, only per-run hashing and traceability are required.
- TypeScript/ESM product source layout.

Nothing in this list is removed from the approved product scope.

## 10. Traceability Matrix

### 10.1 Objective to requirements

| Objective in G1-02 STEP 03 | Requirements |
|---|---|
| Search interface | SR-FUN-001 |
| Asynchronous requests | SR-FUN-002 |
| Controlled response ordering | SR-FUN-003, SR-NFR-004 |
| Guard OFF/ON | SR-FUN-004 |
| Independent HTTP 429 | SR-FUN-005 |
| Profile selection | SR-FUN-006, SR-FUN-016 |
| Observable state | SR-FUN-007, SR-EVD-006 |
| Explicit StateCommit | SR-FUN-008, SR-EVD-005 |
| Accept/reject observability | SR-FUN-009, SR-EVD-004 |
| Event stages and ordering | SR-FUN-003, 008, 009, 014; SR-EVD-003, 004, 005, 006; SR-NFR-003, 004 |
| Run classification and precedence | SR-FUN-003, 008, 011, 014, 015; SR-EVD-005, 009; SR-NFR-003, 007 |
| Playwright execution | SR-FUN-010 |
| Real traces | SR-FUN-011, SR-EVD-002 |
| Evidence isolation | SR-FUN-012, SR-NFR-002 |
| Repeatability | SR-FUN-013, SR-NFR-001 |
| Verification of outcomes | SR-FUN-014, SR-FUN-015 |
| Unique IDs, HTTP, metadata, screenshots | SR-EVD-001, 003, 007, 008 |
| SHA-256, immutability, raw/normalized | SR-EVD-009, 010, 011 |
| Claim-to-evidence traceability | SR-EVD-012, SR-EVD-013 |
| Failure reporting, portability, complexity, security | SR-NFR-005, 006, 007, 008, 009 |
| Fourth factor combination (Guard OFF, secondary 200), ABLATION | SR-FUN-006, SR-FUN-014, SR-FUN-016, OQ-01 |
| Gate precondition for releasing A | SR-FUN-003, SR-NFR-004, SR-EVD-004, SR-EVD-007 |
| Evidence lifecycle (capture, finalize, hash, seal, verify) | SR-FUN-012, SR-EVD-001, SR-EVD-009, SR-EVD-010, SR-EVD-013, SR-NFR-005 |

### 10.2 Complete requirement list with proposed G1 activity

| ID | Subject | Proposed activity (defined here; implemented / exercised) |
|---|---|---|
| SR-FUN-001 | Search interface | G1-03 |
| SR-FUN-002 | Asynchronous search requests | G1-03 |
| SR-FUN-003 | Controlled response ordering (gates) | G1-03; verified in G1-04 |
| SR-FUN-004 | Guard OFF/ON | G1-03 |
| SR-FUN-005 | Secondary request and 429 factor | G1-03 |
| SR-FUN-006 | Profile selection | G1-03 |
| SR-FUN-007 | Observable application state | G1-03 |
| SR-FUN-008 | StateCommit instrumentation | G1-03 |
| SR-FUN-009 | Accept/reject observability | G1-03 |
| SR-FUN-010 | Real Playwright execution | G1-03; runs in G1-04 |
| SR-FUN-011 | Real Playwright traces | G1-03; runs in G1-04 |
| SR-FUN-012 | Evidence isolation per execution | G1-03; verified in G1-04 |
| SR-FUN-013 | Repeatable experiments | G1-04 |
| SR-FUN-014 | Executable verification | G1-03 (tool); applied in G1-04 |
| SR-FUN-015 | Equivalence across profiles | G1-04; comparison in G1-05 |
| SR-FUN-016 | ABLATION profile (SHOULD) | G1-03 support; G1-04 where enabled |
| SR-EVD-001 | Unique execution identifiers | G1-03 |
| SR-EVD-002 | Raw trace ZIP | G1-03; runs in G1-04 |
| SR-EVD-003 | HTTP requests and responses | G1-03 |
| SR-EVD-004 | Application events | G1-03 |
| SR-EVD-005 | StateCommit events | G1-03 |
| SR-EVD-006 | Final DOM state | G1-03 |
| SR-EVD-007 | Screenshots | G1-03 |
| SR-EVD-008 | Execution metadata | G1-03 |
| SR-EVD-009 | SHA-256 integrity | G1-03 (tool); recorded in G1-04; re-checked in G1-06 |
| SR-EVD-010 | Immutable original evidence | G1-03 |
| SR-EVD-011 | Raw/normalized separation | G1-03 (raw side); G1-05 (normalization) |
| SR-EVD-012 | Claim-to-evidence traceability | G1-05 (preliminary); G1-06 (documentation) |
| SR-EVD-013 | Evidence location and naming | G1-03 |
| SR-NFR-001 | Reproducibility | G1-06 (measured from G1-04 runs) |
| SR-NFR-002 | Experimental isolation | G1-04 |
| SR-NFR-003 | Observability | G1-03; verified in G1-04 |
| SR-NFR-004 | Deterministic response ordering | G1-03; verified in G1-04 |
| SR-NFR-005 | Evidence integrity | G1-04; G1-06 |
| SR-NFR-006 | Portability | G1-03; G1-06 |
| SR-NFR-007 | Failure reporting | G1-03 |
| SR-NFR-008 | Minimal fixture complexity | G1-03 |
| SR-NFR-009 | Security and secrets | G1-03 |

Total: 38 requirements (16 SR-FUN, 13 SR-EVD, 9 SR-NFR). Every one appears in the table above.

## 11. Risks

- R-01: If ABLATION is not enabled, the evidence lacks the Guard OFF / secondary 200 combination, so necessity of 429 and race-only failure are not testable (OQ-01).
- R-02: Artificial release gates and controlled fixture data make the race deterministic but less natural. Conclusions apply to the controlled fixture only.
- R-03: Release gates remove dependence on relative delays. Residual risk: on slow machines a gate proof (P1 to P5) may time out. Mitigation: condition-based waits, configurable timeouts, and INVALID_PRECONDITION classification with retained diagnostics.
- R-04: The position of the secondary request may confound the comparison if it differs between profiles (OQ-03, OQ-08). It is fixed by SR-FUN-005 criterion 3.
- R-05: StateCommit instrumentation could be incomplete, hiding writes (SR-FUN-008.4, SR-NFR-003).
- R-06: Using CommonJS for the fixture avoids a `package.json` change. Any later need to change it requires approval (OQ-06).
- R-07: A clean pass over N runs does not prove the absence of the effect elsewhere. No universal claim is allowed.
- R-08: Persisting events through a channel that issues HTTP requests could add traffic to the trace (OQ-05).
- R-09: Network arrival order may be mistaken for processing or mutation order. Mitigated by section 2.4 and SR-FUN-003 criteria 3 and 4.
- R-10: The handling of the secondary response could couple the application to 429 (OQ-13). Mitigated by SR-FUN-005 criterion 6.

---

## 12. Revision R1 Change Log

| Correction | Change | Affected requirements and sections |
|---|---|---|
| 1. Secondary request consistency | The secondary request exists in every profile: 429 when present, 200 when absent. | SR-FUN-005, SR-FUN-011, SR-EVD-003, SR-FUN-016, sections 1.1, 2.1, 2.2 |
| 2. StateCommit semantics | Accepted commits mutate state, rejected commits are recorded without mutation. Verifier separates last effective state change from last recorded decision. | SR-FUN-008, SR-FUN-009, SR-FUN-014, SR-EVD-005, SR-NFR-003, section 2.2 |
| 3. Stage distinction | Release, network arrival, processing, decision, mutation and DOM update are separate events with ordering rules OR-1 to OR-6. | Section 2.4, SR-FUN-003, 008, 009, 014, SR-EVD-003, 004, 006, SR-NFR-004 |
| 4. Classifications | Six run classifications with precedence and rules CL-1 to CL-7. | Section 2.5, SR-FUN-003, 008, 011, 014, 015, SR-EVD-005, 009, SR-NFR-003, 007 |
| 5. Gate boundaries | G1-03 to G1-06 defined. Product capabilities kept separate and not reduced. | Section 9, section 10.2, A-07, SR-EVD-011 |
| 6. Immutability | Exclusive per-run directory, Playwright native output allowed inside it, create-only for harness files, no overwrite. | SR-EVD-010 |
| 7. Traceability | Complete list of all 38 requirements. | Section 10 |
| Proposed decisions | Gates, 200 for absent factor, N configurable (20 target), structured events primary, CommonJS under `lab/g1`, fixed secondary request point, ABLATION SHOULD. | SR-FUN-003, 005, 013, 016, SR-EVD-005, SR-NFR-001, 004, 006, section 7 |

No requirement ID was removed or renumbered. Total remains 38.

## 13. Revision R2 Change Log

Base: R1, SHA-256 `d4006a4d1bf7b654d4e0effb270650379c9786d39423a4c37e913e73b82a800e`.

| Item | Change | Affected requirements and sections |
|---|---|---|
| 1. ABLATION consistency | ABLATION stays SHOULD. Its expected behavior is explicit (A accepted, overwrites, final `kiro`). Selection, verification and classification apply the same rules to every enabled profile. | SR-FUN-006, SR-FUN-014, SR-FUN-016, sections 2.2, 2.3, 2.5 |
| 2. Evidence lifecycle | Lifecycle capture, finalize, hash, seal, verify. All runs retained. Manifest outside the run directory with no self-hash. Seal receipt. Partial evidence of failed captures preserved and not presented as success. | Section 2.6, SR-EVD-001, 009, 010, 013, SR-FUN-012, SR-NFR-005, CL-3, CL-4 |
| 3. Release gate precondition | Proofs P1 to P5 for B before releasing A, from real application events and a Playwright DOM observation. No arbitrary delay. Timeout gives INVALID_PRECONDITION with retained diagnostics. New events `dom.observed` and harness log. | SR-FUN-003, SR-NFR-004, SR-EVD-004, SR-EVD-007, section 2.4 (OR-1 to OR-6), sections 2.5, 2.6 (EL-8) |
| Minor: directories and manifests | Relation of `lab/g1/evidence/<runId>/` and `lab/g1/manifests/` defined. | EL-9, SR-EVD-013 |
| Minor: assumptions | A-06 and A-07 in order, IDs unchanged. | Section 6 |
| Minor: risks | Wording updated from artificial delays to release gates. R-01 refers to ABLATION. | R-01, R-02, R-03, R-09, A-02 |
| Minor: fourth cell | References to a missing matrix cell replaced by the ABLATION coverage. | Section 2.3, section 10 |
| Minor: gate boundaries | G1 activities and later product capabilities remain separated. Only ABLATION wording adjusted. | Sections 9, 10.2 |
| New open design questions | OQ-14 to OQ-17. OQ-02 narrowed. | Section 7 |

No requirement ID was removed or renumbered. Total remains 38.

---

**Document state: DRAFT — READY FOR HUMAN REVIEW. Not approved. Design shall not start until explicit human approval.**
