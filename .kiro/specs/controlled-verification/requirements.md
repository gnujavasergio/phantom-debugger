# Requirements: controlled-verification (G4 — Controlled Verification)

Authorities: Plan Integral G4 v1.0.0 and Prompt Maestro G4 v1.0.0 (authorized for integral execution), G0 plan (P0-I and the four G4 objectives), G3 R2 final report and handoff (closed), steering. G1, G2 and the approved G3 evidence are not modified. The twelve official criteria **G4-AC01..G4-AC12** are taken verbatim from the Plan Integral (section 4); they are not replaced or extended with other "official" criteria.

## 1. Glossary
- **Arm**: one execution of the SearchRace scenario with a fixed Guard (OFF or ON).
- **Controlled transport**: a browser-side transport whose responses are Promises that resolve only when the controller releases them. It is a **simulation in the browser**: it is not HTTP traffic and it is not Playwright capture of the G1 fixture.
- **Experiment record** (`pd.experiment/1`): the versioned, sealed record of one experiment session (two arms, observed events, results, comparison, provenance, limitations). Local evidence generated in this browser; **not** a G1 manifest-sealed run and **not** verified by the G2 verifier.
- **Observation / inference / experimental result / limitation**: the four kinds of statement the interface keeps apart (Prompt G4 §13).

## 2. G0 objectives of G4 (checked at the end)
(O1) Guard OFF reproduces the problem. (O2) Guard ON protects the state. (O3) The HTTP429 hypothesis is treated with limited scope. (O4) The experiment evidence is recorded.

## 3. Requirements (EARS)

### Execution (P0-I)
- **CV-REQ-001** The system shall execute the SearchRace scenario with real asynchronous operations (Promises and their continuations): issue A («kiro») then B («kiroween»), release the responses under controller policy, and process them in the application handler that decides, commits and renders on arrival.
- **CV-REQ-002** The response-handling code shall decide whether to apply or discard the response when it arrives, from the Guard setting, the latest issued sequence number and the request; the experiment shall record what that code produced, never an expected result.
- **CV-REQ-003** The default release policy shall deliver the secondary response, then B, then A (B before A). Ordering shall be guaranteed by explicit barriers (the controller waits for each handler to finish), not by arbitrary timers.
- **CV-REQ-004** Both arms shall use the same requests, the same response contents, the same secondary response and the same release policy; only the Guard shall differ.
- **CV-REQ-005** If the secondary response is represented with status 429, it shall be constant in both arms and labelled as simulated in the browser.
- **CV-REQ-006** The execution shall be repeatable: running an arm again with the same inputs shall produce the same normalized events (timestamps are noise).

### Recording and invariant
- **CV-REQ-010** The system shall record, with stable request identifiers and a logical sequence, the issue of requests, the release of responses, the processing of responses, decisions, applied or rejected state changes (state before and after), view updates (with read-back) and the secondary response.
- **CV-REQ-011** INV-1 shall be evaluated from the recorded events only (mutating commits with `issueSeq` lower than the latest issued before them), by code independent of the fixture. When no mutating commit was evaluated the result shall say so and shall not be presented as evidence of correctness.
- **CV-REQ-012** The comparison OFF versus ON shall be computed from the two event logs: stimulus equivalence, first divergent decision, final visible state and INV-1 outcomes.

### Contract and integrity (`pd.experiment/1`)
- **CV-REQ-020** The experiment shall produce a `pd.experiment/1` record containing scenario and arm parameters, observed events, results, INV-1 evaluation, comparison, provenance, warnings, limitations, browser information, SHA-256 hashes of each section and of the document, and an integrity manifest.
- **CV-REQ-021** The validator shall check types and semantics, not only hashes: sequences, request chains, decisions against the Guard policy, state continuity and content against the fixture responses, read-back against state, release order against the policy, stimulus equivalence, secondary constancy, and recomputation of INV-1 and of the comparison. A record whose hashes were recomputed over inconsistent content shall be rejected.
- **CV-REQ-022** The record shall state its provenance as local browser evidence with simulated transport; it shall not claim digital signature, G2 verification or the trust level of the prepared G3 cases.
- **CV-REQ-023** An incomplete record (one arm, interrupted run, missing events) shall be rejected or identified as incomplete and shall not produce a comparison conclusion.
- **CV-REQ-024** The user shall be able to export the record as JSON and to load a record from disk; an invalid, manipulated or incompatible file shall show a real error and no data.

