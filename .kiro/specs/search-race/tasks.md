# SearchRace — Implementation Plan (tasks.md)

**Status: DRAFT — READY FOR HUMAN REVIEW (not approved)**
**Gate / activity:** G1 / G1-02 STEP 05
**Revision:** T2 (applies the findings of the human audit of T1; change log in section 15)
**Previous revision:** T1, SHA-256 `69b31fc4036dfb219e76ee7bdf371f2ddd760f6d1191d0ef68ae1b6491f236f1`
**Execution authorization: NONE.** This document plans work. No task in it has been executed, and none is authorized to start.
**Scope of this document:** the executable plan of SearchRace for G1-02 to G1-06, derived from the approved Requirements R2 and Design D4. No code, no fixture, no harness, no verifier and no evidence is created by writing this document.

---

## 1. Baselines

| Item | Value |
|---|---|
| Requirements R2, current file (APPROVED — OFFICIAL BASELINE, header updated administratively) | `a4fe92badcd0df410d29be91d219fd076d86560bf905f4de4c570b563d749465` |
| Requirements R2, original approved text (before the header update) | `b26c95d773010e5278455b46309f7c6b9e053a2de87834bf44aa29573f9aa32d` |
| Design D4 (human approval of 23 November 2026, as stated by the project owner; the file header still shows the historical DRAFT status and was not modified) | `842fc04d6f368f9f6233cf7e571cd109a407f516fdc6a137b6f3c9c08926c445` |
| G0 plan v0.2.0 (`P09 — PLAN DE ARRANQUE TÉCNICO Y GATE G0`, outside the repository, read-only) | `267b3c732f622b52c72bf744f31c434cb533f9f7650d0a50e28dd79ccee8190c` |
| `P09-G1-HANDOFF` v1.0.0 (outside the repository, read-only) | `3c236c6bb16ad4bccf472562d0bfb8cab37b26d0b17099c9529c7d4ec7e0b1ca` |
| Git baseline | `ff4a260aa840308e30ee581878c737d9d36a903f` |
| Steering | `.kiro/steering/` product, tech, structure, evidence-policy, development-workflow (unchanged) |

All hashes were verified with `sha256sum` before this document was written. Task T02.00 and the first task of each later activity repeat the check before any work starts.

## 2. What this document is and is not

- It is the Spec-Driven Development tasks document of SearchRace. It follows the approved requirements (38) and design (41 checks, 110 tests).
- It does not redesign SearchRace, change a requirement, or add a component. Where it makes a planning choice, the choice is marked as such.
- It does not authorize execution. Each activity (G1-02 to G1-06) needs its own explicit human authorization before its first task starts. The human approval of this document alone does not authorize any task.
- No checkbox is marked. A box is marked only when the task's acceptance criteria were verified with real command output and the human accepted the result.

### 2.1 Execution protocol (applies to every task, once an activity is authorized)

1. Confirm the human authorization of the activity and that every dependency of the task is complete.
2. Verify the baseline hashes (Requirements, Design) and the G1-A01 baseline hashes of the evidence policy.
3. Change only the files listed in the task. Report any other finding instead of acting on it.
4. Never overwrite an existing evidence, manifest, receipt, report or record file. Scripts that generate evidence use create-only I/O and refuse existing targets.
5. Run the tests of the task and show the real output. Never summarize a result that was not observed. A failure is reported as found. Expected values and parameters are not tuned to pass.
6. Label synthetic inputs as `FIXTURE`. They are never stored or presented as experimental evidence.
7. Record the SHA-256 of every new source file and of every evidence artifact.
8. Stop at the activity gate and wait for human approval before the next activity.
9. No installation of dependencies, no edit of `package.json` or `package-lock.json`, no commit, no push, no staging, unless a separate explicit human authorization says so.

### 2.2 Language

This document follows the language of the other documents of the specification (English). Reports to the human are written in Spanish.

## 3. Human decisions H-1 to H-14 as applied in this plan

The project owner approved H-1 to H-14 in line with the recommendations of the technical audit. They are policies for future execution. They are not permission to execute now.

| ID | Approved policy | Where it appears in this plan |
|---|---|---|
| H-1 | Option B, prospective. G1-02 implements the fixture and validates it functionally. G1-03 implements capture, instrumentation, harness and verifier. This step only plans. | Sections 6 to 10: activity split |
| H-2 | The G0 plan and the handoff are the operative authorities until a formally approved earlier breakdown requires reconciliation. | Section 12 (CD-12) |
| H-3 | The six hours of G1 stay as the historical baseline. Real time is NOT MEASURED while no evidence exists. Scope is not reduced to fit estimates. Any adjustment goes to approval. | Sections 4.3, 11, 12 |
| H-4 | The preliminary first-transition analysis for G1-A08 is accepted. It does not replace the general divergence engine of the product. | G1-05 tasks |
| H-5 | G1-A02 to G1-A10 are mapped by `runId` and SHA-256. | T04.06, T05.06, T06.04 |
| H-6 | Inspection of the real trace ZIP stays mandatory, with no silent fallback. | T03.06, T03.17 |
| H-7 | All runs are kept. Putting evidence in Git is decided after sizes are measured. This does not authorize commits. | T04.07, CD-5 |
| H-8 | ABLATION support is kept. Whether it is executed is decided when G1-04 is planned. It is not assumed. | T02.01, T03.11, T04.02 |
| H-9 | The secondary status text stays in `#secondary-status`, separate from `#results`. | T02.04 |
| H-10 | `seal-interrupted` is SHOULD. Its implementation is an explicit execution decision, not P0. | T03.30, CD-3 |
| H-11 | Strict drift policy for Requirements. `oracle-reference.json` is created in G1-03. An unauthorized change of the whole-file SHA-256 blocks with exit code 5. | T03.07 |
| H-12 | Own ZIP reader based on `node:zlib`, subject to real validation. | T03.06 |
| H-13 | `lab/g1/normalized/<normalizationId>/` and exit code 10 for ineligible analysis input. | T05.01 |
| H-14 | Verification is automatic and mandatory in batches. Exit 0 only when every planned run is verified EXPECTED. | T03.23 to T03.25 |

## 4. Conventions

### 4.1 Identifiers and fields

- Task identifiers: `Taa.nn`, where `aa` is the G1 activity number (02 to 06). They are stable. A removed task keeps its number. Subtasks are `Taa.nn.k`.
- Each task has these fields: activity, description, depends on, files or components, requirements, checks (VC), tests, subtasks, acceptance criteria, expected evidence, estimate, blocking or approval condition.
- Priority tags: `MUST` (approved scope), `SHOULD` (recommended, approved as optional), `GATE` (activity closure and approval), `DECISION` (needs a human decision before work continues).
- **Path convention.** A path that starts with `lab/` or `.kiro/` is a full path from the repository root. A path that starts with one of the short directory names `config/`, `fixture/`, `lib/`, `harness/`, `verifier/`, `tools/`, `analysis/` or `tests/` (in this document and in Design 3.2) is relative to `lab/g1/scripts/searchrace/`. For example `lib/fsx.cjs` means `lab/g1/scripts/searchrace/lib/fsx.cjs`. The design says exact file names may be refined by the tasks without changing its rules.
- Test commands use the Node test runner without a `package.json` script, for example `node --test "lab/g1/scripts/searchrace/tests/*.test.cjs"`. The exact invocation form is confirmed with the first test (T02.01) and recorded.

### 4.2 Evidence classes in this plan

| Class | Examples | Rule |
|---|---|---|
| Source and tests | `lab/g1/scripts/searchrace/**` | Hashed into manifests. Test output is shown verbatim. Not experimental evidence. |
| Tool-test runs | runs with purpose `tool-test` under a temporary root outside the repository | Never cited as experimental evidence. |
| Experimental evidence | sealed run directories under `lab/g1/evidence/<runId>/`, manifests, receipts, reports, batch records | Create-only, never edited, all retained, SHA-256 recorded. |
| Records | assumption validation record, evidence maps, claims register, results report | New files that reference earlier ones. Never edited. |

### 4.3 Estimation method

- An estimate is the technical effort to implement, test, and prepare the report of one task, as a range in minutes. It excludes waiting time for human review and approval.
- It is based on the size of the work in the approved design: files to write, checks and tests to implement, and runs to execute. Where runs dominate the time, the run time is unknown until calibration (T04.01) and the estimate says so.
- Estimates are not measured. No time has been recorded for any task. The first real measurements come from G1-02. The plan includes a re-estimation point (T02.10).
- The G0 baseline (360 minutes) is shown beside the estimates but is never used to adjust them (section 11).

## 5. Dependency overview

```mermaid
flowchart LR
  A["T02.00 pre-start and authorization"] --> B["T02.01 to T02.08 fixture side"]
  B --> C["T02.09 functional validation"]
  C --> D{{"T02.10 gate G1-02"}}
  D --> E["T03.01 spikes V1 to V7"]
  D --> F["T03.02 to T03.05 libraries"]
  E --> G["T03.06 ZIP reader and trace inspection"]
  F --> H["T03.07 oracle and reference file"]
  F --> I["T03.08 to T03.13 harness"]
  G --> J["T03.14 to T03.22 verifier and checks"]
  H --> J
  I --> J
  J --> K["T03.23 to T03.25 batch"]
  K --> L["T03.26 to T03.29 integration and fault suites"]
  L --> M{{"T03.32 gate G1-03"}}
  M --> N["T04.01 calibration"]
  N --> O{{"T04.02 decision: N, ABLATION, order"}}
  O --> P["T04.03 experimental batch"]
  P --> Q["T04.04 to T04.07 verification, negative check, map, retention"]
  Q --> R{{"T04.09 gate G1-04"}}
  R --> S["T05.01 to T05.05 normalization and first transition"]
  S --> T{{"T05.07 gate G1-05"}}
  T --> U["T06.01 repeat full matrix twice"]
  U --> V["T06.02, T06.03, T06.06, T06.05, T06.04 verification, claims, time record, report, final map"]
  V --> W{{"T06.07 gate G1-06 and PASS / NO-GO evaluation"}}
```

Critical path: T02.00 to T02.08, T02.09, T02.10, T03.01 (V1 and V2 decide the barrier and the trace reader), the libraries, the harness, the verifier checks, the batch runner, the G1-03 gate, calibration, the decision on N and ABLATION, the experimental batch, the analysis, the repetitions, the report. Nothing in G1-04 can start before the G1-03 gate. Nothing in G1-05 can start before sealed and verified runs exist.

Source freeze point: the fingerprint (Design 4.4) includes the SHA-256 of every source under `lab/g1/scripts/searchrace/` except `tests/` and `analysis/`. That means `config/`, `fixture/`, `lib/`, `harness/`, `verifier/` and `tools/` are frozen at the G1-03 gate (T03.32). Every file in those directories is therefore created in G1-02 or G1-03, including the optional tools of T03.30. No task of G1-04 to G1-06 creates or changes a file there. The files of G1-05 are under `analysis/` and `tests/`, which the fingerprint excludes. A source change after the gate changes the fingerprint and is handled by the drift rules of the design. T04.00 records the freeze.

### 5.1 Artifact reference order

Evidence files refer to each other by SHA-256. A hash can only be recorded for a file that already exists, so the references must form an order without cycles. This table is the order of the plan. An artifact records the hash only of artifacts created by an earlier task, never its own hash, and never the hash of an artifact listed in its "Must not record" column. The creating task of each artifact must depend, directly or through other tasks, on the creating task of every artifact it records. The generator of this document checks the table, and the checks are repeated in section 13.8.

Pre-existing artifacts (`ART-ENV`: the G1-A01 environment manifest and the other G1-A01 files) are leaves. They are never changed.

| Artifact | Description | Created by | Records the SHA-256 of | Must not record |
|---|---|---|---|---|
| ART-VAL | Assumption validation record V1 to V7 | T03.01 | none | none |
| ART-ORACLE | `oracle-reference.json` | T03.07 | none | none |
| ART-RUN-CAL | Calibration runs with their manifests, receipts, reports and batch record | T04.01 | none | none |
| ART-RUN-104 | Runs of the G1-04 experimental batch with their manifests, receipts, verification reports and batch record | T04.03 | none | none |
| ART-BREP-104 | Batch-level verification report of G1-04 | T04.04 | ART-RUN-104 | none |
| ART-NEG | Negative-check reports | T04.05 | ART-RUN-104 | none |
| ART-MAP-104 | Evidence map G1-A02 to G1-A06 | T04.06 | ART-RUN-104 | none |
| ART-REV-104 | Re-verification reports of the G1-04 runs | T04.07 | ART-RUN-104 | none |
| ART-NORM | Normalized outputs, first-transition output, normalization manifest and analysis verification report | T05.05 | ART-RUN-104 | none |
| ART-MAP-105 | Evidence map G1-A07 and G1-A08 | T05.06 | ART-MAP-104, ART-NORM | none |
| ART-CLM-0 | Preliminary claims register | T05.06 | ART-RUN-104, ART-NORM | none |
| ART-RUN-106 | Runs of the G1-06 repetition batches with their manifests, receipts, reports and batch records | T06.01 | none | none |
| ART-REV-106 | Re-verification reports of all sealed runs | T06.02 | ART-RUN-104, ART-RUN-106 | none |
| ART-CLM | Final claims register | T06.03 | ART-CLM-0, ART-RUN-104, ART-RUN-106, ART-REV-106, ART-NORM | ART-REPORT, ART-MAP-FINAL |
| ART-REPORT | Results report G1-A10 | T06.05 | ART-MAP-104, ART-MAP-105, ART-CLM, ART-REV-106, ART-RUN-104, ART-RUN-106 | ART-MAP-FINAL |
| ART-MAP-FINAL | Final evidence map G1-A01 to G1-A10 | T06.04 | ART-MAP-104, ART-MAP-105, ART-NORM, ART-CLM, ART-REPORT, ART-RUN-104, ART-RUN-106, ART-REV-106, ART-ORACLE | itself |

The SHA-256 of the final map is not stored in any file. It is stated in the report that T06.07 delivers to the human. The total time of G1 is also determined only at closure, so it is not written into the results report (T06.05, T06.06, T06.07).

---

## 6. G1-02 — Preparación de SearchRace (fixture side and functional validation)

G0 time box: 75 minutes. Scope by H-1 (Option B): configuration and profiles, fixture data, local HTTP server, SearchRace page, Guard ON/OFF, requests A, B and secondary, StateCommit and application events, and functional validation of the fixture components. Browser-level behavior needs the harness and is validated in G1-03 (T03.26).

- [ ] **T02.00 — Pre-start checks and execution authorization** `GATE`
  - **Activity:** G1-02
  - **Description:** Before any file is created, confirm the explicit human authorization to execute G1-02, verify the baselines, confirm the pinned environment and confirm that the target directory does not exist. Record the start of the activity for the real-time record (the source of the time record is described in T06.06).
  - **Depends on:** human authorization of G1-02 execution
  - **Files:** none created. Read-only inspection.
  - **Requirements:** SR-EVD-010, SR-NFR-006
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T02.00.1 Record the human authorization of G1-02 in the activity report.
    - [ ] T02.00.2 Verify SHA-256 of `requirements.md`, `design.md`, `tasks.md` (the revision the human approved) and of the G1-A01 artifacts and `package-lock.json` against the evidence policy.
    - [ ] T02.00.3 Read the versions: Node, npm, Playwright. Compare with the G1-A01 manifest.
    - [ ] T02.00.4 Confirm that `lab/g1/scripts/searchrace/` does not exist and that `git status --short -uall` lists exactly the three untracked specification documents `requirements.md`, `design.md` and `tasks.md` under `.kiro/specs/search-race/`.
  - **Acceptance criteria:**
    - AC1: every hash printed equals the baseline value of section 1 or of the evidence policy, and the hash of `tasks.md` equals the hash that the human approved.
    - AC2: Node is v24.22.1, npm is 11.19.1 and Playwright is 1.65.1.
    - AC3: the target directory is absent and `git status --short -uall` lists exactly the three untracked specification documents and nothing else.
    - AC4: the report states the authorization wording and the start timestamp, or states that no reliable time source exists.
  - **Evidence expected:** command output in the activity report. No evidence file.
  - **Estimate:** 10-15 min. Basis: five read-only commands and a short report.
  - **Blocking / approval:** blocked until the human authorizes G1-02 execution. A hash mismatch stops the activity.

- [ ] **T02.01 — Profile registry and experiment constants (CMP-01)** `MUST`
  - **Activity:** G1-02
  - **Description:** Create the single operational source of profile configuration and the experiment constants, with the expected outcomes copied literally from Requirements 2.2, and the independent literal copy used by the test.
  - **Depends on:** T02.00
  - **Files:** `lab/g1/scripts/searchrace/config/profiles.cjs`, `lab/g1/scripts/searchrace/config/experiment.cjs`, `lab/g1/scripts/searchrace/tests/profiles.test.cjs`
  - **Requirements:** SR-FUN-004, SR-FUN-006, SR-FUN-016, SR-NFR-001, SR-NFR-006
  - **Checks:** none
  - **Tests:** TU01
  - **Subtasks:**
    - [ ] T02.01.1 `profiles.cjs`: deep-frozen object with FAIL, PASS, CONTROL (`mandatory: true`) and ABLATION (`mandatory: false`), each with `guard`, `secondaryStatus` and `expected` (the six fields of Design 4.1).
    - [ ] T02.01.2 `experiment.cjs`: terms and labels, secondary issue point (`afterIssueSeq = 2`), dataset id, environment pins, browser context options, schema versions, provisional timeouts marked as provisional, the enum of fault hook names (inactive by default).
    - [ ] T02.01.3 `profiles.test.cjs`: an independent literal copy of the table of Requirements 2.2, compared field by field with the registry.
    - [ ] T02.01.4 Confirm and record the working `node --test` invocation form.
  - **Acceptance criteria:**
    - AC1: the registry is deep-frozen (a recursive `Object.isFrozen` test) and contains exactly four profiles.
    - AC2: each expected row equals the literal copy in the test: FAIL `accepted`, last effective change A, final `kiro`; PASS and CONTROL `rejected`, last effective change B, final `kiroween`; ABLATION as FAIL.
    - AC3: no other file under `scripts/searchrace/` defines a Guard value, a secondary status or an expected outcome (static search recorded in the report).
    - AC4: the pins in `experiment.cjs` equal those of `lab/g1/manifests/G1-A01-environment.txt`.
    - AC5: no expected value is derived from an observed run.
  - **Evidence expected:** source files and test output. Not experimental evidence.
  - **Estimate:** 25-40 min. Basis: two small modules, one table-driven test, one static search.
  - **Blocking / approval:** none.

- [ ] **T02.02 — Fixture data (CMP-02 data)** `MUST`
  - **Activity:** G1-02
  - **Description:** Create the two labeled result sets for `kiro` and `kiroween`.
  - **Depends on:** T02.01
  - **Files:** `lab/g1/scripts/searchrace/fixture/fixture-data.cjs`
  - **Requirements:** SR-FUN-007
  - **Checks:** none
  - **Tests:** none of its own. Covered by TU03 (T02.08).
  - **Subtasks:**
    - [ ] T02.02.1 Define the sets with disjoint item ids (`kiro-ide`, `kiro-cli`, `kiro-docs` and `kiroween-2026`, `kiroween-rules`, `kiroween-gallery`).
    - [ ] T02.02.2 Add `"fixture": true` and `"dataset": "sr-fixture-v1"` to every response body.
    - [ ] T02.02.3 Expose a deterministic function that returns the SHA-256 of each result set (used later by the fingerprint).
  - **Acceptance criteria:**
    - AC1: the item ids of the two sets are disjoint.
    - AC2: the data is frozen and labeled as controlled fixture data.
    - AC3: the SHA-256 of each set is identical across two invocations.
  - **Evidence expected:** source file.
  - **Estimate:** 10-15 min. Basis: one small data module.
  - **Blocking / approval:** none.

- [ ] **T02.03 — Event schemas and sequence accounting (`lib/schemas.cjs`)** `MUST`
  - **Activity:** G1-02
  - **Description:** Implement the validators of the event envelope `sr.event/1`, of the event catalogue, and of the `sr.state-commit/1` data, plus the function that accounts for sequence numbers (start at 1, no repeats, no reversals, every missing number classified as `sequence-void` or `sequence-gap`).
  - **Depends on:** T02.01
  - **Files:** `lab/g1/scripts/searchrace/lib/schemas.cjs`, `lab/g1/scripts/searchrace/tests/schemas.test.cjs`
  - **Requirements:** SR-FUN-008, SR-EVD-004, SR-EVD-005, SR-NFR-003
  - **Checks:** none (foundation of VC-N1 and VC-N2, which are implemented in T03.18)
  - **Tests:** TU05, TU06
  - **Subtasks:**
    - [ ] T02.03.1 Envelope validator with the per-source sequence field name (`seq`, `hseq`, `sseq`, `nseq`, `cseq`), the type catalogue of Design 7.3 and the required data fields.
    - [ ] T02.03.2 StateCommit validator: accepted needs `mutated: true` and `version + 1`; rejected needs `mutated: false`, equal states and a reason.
    - [ ] T02.03.3 `accountSequence(seqs, voidedDeclarations)`: duplicates, reversals, `sequence-void`, `sequence-gap`.
    - [ ] T02.03.4 Test vectors labeled `FIXTURE`.
  - **Acceptance criteria:**
    - AC1: valid lines are accepted and lines with a missing field, an unknown type, an unknown schema version or a wrong run id are rejected, with a reason.
    - AC2: a rejected commit whose `stateBefore` differs from `stateAfter` is rejected by the validator.
    - AC3: the sequence function reports a duplicate, a reversal, an undeclared gap and a declared void as four distinct outcomes.
    - AC4: test vectors are labeled `FIXTURE` and are not stored under `evidence/`.
  - **Evidence expected:** source files and test output.
  - **Estimate:** 40-60 min. Basis: about 150 lines of validators and a table-driven test.
  - **Blocking / approval:** none.

- [ ] **T02.04 — SearchRace page: markup, configuration, requests and Guard decision (CMP-03, part 1)** `MUST`
  - **Activity:** G1-02
  - **Description:** Create the page markup and the classic script part that reads the injected configuration, issues requests A and B and the secondary request, implements the pure `decide()` function, and handles the secondary response without touching the search state.
  - **Depends on:** T02.01, T02.02, T02.03
  - **Files:** `lab/g1/scripts/searchrace/fixture/public/index.html`, `lab/g1/scripts/searchrace/fixture/public/app.js`, `lab/g1/scripts/searchrace/tests/page-decide.test.cjs`
  - **Requirements:** SR-FUN-001, SR-FUN-002, SR-FUN-004, SR-FUN-005, SR-FUN-007
  - **Checks:** none
  - **Tests:** TU02
  - **Subtasks:**
    - [ ] T02.04.1 Markup: form, input, submit, `#results` (with data attributes), `#secondary-status` outside `#results`, `sr-config` JSON block.
    - [ ] T02.04.2 Submit handler: `issueSeq`, `requestId` (`rq-1`, `rq-2`), headers `X-SR-Request-Id` and `X-SR-Run-Id`, `request.issued`; the input stays enabled while a request is pending.
    - [ ] T02.04.3 Secondary request `rq-s1`, issued in the same synchronous handler when `issueSeq === afterIssueSeq`.
    - [ ] T02.04.4 `decide(guard, latestIssuedSeq, request)` as a pure function with exactly those inputs.
    - [ ] T02.04.5 Secondary response handler: `secondary.processed` with equal state versions, status text only in `#secondary-status`, no retry.
    - [ ] T02.04.6 Export the pure functions when loaded under Node (classic script).
  - **Acceptance criteria:**
    - AC1: Guard OFF accepts every response (`guard-off`). Guard ON rejects `issueSeq < latestIssuedSeq` (`obsolete`) and accepts the current one (`current`).
    - AC2: `decide()` has no parameter that comes from the secondary request (static check).
    - AC3: the secondary response handler has no code path to the search state, to `#results` or to `latestIssuedSeq`.
    - AC4: the page contains no external URL and no credential.
    - AC5: the secondary status text is written only into `#secondary-status`.
  - **Evidence expected:** source files and test output.
  - **Estimate:** 35-50 min. Basis: about 60 lines of markup and script plus one unit test.
  - **Blocking / approval:** none.

- [ ] **T02.05 — Synchronous response handler, numbering and StateCommit (CMP-03, part 2)** `MUST`
  - **Activity:** G1-02
  - **Description:** Implement the single synchronous handler of a search response with the reservation ledger and the exact order of Design 5.2.1: reservation, mutation, StateCommit, render, DOM read-back, `dom.updated`. Include the emission rule and the failure behavior.
  - **Depends on:** T02.04
  - **Files:** `lab/g1/scripts/searchrace/fixture/public/app.js`, `lab/g1/scripts/searchrace/tests/page-handler.test.cjs` (fake DOM and emit spy, labeled `FIXTURE`)
  - **Requirements:** SR-FUN-003, SR-FUN-007, SR-FUN-008, SR-FUN-009, SR-EVD-006, SR-NFR-003, SR-NFR-004
  - **Checks:** none (foundation of VC-N6, VC-N7, VC-N9)
  - **Tests:** TU17, TU18, TU21, TU22, TU23, TI-INSPECT-2
  - **Subtasks:**
    - [ ] T02.05.1 Handler: `response.processed`, `decision`, reservation of `commitEventSeq`, `renderEventSeq` (accepted only) and `commitSeq`, mutation, `state.commit`, render with `data-commit-seq` and `data-render-seq`, read-back, `dom.updated` with `seq = renderEventSeq`.
    - [ ] T02.05.2 Reservation ledger and the `emit` rule (strictly increasing, open reservation with the right role).
    - [ ] T02.05.3 Failure behavior: exception before a reservation, exception after a reservation (void and one `app.error` with a fresh number), refused emission (`instrumentation.error`).
    - [ ] T02.05.4 Static inspection that the handler has no `await`, promise callback or timer.
  - **Acceptance criteria:**
    - AC1: an accepted response gives four contiguous `seq` values (processed, decision, commit, `dom.updated`) and a rejected response gives three.
    - AC2: `data-render-seq` equals the `seq` of `dom.updated`, and `data-commit-seq` equals `commitSeq`.
    - AC3: a rejected response leaves the state and the DOM untouched and emits `state.commit` with `mutated: false` and equal states.
    - AC4: an exception after a reservation voids the open reservations, emits one `app.error` listing the voided numbers with a fresh number, never reuses a voided number and does not renumber emitted events.
    - AC5: an exception before any reservation causes no gap and emits `app.error` (the verifier half of TU22 is re-asserted in T03.18).
    - AC6: the static inspection finds no `await`, promise callback or timer in the handler body.
  - **Evidence expected:** source files and test output.
  - **Estimate:** 50-80 min. Basis: the most delicate part of the fixture (about 80 lines) and six tests.
  - **Blocking / approval:** none.

- [ ] **T02.06 — Emission channel and page buffer (CMP-03, part 3)** `MUST`
  - **Activity:** G1-02
  - **Description:** Implement the per-event emission of Design 9.4 (buffer, console line, binding call without waiting), the acknowledgement bookkeeping, `freeze()` with `closeReservations`, `ackedAll()`, the `request.failed` event and `app.ready`.
  - **Depends on:** T02.05
  - **Files:** `lab/g1/scripts/searchrace/fixture/public/app.js`, `lab/g1/scripts/searchrace/tests/page-channel.test.cjs`
  - **Requirements:** SR-EVD-004, SR-EVD-005, SR-NFR-003
  - **Checks:** none (foundation of VC-N4, VC-N12)
  - **Tests:** TU24
  - **Subtasks:**
    - [ ] T02.06.1 `window.__SR__`: events, ledger, state, `lastSeq`, `ackedSet`, `bindingErrors`, `postFreeze`.
    - [ ] T02.06.2 Per-event emission: append, `console.debug('SRLOG ' + json)`, `__sr_emit(envelope)` not awaited, one rejection or acknowledgement reaction that emits nothing.
    - [ ] T02.06.3 `freeze()`: `closeReservations`, `app.error` of kind `unemitted-reservation`, return `{ lastSeq, pending, voided }`; after the freeze `emit` takes no number.
    - [ ] T02.06.4 `request.failed` on a rejected fetch, with no state change and no StateCommit; `app.ready` with `bindingPresent`; absent binding gives `instrumentation.error`.
  - **Acceptance criteria:**
    - AC1: with a stub binding, every event reaches the buffer, the console spy and the binding spy with the same `seq` and content.
    - AC2: `closeReservations` voids a reservation that was never emitted, emits `app.error` (`unemitted-reservation`), and the reported `voided` set excludes it from the numbers that must arrive.
    - AC3: no step of the decision, commit or render path waits for the binding (static check).
    - AC4: after `freeze()` a new event is counted in `postFreeze` and takes no sequence number.
    - AC5: a rejected fetch gives `request.failed` and no commit.
  - **Evidence expected:** source files and test output.
  - **Estimate:** 35-55 min. Basis: about 50 lines and one test.
  - **Blocking / approval:** none.

- [ ] **T02.07 — Page-side fault hooks, inactive by default** `MUST`
  - **Activity:** G1-02
  - **Description:** Add the minimal hooks that the fault tests of Design 14.2 need, controlled only by the `fault` field of the injected configuration: skip the render, skip a StateCommit, skip the secondary request, diverge the page buffer, throw in the render. They never alter `decide()`.
  - **Depends on:** T02.05, T02.06
  - **Files:** `lab/g1/scripts/searchrace/fixture/public/app.js`, `lab/g1/scripts/searchrace/config/experiment.cjs` (fault enum), `lab/g1/scripts/searchrace/tests/page-faults.test.cjs`
  - **Requirements:** SR-FUN-008, SR-NFR-003
  - **Checks:** none
  - **Tests:** none of its own. The hooks are exercised by TF02, TF03, TF04, TF06 and TF16 (T03.27).
  - **Subtasks:**
    - [ ] T02.07.1 One hook per fault name of the enum, active only when `sr-config.fault` equals the name.
    - [ ] T02.07.2 `app.ready` reports the active fault name.
    - [ ] T02.07.3 A test that, with no `fault`, the page behaves as in T02.05 and that each hook changes only what it names.
  - **Acceptance criteria:**
    - AC1: with no `fault`, no hook code path runs (test with an execution spy).
    - AC2: each hook is a single guarded branch and `decide()` is unchanged (static comparison of its body).
    - AC3: the server (T02.08) injects `fault` only when told to do so by the harness, and the harness refuses it for purpose `experiment` (T03.11).
  - **Evidence expected:** source files and test output.
  - **Estimate:** 20-30 min. Basis: five guarded branches.
  - **Blocking / approval:** none. Risk: the hooks add code to the path used by experiments. This is mitigated by AC1 to AC3 and by recording the active fault in `app.ready` and in the metadata. The source is hashed into every run manifest, so a run of an unmodified experiment can be told from a fault run.

- [ ] **T02.08 — Fixture HTTP server with release gates (CMP-02)** `MUST`
  - **Activity:** G1-02
  - **Description:** Implement the per-run local server with the static whitelist, the injected configuration, the held search endpoint, the immediate secondary endpoint, the in-process control API and the in-memory server event log.
  - **Depends on:** T02.01, T02.02
  - **Files:** `lab/g1/scripts/searchrace/fixture/server.cjs`, `lab/g1/scripts/searchrace/tests/server.test.cjs`
  - **Requirements:** SR-FUN-001, SR-FUN-002, SR-FUN-003, SR-FUN-005, SR-FUN-012, SR-EVD-003, SR-NFR-006, SR-NFR-009
  - **Checks:** none (foundation of VC-N10 and VC-P9)
  - **Tests:** TU03, TU04
  - **Subtasks:**
    - [ ] T02.08.1 Bind `127.0.0.1` with port 0, report the port, serve only `/`, `/app.js`, `/api/search`, `/api/secondary`, `Cache-Control: no-store`, 404 otherwise.
    - [ ] T02.08.2 `/api/search`: read `X-SR-Request-Id`, log `request.arrived` and `request.held`, hold until `release(requestId, releaseId)`, then log `response.sent` with `bodySha256` and reply 200 with `X-SR-Release-Id`. Never 429. Unknown term gives 404.
    - [ ] T02.08.3 `/api/secondary`: immediate reply with the profile status (429 or 200), ungated.
    - [ ] T02.08.4 Control API in process: `onHeld`, `release`, `abortHeld`, `close`, `events` with `sseq` and `monoNs`.
    - [ ] T02.08.5 Per-instance state (no module-level mutable state).
  - **Acceptance criteria:**
    - AC1: a held request is answered only after its own release, and a release of A does not release B.
    - AC2: the search endpoint never returns 429 in any profile; the secondary endpoint returns the profile status without being held.
    - AC3: two server instances in one process share no state.
    - AC4: paths outside the whitelist, including traversal attempts, return 404 and read no file.
    - AC5: the server listens only on `127.0.0.1` and makes no outbound connection.
    - AC6: `abortHeld` destroys held sockets and logs `gate.aborted` for each.
    - AC7: server events carry increasing `sseq` and a `monoNs` decimal string.
  - **Evidence expected:** source file and test output (in-process requests with `node:http`).
  - **Estimate:** 50-80 min. Basis: about 150 lines and one integration-style unit test.
  - **Blocking / approval:** none.

- [ ] **T02.09 — Functional validation of the fixture and inspections** `MUST`
  - **Activity:** G1-02
  - **Description:** Run all G1-02 tests together and perform the static inspections that belong to the fixture: size budget, absence of secrets and external references, absence of dependency and `package.json` changes, unchanged baselines.
  - **Depends on:** T02.01 to T02.08
  - **Files:** none created. Output goes to the activity report.
  - **Requirements:** SR-FUN-001, SR-FUN-002, SR-FUN-004, SR-FUN-005, SR-FUN-007, SR-NFR-008, SR-NFR-009
  - **Checks:** none
  - **Tests:** none of its own. It runs TU01, TU02, TU03, TU04, TU05, TU06, TU17, TU18, TU21, TU22, TU23, TU24 and TI-INSPECT-2 (owned by T02.01 to T02.08).
  - **Subtasks:**
    - [ ] T02.09.1 Run the whole G1-02 suite and keep the raw output.
    - [ ] T02.09.2 Count the lines of `app.js`, `index.html`, `server.cjs` and `fixture-data.cjs` against the budget of Design 3.3 (about 300 lines).
    - [ ] T02.09.3 Search the new files for secrets, external URLs and write calls to evidence paths.
    - [ ] T02.09.4 Verify `package.json`, `package-lock.json` and the G1-A01 artifacts are unchanged, and that `git status --short -uall` shows only (a) the three untracked specification documents that already existed (`requirements.md`, `design.md`, `tasks.md`, with the hashes verified in T02.00) and (b) the new files under `lab/g1/scripts/searchrace/`.
  - **Acceptance criteria:**
    - AC1: the runner output shows every listed test passing, or each failure is reported as found.
    - AC2: the line counts are reported. A budget excess is reported as a finding (it is a SHOULD) and does not block.
    - AC3: no secret, no external URL, no write to `lab/g1/evidence/` in the fixture.
    - AC4: package files and G1-A01 hashes are unchanged, and `git status --short -uall` lists exactly the three pre-existing untracked specification documents plus the new files under `lab/g1/scripts/searchrace/`, and nothing else.
  - **Evidence expected:** verbatim runner output and hash listing in the activity report.
  - **Estimate:** 20-30 min. Basis: one suite run and four inspections.
  - **Blocking / approval:** a failing test blocks T02.10.

- [ ] **T02.10 — Gate G1-02: report, re-estimation and approval** `GATE`
  - **Activity:** G1-02
  - **Description:** Report the activity with real outputs, record the real time if a reliable record exists, re-estimate the remaining work of G1-03 to G1-06 using the first measurements, and wait for approval before G1-03.
  - **Depends on:** T02.09
  - **Files:** none created in the repository. The report is delivered to the human.
  - **Requirements:** SR-NFR-008
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T02.10.1 List the new files with their SHA-256.
    - [ ] T02.10.2 State the real time as measured or NOT MEASURED, with the source.
    - [ ] T02.10.3 Compare the measured effort with the estimates of this activity and propose a revised estimate for G1-03, G1-04, G1-05 and G1-06 (not applied without approval). The run times that G1-04 and G1-06 depend on stay marked as unknown until T04.01.
    - [ ] T02.10.4 State findings and open points.
  - **Acceptance criteria:**
    - AC1: every file hash in the report matches `sha256sum` output shown.
    - AC2: no result is stated that was not observed.
    - AC3: the re-estimate covers G1-03 to G1-06, not only G1-03, and states which inputs are still unknown.
    - AC4: the human approval of G1-02 is recorded before T03.00.
  - **Evidence expected:** report text with real outputs.
  - **Estimate:** 20-30 min. Basis: hash listing, report and the re-estimate of G1-03 to G1-06.
  - **Blocking / approval:** human approval of the G1-02 report.

---

## 7. G1-03 — Instrumentación y captura (harness, lifecycle, verifier)

G0 time box: 90 minutes. Scope by H-1 (Option B) and the task list of the G1-03 request: real Playwright harness, deterministic gates and P1 to P5, event and DOM capture, persistence and channel reconciliation, evidence lifecycle, manifests, SHA-256 and sealing, configuration fingerprint, independent oracle with the STRICT policy, verifier, classification and checks, mandatory trace ZIP inspection, and the instrumentation, integrity and fault tests. Tests that need a real browser run under a temporary root outside the repository with purpose `tool-test`. Their output is not experimental evidence.

- [ ] **T03.00 — Pre-start checks and execution authorization** `GATE`
  - **Activity:** G1-03
  - **Description:** Confirm the approval of the G1-02 report and the explicit authorization of G1-03, verify the baselines and the G1-02 source hashes, and confirm that Playwright and Chromium are available at the pinned versions.
  - **Depends on:** T02.10, human authorization of G1-03 execution
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-NFR-006
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T03.00.1 Record the authorization wording and the start timestamp.
    - [ ] T03.00.2 Re-verify R2, D4, G1-A01 and `package-lock.json` hashes, and list the G1-02 source hashes.
    - [ ] T03.00.3 Confirm Playwright 1.65.1 and the Chromium 159.0.8154.6 build read-only (executable path and `--version`).
  - **Acceptance criteria:**
    - AC1: all hashes match.
    - AC2: the G1-02 sources equal the hashes recorded at the G1-02 gate, or each difference is explained and approved.
    - AC3: the Chromium version equals the pinned version.
  - **Evidence expected:** command output in the activity report.
  - **Estimate:** 10-15 min. Basis: read-only commands.
  - **Blocking / approval:** blocked until the human authorizes G1-03.

- [ ] **T03.01 — Validation of assumptions V1 to V7 with real Chromium** `MUST`
  - **Activity:** G1-03
  - **Description:** Validate the assumptions of Design 17.5 before the harness depends on them, with small spike scripts against the real fixture, in a temporary root. Record the observed facts in a validation record.
  - **Depends on:** T03.00
  - **Files:** `lab/g1/scripts/searchrace/tests/spikes/` (labeled `SPIKE`), `lab/g1/manifests/G1-03-assumptions-V1-V7.md` (new record, created once, location subject to CD-6)
  - **Requirements:** SR-FUN-010, SR-FUN-011, SR-EVD-002, SR-EVD-003, SR-EVD-005, SR-NFR-006
  - **Checks:** none
  - **Tests:** none (these are validations of assumptions, not D4 tests)
  - **Subtasks:**
    - [ ] T03.01.1 V1: the context binding exists before the page script runs (`app.ready.bindingPresent`).
    - [ ] T03.01.2 V2: record a real trace of a small run with requests A, B and the secondary request, list the entries and field names of `trace.network` that carry URL and status.
    - [ ] T03.01.3 V3: find a Chromium argument that blocks non-local name resolution and list any request Chromium makes on its own.
    - [ ] T03.01.4 V4: `X-SR-*` headers are visible in Playwright request and response objects.
    - [ ] T03.01.5 V5: `tracing.stop({ path })` writes only to the requested path and leaves no temporary files in the repository.
    - [ ] T03.01.6 V6: `zlib.crc32` exists in Node v24.22.1.
    - [ ] T03.01.7 V7: measure delivery latency of the binding and console channels to set `drainTimeoutMs`.
  - **Acceptance criteria:**
    - AC1: each assumption has an observed result with the raw output, or is recorded as not confirmed.
    - AC2: the record states that the spike runs are not experimental evidence and were done in a temporary root.
    - AC3: if V1 or V2 is not confirmed, the task stops and escalates (the design fallback for V1, or any change to the trace inspection, needs a human decision; see CD-8).
    - AC4: no file is created in `lab/g1/evidence/`.
  - **Evidence expected:** the validation record with verbatim outputs.
  - **Estimate:** 60-90 min. Basis: seven small experiments with a real browser and a trace.
  - **Blocking / approval:** V1 or V2 failure blocks T03.06, T03.08 and T03.12 until a decision is made.

- [ ] **T03.02 — Shared libraries: identifiers, hashing, exit codes, clock** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement run, verification and batch identifiers, streaming SHA-256 and canonical JSON, the exit code table of Design 11.5, and the monotonic clock helper.
  - **Depends on:** T03.00
  - **Files:** `lab/g1/scripts/searchrace/lib/ids.cjs`, `lib/hash.cjs`, `lib/exit-codes.cjs`, `lib/clock.cjs`, `tests/lib-basic.test.cjs`
  - **Requirements:** SR-EVD-001, SR-EVD-009, SR-NFR-007
  - **Checks:** none
  - **Tests:** TU13
  - **Subtasks:**
    - [ ] T03.02.1 `runId` format `SR-<PROFILE>-<UTC>-r<NN>-<6 hex>`, `V-` and `B-` identifiers.
    - [ ] T03.02.2 Streaming SHA-256 of files and a canonical JSON function (sorted keys, no whitespace, UTF-8).
    - [ ] T03.02.3 Exit code table: 0, 1 to 10, 11 to 15, with names.
    - [ ] T03.02.4 `monoNs` as a decimal string.
  - **Acceptance criteria:**
    - AC1: exit codes are unique, and the classification codes 11 to 15 rise with precedence (UNEXPECTED lowest, INTEGRITY_FAILURE highest).
    - AC2: the canonical JSON of two objects with different key order is byte-identical.
    - AC3: generated identifiers are unique over a large sample and match the format.
  - **Evidence expected:** source and test output.
  - **Estimate:** 30-45 min. Basis: four small modules and one test file.
  - **Blocking / approval:** none.