### Interface (P0-I integration with P0-E/F/G/H/L)
- **CV-REQ-030** A "Experimento controlado" view shall let the user select Guard OFF or ON, run the scenario, observe the visible result and the events, run the other arm with the same stimuli, compare, examine events and evidence, read conclusions and limitations, and export the record.
- **CV-REQ-031** The view shall present the timeline of both arms with the Time Rift visual language (shared layout code), the state before/after of every commit (Ghost DOM language), and keep observation, inference, experimental result and limitation visibly separate.
- **CV-REQ-032** The Evidence Board shall show the experimental result for H-STALE-A and the investigation state when a valid record exists in the session, labelled as new local evidence; the Limits panel shall state the local evidence level.
- **CV-REQ-033** The experiment view shall be reachable without opening a prepared case; opening a case shall keep working as in G3.
- **CV-REQ-034** The conclusions shall be limited to the scenario: with the Guard ON an obsolete response does not overwrite the state under these controlled conditions; no universal causality, no claim that the guard solves concurrency in general, no claim that HTTP429 is harmless in general.
- **CV-REQ-035** Keyboard operation, visible focus, labelled controls, live status announcements and responsive layout shall work as in G3; no `innerHTML`/`v-html`.

### Preservation and quality
- **CV-REQ-040** G1 sources and evidence, the G2 engine and contracts, the oracle, the G3 evidence, prepared cases, indices and packages, and the G3 validations (`validateCaseShape`, trust levels, canonicalization) shall remain unchanged in behaviour; all G3 tests shall still pass.
- **CV-REQ-041** Tests shall detect an implementation that returns fixed results independent of the events (mutated guard, different release order, altered responses).
- **CV-REQ-042** The experiment shall add no runtime dependency beyond Vue, shall not use network resources, and shall not write outside the browser download action; evidence files of G4 are new files in `lab/g4/` with SHA-256.
- **CV-REQ-043** Time measured shall be real; no human hours shall be inferred from agent time.

## 4. Official acceptance criteria G4-AC01..G4-AC12 (Plan Integral, section 9)
| ID | Criterio | Requirements |
|---|---|---|
| G4-AC01 | Guard OFF reproduce la sobrescritura incorrecta | 001, 002, 003, 011 |
| G4-AC02 | Guard ON evita la sobrescritura | 001, 002, 003, 011 |
| G4-AC03 | Los brazos conservan estímulos equivalentes salvo el guard | 004, 005, 012, 021 |
| G4-AC04 | Las decisiones y estados proceden de ejecución asíncrona real | 001, 002, 006, 010, 041 |
| G4-AC05 | INV-1 se evalúa a partir de los eventos observados | 011, 021 |
| G4-AC06 | HTTP429 se interpreta sin afirmaciones causales indebidas | 005, 034 |
| G4-AC07 | El experimento genera evidencias versionadas con integridad comprobable | 020, 022, 024, 042 |
| G4-AC08 | Manipulaciones e inconsistencias se rechazan o identifican | 021, 023, 024 |
| G4-AC09 | Los resultados se presentan en la aplicación existente | 030, 031, 032, 033 |
| G4-AC10 | Navegación, accesibilidad básica y visualización funcionan | 030, 035 |
| G4-AC11 | Pruebas unitarias, integración y E2E satisfactorias | 041 and all |
| G4-AC12 | Baselines G1/G2 y evidencias aprobadas de G3 preservados | 040, 042 |

## 5. Out of scope
Public deployment, Devpost publication, digital signature, universal importer, general causal engine, P1 features. **P0-J (Case Export complete) remains an MVP obligation for its stage**; the technical export of the G4 record does not replace it. G5 is not started.

## 6. R1 corrections (audit "P09-G4 — CORRECCIÓN CONSOLIDADA R1")
| ID | Requirement | Finding |
|---|---|---|
| CV-REQ-044 | The validator checks every event of an arm against an exact schema (exact key sets for envelope, `corr` and `data`), the cardinality and order of event types, and the coherence of correlations: for chain events (`response.processed`, `decision`, `state.commit`, `dom.updated`) `corr.requestId/label/issueSeq/releaseId` equal those of the request and of its `response.released`; redundant fields (`data.issueSeq`, `data.releaseId`, urls, `arm.completed.data.requests`, `app.ready`, `arm.started`) equal the correlation and the scenario. INV-1 is not weakened and its evaluator is unchanged. Alternative coherent scenarios remain accepted. | G4-AUD-01 |
| CV-REQ-045 | Re-sealed forgeries (changed `corr.issueSeq`, invented `releaseId`, other request url, `corr.requestId` of a nonexistent request, other secondary url, wrong `arm.completed.data.requests`) are rejected even when derived results, comparison and statements are recomputed and the record is re-sealed. | G4-AUD-01 |
| CV-REQ-046 | After an import, running starts a new local experiment (new id, imported arms not reused). Results always show their origin (session or imported external). | G4-AUD-02 |
| CV-REQ-047 | An import is never a session confirmation: Evidence Board, summary and Limits state "imported (external)" and never "completed in this session" from an import alone. | G4-AUD-02 |
| CV-REQ-048 | A failed import mutates nothing and says the view stays unchanged; its data never appears as results. | G4-AUD-02 |
| CV-REQ-049 | Limitations, statements and banner derive from the scenario's secondary status (default 429, unchanged text); the validator compares them with the scenario-derived text. The G1 H-HTTP429 conclusion is not altered. | G4-AUD-03 |