- [ ] **T03.03 — Create-only file I/O (`lib/fsx.cjs`)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the only module that opens evidence files for writing, and expose only create-only operations.
  - **Depends on:** T03.02
  - **Files:** `lab/g1/scripts/searchrace/lib/fsx.cjs`, `tests/fsx.test.cjs`
  - **Requirements:** SR-EVD-001, SR-EVD-010, SR-EVD-013, SR-FUN-012
  - **Checks:** none
  - **Tests:** TU07
  - **Subtasks:**
    - [ ] T03.03.1 `createDir` (non-recursive, exclusive), `createFile` (flag `wx`), `appendHandle`, `createFileFromBuffer`, `assertAbsent`.
    - [ ] T03.03.2 Map `EEXIST` to the refusal exit code 4.
    - [ ] T03.03.3 Optional read-only helper (file `0444`, directory `0555`), marked SHOULD.
  - **Acceptance criteria:**
    - AC1: every writer refuses an existing target and leaves it byte-identical (hash before and after).
    - AC2: exclusive directory creation fails when the directory exists.
    - AC3: the module exposes no overwrite, truncate, rename-over or delete operation.
  - **Evidence expected:** source and test output.
  - **Estimate:** 25-40 min. Basis: one small module and a table-driven test in a temporary directory.
  - **Blocking / approval:** none.

- [ ] **T03.04 — Environment and baseline checks** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the checks of the pinned environment and the baseline: parsing the G1-A01 hashes from the evidence policy, hashing the G1-A01 artifacts and the lockfile, detecting Node, npm, Playwright and Chromium versions, and refusing with exit 3 or 5.
  - **Depends on:** T03.02
  - **Files:** `lab/g1/scripts/searchrace/lib/env-check.cjs`, `lib/baseline.cjs`, `tests/env-baseline.test.cjs`
  - **Requirements:** SR-FUN-010, SR-EVD-010, SR-NFR-005, SR-NFR-006
  - **Checks:** none (these libraries are used by VC-I1 in T03.15 and VC-P2 in T03.21)
  - **Tests:** TU15
  - **Subtasks:**
    - [ ] T03.04.1 Parse the "Baseline G1-A01 hashes" section of `.kiro/steering/evidence-policy.md` (read-only). Refuse with exit 5 if it cannot be parsed.
    - [ ] T03.04.2 Compare the pins in `experiment.cjs` with `G1-A01-environment.txt`.
    - [ ] T03.04.3 Version detection and comparison. A mismatch gives exit 3.
    - [ ] T03.04.4 Resolve every path from the script location, not from the working directory.
  - **Acceptance criteria:**
    - AC1: the parsed values equal the five hashes in the evidence policy.
    - AC2: a copy of the policy with a malformed section makes the parser refuse (exit 5), and a simulated version mismatch gives exit 3.
    - AC3: running the tests from two different working directories gives the same result.
  - **Evidence expected:** source and test output.
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** none.

- [ ] **T03.05 — Configuration fingerprint library** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement `fpInput`, its components and `fp` (Design 4.4, categories A, B and C), with the five separate operations R-1 to R-5 as functions.
  - **Depends on:** T03.02, T03.04, T02.01, T02.02
  - **Files:** `lab/g1/scripts/searchrace/lib/fingerprint.cjs`, `tests/fingerprint.test.cjs`
  - **Requirements:** SR-FUN-015, SR-EVD-008
  - **Checks:** none (used by VC-P3, VC-C7, VC-F1)
  - **Tests:** TU16, TU19, TU20
  - **Subtasks:**
    - [ ] T03.05.1 Components: terms, gates, fixture data hashes, browser context, launch arguments, capture timeouts, runtime versions, schemas, source hashes (excluding `tests/` and `analysis/`).
    - [ ] T03.05.2 Exclusions: profile factors and logistic metadata (category B).
    - [ ] T03.05.3 R-1 recompute, R-2 recorded against reference, R-3 grouping, R-4 start against seal, R-5 drift now against recorded.
    - [ ] T03.05.4 Attribution of a difference to a component and to a source path.
  - **Acceptance criteria:**
    - AC1: the same inputs give the same `fp` and component hashes, independent of key order.
    - AC2: changing a capture timeout, a viewport or one source file changes `fp` and is attributed to that component or path.
    - AC3: changing the profile, `runId`, timestamps, repetition or port does not change `fp`.
    - AC4: no fingerprint value is stored as a constant in any source file (static search).
    - AC5: R-2, R-4 and R-5 give three different outcomes for three different situations.
  - **Evidence expected:** source and test output.
  - **Estimate:** 45-70 min.
  - **Blocking / approval:** none.

- [ ] **T03.06 — Minimal ZIP reader and trace inspection (H-12)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the reader based on `node:zlib` (central directory, raw inflate, CRC-32 check, typed errors) and the inspection of `trace.network` for requests A, B and the secondary request with their HTTP status. Field names are fixed with the result of V2.
  - **Depends on:** T03.01, T03.02
  - **Files:** `lab/g1/scripts/searchrace/lib/zipread.cjs`, `lib/trace-inspect.cjs`, `tests/zip-trace.test.cjs` (synthetic ZIPs built by a test helper, labeled `FIXTURE`)
  - **Requirements:** SR-FUN-011, SR-EVD-002
  - **Checks:** none (used by VC-C4 and VC-C5 in T03.17)
  - **Tests:** TU12, TC01, TC02, TC03, TC06
  - **Subtasks:**
    - [ ] T03.06.1 ZIP reader: locate the end-of-central-directory record, read entries, inflate, verify CRC-32 (use `zlib.crc32` if V6 confirms it, otherwise a small routine).
    - [ ] T03.06.2 Typed errors: truncated archive, bad CRC, unsupported method, ZIP64, encryption.
    - [ ] T03.06.3 Trace inspection: parse newline-delimited `trace.network`, extract path and status for A, B and the secondary request.
    - [ ] T03.06.4 Read `lab/g1/evidence/chromium-smoke.zip` read-only as a real sample, with its SHA-256 checked before and after.
  - **Acceptance criteria:**
    - AC1: the reader lists the seven entries of the smoke archive and verifies their CRCs (the archive is not modified: the hash `d1a17dc9a55157275489d235e2cd403205900687ff11a8bf993feac1f25f8c32` is identical before and after).
    - AC2: a truncated archive, an archive without `trace.network`, and a `trace.network` without the secondary request are each reported with a distinct typed error.
    - AC3: reader errors never create or modify files.
    - AC4: no external tool is invoked. `unzip` may be used by a person as a manual cross-check during development only, and is not a dependency.
  - **Evidence expected:** source and test output. The existing smoke archive is only read.
  - **Estimate:** 70-110 min. Basis: about 120 lines of reader plus synthetic archive helper and five tests.
  - **Blocking / approval:** depends on the V2 result. If V2 shows the trace cannot give the status of the three requests, stop and escalate (CD-8). No fallback is applied without a formal decision.

- [ ] **T03.07 — Independent oracle, VC-B1 and the reference file (H-11 STRICT)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the parser of the approved matrix in Requirements 2.2, the matrix digest, the comparison with `profiles.cjs`, the strict whole-file drift rule and the reference-file chain. Create `oracle-reference.json` once, with the field `requirementsDriftPolicy: "strict"`.
  - **Depends on:** T02.01, T03.02, T03.03, T03.04
  - **Files:** `lab/g1/scripts/searchrace/lib/oracle.cjs`, `tests/oracle.test.cjs`, `lab/g1/manifests/oracle-reference.json` (new tracked file, created once with create-only I/O)
  - **Requirements:** SR-FUN-006, SR-FUN-014, SR-FUN-016, SR-NFR-001
  - **Checks:** VC-B1
  - **Tests:** TO01, TO02, TO03, TO04a, TO05, TO09, TO10
  - **Subtasks:**
    - [ ] T03.07.1 Parser of the four rows with the cell mapping of Design 11.9, and the canonical JSON digest.
    - [ ] T03.07.2 Comparison with `profiles.cjs` field by field, comparison with the digest and with the whole-file SHA-256 of the active reference. Refusal with exit 5 under the strict policy.
    - [ ] T03.07.3 Reference chain: `oracle-reference.<k>.json` superseding files by path and SHA-256. Refuse a missing policy, a broken chain, a fork or a wrong hash.
    - [ ] T03.07.4 Show the intended content of `oracle-reference.json` to the human, then create it with create-only I/O.
    - [ ] T03.07.5 Policy values: only `strict` is accepted. A `permissive` value is refused with exit 5, because the permissive alternative was not approved. Test TO04b (permissive policy) stays conditional and inactive (section 13.3, CD-10).
  - **Acceptance criteria:**
    - AC1: the parser reads the real, approved `requirements.md` (read-only) and the digest equals `b40abcff0e7d266daedb3d980a0dca4b66c229bba5ddc2613f0bdc003e0340f6`, a value computed during the design review by an independent calculation.
    - AC2: one changed expected value in an in-memory copy of `profiles.cjs`, or in a temporary copy of the matrix, gives exit 5.
    - AC3: any change in a temporary copy of `requirements.md`, including one outside the matrix, gives exit 5 (strict policy).
    - AC4: a matrix with a missing row or an ambiguous cell gives exit 5 with no classification.
    - AC5: `oracle-reference.json` contains the requirements path, `requirementsSha256` (`a4fe92ba…9465`), the matrix digest, the canonical rows, the approval reference (`P09-G1-SR-REQ R2`, and the original approved hash `b26c95d7…a32d` with the note of the administrative header update) and `requirementsDriftPolicy: "strict"`.
    - AC6: the file is created once. A second creation attempt is refused (exit 4) and the file is never edited.
  - **Evidence expected:** `oracle-reference.json` with its SHA-256, source and test output.
  - **Estimate:** 70-110 min. Basis: a table parser, a reference chain and eight tests.
  - **Blocking / approval:** creating `oracle-reference.json` needs G1-03 authorization (H-11) and the human sees its content first. The file is a new tracked file. It is not staged or committed by this task.

- [ ] **T03.08 — Event bus and recorders** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the event bus (`waitFor` that reads the history first, never polls) and the recorders: application ingest (binding handler with duplicate and out-of-order detection, `fs.writeSync`, acknowledgement after the write), network recorder, console recorder, harness log and server log persistence.
  - **Depends on:** T03.02, T03.03, T02.08
  - **Files:** `lab/g1/scripts/searchrace/lib/eventbus.cjs`, `harness/recorders.cjs`, `tests/recorders.test.cjs`
  - **Requirements:** SR-EVD-003, SR-EVD-004, SR-EVD-005, SR-NFR-003
  - **Checks:** none (the recorded files are verified by VC-N1 to VC-N5)
  - **Tests:** TP07
  - **Subtasks:**
    - [ ] T03.08.1 `waitFor(predicate, { timeoutMs, label })`: scan history, then subscribe, reject with a `GateTimeout` that carries the label and elapsed time.
    - [ ] T03.08.2 Ingest: validate the envelope, record `ingest.anomaly` for a duplicate or out-of-order `seq`, append the line to `app-events.jsonl` and to `state-commits.jsonl` for a StateCommit, add to the `ingestedSet`, return `{ seq, persisted: true }` only after the write.
    - [ ] T03.08.3 Network recorder: Playwright `request`, `response`, `requestfinished`, `requestfailed` events to `network.jsonl`, with `nseq`, `monoNs`, `X-SR-Request-Id` and `X-SR-Release-Id`.
    - [ ] T03.08.4 Console recorder (`SRLOG` lines to `console.jsonl`), harness log (`hseq`), server log to `server-events.jsonl`.
  - **Acceptance criteria:**
    - AC1: an event that arrived before `waitFor` was called is not missed.
    - AC2: the expected-set tracker handles out-of-order, duplicate and missing deliveries, and excludes voided numbers (TP07).
    - AC3: the acknowledgement is returned only after the line was handed to the operating system.
    - AC4: the bus contains no timer used to decide completion.
    - AC5: files are opened through `fsx.cjs` only.
  - **Evidence expected:** source and test output.
  - **Estimate:** 60-90 min. Basis: about 200 lines and one test file.
  - **Blocking / approval:** none.

- [ ] **T03.09 — Evidence lifecycle: finalize, hash, manifest, seal** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement finalize, the hash step, the per-run manifest `sr.manifest/1` (outside the run directory, no self-hash), the seal receipt `sr.seal/1` written last, and the read-back of the manifest bytes.
  - **Depends on:** T03.02, T03.03, T03.05
  - **Files:** `lab/g1/scripts/searchrace/harness/lifecycle.cjs`, `tests/lifecycle.test.cjs`
  - **Requirements:** SR-EVD-008, SR-EVD-009, SR-EVD-010, SR-EVD-011, SR-EVD-013, SR-NFR-005
  - **Checks:** none (verified by VC-I2 to VC-I5)
  - **Tests:** TU08
  - **Subtasks:**
    - [ ] T03.09.1 Hash every file of the run directory (sorted), the sources and `package-lock.json`, only after finalize.
    - [ ] T03.09.2 Manifest with `files[]`, `sources[]`, `fingerprintAtSeal` (recomputed from the files on disk), `lockfile`, `gitCommit`, working-tree flag, versions, `captureStatus`. It never lists or hashes itself.
    - [ ] T03.09.3 Write the manifest, read it back, hash the bytes, write the receipt with the manifest path and SHA-256.
    - [ ] T03.09.4 Optional read-only mode after the seal (SHOULD).
  - **Acceptance criteria:**
    - AC1: the manifest is deterministic for the same inputs and does not contain its own hash.
    - AC2: the receipt hash equals the SHA-256 of the manifest bytes on disk.
    - AC3: the receipt is written after the manifest.
    - AC4: nothing is written to the run directory after finalize.
    - AC5: the manifest records whether the working tree was clean, as found (without commits it will normally be reported as not clean).
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-80 min.
  - **Blocking / approval:** none.

- [ ] **T03.10 — Gate controller: sequence S0 to S12 and proofs P1 to P5** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the release sequence and the proofs of Design 6, with the write-ahead release log, `appHighWater`, per-proof timeouts, `gate.timeout` and diagnostics. No fixed wait decides completion.
  - **Depends on:** T03.08, T02.08, T02.04
  - **Files:** `lab/g1/scripts/searchrace/harness/gates.cjs`
  - **Requirements:** SR-FUN-003, SR-FUN-005, SR-NFR-004, SR-EVD-004, SR-EVD-007
  - **Checks:** none (VC-P6 and VC-P7 recompute the proofs in T03.21)
  - **Tests:** none of its own. Exercised by TF01, TF02 and TF05 (T03.27) and TI01 (T03.26).
  - **Subtasks:**
    - [ ] T03.10.1 S0 to S3: page ready, A held, B held, secondary handled, `pre-release` DOM observation shows an empty results region.
    - [ ] T03.10.2 S4 to S9: log the release of B first, release it, then record P1 (network arrival), P2 (processed), P3 (accepted), P4 (mutation by B), P5 (`dom.updated` and the Playwright DOM observation of the `kiroween` results with the same `commitSeq`).
    - [ ] T03.10.3 S10 to S12: optional checkpoint, log the release of A with `proofRefs` and `appHighWater`, release A, wait for the commit of A and the `dom.updated` if accepted.
    - [ ] T03.10.4 Timeout handling: do not release A, write `gate.timeout`, diagnostics, `runStatus: stopped_precondition`.
    - [ ] T03.10.5 Every proof is a condition: event-bus wait or `waitForFunction` with `polling: 'raf'`.
  - **Acceptance criteria:**
    - AC1: the proofs P1 to P5 are written before the release of A and listed in `proofRefs`.
    - AC2: the release of A is logged in the harness log before the server release is called.
    - AC3: the source has no `setTimeout`, sleep or fixed wait used to infer completion (static search).
    - AC4: after a timeout the harness does not release A and the diagnostic file lists the unmet proofs, the timeout and the elapsed time.
  - **Evidence expected:** source. Behavior is shown by TF01, TF02, TF05 and TI01 in later tasks.
  - **Estimate:** 60-90 min.
  - **Blocking / approval:** none.

- [ ] **T03.11 — Run harness core (`run-one.cjs`)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the single-run entry point: arguments, pre-run refusals, run identifier, exclusive directory, `metadata.start`, server and browser launch with a fresh context and the pinned options, tracing, cleanup order, signal handling, `metadata.end`, hash and seal, and the exit codes (0 means sealed and not verified, 9 not sealed).
  - **Depends on:** T03.02 to T03.10
  - **Files:** `lab/g1/scripts/searchrace/harness/run-one.cjs`
  - **Requirements:** SR-FUN-006, SR-FUN-010, SR-FUN-012, SR-FUN-016, SR-EVD-002, SR-EVD-008
  - **Checks:** none
  - **Tests:** none of its own. Exercised by TF07, TF08, TF09, TF10, TF11, TF12, TF13, TF14 and TI01, TI02, TI03, TI04, TI05, TI06, TI07, TI08, TI09.
  - **Subtasks:**
    - [ ] T03.11.1 Pre-run refusals in order: unknown or not enabled profile and invalid arguments (exit 2); pins (exit 3); baseline and oracle check VC-B1 (exit 5); invalid configuration, including a fingerprint that differs from `--expect-fp` (exit 6); existing target (exit 4). Nothing is written before a refusal.
    - [ ] T03.11.2 Options: `--profile`, `--purpose`, `--rep`, `--batch`, `--n`, `--evidence-root` (accepted only with purpose `tool-test`, otherwise exit 6), `--expect-fp`, and the test hooks `--inject`, refused for purpose `experiment`.
    - [ ] T03.11.3 `metadata.start` with all fields of SR-EVD-008, the fingerprint, the oracle fields, the logistics and the statement that the fixture data is controlled and the holds are artificial.
    - [ ] T03.11.4 Browser: fresh context, pinned viewport, locale and timezone, blocked service workers, the launch arguments validated in V3, the binding registered before navigation, tracing started before the first search.
    - [ ] T03.11.5 Cleanup in the order of Design 6.7, SIGINT and SIGTERM handling with `runStatus: aborted`, `metadata.end`, hash and seal.
    - [ ] T03.11.6 Print `SEALED_UNVERIFIED <runId>` and exit 0 only after the seal. Exit 9 when finalize or seal did not complete.
  - **Acceptance criteria:**
    - AC1: each refusal gives its exit code and creates no directory and no file.
    - AC2: a run directory is created exclusively and each file with create-only I/O.
    - AC3: with purpose `experiment`, `--inject` and `--evidence-root` are refused.
    - AC4: a normal run ends sealed and the output says `SEALED_UNVERIFIED`, not a classification.
    - AC5: the profile settings are derived only from `profiles.cjs`.
  - **Evidence expected:** source. Real behavior is shown in T03.26 to T03.28.
  - **Estimate:** 70-110 min.
  - **Blocking / approval:** V3 result needed for the launch arguments.

- [ ] **T03.12 — Persistence barrier and page buffer read** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement B1 to B7 of Design 9.4: quiesce, freeze, drain by the expected set, acknowledgement diagnostic, `fsync`, buffer read, `persistence.barrier` record, timeout handling, and the stop-path drain of `request.failed`.
  - **Depends on:** T03.08, T03.11, T02.06, T03.01 (V7)
  - **Files:** `lab/g1/scripts/searchrace/harness/run-one.cjs` (barrier section) or `harness/barrier.cjs`
  - **Requirements:** SR-EVD-004, SR-EVD-005, SR-NFR-003
  - **Checks:** none (verified by VC-N4 and VC-N12)
  - **Tests:** none of its own. Exercised by TP01, TP02, TP03, TP04, TP05, TP06 and TP09 (T03.29).
  - **Subtasks:**
    - [ ] T03.12.1 B1 and B2: quiesce (stop path waits for `request.failed` events), `freeze()`, `E`, voided set.
    - [ ] T03.12.2 B3: wait on the bus until the binding and console channels have every number of `{1..E}` minus the voided numbers.
    - [ ] T03.12.3 B4: acknowledgement diagnostic only. It never changes `status` and never writes `persistence.timeout`.
    - [ ] T03.12.4 B5 to B7: `fsync`, buffer read to `page-buffer.json`, `persistence.barrier` with its fields, `metadata.end.persistenceStatus`.
    - [ ] T03.12.5 B1 or B3 expiry: `persistence.timeout`, `diagnostics/persistence-timeout.json`, `incomplete`, finalization continues.
  - **Acceptance criteria:**
    - AC1: `status` depends only on B1 and B3.
    - AC2: no fixed sleep is used. Every wait is a condition with a deadline that only bounds failure.
    - AC3: the missing sequence numbers per channel are written on expiry.
    - AC4: the barrier runs on every path (normal, stopped and aborted).
  - **Evidence expected:** source.
  - **Estimate:** 45-70 min.
  - **Blocking / approval:** V1 and V7 results.

- [ ] **T03.13 — Screenshots, DOM observations and diagnostics** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the final screenshot, the optional checkpoint screenshot (after P5 and before the release of A), the final DOM observation, the `dom/final-page.html` and `dom/final-state.json` files, and the diagnostics written on a stop.
  - **Depends on:** T03.10, T03.11
  - **Files:** `lab/g1/scripts/searchrace/harness/run-one.cjs`, `harness/gates.cjs`
  - **Requirements:** SR-EVD-006, SR-EVD-007
  - **Checks:** none (VC-C6, VC-N9)
  - **Tests:** none of its own. Exercised by TI04 and TI05 (T03.26).
  - **Subtasks:**
    - [ ] T03.13.1 Final screenshot from memory, written with create-only I/O.
    - [ ] T03.13.2 Checkpoint screenshot (SHOULD), logged as `checkpoint`. A failure is a recorded finding.
    - [ ] T03.13.3 `dom.observed` events (`pre-release`, `b-rendered`, `final`) with `regionSha256`.
    - [ ] T03.13.4 Diagnostics: `gate-timeout.json`, `page.png`, `page.html`, `persistence-timeout.json`.
  - **Acceptance criteria:**
    - AC1: the checkpoint is logged after the proofs and before the release of A.
    - AC2: the DOM observation reads `data-commit-seq` and `data-render-seq` from the DOM, not from the events.
    - AC3: screenshots support the events and do not replace them.
  - **Evidence expected:** source.
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** none.

- [ ] **T03.14 — Verifier core: seal state, check framework, classification, reports, negative check** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the verifier skeleton: seal-state determination (S0 to S3) before any check, the check statuses, the reached-phase derivation, the classification and precedence rules (CL-1, CL-2, CL-8), the report writer (new file, `sr.verification/1`), the exit codes, and the negative-check mode.
  - **Depends on:** T03.02, T03.03, T03.04, T03.07
  - **Files:** `lab/g1/scripts/searchrace/verifier/verify-run.cjs`, `verifier/classify.cjs`, `tests/verifier-core.test.cjs` (synthetic sets labeled `FIXTURE`)
  - **Requirements:** SR-FUN-014, SR-NFR-007
  - **Checks:** none of its own (hosts every check)
  - **Tests:** TU09, TU14, TO06, TO07
  - **Subtasks:**
    - [ ] T03.14.1 Seal state S0 to S3 from the files present only.
    - [ ] T03.14.2 Check registry and statuses (`pass`, `fail`, `not-applicable`, `skipped`, `not-evaluated`). Only `fail` contributes a class.
    - [ ] T03.14.3 Precedence: INTEGRITY_FAILURE, FAILED_CAPTURE, INSTRUMENTATION_DEFECT, INVALID_PRECONDITION, UNEXPECTED, EXPECTED, with the outcome checks withheld when a higher class exists.
    - [ ] T03.14.4 Report fields: ids, receipt and manifest hashes, verifier source hash, check results, derived values, expected row, oracle block, exit code. Written as a new file; an existing report is never touched.
    - [ ] T03.14.5 `negative-check <runId> --as <PROFILE>`: verify against another profile's row in memory, write a report marked `negativeCheck: true`. Exit 0 if UNEXPECTED was detected, 8 if the verifier said EXPECTED. An expectation override outside this mode is refused with exit 2.
  - **Acceptance criteria:**
    - AC1: every pair of classes resolves to the higher precedence on synthetic sets, and the lower one is listed as a secondary finding.
    - AC2: a deliberately wrong expectation gives UNEXPECTED. A simulated verifier that always says EXPECTED is detected and the tool exits with 8.
    - AC3: the classification is not stored inside the sealed run.
    - AC4: a report target that exists is refused (exit 4).
  - **Evidence expected:** source and test output.
  - **Estimate:** 70-110 min.
  - **Blocking / approval:** none.

- [ ] **T03.15 — Integrity checks and seal states** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-I1 to VC-I5 with their applicability by seal state, and the seal-state tests on synthetic run directories and copies.
  - **Depends on:** T03.04, T03.09, T03.14
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/integrity.cjs`, `tests/seal-states.test.cjs`
  - **Requirements:** SR-EVD-009, SR-EVD-010, SR-NFR-005
  - **Checks:** VC-I1, VC-I2, VC-I3, VC-I4, VC-I5
  - **Tests:** TS01, TS02, TS03, TS04, TS06
  - **Subtasks:**
    - [ ] T03.15.1 VC-I1: G1-A01 and lockfile hashes, applicable in every seal state.
    - [ ] T03.15.2 VC-I2 (receipt valid, manifest bytes hash), VC-I3 (every listed file), VC-I4 (unlisted files), VC-I5 (schemas, no self-listing, run id consistency).
    - [ ] T03.15.3 Tests: no manifest and no receipt; manifest without receipt; receipt with a wrong manifest hash; an altered file after sealing; receipt without manifest; combined cases.
  - **Acceptance criteria:**
    - AC1: S0 and S1 give FAILED_CAPTURE with VC-I2 to VC-I5 `not-applicable`, and S1 reports `orphan-manifest` without a class.
    - AC2: a wrong manifest hash and an altered file give INTEGRITY_FAILURE and not FAILED_CAPTURE.
    - AC3: a sealed run that is altered and also partial gives INTEGRITY_FAILURE with FAILED_CAPTURE as a secondary finding.
    - AC4: an unsealed run with a simulated change in a G1-A01 hash gives INTEGRITY_FAILURE through VC-I1, with FAILED_CAPTURE secondary (CL-8).
    - AC5: tamper cases act on copies in a temporary root. No repository evidence is changed.
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-80 min.
  - **Blocking / approval:** none.

- [ ] **T03.16 — Capture checks** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-C1, VC-C2, VC-C3, VC-C6, VC-C7 and VC-F1, and the test of a sealed run with partial capture.
  - **Depends on:** T03.05, T03.14, T03.15
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/capture.cjs`, `tests/capture-checks.test.cjs`
  - **Requirements:** SR-EVD-002, SR-EVD-006, SR-EVD-007, SR-EVD-008, SR-FUN-015
  - **Checks:** VC-C1, VC-C2, VC-C3, VC-C6, VC-C7, VC-F1
  - **Tests:** TS05
  - **Subtasks:**
    - [ ] T03.16.1 VC-C1: the receipt exists. VC-C2: `metadata.end` exists and `captureStatus` is `complete`.
    - [ ] T03.16.2 VC-C3: required artifacts by reached phase exist and parse.
    - [ ] T03.16.3 VC-C6: final screenshot is a valid PNG. A missing checkpoint screenshot is a finding only.
    - [ ] T03.16.4 VC-C7: the fingerprint recorded at start equals the one recomputed at seal, by component.
    - [ ] T03.16.5 VC-F1: drift since capture is reported as the finding `source-drift` and never as a class.
  - **Acceptance criteria:**
    - AC1: a sealed run with `captureStatus: partial` and passing integrity checks gives FAILED_CAPTURE through VC-C2 (synthetic here, a real SIGTERM run in T04.08 if executed).
    - AC2: a changed fingerprint between start and seal gives FAILED_CAPTURE.
    - AC3: drift since capture never changes the classification.
    - AC4: artifacts required for a phase that was not reached are not demanded.
  - **Evidence expected:** source and test output.
  - **Estimate:** 40-60 min.
  - **Blocking / approval:** none.

- [ ] **T03.17 — Trace checks (mandatory inspection)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-C4 and VC-C5 on top of the ZIP reader. A trace that cannot be read, or that lacks A, B or the secondary request with their status, makes the run FAILED_CAPTURE and keeps the evidence. No fallback to `network.jsonl`.
  - **Depends on:** T03.06, T03.14, T03.16
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/trace.cjs`, `tests/trace-checks.test.cjs`
  - **Requirements:** SR-FUN-011, SR-EVD-002
  - **Checks:** VC-C4, VC-C5
  - **Tests:** TC04
  - **Subtasks:**
    - [ ] T03.17.1 VC-C4: opens, every entry reads and passes its CRC, `trace.trace` and `trace.network` present.
    - [ ] T03.17.2 VC-C5: an entry with a status for A, B and the secondary request for the phases reached.
    - [ ] T03.17.3 Record the `trace.inspection` block (entries found, parse errors, missing requests) in the report.
  - **Acceptance criteria:**
    - AC1: a complete `network.jsonl` with an unreadable trace still gives FAILED_CAPTURE and the run is not counted as an outcome.
    - AC2: the diagnostic names the missing request or the parse error.
    - AC3: no code path substitutes `network.jsonl` for the trace.
  - **Evidence expected:** source and test output.
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** any change to this behavior needs a formal baseline decision (H-6, CD-8).

- [ ] **T03.18 — Event structure checks** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-N1, VC-N2, VC-N3, VC-N5, VC-N6, VC-N11 and VC-N13 over the raw logs, with the reached-phase derivation. This task also re-asserts the verifier half of TU22.
  - **Depends on:** T02.03, T03.14
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/events.cjs`, `tests/event-checks.test.cjs`
  - **Requirements:** SR-EVD-004, SR-NFR-003, SR-NFR-004
  - **Checks:** VC-N1, VC-N2, VC-N3, VC-N5, VC-N6, VC-N11, VC-N13
  - **Tests:** none of its own. It asserts the verifier half of TU22 (owned by T02.05) and is exercised by TF03 (T03.27).
  - **Subtasks:**
    - [ ] T03.18.1 VC-N1 schema, VC-N3 run id, VC-N2 sequences with `sequence-void` and `sequence-gap`.
    - [ ] T03.18.2 VC-N5 required events by phase, VC-N6 one commit per decision and the stage order of OR-2.
    - [ ] T03.18.3 VC-N11 declared status against the logs, VC-N13 every `app.error` and `instrumentation.error` reported with its diagnostic.
  - **Acceptance criteria:**
    - AC1: a missing decision or commit is reported by VC-N5 and VC-N6 (the verifier half of TU22).
    - AC2: a declared void and an undeclared gap give distinct findings and both fail.
    - AC3: a run that claims to be stopped but shows A released is flagged by VC-N11.
  - **Evidence expected:** source and test output.
  - **Estimate:** 60-90 min.
  - **Blocking / approval:** none.

- [ ] **T03.19 — StateCommit and DOM checks** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-N7, VC-N8 and VC-N9, and the computation of the last effective state change and the last recorded decision as two separate values.
  - **Depends on:** T02.03, T02.05, T03.14
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/state.cjs`, `tests/state-checks.test.cjs`
  - **Requirements:** SR-FUN-007, SR-FUN-008, SR-FUN-009, SR-EVD-006
  - **Checks:** VC-N7, VC-N8, VC-N9
  - **Tests:** TU10
  - **Subtasks:**
    - [ ] T03.19.1 VC-N7: kind, mutated, version rule, equality for rejected.
    - [ ] T03.19.2 VC-N8: continuity of states and `finalState` equal to the last effective `stateAfter`.
    - [ ] T03.19.3 VC-N9: final DOM term, items, `data-commit-seq`, `data-render-seq` and `dom.updated.seq = state.commit.seq + 1`.
    - [ ] T03.19.4 The two derived values, kept apart.
  - **Acceptance criteria:**
    - AC1: in a PASS-shaped and a CONTROL-shaped set, the last effective change (B) and the last recorded decision (A rejected) are different events.
    - AC2: a hidden mutation under a `rejected` record breaks the continuity check.
    - AC3: a DOM that does not match the last effective commit fails VC-N9.
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-75 min.
  - **Blocking / approval:** none.

- [ ] **T03.20 — Joins, channel reconciliation and persistence checks** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement VC-N10 (joins by request and release identifiers and equal statuses in the trace, `network.jsonl` and the server log), VC-N4 (channel reconciliation over the emitted numbers) and VC-N12 (barrier status), with the `ack-diagnostic` finding.
  - **Depends on:** T03.06, T03.14
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/joins.cjs`, `tests/join-checks.test.cjs`
  - **Requirements:** SR-EVD-003, SR-EVD-005, SR-NFR-003
  - **Checks:** VC-N4, VC-N10, VC-N12
  - **Tests:** TC05
  - **Subtasks:**
    - [ ] T03.20.1 VC-N10: every network response joins a server `response.sent` and the harness release, with equal status and `releaseId`.
    - [ ] T03.20.2 VC-N4: binding file, page buffer and console agree over the emitted numbers of `1..E`.
    - [ ] T03.20.3 VC-N12: `status: complete`, no `persistence.timeout`, `postFreezeCount = 0`. Acknowledgement problems give `ack-diagnostic` and no class.
  - **Acceptance criteria:**
    - AC1: a status that differs between the trace entry and `network.jsonl` or the server log gives INSTRUMENTATION_DEFECT (TC05).
    - AC2: a declared void does not make the channels disagree.
    - AC3: an acknowledgement problem with reconciled channels leaves the classification unchanged.
  - **Evidence expected:** source and test output.
  - **Estimate:** 40-60 min.
  - **Blocking / approval:** none.

- [ ] **T03.21 — Precondition checks (VC-P1 to VC-P10)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the precondition checks, including the recomputation of P1 to P5 from the raw logs and the causal chain of OR-6 with `appHighWater`, applied to the response chain of A and not to its `request.issued`.
  - **Depends on:** T03.05, T03.14, T03.18
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/preconditions.cjs`, `tests/precondition-checks.test.cjs`
  - **Requirements:** SR-FUN-003, SR-FUN-005, SR-FUN-015, SR-NFR-004
  - **Checks:** VC-P1, VC-P2, VC-P3, VC-P4, VC-P5, VC-P6, VC-P7, VC-P8, VC-P9, VC-P10
  - **Tests:** TU11
  - **Subtasks:**
    - [ ] T03.21.1 VC-P1 profile settings against the registry, VC-P2 environment pins, VC-P3 fingerprint (R-2, category C differences), VC-P4 A issued and held before B.
    - [ ] T03.21.2 VC-P5 secondary request position, VC-P6 proofs P1 to P5 recomputed, VC-P7 causal chain, VC-P8 no gate timeout or stop.
    - [ ] T03.21.3 VC-P9 no non-local request, no failed A or B, search never 429. VC-P10 independence of the secondary request (Design 12.3).
  - **Acceptance criteria:**
    - AC1: the issue of A with a lower `seq` than B's chain is correct. A processed, decision, commit or `dom.updated` of A with `seq <= appHighWater` is INVALID_PRECONDITION (TU11).
    - AC2: any unauthorized difference of category C, including a capture timeout, is INVALID_PRECONDITION. Guard and the secondary status are checked by VC-P1 only.
    - AC3: P1 to P5 are recomputed from raw logs and not read from the harness's own `gate.proof` records.
  - **Evidence expected:** source and test output.
  - **Estimate:** 80-120 min.
  - **Blocking / approval:** none.

- [ ] **T03.22 — Outcome checks (VC-O1 to VC-O4)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the outcome checks against the expected row taken from the independent oracle, evaluated only when no higher class exists.
  - **Depends on:** T03.07, T03.14, T03.19
  - **Files:** `lab/g1/scripts/searchrace/verifier/checks/outcome.cjs`, `tests/outcome-checks.test.cjs`
  - **Requirements:** SR-FUN-014, SR-FUN-016
  - **Checks:** VC-O1, VC-O2, VC-O3, VC-O4
  - **Tests:** none of its own. Covered by TU09, TU14 and TO07 (T03.14) and TI01 (T03.26).
  - **Subtasks:**
    - [ ] T03.22.1 Compare the decision for A, the last effective change, the last recorded decision and the final DOM and state against the oracle row.
    - [ ] T03.22.2 Record `not-evaluated` and still print the values when a higher class exists.
  - **Acceptance criteria:**
    - AC1: expected rows come from the oracle, not from `profiles.cjs`.
    - AC2: for ABLATION the same rules apply and a different outcome is UNEXPECTED, reported as found.
  - **Evidence expected:** source and test output.
  - **Estimate:** 25-40 min.
  - **Blocking / approval:** none.

- [ ] **T03.23 — Batch runner core (`run-batch.cjs`)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the batch plan, the preflight (baseline, oracle, fingerprint reference), the order modes (sequential, interleaved, seeded shuffled), one child process per run, the journal, the fingerprint checks before and after each run, and the refusals (`--no-verify` with purpose `experiment`, concurrency above 1).
  - **Depends on:** T03.11, T03.05, T03.07
  - **Files:** `lab/g1/scripts/searchrace/harness/run-batch.cjs`, `tests/batch-core.test.cjs`
  - **Requirements:** SR-FUN-012, SR-FUN-013, SR-NFR-002, SR-NFR-007
  - **Checks:** none
  - **Tests:** TB09
  - **Subtasks:**
    - [ ] T03.23.1 Arguments (`--profiles`, `--n`, `--order`, `--seed`, `--purpose`, `--stop-on-class`). ABLATION runs only if named explicitly.
    - [ ] T03.23.2 Preflight and `batch.started` with the plan hash and the fingerprint reference.
    - [ ] T03.23.3 Child process per run, `--expect-fp`, `fingerprint.check` before and after each run, `refused(fingerprint-drift)` and stop on drift.
    - [ ] T03.23.4 Journal created with create-only I/O, append only.
    - [ ] T03.23.5 No silent retry. A failed or invalid run is kept and counted.
  - **Acceptance criteria:**
    - AC1: `--no-verify` with purpose `experiment` exits 2 and starts nothing (TB09).
    - AC2: the same seed gives the same order, and the seed is recorded.
    - AC3: a retry only happens through a new explicit command with a new run identifier.
  - **Evidence expected:** source and test output.
  - **Estimate:** 70-110 min.
  - **Blocking / approval:** none.

- [ ] **T03.24 — Batch verification phase and verifier failure handling** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the automatic verification of each run in a separate process, the validity rules of a report, the per-run states and the handling of each verifier failure of Design 13.5.
  - **Depends on:** T03.23, T03.14
  - **Files:** `lab/g1/scripts/searchrace/harness/run-batch.cjs`, `tests/batch-verify.test.cjs`
  - **Requirements:** SR-FUN-013, SR-FUN-014, SR-EVD-009, SR-NFR-007
  - **Checks:** none
  - **Tests:** TB01, TB02, TB03, TB04, TB05, TB10, TB11
  - **Subtasks:**
    - [ ] T03.24.1 Start `verify-run` after each run (sealed or not), with `verifyTimeoutMs`.
    - [ ] T03.24.2 Validity rules: exit 0 or 11 to 15, the file exists and parses, schema, run id, hashes equal the disk, verifier source hash, exit code agrees with the class, oracle block `ok`.
    - [ ] T03.24.3 States `sealed-unverified`, `unverified(cannot-start)`, `unverified(verifier-error)`, `unverified(unexpected-exit)`, `unverified(no-report)`, `unverified(invalid-report)`, `unverified(oracle-refusal)`, `unverified(timeout)`.
    - [ ] T03.24.4 Test hook `--verifier-path` (refused for purpose `experiment`).
  - **Acceptance criteria:**
    - AC1: a verifier that cannot start gives `unverified(cannot-start)`, not `sealed-unverified`, with exit 7 (TB01).
    - AC2: no run is counted EXPECTED before a valid report exists (TB11).
    - AC3: an invalid report file is kept and the run is `unverified(invalid-report)`.
    - AC4: no silent retry of a verification.
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-80 min.
  - **Blocking / approval:** none.

- [ ] **T03.25 — Batch result function and `verify-batch.cjs`** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement the batch result function of Design 13.5 and exit code 7, the batch-level verification (plan completeness, grouping by fingerprint, equivalence, counts per classification, nondeterminism counts), the batch record, and repeated `verify-batch` as a new file.
  - **Depends on:** T03.24
  - **Files:** `lab/g1/scripts/searchrace/verifier/verify-batch.cjs`, `harness/run-batch.cjs`, `tests/batch-result.test.cjs`
  - **Requirements:** SR-FUN-013, SR-FUN-015, SR-NFR-001, SR-NFR-007
  - **Checks:** none
  - **Tests:** TB06, TB07, TB08, TB12, TB13, TB14, TB15, TB16, TR02
  - **Subtasks:**
    - [ ] T03.25.1 Result function: a class 11 to 15 takes priority, then 7 for pending, unverified or missing runs, then 7 for an invalid batch-level verification, else 0.
    - [ ] T03.25.2 Grouping by recorded fingerprint against the batch reference, with attribution by component.
    - [ ] T03.25.3 Batch record, written after the verification phase, with create-only I/O. A batch without it is incomplete.
    - [ ] T03.25.4 Counts by classification per profile. Only `purpose: experiment` runs enter the experiment counts.
  - **Acceptance criteria:**
    - AC1: the truth table of Design 13.5 holds for every row (TB06, TB07, TB13).
    - AC2: exit 0 happens only when every planned run is verified EXPECTED, the batch-level verification is valid and the record was written (TB12).
    - AC3: a batch killed midway leaves only the journal, and `verify-batch` reports it incomplete with exit 7 (TB08).
    - AC4: a source change between runs gives `refused(fingerprint-drift)` and stops the batch (TB14). A change during a run is FAILED_CAPTURE (TB15).
    - AC5: a clean batch has one fingerprint group, and a deviating run appears in its own group (TB16). The batch does not retry silently (TR02).
  - **Evidence expected:** source and test output.
  - **Estimate:** 80-120 min.
  - **Blocking / approval:** none.

- [ ] **T03.26 — Real-browser integration suite (temporary root)** `MUST`
  - **Activity:** G1-03
  - **Description:** Run the integration tests with real Chromium and the real fixture, purpose `tool-test`, in a temporary root outside the repository: one run per mandatory profile and, if kept (CD-17), one ABLATION run to validate the ABLATION support required by SR-FUN-016, trace content, channels, DOM, screenshots, network, portability, isolation and independence.
  - **Depends on:** T03.10 to T03.25
  - **Files:** `lab/g1/scripts/searchrace/tests/integration/*.test.cjs`
  - **Requirements:** SR-FUN-001, SR-FUN-002, SR-FUN-003, SR-FUN-004, SR-FUN-005, SR-FUN-007, SR-FUN-009, SR-FUN-010, SR-FUN-011, SR-FUN-012, SR-FUN-014, SR-EVD-002, SR-EVD-003, SR-EVD-004, SR-EVD-005, SR-EVD-006, SR-EVD-007, SR-EVD-008, SR-NFR-002, SR-NFR-006, SR-NFR-009
  - **Checks:** none of its own (all checks are exercised)
  - **Tests:** TI01, TI02, TI03, TI04, TI05, TI06, TI07, TI08, TI09, TO08
  - **Subtasks:**
    - [ ] T03.26.1 TI01: one run per profile seals and verifies EXPECTED. The ABLATION run, if kept, uses purpose `tool-test` and validates only that the support works (SR-FUN-016).
    - [ ] T03.26.2 TI02 and TI03: trace entries and the three-channel agreement.
    - [ ] T03.26.3 TI04 and TI05: final DOM consistency, checkpoint and final screenshot.
    - [ ] T03.26.4 TI06 and TI07: no external traffic and portability from two working directories.
    - [ ] T03.26.5 TI08 and TI09: sequential against shuffled small batches, and the independence checks of the secondary request.
    - [ ] T03.26.6 TO08: `metadata.start` and the verification report record the oracle fields.
  - **Acceptance criteria:**
    - AC1: every test passes, or each failure is reported as found with its raw output. No expectation or parameter is changed to pass.
    - AC2: all runs use a temporary root and no file is created in `lab/g1/evidence/`.
    - AC3: the output states that these runs are tool tests and not experimental evidence.
    - AC4: an ABLATION `tool-test` run, if kept, is not an experimental execution and does not decide whether ABLATION is included in the experimental batches. That decision stays in T04.02 (H-8).
  - **Evidence expected:** test output only.
  - **Estimate:** 90-140 min. Basis: nine integration tests with real browser runs. Run time per run is unknown until calibration.
  - **Blocking / approval:** a failure in TI01 blocks the G1-03 gate. Possible tension with H-8, reported and not decided here (CD-17): H-8 says not to assume the effective execution of ABLATION. This plan reads a `tool-test` run in a temporary root as validation of the kept support. If the human reads H-8 as excluding any ABLATION run before T04.02, TI01 covers FAIL, PASS and CONTROL only, and ABLATION support stays covered by TU01, TO01 and TF13, with its end-to-end run left to the T04.02 decision.

- [ ] **T03.27 — Fault tests: gates, secondary request and instrumentation** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement and run the fault tests that provoke an invalid precondition or an instrumentation defect, in a temporary root, with the hooks of T02.07 and T03.11.
  - **Depends on:** T03.26
  - **Files:** `lab/g1/scripts/searchrace/tests/faults/*.test.cjs`
  - **Requirements:** SR-FUN-003, SR-FUN-005, SR-FUN-008, SR-EVD-005, SR-NFR-003, SR-NFR-004
  - **Checks:** none of its own (exercises VC-P3 to VC-P8, VC-N2, VC-N4, VC-N6, VC-N13)
  - **Tests:** TF01, TF02, TF03, TF04, TF05, TF06, TF16
  - **Subtasks:**
    - [ ] T03.27.1 TF01 and TF02: B withheld (P1 timeout) and a page that skips the render (P5 timeout). Expected INVALID_PRECONDITION with retained diagnostics.
    - [ ] T03.27.2 TF05: the harness releases A early. Expected INVALID_PRECONDITION.
    - [ ] T03.27.3 TF04: the page skips the secondary request. Expected INVALID_PRECONDITION.
    - [ ] T03.27.4 TF03: a StateCommit is skipped. Expected INSTRUMENTATION_DEFECT.
    - [ ] T03.27.5 TF06 and TF16: page buffer diverges from persisted events, and an exception in the render (`sequence-void`, barrier complete). Expected INSTRUMENTATION_DEFECT.
  - **Acceptance criteria:**
    - AC1: each fault gives the classification expected by the design, and the run directory and diagnostics are retained.
    - AC2: hooks are refused for purpose `experiment`.
    - AC3: results are shown as observed. A different result is reported as found.
  - **Evidence expected:** test output.
  - **Estimate:** 70-110 min.
  - **Blocking / approval:** none.

- [ ] **T03.28 — Fault tests: capture, integrity, refusals and equivalence** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement and run the fault tests for interrupted captures, missing trace stop, tampering on copies, precedence, refusals and a fingerprint difference.
  - **Depends on:** T03.26, T03.15, T03.16
  - **Files:** `lab/g1/scripts/searchrace/tests/faults/*.test.cjs`
  - **Requirements:** SR-FUN-006, SR-FUN-010, SR-FUN-011, SR-FUN-015, SR-EVD-001, SR-EVD-009, SR-EVD-010, SR-NFR-005, SR-NFR-007
  - **Checks:** none of its own (exercises VC-I1 to VC-I5, VC-C1, VC-C2, VC-C4, VC-C5, VC-P3)
  - **Tests:** TF07, TF08, TF09, TF10, TF11, TF12, TF13, TF14, TF15
  - **Subtasks:**
    - [ ] T03.28.1 TF07 SIGKILL during capture: directory kept unsealed, FAILED_CAPTURE.
    - [ ] T03.28.2 TF08 SIGTERM: finalized and sealed as aborted, FAILED_CAPTURE.
    - [ ] T03.28.3 TF09 trace stop skipped: FAILED_CAPTURE.
    - [ ] T03.28.4 TF10 and TF11 on copies: modify, delete or add a file, edit the manifest: INTEGRITY_FAILURE. Integrity tamper with a missing capture: INTEGRITY_FAILURE primary.
    - [ ] T03.28.5 TF12, TF13 and TF14: existing run directory, manifest or report gives exit 4; unknown profile or ABLATION not enabled gives exit 2; a simulated version mismatch gives exit 3. No directory is created.
    - [ ] T03.28.6 TF15: a different viewport, a different capture timeout or a modified copy of a source gives INVALID_PRECONDITION through VC-P3, attributed to the component.
  - **Acceptance criteria:**
    - AC1: each case gives the expected classification or exit code, shown with real output.
    - AC2: tamper tests act on copies only. No repository evidence changes.
    - AC3: refusals leave no file behind.
  - **Evidence expected:** test output.
  - **Estimate:** 80-120 min.
  - **Blocking / approval:** none.

- [ ] **T03.29 — Persistence integration tests (delayed and missing events)** `MUST`
  - **Activity:** G1-03
  - **Description:** Implement and run the tests that simulate a delayed delivery and missing events with the test hooks, and check the barrier behavior.
  - **Depends on:** T03.12, T03.20, T03.26
  - **Files:** `lab/g1/scripts/searchrace/tests/persistence/*.test.cjs`
  - **Requirements:** SR-EVD-004, SR-EVD-005, SR-NFR-003
  - **Checks:** none of its own (exercises VC-N4 and VC-N12)
  - **Tests:** TP01, TP02, TP03, TP04, TP05, TP06, TP09
  - **Subtasks:**
    - [ ] T03.29.1 TP01 and TP03: delayed binding and console delivery. The barrier waits, status `complete`, no defect.
    - [ ] T03.29.2 TP02 and TP04: a dropped binding event and missing console lines. INSTRUMENTATION_DEFECT naming the missing numbers and the channel, with `persistence.timeout` and diagnostics for the binding case.
    - [ ] T03.29.3 TP05: an event after the freeze, counted in `postFreeze`, VC-N12 fails.
    - [ ] T03.29.4 TP06: a broken acknowledgement path with reconciled channels: `ackStatus: incomplete`, no `persistence.timeout`, `ack-diagnostic`, classification unchanged.
    - [ ] T03.29.5 TP09: a declared void does not stall the barrier. The run is INSTRUMENTATION_DEFECT only through `sequence-void`.
  - **Acceptance criteria:**
    - AC1: a delivery that arrives before the deadline never produces a defect.
    - AC2: a loss produces a defect that names the missing sequence numbers.
    - AC3: no test uses a fixed sleep to decide that delivery finished. Hook delays exist only to provoke a late delivery.
  - **Evidence expected:** test output.
  - **Estimate:** 60-90 min.
  - **Blocking / approval:** none.

- [ ] **T03.30 — Optional SHOULD tools before the source freeze: `seal-interrupted` and `claims-check`** `SHOULD` `DECISION`
  - **Activity:** G1-03
  - **Description:** If approved, implement the two optional operator tools under `tools/`. They are created in G1-03 because `tools/` is part of the fingerprint (Design 4.4), and no file may be created there after the source freeze at T03.32. (a) `seal-interrupted` seals an interrupted run directory with `captureStatus: interrupted`, writing only new files. The run stays FAILED_CAPTURE. (b) `claims-check` is a read-only checker of a claims register (SR-EVD-012). Each tool is decided separately (CD-3 and CD-16). A tool that is not authorized is omitted and no later task creates it.
  - **Depends on:** T03.09, T03.28, decisions CD-3 and CD-16
  - **Files:** `lab/g1/scripts/searchrace/tools/seal-interrupted.cjs`, `lab/g1/scripts/searchrace/tools/claims-check.cjs`, `lab/g1/scripts/searchrace/tests/tools.test.cjs`
  - **Requirements:** SR-EVD-009, SR-EVD-010, SR-EVD-012
  - **Checks:** none
  - **Tests:** none (the design assigns no test ID to these tools. TF07 covers the unsealed state)
  - **Subtasks:**
    - [ ] T03.30.1 `seal-interrupted` (only if CD-3 approves): create `diagnostics/interrupted-finalize.json` with create-only I/O, hash and seal with a new manifest name when an orphan manifest exists, refuse when a receipt exists.
    - [ ] T03.30.2 `claims-check` (only if CD-16 approves): for each claim with the fields listed in T05.06.2, check that every supporting artifact hash equals the recomputed hash, that the statement of what the evidence does not show is not empty, that a claim without support is marked unsupported, and that a causal claim cites the Guard OFF/ON comparison.
    - [ ] T03.30.3 Unit checks of each approved tool on synthetic inputs labeled `FIXTURE` (a copy of a run directory, a synthetic claims register).
  - **Acceptance criteria:**
    - AC1: `seal-interrupted` writes only new files, never edits an existing one and is never run automatically. The run it seals is still classified FAILED_CAPTURE.
    - AC2: `claims-check` writes no file and exits non-zero on any violation.
    - AC3: a tool that was not authorized does not exist at T03.32, and no later task creates it.
    - AC4: the sources of the approved tools are included in the source hashes recorded at the freeze (T03.32).
  - **Evidence expected:** source and unit check output. A demonstration of `seal-interrupted` on a copy and of `claims-check` on a synthetic register, if approved.
  - **Estimate:** 55-90 min. Basis: two small tools of about 80 lines each and their checks. SHOULD effort, shown separately in section 11.2.
  - **Blocking / approval:** not P0. It runs only for the tools that the human approves (CD-3, CD-16) before the freeze. Skipping it does not block the G1-03 gate.
- [ ] **T03.31 — Static hygiene inspection** `MUST`
  - **Activity:** G1-03
  - **Description:** Check that no code writes evidence outside `fsx.cjs`, that no dependency or `package.json` change was made, that the size budget of the fixture is reported, and that the baselines are unchanged.
  - **Depends on:** T03.26 to T03.29
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-NFR-008, SR-NFR-009
  - **Checks:** none
  - **Tests:** TI-INSPECT-1
  - **Subtasks:**
    - [ ] T03.31.1 Search the scripts for write calls and write flags outside `fsx.cjs`.
    - [ ] T03.31.2 Verify `package.json`, `package-lock.json` and `node_modules` additions: none.
    - [ ] T03.31.3 Verify the fixture size budget and that no secret or external URL exists.
  - **Acceptance criteria:**
    - AC1: no write call outside `fsx.cjs`.
    - AC2: no dependency was added and the package files are unchanged.
    - AC3: no secret and no outbound reference in sources or records.
  - **Evidence expected:** command output in the activity report.
  - **Estimate:** 20-30 min.
  - **Blocking / approval:** a finding blocks the gate until it is resolved.

- [ ] **T03.32 — Gate G1-03: report, source freeze and approval** `GATE`
  - **Activity:** G1-03
  - **Description:** Report the activity with real outputs, list the source hashes (the source freeze point for the fingerprint), re-estimate G1-04 to G1-06 from measured data, and wait for approval before G1-04.
  - **Depends on:** T03.31, T03.26 to T03.29
  - **Files:** none created in the repository.
  - **Requirements:** SR-EVD-009, SR-NFR-005
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T03.32.1 List every new file with its SHA-256 and the full test output.
    - [ ] T03.32.2 State the real time as measured or NOT MEASURED, with the source.
    - [ ] T03.32.3 Report the tool-test run time per run and the proposal for N.
    - [ ] T03.32.4 State findings, deviations from the design and open points.
  - **Acceptance criteria:**
    - AC1: all G1-03 tests pass, or each failure is reported as found.
    - AC2: hashes in the report match `sha256sum` output.
    - AC3: the human approval is recorded before T04.00.
    - AC4: the report states which optional tools of T03.30 exist, because after this gate no file may be created under `config/`, `fixture/`, `lib/`, `harness/`, `verifier/` or `tools/` (section 5).
  - **Evidence expected:** report text with real outputs.
  - **Estimate:** 20-30 min.
  - **Blocking / approval:** human approval of the G1-03 report.

---

## 8. G1-04 — Ejecución experimental

G0 time box: 45 minutes. Scope: calibration, FAIL, PASS and CONTROL executions, an explicit decision on ABLATION, repetitions, verification of every run, equivalence between profiles, a negative check on a real run, and evidence retention. Every run is real. Parameters are never changed after seeing an outcome. Timeouts may change only before the experimental batch starts, with a recorded reason, and only on timing measurements, never on FAIL, PASS or CONTROL outcomes.

- [ ] **T04.00 — Pre-start checks, source freeze and execution authorization** `GATE`
  - **Activity:** G1-04
  - **Description:** Confirm the G1-03 approval and the explicit authorization of G1-04, verify the baselines, record the hashes of the sources that the fingerprint covers, and verify that the repository evidence directory holds no run that was not produced by an authorized execution.
  - **Depends on:** T03.32, human authorization of G1-04 execution
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-FUN-015, SR-NFR-005
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T04.00.1 Record the authorization wording and the start timestamp.
    - [ ] T04.00.2 Verify R2, D4, G1-A01 and `package-lock.json` hashes, and the oracle reference file hash.
    - [ ] T04.00.3 List the SHA-256 of every source under `scripts/searchrace/` and compute the fingerprint (recorded as the freeze point).
    - [ ] T04.00.4 List `lab/g1/evidence/` and confirm it contains only the G1-A01 files.
  - **Acceptance criteria:**
    - AC1: all hashes match, and the source hashes equal those of the G1-03 gate report or each difference is approved.
    - AC2: `lab/g1/evidence/` contains only `chromium-smoke.png` and `chromium-smoke.zip`.
    - AC3: the working-tree state is recorded as found. No commit is made (CD-4).
  - **Evidence expected:** command output in the activity report.
  - **Estimate:** 10-15 min.
  - **Blocking / approval:** blocked until the human authorizes G1-04.

- [ ] **T04.01 — Calibration runs** `MUST`
  - **Activity:** G1-04
  - **Description:** Execute one real run per mandatory profile with purpose `calibration`, through the batch runner so that each run is verified automatically. Measure the wall time per run and per phase to inform N and the timeouts.
  - **Depends on:** T04.00
  - **Files:** run directories under `lab/g1/evidence/<runId>/`, manifests and receipts under `lab/g1/manifests/`, verification reports, a batch journal and record (all created by the tools)
  - **Requirements:** SR-FUN-013, SR-FUN-010, SR-FUN-011, SR-EVD-001, SR-EVD-008
  - **Checks:** none of its own
  - **Tests:** TR01
  - **Subtasks:**
    - [ ] T04.01.1 Run `run-batch` with the three mandatory profiles, `--n 1`, purpose `calibration`.
    - [ ] T04.01.2 Read run time and gate waits from `metadata.end`, and the verification classification of each run.
    - [ ] T04.01.3 Compute the proposal for N and the time estimate of the experimental batch, and record `nDecision` inputs.
  - **Acceptance criteria:**
    - AC1: three real runs exist, sealed and verified, and are retained whatever their classification.
    - AC2: a classification other than EXPECTED is reported as found. The cause is investigated and reported, and the expectation is not changed.
    - AC3: the run time is taken from recorded timestamps and is shown with its source.
    - AC4: calibration runs are listed separately and never counted as experimental outcomes.
  - **Evidence expected:** three sealed run directories with manifests, receipts and verification reports, plus the batch record. Retained as purpose `calibration`.
  - **Estimate:** 25-40 min. Basis: three runs plus verification and the analysis of timings.
  - **Blocking / approval:** if a calibration run is INVALID_PRECONDITION or FAILED_CAPTURE for a reason in the harness, stop and report.

- [ ] **T04.02 — Decision gate: N, ABLATION and batch order** `DECISION`
  - **Activity:** G1-04
  - **Description:** Present to the human the calibration results and the options for N (initial target 20 per mandatory profile, conditioned on the measured time), for the execution of ABLATION (H-8), and for the batch order (shuffled with a recorded seed, or interleaved). Nothing is assumed.
  - **Depends on:** T04.01
  - **Files:** none created. The decision is recorded in the report and in the batch record.
  - **Requirements:** SR-FUN-013, SR-FUN-016, SR-NFR-001
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T04.02.1 Prepare a short decision note with measured numbers.
    - [ ] T04.02.2 Record the decision wording, the value of N, whether ABLATION runs, the order and the seed.
  - **Acceptance criteria:**
    - AC1: the note states the measured run time and the estimated batch time, without presenting them as a guarantee.
    - AC2: ABLATION is run only if the human decides so, and the decision is recorded.
    - AC3: the chosen N and its reason are recorded.
  - **Evidence expected:** decision wording in the report and in the batch record.
  - **Estimate:** 10-15 min. Basis: preparing the note.
  - **Blocking / approval:** human decision. T04.03 does not start without it.

- [ ] **T04.03 — Experimental batch (FAIL, PASS, CONTROL, optional ABLATION)** `MUST`
  - **Activity:** G1-04
  - **Description:** Execute the batch with purpose `experiment`, the decided N per profile, the decided order and seed, and automatic verification of every run. All runs are kept.
  - **Depends on:** T04.02
  - **Files:** run directories, manifests, receipts, reports, batch journal and record, created by the tools
  - **Requirements:** SR-FUN-010, SR-FUN-011, SR-FUN-012, SR-FUN-013, SR-FUN-014, SR-FUN-015, SR-FUN-016, SR-NFR-002
  - **Checks:** none of its own (all verifier checks run on every run)
  - **Tests:** none of its own (TR03 is reported in T04.04)
  - **Subtasks:**
    - [ ] T04.03.1 Start the batch with the fingerprint reference computed at preflight.
    - [ ] T04.03.2 Monitor the journal. Do not retry, delete or rerun silently.
    - [ ] T04.03.3 Collect the batch exit code and the verification report of each run.
  - **Acceptance criteria:**
    - AC1: every planned run exists, sealed, with a valid verification report.
    - AC2: the batch exit code is reported as observed: 0 only if every planned run is EXPECTED.
    - AC3: a run that is not EXPECTED is retained and reported. A new run is allowed only through an explicit command and a new `runId`.
    - AC4: the order and the seed used are recorded.
  - **Evidence expected:** sealed run directories under `lab/g1/evidence/`, with manifests and receipts under `lab/g1/manifests/`, reports under `lab/g1/manifests/verification/` and batch records under `lab/g1/manifests/batches/`.
  - **Estimate:** 30-60 min of work, plus the wall time of the runs, which is not known before T04.01 (it is about N times the profile count times the measured run time).
  - **Blocking / approval:** an exit code other than 0 stops the activity for analysis and a human decision.

- [ ] **T04.04 — Batch verification review, equivalence and proportions** `MUST`
  - **Activity:** G1-04
  - **Description:** Run the batch-level verification, review the grouping by fingerprint, the equivalence between profiles, the counts per classification and the proportion EXPECTED per profile, and report the observed nondeterminism.
  - **Depends on:** T04.03
  - **Files:** a new batch-level verification report, created by `verify-batch`
  - **Requirements:** SR-FUN-013, SR-FUN-014, SR-FUN-015, SR-NFR-001
  - **Checks:** none of its own
  - **Tests:** TR03
  - **Subtasks:**
    - [ ] T04.04.1 Run `verify-batch` and keep the new report.
    - [ ] T04.04.2 Report counts per classification and per profile, with the proportion EXPECTED.
    - [ ] T04.04.3 Report equivalence: fingerprint groups and differing components.
    - [ ] T04.04.4 Report observed nondeterminism, for example the order in which B and the secondary request reached the server.
    - [ ] T04.04.5 State what the results do not show (Design 12.5 and 13.4).
  - **Acceptance criteria:**
    - AC1: the proportion is stated as, for example, "k of N runs EXPECTED" per profile. Nothing is rounded up or hidden.
    - AC2: a comparison with discrepancies is reported as not valid.
    - AC3: CONTROL ending correct together with FAIL ending incorrect supports only the limited statement of Design 12.5. No universal claim is made.
  - **Evidence expected:** the batch-level report (new file).
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** none.

- [ ] **T04.05 — Negative check on real runs** `MUST`
  - **Activity:** G1-04
  - **Description:** Verify that the verifier detects a deliberately wrong expectation on real sealed runs.
  - **Depends on:** T04.03
  - **Files:** new verification reports marked `negativeCheck: true`
  - **Requirements:** SR-FUN-014
  - **Checks:** none
  - **Tests:** TN01
  - **Subtasks:**
    - [ ] T04.05.1 Run `negative-check` on a FAIL run `--as PASS` and on a PASS run `--as FAIL`.
    - [ ] T04.05.2 Record the exit code and the report path.
  - **Acceptance criteria:**
    - AC1: the verifier reports UNEXPECTED for the wrong expectation and the command exits 0.
    - AC2: the negative reports are not counted as verifications of the run's own profile.
  - **Evidence expected:** two new report files.
  - **Estimate:** 15-25 min.
  - **Blocking / approval:** an exit code 8 blocks the gate (the verifier accepted a wrong expectation).

- [ ] **T04.06 — Evidence map G1-A02 to G1-A06 (H-5)** `MUST`
  - **Activity:** G1-04
  - **Description:** Create a new file that maps the G0 evidence identifiers G1-A02 to G1-A06 to runs, by `runId` and SHA-256. The representative run of each profile is chosen by a rule declared before looking at results.
  - **Depends on:** T04.04
  - **Files:** `lab/g1/manifests/G1-A-evidence-map-g1-04.<utc>.json` (new, create-only, naming subject to CD-6)
  - **Requirements:** SR-EVD-001, SR-EVD-009, SR-EVD-012, SR-EVD-013
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T04.06.1 Declare the selection rule: for each profile, the run with repetition index 1 of the first experimental batch, whatever its classification. If that run is not EXPECTED, this is reported as found.
    - [ ] T04.06.2 Map G1-A02 (FAIL run with the stale state), G1-A03 (PASS), G1-A04 (CONTROL with HTTP 429) to the receipt and manifest hashes and run identifiers.
    - [ ] T04.06.3 Map G1-A05 (StateCommit events) to `state-commits.jsonl` of those runs, and G1-A06 (HTTP events and observable order) to `network.jsonl`, `server-events.jsonl` and the trace, each with its SHA-256 from the manifest.
    - [ ] T04.06.4 Include the status of VC-N6 and VC-N10 of each referenced verification report (used later by T05.01).
  - **Acceptance criteria:**
    - AC1: every path and hash in the map equals the recomputed SHA-256 of the file.
    - AC2: the map states the selection rule and that all runs are retained.
    - AC3: the map is a new file and no earlier file changes.
  - **Evidence expected:** the map file with its SHA-256.
  - **Estimate:** 25-40 min.
  - **Blocking / approval:** none.

- [ ] **T04.07 — Retention check and size measurement (H-7)** `MUST`
  - **Activity:** G1-04
  - **Description:** Confirm that every run was retained, measure the size of the evidence, and prepare the decision on whether and when evidence goes into Git. No commit is made.
  - **Depends on:** T04.03
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-EVD-013, SR-NFR-005
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T04.07.1 Compare the planned runs with the directories present and with the journal.
    - [ ] T04.07.2 Measure the total size and the largest artifacts.
    - [ ] T04.07.3 Re-run the integrity verification of all sealed runs (new reports) and confirm the G1-A01 hashes.
  - **Acceptance criteria:**
    - AC1: every journaled run has its directory, and none was deleted or renamed.
    - AC2: the size is reported with the command output.
    - AC3: no file was staged or committed.
  - **Evidence expected:** command output and new verification reports.
  - **Estimate:** 15-25 min.
  - **Blocking / approval:** the decision on Git (CD-5) is a human decision after this report.

- [ ] **T04.08 — Real fault-injection records (SHOULD)** `SHOULD`
  - **Activity:** G1-04
  - **Description:** If approved, execute selected fault runs (for example the SIGTERM run of TF08) with purpose `fault-injection` in the repository evidence root, and retain them as records. They are never counted as experimental outcomes.
  - **Depends on:** T04.03
  - **Files:** run directories, manifests, receipts and reports of the fault runs
  - **Requirements:** SR-EVD-009, SR-EVD-010, SR-NFR-007
  - **Checks:** none
  - **Tests:** none of its own (TF08 and TS05 are owned by T03.28 and T03.16)
  - **Subtasks:**
    - [ ] T04.08.1 Run the approved faults with the hook and purpose `fault-injection`.
    - [ ] T04.08.2 Verify each run and record its classification.
  - **Acceptance criteria:**
    - AC1: each fault run is labeled with its purpose and the injected fault in its metadata.
    - AC2: the experiment counts exclude them.
  - **Evidence expected:** the retained fault runs.
  - **Estimate:** 25-40 min.
  - **Blocking / approval:** SHOULD. Runs only if the human approves it. Skipping it does not block the gate.

- [ ] **T04.09 — Gate G1-04: report and approval** `GATE`
  - **Activity:** G1-04
  - **Description:** Report the activity with real outputs and ask for approval before G1-05.
  - **Depends on:** T04.04 to T04.07
  - **Files:** none created in the repository.
  - **Requirements:** SR-NFR-001, SR-NFR-005
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T04.09.1 List the batch, its exit code, the counts per class and profile, and the evidence map hash.
    - [ ] T04.09.2 State the real time as measured or NOT MEASURED.
    - [ ] T04.09.3 State findings, incidents and open points.
  - **Acceptance criteria:**
    - AC1: every number in the report comes from a recorded file shown in the output.
    - AC2: results that are not as expected are reported as found.
    - AC3: the human approval is recorded before T05.00.
  - **Evidence expected:** report text with real outputs.
  - **Estimate:** 20-30 min.
  - **Blocking / approval:** human approval of the G1-04 report.

---

## 9. G1-05 — Normalización y comparación

G0 time box: 60 minutes. Scope by H-4 and Design 11.8: normalization of sealed evidence, causal alignment, preliminary identification of the first incorrect transition, the relation to the invariant, independent verification of the analysis, and the evidence G1-A07 and G1-A08. It is a laboratory procedure for this scenario. It does not implement or anticipate the general first-divergence engine of the product.

- [ ] **T05.00 — Pre-start checks and execution authorization** `GATE`
  - **Activity:** G1-05
  - **Description:** Confirm the G1-04 approval and the explicit authorization of G1-05, verify the baselines, and verify the designated runs and their verification reports.
  - **Depends on:** T04.09, human authorization of G1-05 execution
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-EVD-011
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T05.00.1 Record the authorization and the start timestamp.
    - [ ] T05.00.2 Re-verify baselines and the hashes of the designated runs' receipts, manifests and reports.
    - [ ] T05.00.3 Confirm `lab/g1/normalized/` does not exist yet or is empty of other work.
  - **Acceptance criteria:**
    - AC1: all hashes match the evidence map of T04.06.
    - AC2: the designated runs are sealed and their reports exist.
  - **Evidence expected:** command output in the activity report.
  - **Estimate:** 10-15 min.
  - **Blocking / approval:** blocked until the human authorizes G1-05.

- [ ] **T05.01 — Normalization of sealed raw events and eligibility** `MUST`
  - **Activity:** G1-05
  - **Description:** Implement the deterministic normalization `sr.norm/1` that reads only the sealed `app-events.jsonl` and `state-commits.jsonl` and the cited verification reports, writes to a new directory `lab/g1/normalized/<normalizationId>/`, and refuses ineligible input with exit 10.
  - **Depends on:** T05.00, T04.06
  - **Files:** `lab/g1/scripts/searchrace/analysis/normalize.cjs`, `tests/analysis-normalize.test.cjs`
  - **Requirements:** SR-EVD-011, SR-EVD-010
  - **Checks:** none
  - **Tests:** TA01, TA05
  - **Subtasks:**
    - [ ] T05.01.1 Eligibility: valid seal, valid report with primary class EXPECTED, and VC-N6 and VC-N10 with status `pass` in the cited report. Anything else exits 10 and writes nothing.
    - [ ] T05.01.2 Normalized fields and the reference `ref = { file, line, lineSha256 }` to each raw line.
    - [ ] T05.01.3 Recompute the hashes of the files read before using them and record the receipt and report hashes.
    - [ ] T05.01.4 Write with create-only I/O into the new directory. Raw files are never opened for writing.
  - **Acceptance criteria:**
    - AC1: normalizing twice gives identical content, and the raw files have the same hashes before and after (TA01).
    - AC2: an unsealed run, a run not EXPECTED, a hash mismatch, or a report without VC-N6 or VC-N10 as `pass` is refused with exit 10 and nothing is written (TA05).
    - AC3: the `lab/g1/normalized/` directory is separate from the raw evidence.
  - **Evidence expected:** source and test output (synthetic inputs labeled `FIXTURE`).
  - **Estimate:** 60-90 min.
  - **Blocking / approval:** none.

- [ ] **T05.02 — Causal alignment** `MUST`
  - **Activity:** G1-05
  - **Description:** Implement the alignment by the key `(label, stage, type)`, with a unique key per run and the causal predecessor required, comparing the B chain, then the A chain, with the secondary chain compared separately.
  - **Depends on:** T05.01
  - **Files:** `lab/g1/scripts/searchrace/analysis/first-transition.cjs`, `tests/analysis-align.test.cjs`
  - **Requirements:** SR-EVD-011, SR-EVD-012
  - **Checks:** none
  - **Tests:** TA02
  - **Subtasks:**
    - [ ] T05.02.1 Key uniqueness check. An ambiguous key exits 10.
    - [ ] T05.02.2 Causal predecessor check within each label chain, by sequence number.
    - [ ] T05.02.3 Carry `requestId` and `releaseId` into the normalized records so a reader can join them. The tool does not recompute the application, server and network correspondence, which is accredited by VC-N10 in the cited report.
  - **Acceptance criteria:**
    - AC1: alignment never uses timestamps.
    - AC2: an ambiguous key or a missing predecessor is refused with exit 10.
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-80 min.
  - **Blocking / approval:** none.

- [ ] **T05.03 — Invariant INV-1, first divergent decision and first incorrect transition** `MUST`
  - **Activity:** G1-05
  - **Description:** Implement INV-1 computed from the `request.issued` events, the first divergent decision between FAIL and each protected profile, the first incorrect state transition, and the output `first-transition.json` and `normalization-manifest.json`.
  - **Depends on:** T05.02
  - **Files:** `lab/g1/scripts/searchrace/analysis/first-transition.cjs`, `tests/analysis-inv.test.cjs`
  - **Requirements:** SR-EVD-012, SR-EVD-009
  - **Checks:** none
  - **Tests:** TA03, TA04
  - **Subtasks:**
    - [ ] T05.03.1 INV-1: a mutating commit must have `issueSeq >= latest`, with `latest` taken from the `request.issued` events. A disagreement with `latestIssuedSeq` is an analysis error.
    - [ ] T05.03.2 First divergent decision: the first aligned `decision` pair with a different outcome. A different `reason` for the same outcome is informational only.
    - [ ] T05.03.3 First incorrect transition: the first mutating commit that violates INV-1, with the first aligned commit where `stateAfter` differs as corroboration.
    - [ ] T05.03.4 Findings with `runId`, `requestId`, label, `seq`, `commitSeq`, `stateBefore`, `stateAfter`, `latest` and every `ref`. A `limits` block in the output.
  - **Acceptance criteria:**
    - AC1: on synthetic `FIXTURE` logs shaped like FAIL and like PASS, only the FAIL-shaped one violates INV-1 (TA03).
    - AC2: the first divergent decision is the decision for A, and a `reason` difference on B is informational (TA04).
    - AC3: the output keeps apart the first divergent decision, the first incorrect transition, the lab algorithm, and the product engine.
    - AC4: the output states what it does not show (no cause beyond the controlled comparison, no generalization).
  - **Evidence expected:** source and test output.
  - **Estimate:** 50-80 min.
  - **Blocking / approval:** none.

- [ ] **T05.04 — Independent verification of the analysis (`verify-analysis.cjs`)** `MUST`
  - **Activity:** G1-05
  - **Description:** Implement the tool that recomputes the analysis from the sealed raw files, compares it byte for byte with the stored output, re-reads the cited reports, and checks that every `ref` resolves to an existing raw line with the recorded SHA-256. The result is a new report.
  - **Depends on:** T05.03
  - **Files:** `lab/g1/scripts/searchrace/analysis/verify-analysis.cjs`, `tests/analysis-verify.test.cjs`
  - **Requirements:** SR-EVD-012, SR-EVD-009
  - **Checks:** none
  - **Tests:** none of its own (TA06 and TA07 run it on real sealed runs in T05.05)
  - **Subtasks:**
    - [ ] T05.04.1 Recompute and compare byte for byte.
    - [ ] T05.04.2 Resolve every `ref` against the raw file and its hash.
    - [ ] T05.04.3 Write a new report file.
  - **Acceptance criteria:**
    - AC1: on synthetic input the tool detects an altered output file and an altered raw line.
    - AC2: the tool never writes into the normalized or raw directories except its own new report.
  - **Evidence expected:** source and unit test output.
  - **Estimate:** 40-60 min.
  - **Blocking / approval:** none.

- [ ] **T05.05 — Run the analysis on the sealed runs** `MUST`
  - **Activity:** G1-05
  - **Description:** Run the normalization and the first-transition analysis on the designated FAIL, PASS and CONTROL runs, verify the analysis independently, and compare PASS with CONTROL.
  - **Depends on:** T05.04
  - **Files:** `lab/g1/normalized/<normalizationId>/` (outputs created by the tools), a new analysis verification report
  - **Requirements:** SR-EVD-011, SR-EVD-012, SR-FUN-005, SR-FUN-015
  - **Checks:** none
  - **Tests:** TA06, TA07, TA08
  - **Subtasks:**
    - [ ] T05.05.1 Run normalization and analysis on the three designated runs.
    - [ ] T05.05.2 Run the analysis again into a new directory and compare (TA06).
    - [ ] T05.05.3 Run `verify-analysis` and check every `ref` (TA07).
    - [ ] T05.05.4 Compare PASS and CONTROL: no divergence in the search chain and a status difference only in the secondary chain, without any state effect (TA08).
  - **Acceptance criteria:**
    - AC1: results are reported as found. The expected shape in Design 11.8 is a prediction. A different result is reported, not adjusted.
    - AC2: if a designated run is not eligible, the analysis stops with exit 10 and the human decides on another run. No run is substituted automatically.
    - AC3: re-running gives byte-identical content, and every reference resolves.
  - **Evidence expected:** `first-transition.json`, `normalization-manifest.json`, normalized events and the verification report, each with its SHA-256.
  - **Estimate:** 40-60 min.
  - **Blocking / approval:** an ineligible designated run needs a human decision.

- [ ] **T05.06 — Evidence map G1-A07 and G1-A08 and preliminary claims** `MUST`
  - **Activity:** G1-05
  - **Description:** Create a new map file for G1-A07 (normalization with references) and G1-A08 (first incorrect transition) that references the earlier map, and a preliminary claims register that cites runs and artifacts.
  - **Depends on:** T05.05, T04.06
  - **Files:** `lab/g1/manifests/G1-A-evidence-map-g1-05.<utc>.json`, `lab/g1/manifests/claims-register-prelim.<utc>.json` (new files, names subject to CD-6)
  - **Requirements:** SR-EVD-009, SR-EVD-012, SR-EVD-013
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T05.06.1 Map G1-A07 and G1-A08 to the normalization manifest and the first-transition output with SHA-256, and reference the G1-04 map by path and SHA-256.
    - [ ] T05.06.2 Preliminary claims, each with an identifier, text, type (observation, correlation or causal inference), supporting `runId`s and artifact hashes, and what the evidence does not show. A claim without supporting artifacts is marked unsupported.
    - [ ] T05.06.3 Record a claim of cause only where the Guard OFF/ON comparison under equivalent conditions supports it.
  - **Acceptance criteria:**
    - AC1: every path and hash is recomputed and equal.
    - AC2: a claim about HTTP 429 cites the CONTROL runs and states its limits (this fixture, these conditions, N runs).
    - AC3: no earlier file changes.
  - **Evidence expected:** the two new files with SHA-256.
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** none.

- [ ] **T05.07 — Gate G1-05: report and approval** `GATE`
  - **Activity:** G1-05
  - **Description:** Report the activity with real outputs and ask for approval before G1-06.
  - **Depends on:** T05.05, T05.06
  - **Files:** none created in the repository.
  - **Requirements:** SR-EVD-011, SR-EVD-012
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T05.07.1 List outputs, hashes and findings.
    - [ ] T05.07.2 State the real time as measured or NOT MEASURED.
  - **Acceptance criteria:**
    - AC1: every statement comes from a file shown in the output.
    - AC2: the human approval is recorded before T06.00.
  - **Evidence expected:** report text with real outputs.
  - **Estimate:** 15-25 min.
  - **Blocking / approval:** human approval of the G1-05 report.

---

## 10. G1-06 — Reproducibilidad y documentación

G0 time box: 45 minutes. Scope: a full repetition of the matrix at least twice, final verification, integrity and traceability of G1-A01 to G1-A10, the results report with limitations, and the evaluation of the PASS and NO-GO criteria of G0.

**Execution order.** The task identifiers are stable and are not renumbered. The tasks of this section are listed in execution order, which is not the numeric order of the last ones: T06.00, T06.01, T06.02, T06.03, T06.06 (time record), T06.05 (results report), T06.04 (final map), T06.07. The reasons are logical. The final map records the SHA-256 of the results report, so the report must exist first. The report states the time recorded so far, so the time record must be established before the report. The final map never records its own hash, and the report never records a hash of the map (section 5.1).

- [ ] **T06.00 — Pre-start checks and execution authorization** `GATE`
  - **Activity:** G1-06
  - **Description:** Confirm the G1-05 approval and the explicit authorization of G1-06, and verify baselines and the source freeze.
  - **Depends on:** T05.07, human authorization of G1-06 execution
  - **Files:** none created.
  - **Requirements:** SR-EVD-010, SR-FUN-015
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.00.1 Record the authorization and the start timestamp.
    - [ ] T06.00.2 Verify baselines and the source hashes against the G1-03 freeze. A difference is reported and not hidden.
  - **Acceptance criteria:**
    - AC1: all hashes match, or each difference is explained and approved.
  - **Evidence expected:** command output in the activity report.
  - **Estimate:** 10-15 min.
  - **Blocking / approval:** blocked until the human authorizes G1-06.

- [ ] **T06.01 — Repeat the full matrix at least twice** `MUST`
  - **Activity:** G1-06
  - **Description:** Execute at least two further complete batches of the matrix (FAIL, PASS, CONTROL, and ABLATION if it was decided in T04.02), purpose `experiment`, new run identifiers, automatic verification, using the decided N.
  - **Depends on:** T06.00, T04.02
  - **Files:** run directories, manifests, receipts, reports and batch records, created by the tools
  - **Requirements:** SR-FUN-013, SR-FUN-015, SR-NFR-001, SR-NFR-002
  - **Checks:** none of its own
  - **Tests:** none of its own
  - **Subtasks:**
    - [ ] T06.01.1 Run the first repetition batch and collect its exit code.
    - [ ] T06.01.2 Run the second repetition batch and collect its exit code.
    - [ ] T06.01.3 Confirm that the fingerprint group is the same as in G1-04, or report the difference.
  - **Acceptance criteria:**
    - AC1: at least two batches exist beyond the G1-04 batch, each with every planned run sealed and verified (CD-7 states how the G0 requirement of two repetitions is counted).
    - AC2: results are reported as found. No parameter changes between batches.
    - AC3: all runs are retained.
  - **Evidence expected:** sealed runs, reports and batch records.
  - **Estimate:** 45-90 min of work, plus run wall time (about 2 times N times profile count times the measured run time).
  - **Blocking / approval:** an exit code other than 0 stops for analysis and a human decision.

- [ ] **T06.02 — Aggregate verification and integrity re-check** `MUST`
  - **Activity:** G1-06
  - **Description:** Re-verify every sealed run (new reports), verify the batches, compare the proportions across batches, and confirm that the G1-A01 artifacts and the lockfile are unchanged.
  - **Depends on:** T06.01
  - **Files:** new verification and batch reports
  - **Requirements:** SR-NFR-001, SR-NFR-005, SR-EVD-009, SR-FUN-015
  - **Checks:** none of its own
  - **Tests:** none of its own
  - **Subtasks:**
    - [ ] T06.02.1 Verify every run again and keep the new reports. Report `source-drift` findings, if any.
    - [ ] T06.02.2 Compare the proportion EXPECTED per profile across all batches.
    - [ ] T06.02.3 Verify the G1-A01 hashes, the lockfile and the oracle reference file.
  - **Acceptance criteria:**
    - AC1: zero integrity inconsistencies, or each one reported.
    - AC2: the proportions are reported as observed, with N per batch.
    - AC3: earlier reports are not edited.
  - **Evidence expected:** new reports.
  - **Estimate:** 40-60 min.
  - **Blocking / approval:** none.

- [ ] **T06.03 — Final claims register** `MUST`
  - **Activity:** G1-06
  - **Description:** Create the final claims register as a new file that references the preliminary one. It is created before the results report and before the final map and never records the hash of either. If the optional claims checker exists (T03.30, created before the source freeze), run it on the register. If it does not exist, review the register by hand against the same rules and record that the checker was omitted.
  - **Depends on:** T05.06, T06.02
  - **Files:** `lab/g1/manifests/claims-register.<utc>.json` (new)
  - **Requirements:** SR-EVD-012, SR-EVD-009
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.03.1 Final claims with supporting runs and artifact hashes, and what the evidence does not show.
    - [ ] T06.03.2 Mark claims without support as unsupported.
    - [ ] T06.03.3 Run `claims-check` if T03.30 delivered it. Otherwise review the register by hand against the rules of T03.30.2 and record the omission.
  - **Acceptance criteria:**
    - AC1: every hash in the register equals the recomputed hash.
    - AC2: the claim on HTTP 429 states its limits and makes no universal claim.
    - AC3: the earlier register is not edited.
    - AC4: the register does not contain the hash of the results report or of the final map, which do not exist yet.
    - AC5: no file under `tools/` or any other frozen directory is created or changed in this task.
  - **Evidence expected:** the register with its SHA-256, and the checker output if the checker exists.
  - **Estimate:** 30-45 min. Basis: the register and its review. The checker is SHOULD effort and is estimated in T03.30.
  - **Blocking / approval:** the checker was decided before T03.30 (CD-16). Its omission does not block the gate.

- [ ] **T06.06 — Real-time record before the report** `DECISION`
  - **Activity:** G1-06
  - **Description:** Before the results report is produced, establish with the human the real time recorded so far for G1-01 to G1-06, only from a reliable record (for example a timesheet, or the timestamps of the activity reports, as the human confirms). Keep two things apart: (a) the partial time recorded up to this point, per activity, and (b) the total, which can only be determined at closure (T06.07), because T06.05, T06.04 and T06.07 still take time. G1-01 belongs to the G1 budget (45 minutes in G0) and is included. Any activity without a reliable record is NOT MEASURED. No hour is estimated, rounded up or inferred.
  - **Depends on:** T06.03, a time record supplied by the human
  - **Files:** none created. The established values are written into the results report (T06.05) as "recorded up to this point".
  - **Requirements:** SR-NFR-001
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.06.1 Ask the human for the record of each activity G1-01 to G1-06, with its source.
    - [ ] T06.06.2 Write one line per activity: the measured value with its source, or NOT MEASURED.
    - [ ] T06.06.3 State a partial sum only if every component in it is measured. Otherwise write "NOT MEASURED (partial: <components that are measured>)".
    - [ ] T06.06.4 State that the total at closure is determined in T06.07 from the same sources, and that it is not stored in the results report.
  - **Acceptance criteria:**
    - AC1: no time value appears without a stated source.
    - AC2: G1-01 appears in the record, as measured or as NOT MEASURED.
    - AC3: partial time and total are not mixed. The total is not computed here.
    - AC4: no comparison with the six hours is made here.
  - **Evidence expected:** the statement of values and sources, delivered to the human and copied into the results report.
  - **Estimate:** 15-20 min. Basis: collecting and writing the record.
  - **Blocking / approval:** the human supplies the record or accepts NOT MEASURED. T06.05 does not start without it.

- [ ] **T06.05 — Results report with limitations (G1-A10)** `MUST`
  - **Activity:** G1-06
  - **Description:** Write the results report: runs per profile and batch with counts by class, measured run durations, the time recorded up to this point (T06.06), incidents and deviations, the limitations, the trace ZIP outcome, and the statement that SHA-256 verifies integrity only. It is produced before the final map. It records the hashes of artifacts that already exist (earlier maps, the claims register, verification reports) and does not record the hash of the final map, which does not exist yet. It is not edited after it is created.
  - **Depends on:** T06.02, T06.03, T06.06
  - **Files:** `lab/g1/manifests/G1-A10-results-report.<utc>.md` (new, location subject to CD-6)
  - **Requirements:** SR-EVD-012, SR-NFR-001
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.05.1 Results as observed, with the files they come from.
    - [ ] T06.05.2 Durations: per-run times from recorded timestamps, and the time recorded up to this point as established in T06.06, with G1-01 as measured or NOT MEASURED.
    - [ ] T06.05.3 Limitations: artificial holds and controlled data, one environment, the claims limited by Design 12.5 and 13.4, and the nondeterminism observed.
    - [ ] T06.05.4 State that the time is partial, and that the total at closure is determined in T06.07 and is not in this report.
  - **Acceptance criteria:**
    - AC1: every number is traceable to a recorded file.
    - AC2: nothing in the report is fabricated, estimated as a result, or generalized.
    - AC3: the report does not contain the hash of the final map and does not refer to any artifact that does not exist yet.
    - AC4: the time values are labeled partial, with their sources, and none of them is a total.
  - **Evidence expected:** the report with its SHA-256.
  - **Estimate:** 60-90 min.
  - **Blocking / approval:** none.

- [ ] **T06.04 — Final evidence map G1-A01 to G1-A10 and hashes (G1-A09)** `MUST`
  - **Activity:** G1-06
  - **Description:** After the results report exists, create the final map as a new file: G1-A01 (existing environment manifest, verified unchanged) through G1-A10, each with run identifiers, paths and recomputed SHA-256, referencing the earlier maps. The report (G1-A10) is recorded by its SHA-256. The map never records its own hash. The hash of the map is stated only in the gate report of T06.07, which is delivered to the human.
  - **Depends on:** T04.06, T05.06, T06.02, T06.03, T06.05
  - **Files:** `lab/g1/manifests/G1-A-evidence-map-final.<utc>.json` (new, subject to CD-6)
  - **Requirements:** SR-EVD-009, SR-EVD-012, SR-EVD-013
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.04.1 Map A01 to A10. A09 lists the hashes of the artifacts, manifests, receipts, the normalization manifest and the results report, and not the hash of the map itself.
    - [ ] T06.04.2 Recompute every hash and compare it with the recorded value.
    - [ ] T06.04.3 Check the map against the artifact order of section 5.1: only artifacts created earlier are referenced.
  - **Acceptance criteria:**
    - AC1: every referenced hash is recomputed and equal, including the hash of the results report.
    - AC2: any identifier without evidence is shown as missing, not filled in.
    - AC3: the map contains no hash of itself, and the report contains no hash of the map.
  - **Evidence expected:** the final map with its SHA-256, stated in the T06.07 report.
  - **Estimate:** 30-45 min.
  - **Blocking / approval:** none.

- [ ] **T06.07 — Gate G1-06: PASS and NO-GO evaluation, total time and closure** `GATE`
  - **Activity:** G1-06
  - **Description:** Evaluate each PASS and NO-GO criterion of the G0 plan against the recorded evidence, determine the total real time of G1 at closure, propose an outcome to the human, and stop. Per G0 14.10, an inconclusive result is not declared PASS and goes to the human. G2 is not authorized by this task. G0 and its six hours are not modified.
  - **Depends on:** T06.04, T06.05, T06.06
  - **Files:** none created in the repository. The evaluation is delivered to the human.
  - **Requirements:** SR-NFR-001, SR-EVD-012
  - **Checks:** none
  - **Tests:** none
  - **Subtasks:**
    - [ ] T06.07.1 Fill the table of the 12 PASS criteria, the repetition criterion and the six NO-GO conditions with evidence references.
    - [ ] T06.07.2 State the outcome as PASS, PASS with the trace ZIP excluded, NO-GO or inconclusive, as a proposal.
    - [ ] T06.07.3 Determine the total real time of G1-01 to G1-06 at closure from the sources of T06.06 and the time spent since. If any activity has no reliable record, the total is NOT MEASURED, with the measured components listed. State the deviation from the six hours of G0 as it stands. Do not declare the time criterion met.
    - [ ] T06.07.4 State the SHA-256 of the final map and of the results report.
  - **Acceptance criteria:**
    - AC1: each criterion shows its evidence, or is shown as not met or not measurable.
    - AC2: no outcome is declared by the agent. The human decides.
    - AC3: if the trace ZIP could not be inspected, the proposal says so and does not apply the G0 14.9 exception without a formal decision (CD-8).
    - AC4: the total time includes G1-01 and is either computed from reliable records for every activity or stated as NOT MEASURED. No hour is invented, and the deviation from G0 stays recorded (CD-9 remains open).
    - AC5: the report states the SHA-256 of the final map.
  - **Evidence expected:** the evaluation table and the time statement in the report to the human.
  - **Estimate:** 25-40 min.
  - **Blocking / approval:** the G1 result needs the human decision.

---

## 11. Estimates and risk against the G0 baseline

### 11.1 Four separate quantities

| Quantity | Value |
|---|---|
| 1. Time approved in G0 | G1-01 45 min (completed), G1-02 75 min, G1-03 90 min, G1-04 45 min, G1-05 60 min, G1-06 45 min. Total 360 min (6 h). The activities planned here (G1-02 to G1-06) have 315 min. The G1 budget includes G1-01 and is evaluated as a whole at closure. |
| 2. Real time recorded | **NOT MEASURED** for every activity of G1, G1-01 included. No reliable time record exists. A partial record is established with the human in T06.06, before the results report is produced. The total can only be determined at closure (T06.07). No hour is invented. |
| 3. Technical estimate of the pending tasks | The table below. Not measured. Re-estimated with real data at T02.10 and at each gate. |
| 4. Deviation and risk | Section 11.3. |

### 11.2 Technical estimate by activity

| Activity | G0 approved (min) | Real time | Tasks | Subtasks | Estimate, all tasks (min) | Of which SHOULD (min) | Estimate without SHOULD (min) | Without SHOULD against G0 |
|---|---|---|---|---|---|---|---|---|
| G1-01 | 45 | NOT MEASURED | completed, outside this plan | - | not estimated | - | - | - |
| G1-02 | 75 | NOT MEASURED | 11 | 45 | 315-485 | 0-0 | 315-485 | 4.2x-6.5x |
| G1-03 | 90 | NOT MEASURED | 33 | 138 | 1695-2610 | 55-90 | 1640-2520 | 18.2x-28.0x |
| G1-04 | 45 | NOT MEASURED | 10 | 31 | 205-335 | 25-40 | 180-295 | 4.0x-6.6x |
| G1-05 | 60 | NOT MEASURED | 8 | 26 | 295-455 | 0-0 | 295-455 | 4.9x-7.6x |
| G1-06 | 45 | NOT MEASURED | 8 | 26 | 255-405 | 0-0 | 255-405 | 5.7x-9.0x |
| **Total G1-02 to G1-06** | **315** | **NOT MEASURED** | **70** | **266** | **2765-4290** | **80-130** | **2685-4160** | **8.5x-13.2x** |
| **Whole G1, G1-01 to G1-06** | **360** | **NOT MEASURED** | **70** | **266** | **2765-4290** | **80-130** | **2685-4160** | **7.5x-11.6x** |

In hours, the estimate without SHOULD tasks is about 45 to 69 h, against 5.25 h approved for these five activities (6 h with G1-01). The row of the whole G1 budget compares only the estimate of the pending tasks with the 360 minutes of G0. G1-01 is shown with its G0 time and NOT MEASURED real time. No estimate and no real hour is made up for it.

The estimate of each task is in its own entry, with its basis. Sums are computed from those entries. They are ranges of effort in minutes. They exclude the waiting time for human review and approval, and they exclude the wall time of experimental runs, which depends on a run time that is not known until T04.01. The G0 column is shown for comparison only. No estimate was adjusted to reach 360 minutes.

### 11.3 Deviation and risk

- **The plan exceeds the G0 budget by a large factor on the present estimate** (see the table). The approved design contains 41 checks, 110 tests, a harness, a verifier, a batch runner, an independent oracle, an evidence lifecycle with seal states, a persistence barrier, a ZIP reader and an analysis step. Those items are the drivers. G1-03 carries most of the effort.
- Criterion 12 of the G0 PASS list (the six-hour limit) is therefore at risk on the present estimate. This document does not hide it, does not tune the estimates, and does not reduce the approved scope to fit.
- The estimates are not measured. They may be too high or too low. The first measured data comes from G1-02. T02.10 requires a re-estimate of G1-03 to G1-06 with those data, delivered to the human before G1-03 starts.
- The wall time of the experimental runs (G1-04 and G1-06) is unknown. It will be known after T04.01.
- Items that are SHOULD (T03.30, which covers `seal-interrupted` and `claims-check`, and T04.08) are shown separately, so a reader can see the effort of the approved optional work. The effort of the claims checker is in T03.30 and not in T06.03, because the checker must exist before the source freeze.
- G1-01 is part of the G1 budget. It is completed, its real time is NOT MEASURED, and this plan makes no estimate for it. The evaluation of the whole budget at closure includes it.
- This document does not change the six hours of G0, does not declare the time criterion met, and does not modify G0. The deviation shown above stays recorded. CD-9 remains pending.

### 11.4 Management decision proposed for Chat 15 (not approved)

The scope is not changed. The decision concerns the time frame of the gate. Options:

1. Approve a revised G1 time frame, by activity, after the re-estimate of T02.10, and keep the same PASS and NO-GO criteria. This keeps the whole approved scope.
2. Keep six hours as a hard limit and decide explicitly, with the human, how to treat criterion 12 and which activity gates are reached. That is a scope and gate decision and is outside this document.
3. Authorize G1-02 only, measure it, and decide the frame for G1-03 to G1-06 with measured data.

The recommendation of this plan is option 3 followed by option 1, because it uses a real measurement before committing to a frame. The decision belongs to the project owner.

---

## 12. Conditioned future decisions

These decisions are not taken here. Approved policies (H-1 to H-14) are not repeated. Each entry says when the decision is needed.

| ID | Decision | Needed before | Related | Returns to Chat 15 |
|---|---|---|---|---|
| CD-1 | Value of N per profile, after calibration (initial target 20) | T04.03 | SR-FUN-013, H-3 | no |
| CD-2 | Whether ABLATION runs in G1-04 and G1-06 | T04.03 | H-8, SR-FUN-016 | no |
| CD-3 | Whether `seal-interrupted` is implemented (SHOULD, not P0). It must be decided before T03.30, so that it exists, if at all, before the source freeze | T03.30 | H-10 | no |
| CD-4 | Whether to create a commit of the sources before experimental runs. Without a commit, the manifests record the working tree as not clean. No commit is authorized by this plan. | T04.00 | H-7, SR-EVD-008 | yes |
| CD-5 | Whether and when evidence goes into Git, after sizes are measured | T04.07 report | H-7 | yes |
| CD-6 | Names and locations of the new record files in `lab/g1/manifests/` that the design does not fix: the assumption validation record, the evidence maps, the claims registers and the results report (the design fixes only manifests, receipts, verification reports, batch records and `oracle-reference.json`) | T03.01 | structure steering | no |
| CD-7 | How the G0 criterion "repeat the full matrix at least twice" is counted. This plan assumes two further batches in G1-06 beyond the G1-04 batch (the conservative reading). | T06.01 | G0 14.7 | yes |
| CD-8 | If V1 or V2 fails, or a trace cannot be inspected: no silent fallback applies (H-6). Options include fixing the reader, changing the capture options, or a formal baseline decision, which would include whether the G0 outcome "PASS with the trace ZIP excluded" may be used. | T03.01 | H-6, SR-FUN-011 | yes |
| CD-9 | Time frame of the gate against the technical estimate (section 11.4) | T02.10 | H-3 | yes |
| CD-10 | Interpretation of H-11: this plan implements only the `strict` policy value and refuses `permissive`. Test TO04b (permissive policy) is therefore conditional and inactive. | T03.07 | H-11 | no |
| CD-11 | Order and seed of the experimental batch (shuffled with a recorded seed is proposed) | T04.03 | SR-NFR-002 | no |
| CD-12 | If an earlier operational breakdown that was formally approved appears, it is reconciled before G1-03 starts | T03.00 | H-2 | yes |
| CD-13 | Source of the real-time record for G1-01 to G1-06. A partial record is established before the results report. The total is determined at closure | T06.06 | H-3 | yes |
| CD-14 | If V3 shows that Chromium makes requests of its own to non-local hosts, what launch arguments or policy to apply | T03.11 | SR-NFR-006, SR-NFR-009 | no |
| CD-15 | Whether the real fault-injection records of T04.08 are produced | T04.08 | SR-EVD-010 | no |
| CD-16 | Whether the claims checker (SHOULD) is implemented. It must be decided before T03.30, so that it exists, if at all, before the source freeze | T03.30 | SR-EVD-012 | no |
| CD-17 | Whether TI01 may include one ABLATION run with purpose `tool-test` in G1-03 to validate the ABLATION support, or whether H-8 (do not assume the effective execution of ABLATION) excludes any ABLATION run before T04.02. The plan keeps the `tool-test` run and does not decide this. If the human excludes it, TI01 covers FAIL, PASS and CONTROL only | T03.26 | H-8, SR-FUN-016 | yes |

---

## 13. Coverage

The tables in 13.3 to 13.5 are generated from the task entries of this document and checked against Requirements R2 and Design D4.

### 13.1 Mandatory profiles

| Profile | Registry and expectation | Oracle and outcome checks | Functional and integration | Experimental runs | Analysis |
|---|---|---|---|---|---|
| FAIL (Guard OFF, secondary 429, final `kiro`) | T02.01 | T03.07, T03.22 | T03.26 (TI01) | T04.01, T04.03, T06.01 | T05.05 |
| PASS (Guard ON, secondary 200, final `kiroween`) | T02.01 | T03.07, T03.22 | T03.26 (TI01) | T04.01, T04.03, T06.01 | T05.05 |
| CONTROL (Guard ON, secondary 429, final `kiroween`) | T02.01 | T03.07, T03.22 | T03.26 (TI01) | T04.01, T04.03, T06.01 | T05.05 |
| ABLATION (SHOULD; Guard OFF, secondary 200, final `kiro`) | T02.01 | T03.07, T03.22 | T03.26 (TI01, `tool-test` only, CD-17) | only if CD-2 decides it | only if run |

### 13.2 Proofs P1 to P5

| Proof | Page and server support | Gate implementation | Recomputed by the verifier | Tests |
|---|---|---|---|---|
| P1 B reached the browser | T02.08 (`response.sent`) | T03.10 (network arrival) | VC-P6 (T03.21) | TF01, TI01, TI02 |
| P2 B processed by the application | T02.05 (`response.processed`) | T03.10 | VC-P6 | TU11, TI01 |
| P3 B accepted | T02.05 (`decision`, StateCommit `accepted`) | T03.10 | VC-P6, VC-N6 | TU10, TI01 |
| P4 B produced an effective state change | T02.05 (`mutated: true`) | T03.10 | VC-P6, VC-N7, VC-N8 | TU10, TU17 |
| P5 the DOM shows B, by event and Playwright observation | T02.05 (`dom.updated`), T02.04 (`#results` attributes) | T03.10, T03.13 (`dom.observed`) | VC-P6, VC-N9 | TF02, TI04 |
| Release of A only after P1 to P5; A's response chain after `appHighWater` | T02.08 | T03.10 | VC-P7 (T03.21) | TU11, TF05 |

### 13.3 Tests of Design D4

| Test | Area | Level | Owner task | Activity |
|---|---|---|---|---|
| TU01 | Profiles | unit | T02.01 | G1-02 |
| TU02 | Functional | unit (page script under Node) | T02.04 | G1-02 |
| TU03 | Functional | unit (in-process) | T02.08 | G1-02 |
| TU04 | Secondary | unit | T02.08 | G1-02 |
| TU05 | Events | unit | T02.03 | G1-02 |
| TU06 | Events | unit | T02.03 | G1-02 |
| TU07 | Evidence | unit | T03.03 | G1-03 |
| TU08 | Evidence | unit | T03.09 | G1-03 |
| TU09 | Verifier | unit | T03.14 | G1-03 |
| TU10 | StateCommit | unit | T03.19 | G1-03 |
| TU11 | Gates | unit | T03.21 | G1-03 |
| TU12 | Trace | unit | T03.06 | G1-03 |
| TU13 | Exit codes | unit | T03.02 | G1-03 |
| TU14 | Negative | unit | T03.14 | G1-03 |
| TU15 | Environment | unit | T03.04 | G1-03 |
| TU16 | Equivalence | unit | T03.05 | G1-03 |
| TI01 | Profiles | integration (real browser) | T03.26 | G1-03 |
| TI02 | Trace | integration | T03.26 | G1-03 |
| TI03 | Channels | integration | T03.26 | G1-03 |
| TI04 | DOM | integration | T03.26 | G1-03 |
| TI05 | Screenshots | integration | T03.26 | G1-03 |
| TI06 | Network | integration | T03.26 | G1-03 |
| TI07 | Portability | integration | T03.26 | G1-03 |
| TI08 | Isolation | integration | T03.26 | G1-03 |
| TI09 | Independence | integration | T03.26 | G1-03 |
| TI-INSPECT-1 | Evidence | inspection | T03.31 | G1-03 |
| TF01 | Gates | fault | T03.27 | G1-03 |
| TF02 | Gates | fault | T03.27 | G1-03 |
| TF03 | Instrumentation | fault | T03.27 | G1-03 |
| TF04 | Secondary | fault | T03.27 | G1-03 |
| TF05 | Gates | fault | T03.27 | G1-03 |
| TF06 | Instrumentation | fault | T03.27 | G1-03 |
| TF07 | Capture | fault | T03.28 | G1-03 |
| TF08 | Capture | fault | T03.28 | G1-03 |
| TF09 | Capture | fault | T03.28 | G1-03 |
| TF10 | Integrity | fault | T03.28 | G1-03 |
| TF11 | Precedence | fault | T03.28 | G1-03 |
| TF12 | Refusal | fault | T03.28 | G1-03 |
| TF13 | Refusal | fault | T03.28 | G1-03 |
| TF14 | Refusal | fault | T03.28 | G1-03 |
| TF15 | Equivalence | fault | T03.28 | G1-03 |
| TN01 | Negative (real) | real | T04.05 | G1-04 |
| TR01 | Reproducibility | real | T04.01 | G1-04 |
| TR02 | Reproducibility | integration | T03.25 | G1-03 |
| TR03 | Reproducibility | real | T04.04 | G1-04 |
| TU17 | Numbering | unit | T02.05 | G1-02 |
| TU18 | Numbering | unit | T02.05 | G1-02 |
| TI-INSPECT-2 | Numbering | inspection | T02.05 | G1-02 |
| TS01 | Seal state | unit | T03.15 | G1-03 |
| TS02 | Seal state | unit | T03.15 | G1-03 |
| TS03 | Seal state | unit | T03.15 | G1-03 |
| TS04 | Seal state | unit and integration | T03.15 | G1-03 |
| TS05 | Seal state | unit and real | T03.16 | G1-03 |
| TS06 | Seal state | unit | T03.15 | G1-03 |
| TB01 | Batch | integration | T03.24 | G1-03 |
| TB02 | Batch | integration | T03.24 | G1-03 |
| TB03 | Batch | integration | T03.24 | G1-03 |
| TB04 | Batch | integration | T03.24 | G1-03 |
| TB05 | Batch | integration | T03.24 | G1-03 |
| TB06 | Batch | integration | T03.25 | G1-03 |
| TB07 | Batch | integration | T03.25 | G1-03 |
| TB08 | Batch | integration | T03.25 | G1-03 |
| TB09 | Batch | integration | T03.23 | G1-03 |
| TB10 | Batch | integration | T03.24 | G1-03 |
| TB11 | Batch | integration | T03.24 | G1-03 |
| TB12 | Batch | integration | T03.25 | G1-03 |
| TP01 | Persistence | integration | T03.29 | G1-03 |
| TP02 | Persistence | integration | T03.29 | G1-03 |
| TP03 | Persistence | integration | T03.29 | G1-03 |
| TP04 | Persistence | integration | T03.29 | G1-03 |
| TP05 | Persistence | integration | T03.29 | G1-03 |
| TP06 | Persistence | integration | T03.29 | G1-03 |
| TP07 | Persistence | unit and integration | T03.08 | G1-03 |
| TO01 | Oracle | unit | T03.07 | G1-03 |
| TO02 | Oracle | unit | T03.07 | G1-03 |
| TO03 | Oracle | unit | T03.07 | G1-03 |
| TO04a | Oracle | unit | T03.07 | G1-03 |
| TO04b | Oracle | unit | none (conditional) | see below |
| TO05 | Oracle | unit | T03.07 | G1-03 |
| TO06 | Oracle | unit | T03.14 | G1-03 |
| TO07 | Oracle | unit | T03.14 | G1-03 |
| TO08 | Oracle | integration | T03.26 | G1-03 |
| TC01 | Trace | unit and fault | T03.06 | G1-03 |
| TC02 | Trace | unit | T03.06 | G1-03 |
| TC03 | Trace | unit | T03.06 | G1-03 |
| TC04 | Trace | integration | T03.17 | G1-03 |
| TC05 | Trace | unit | T03.20 | G1-03 |
| TC06 | Trace | unit | T03.06 | G1-03 |
| TA01 | Analysis | unit | T05.01 | G1-05 |
| TA02 | Analysis | unit | T05.02 | G1-05 |
| TA03 | Analysis | unit | T05.03 | G1-05 |
| TA04 | Analysis | unit | T05.03 | G1-05 |
| TA05 | Analysis | unit | T05.01 | G1-05 |
| TA06 | Analysis | integration | T05.05 | G1-05 |
| TA07 | Analysis | integration | T05.05 | G1-05 |
| TA08 | Analysis | integration | T05.05 | G1-05 |
| TU19 | Fingerprint | unit | T03.05 | G1-03 |
| TU20 | Fingerprint | unit | T03.05 | G1-03 |
| TU21 | Numbering | unit | T02.05 | G1-02 |
| TU22 | Numbering | unit | T02.05 | G1-02 |
| TU23 | Numbering | unit | T02.05 | G1-02 |
| TU24 | Numbering | unit | T02.06 | G1-02 |
| TP09 | Persistence | integration | T03.29 | G1-03 |
| TF16 | Instrumentation | fault | T03.27 | G1-03 |
| TB13 | Batch | integration | T03.25 | G1-03 |
| TB14 | Batch | integration | T03.25 | G1-03 |
| TB15 | Batch | integration | T03.25 | G1-03 |
| TB16 | Batch | integration | T03.25 | G1-03 |
| TO09 | Oracle | unit | T03.07 | G1-03 |
| TO10 | Oracle | unit | T03.07 | G1-03 |

Tests of Design D4: 110. Assigned to exactly one task: 109. Conditional with a justification: 1.

- **TO04b:** Conditional and inactive. H-11 approved the STRICT policy. TO04b tests the permissive alternative, which is not implemented (T03.07.5, CD-10). It is reinstated, with the permissive branch, only if H-11 is changed through a new approved reference file.

A test is owned by the task that writes it and first passes it. Some tests are exercised again later (for example TS05 with a real SIGTERM run in T04.08, and TU22 with its verifier half in T03.18). Those later uses are recorded in the owning or exercising task and never replace the owner. No test result exists yet. Every status is pending.

### 13.4 Checks of Design D4

| Check | Class on failure | Owner task | Activity |
|---|---|---|---|
| VC-B1 | none (refusal, exit 5) | T03.07 | G1-03 |
| VC-I1 | INTEGRITY_FAILURE | T03.15 | G1-03 |
| VC-I2 | INTEGRITY_FAILURE | T03.15 | G1-03 |
| VC-I3 | INTEGRITY_FAILURE | T03.15 | G1-03 |
| VC-I4 | INTEGRITY_FAILURE | T03.15 | G1-03 |
| VC-I5 | INTEGRITY_FAILURE | T03.15 | G1-03 |
| VC-C1 | FAILED_CAPTURE | T03.16 | G1-03 |
| VC-C2 | FAILED_CAPTURE | T03.16 | G1-03 |
| VC-C3 | FAILED_CAPTURE | T03.16 | G1-03 |
| VC-C4 | FAILED_CAPTURE | T03.17 | G1-03 |
| VC-C5 | FAILED_CAPTURE | T03.17 | G1-03 |
| VC-C6 | FAILED_CAPTURE | T03.16 | G1-03 |
| VC-C7 | FAILED_CAPTURE | T03.16 | G1-03 |
| VC-F1 | none (finding only) | T03.16 | G1-03 |
| VC-N1 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N2 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N3 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N4 | INSTRUMENTATION_DEFECT | T03.20 | G1-03 |
| VC-N5 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N6 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N7 | INSTRUMENTATION_DEFECT | T03.19 | G1-03 |
| VC-N8 | INSTRUMENTATION_DEFECT | T03.19 | G1-03 |
| VC-N9 | INSTRUMENTATION_DEFECT | T03.19 | G1-03 |
| VC-N10 | INSTRUMENTATION_DEFECT | T03.20 | G1-03 |
| VC-N11 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-N12 | INSTRUMENTATION_DEFECT | T03.20 | G1-03 |
| VC-N13 | INSTRUMENTATION_DEFECT | T03.18 | G1-03 |
| VC-P1 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P2 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P3 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P4 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P5 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P6 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P7 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P8 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P9 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-P10 | INVALID_PRECONDITION | T03.21 | G1-03 |
| VC-O1 | UNEXPECTED | T03.22 | G1-03 |
| VC-O2 | UNEXPECTED | T03.22 | G1-03 |
| VC-O3 | UNEXPECTED | T03.22 | G1-03 |
| VC-O4 | UNEXPECTED | T03.22 | G1-03 |

Checks of Design D4: 41. Each is owned by exactly one task, which implements and tests it. All checks run on every real run from G1-04 onward.

### 13.5 Requirements of R2

| Requirement | Tasks |
|---|---|
| SR-FUN-001 | T02.04, T02.08, T02.09, T03.26 |
| SR-FUN-002 | T02.04, T02.08, T02.09, T03.26 |
| SR-FUN-003 | T02.05, T02.08, T03.10, T03.21, T03.26, T03.27 |
| SR-FUN-004 | T02.01, T02.04, T02.09, T03.26 |
| SR-FUN-005 | T02.04, T02.08, T02.09, T03.10, T03.21, T03.26, T03.27, T05.05 |
| SR-FUN-006 | T02.01, T03.07, T03.11, T03.28 |
| SR-FUN-007 | T02.02, T02.04, T02.05, T02.09, T03.19, T03.26 |
| SR-FUN-008 | T02.03, T02.05, T02.07, T03.19, T03.27 |
| SR-FUN-009 | T02.05, T03.19, T03.26 |
| SR-FUN-010 | T03.01, T03.04, T03.11, T03.26, T03.28, T04.01, T04.03 |
| SR-FUN-011 | T03.01, T03.06, T03.17, T03.26, T03.28, T04.01, T04.03 |
| SR-FUN-012 | T02.08, T03.03, T03.11, T03.23, T03.26, T04.03 |
| SR-FUN-013 | T03.23, T03.24, T03.25, T04.01, T04.02, T04.03, T04.04, T06.01 |
| SR-FUN-014 | T03.07, T03.14, T03.22, T03.24, T03.26, T04.03, T04.04, T04.05 |
| SR-FUN-015 | T03.05, T03.16, T03.21, T03.25, T03.28, T04.00, T04.03, T04.04, T05.05, T06.00, T06.01, T06.02 |
| SR-FUN-016 | T02.01, T03.07, T03.11, T03.22, T04.02, T04.03 |
| SR-EVD-001 | T03.02, T03.03, T03.28, T04.01, T04.06 |
| SR-EVD-002 | T03.01, T03.06, T03.11, T03.16, T03.17, T03.26 |
| SR-EVD-003 | T02.08, T03.01, T03.08, T03.20, T03.26 |
| SR-EVD-004 | T02.03, T02.06, T03.08, T03.10, T03.12, T03.18, T03.26, T03.29 |
| SR-EVD-005 | T02.03, T02.06, T03.01, T03.08, T03.12, T03.20, T03.26, T03.27, T03.29 |
| SR-EVD-006 | T02.05, T03.13, T03.16, T03.19, T03.26 |
| SR-EVD-007 | T03.10, T03.13, T03.16, T03.26 |
| SR-EVD-008 | T03.05, T03.09, T03.11, T03.16, T03.26, T04.01 |
| SR-EVD-009 | T03.02, T03.09, T03.15, T03.24, T03.28, T03.30, T03.32, T04.06, T04.08, T05.03, T05.04, T05.06, T06.02, T06.03, T06.04 |
| SR-EVD-010 | T02.00, T03.00, T03.03, T03.04, T03.09, T03.15, T03.28, T03.30, T03.31, T04.00, T04.07, T04.08, T05.00, T05.01, T06.00 |
| SR-EVD-011 | T03.09, T05.00, T05.01, T05.02, T05.05, T05.07 |
| SR-EVD-012 | T03.30, T04.06, T05.02, T05.03, T05.04, T05.05, T05.06, T05.07, T06.03, T06.05, T06.04, T06.07 |
| SR-EVD-013 | T03.03, T03.09, T04.06, T04.07, T05.06, T06.04 |
| SR-NFR-001 | T02.01, T03.07, T03.25, T04.02, T04.04, T04.09, T06.01, T06.02, T06.06, T06.05, T06.07 |
| SR-NFR-002 | T03.23, T03.26, T04.03, T06.01 |
| SR-NFR-003 | T02.03, T02.05, T02.06, T02.07, T03.08, T03.12, T03.18, T03.20, T03.27, T03.29 |
| SR-NFR-004 | T02.05, T03.10, T03.18, T03.21, T03.27 |
| SR-NFR-005 | T03.04, T03.09, T03.15, T03.28, T03.32, T04.00, T04.07, T04.09, T06.02 |
| SR-NFR-006 | T02.00, T02.01, T02.08, T03.00, T03.01, T03.04, T03.26 |
| SR-NFR-007 | T03.02, T03.14, T03.23, T03.24, T03.25, T03.28, T04.08 |
| SR-NFR-008 | T02.09, T02.10, T03.31 |
| SR-NFR-009 | T02.08, T02.09, T03.26, T03.31 |

Requirements of R2: 38. Each appears in at least one task.

### 13.6 G0 evidence G1-A01 to G1-A10

| Evidence | Meaning in G0 | Produced or checked by |
|---|---|---|
| G1-A01 | Environment manifest (existing, immutable) | Checked unchanged by T02.00, T03.00, T04.00, T04.07, T06.02, T06.04 (VC-I1) |
| G1-A02 | FAIL execution with the stale state | T04.03, mapped in T04.06 |
| G1-A03 | PASS execution with the guard on | T04.03, mapped in T04.06 |
| G1-A04 | CONTROL execution with HTTP 429 and a correct result | T04.03, mapped in T04.06 |
| G1-A05 | StateCommit events | `state-commits.jsonl` of the runs, mapped in T04.06 |
| G1-A06 | HTTP events and observable order | `network.jsonl`, `server-events.jsonl`, trace of the runs, mapped in T04.06 |
| G1-A07 | Normalization with references | T05.01, T05.05, mapped in T05.06 |
| G1-A08 | First incorrect transition | T05.03, T05.05, mapped in T05.06 |
| G1-A09 | Artifact hashes | Manifests and receipts (T03.09), normalization manifest (T05.03), final map (T06.04, created after the report, never recording its own hash) |
| G1-A10 | Results, duration and limitations report | T06.06 (time record), then T06.05 (report) |

### 13.7 G0 PASS and NO-GO criteria

| Criterion (G0 section 14.7 and 14.8) | Tasks that provide the evidence |
|---|---|
| PASS 1. The three runs exist and are real | T04.03, T04.06 |
| PASS 2. FAIL reproduces the defect | T04.03, T04.04 (VC-O1 to VC-O4 on FAIL) |
| PASS 3. PASS ends correctly | T04.03, T04.04 |
| PASS 4. CONTROL ends correctly with HTTP 429 | T04.03, T04.04 |
| PASS 5. Authentic StateCommit events are captured | T02.05, T03.19, T04.06 |
| PASS 6. The relation between request, response and state is kept | T03.20 (VC-N10), T03.21, T05.02 |
| PASS 7. The first incorrect transition is identified | T05.03, T05.05 |
| PASS 8. The divergence can be related to the invariant | T05.03 (INV-1), T05.05 |
| PASS 9. References to original data exist | T05.01, T05.04, T06.04 |
| PASS 10. The result can be reproduced | T06.01, T06.02, T05.05 (TA06) |
| PASS 11. No logs or results are fabricated | T02.09, T03.31, evidence rules of section 2.1, T06.05 |
| PASS 12. The six-hour limit is met | T06.06, T06.07 (the limit covers G1-01 to G1-06; real time NOT MEASURED; the risk of section 11; not declared met) |
| The full matrix is repeated at least twice | T06.01 (CD-7) |
| NO-GO. The failure is not reproduced | T04.04, T06.02 |
| NO-GO. The state transition is not captured | T03.19, T04.04 |
| NO-GO. There is no verifiable correspondence between network and StateCommit | T03.20 (VC-N10), T05.01 eligibility |
| NO-GO. CONTROL is not useful to contrast the hypothesis | T04.04, T05.05 (TA08) |
| NO-GO. The first divergence depends on invented information | T05.04, T03.31 |
| NO-GO. Essential evidence is not obtained within the limit | T06.06, T06.07 |
| Trace ZIP outcome (G0 14.9) | T03.06, T03.17, CD-8 |

### 13.8 Dependency and artifact order checks

| Check | Result |
|---|---|
| Task dependency graph is acyclic (70 tasks, 168 dependency edges) | passed |
| Every dependency is listed earlier in this document, and each activity's first task depends on the previous gate | passed |
| Artifact table: 16 artifacts, 31 recorded references, no artifact records its own hash, the artifact graph has no cycle | passed |
| The creating task of each recorded artifact is an earlier task on which the recording task depends, directly or through other tasks | passed |
| No artifact records an artifact of its "Must not record" column (the claims register records neither the report nor the final map, the report does not record the final map) | passed |
| T06.06 comes before T06.05, T06.05 before T06.04, and T06.05 does not depend on T06.04 | passed |
| No task of G1-04 to G1-06 lists a file under `config/`, `fixture/`, `lib/`, `harness/`, `verifier/` or `tools/` (99 paths checked) | passed |
| Every path of the Files fields is a full path (`lab/`, `.kiro/`) or a short path of section 4.1 | passed |
| CD-3 and CD-16 are needed before T03.30, CD-17 before T03.26, and CD-9 stays pending | passed |

---

## 14. Notes and open points of this plan

- The plan keeps the H-1 Option B split. The Design still lists some items under other activities in its traceability table. This plan follows the instruction of H-1 and the activity descriptions of the G1-02 to G1-06 request, and the traceability tables of this document are the ones that apply to execution.
- Browser-level functional validation (real Chromium against the fixture) happens in G1-03 (T03.26), because it needs the harness. G1-02 validates the fixture with unit tests and in-process server tests.
- The page fault hooks (T02.07) add code to the path used by experiments. This is a known risk (T02.07 and Design RD-09). Their absence of effect when inactive is tested, and the source hash recorded in every manifest identifies the code that ran.
- The page-side fault names are set in `config/experiment.cjs`. The hook names that the design fixes (`delay-ingest`, `drop-ingest`, `delay-console`, `throw-in-render`, `--verifier-path`) are kept. Other names are chosen when the hooks are written and recorded in that file.
- Document language: English, as in the other specification documents.

---

## 15. Revision T2 change log

Base: T1, SHA-256 `69b31fc4036dfb219e76ee7bdf371f2ddd760f6d1191d0ef68ae1b6491f236f1`. This revision corrects inconsistencies found in the human audit of T1. It does not redesign SearchRace and does not change the approved scope. It keeps the 70 task identifiers and their responsibilities, the 38 requirements, the 41 checks and the 110 test identifiers (109 assigned and TO04b conditional), and the policies H-1 to H-14. Dependencies were adjusted only where the corrections require it.

| Finding | Change | Where |
|---|---|---|
| 1. Cycle between the final map and the results report | The report (T06.05) is produced first and the final map (T06.04) after it, so the map records the hash of the report. The map never records its own hash and the report never records a hash of the map. The dependencies of T06.04 and T06.05 were swapped, and the entries are listed in execution order. A table of artifact reference order (section 5.1) and its automatic check (section 13.8) were added. | 5.1, 10 (introduction), T06.04, T06.05, 13.8 |
| 2. Time record before the report | T06.06 now precedes T06.05 and depends on T06.03. It separates the partial time recorded so far from the total, which is determined only at closure (T06.07). G1-01 is included in the budget. Without a reliable record the value is NOT MEASURED. No hour is invented. | T06.06, T06.05, T06.07, 11.1, 11.3, 13.6, 13.7, CD-13 |
| 3. `claims-check` against the source freeze | The optional claims checker moved from T06.03 to T03.30, which now covers both optional tools of `tools/`. It must be decided before T03.30 and exist, if at all, before the freeze at T03.32. T06.03 only runs it if it exists. Section 5 states that no file of the frozen directories is created after the gate, and the generator checks that no task of G1-04 to G1-06 lists such a file. Its effort is a SHOULD effort in T03.30. | 5, T03.30, T03.32, T06.03, 11.2, 11.3, CD-3, CD-16 |
| 4. Existing untracked documents | T02.00 and T02.09 recognize `requirements.md`, `design.md` and `tasks.md` as already existing untracked files, in addition to the new fixture files. T02.00 also checks the hash of `tasks.md`. | T02.00.2, T02.00.4, AC1, AC3, T02.09.4, AC4 |
| 5. Path convention | Section 4.1 states that the short paths are relative to `lab/g1/scripts/searchrace/` unless a full path is given. The generator checks every path of the Files fields. | 4.1 |
| 6. Reestimate | T02.10 covers G1-03 to G1-06 in its description, in T02.10.3 and in a new acceptance criterion. | T02.10 |
| 7. ABLATION in `tool-test` | T03.26 states that an ABLATION `tool-test` run validates support only and does not decide the experimental inclusion, which stays in T04.02. A possible tension with H-8 is reported and not decided (CD-17). | T03.26, 13.1, CD-17 |
| 8. Deviation from G0 | Kept and made explicit. The six hours, the criterion 12 and G0 are not changed or declared met. CD-9 remains pending. | 11.1, 11.3, 11.4, T06.07 |

Estimates changed: T02.10 15-20 to 20-30 min; T03.30 30-50 to 55-90 min (SHOULD, now includes the claims checker); T06.03 40-60 to 30-45 min (the checker moved out); T06.06 10-15 to 15-20 min. No other estimate changed. The table of section 11.2 is recomputed from the entries and adds G1-01.

---

**Document state: DRAFT — READY FOR HUMAN REVIEW. Not approved. No task is authorized to start. Implementation shall not begin until each activity is explicitly authorized.**
