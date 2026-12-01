# Requirements: investigation-ui (G3 — Investigation UX)

Authorities: human authorization for G3 (Prompt Maestro G3 v1.0.0), G0 plan (P0-E to P0-H, P0-L), G2 handoff (G2-OBS-01, G2-OBS-02), steering. G1 and G2 are closed and are not modified.
**Limitation declared:** the official acceptance criteria G3-AC01 to G3-AC12 of "Chat 15" are NOT available in the repository or in the documents provided. They are not invented here. This spec defines working criteria **G3-W01 to G3-W12** (section 4) that cover every item of the prompt; the human may map them to the official criteria at audit time. They are not presented as approved.

## 1. Glossary
- **Case file**: a versioned JSON document `pd.case/1`, generated from authentic G1 evidence by the G2 engine, consumed by the web application.
- **Builder**: the Node adapter `packages/investigation-case-builder` (resolves G2-OBS-01: the browser does not run the Node engine).
- **Generation-time verification**: the independent G2 verifier run by the builder over the raw files. **Browser-time check**: recomputation of the case file hashes with Web Crypto. They are different guarantees (FD: hashes are not signatures).

## 2. Requirements (EARS)

### Case file and builder (P0-F/G/H data, G2-OBS-01, G2-OBS-02)
- **IUI-REQ-001** The builder shall load authentic G1 runs through `importEvidenceSet`, `normalizeRuns` and `analyzeEvidence` of evidence-core, shall run `verifyResult` over the result, and shall abort without writing if the import has errors, the analysis is not `analyzed` or the verification is not `ok`.
- **IUI-REQ-002** The case file shall contain the canonical events of every run (not only the summaries of `AnalysisResult`), the full `AnalysisResult`, the verification report, the alignments, the derived Ghost DOM steps, the derived hypotheses, the limits and the references (file, line, line hash, file hash, manifest and receipt hashes).
- **IUI-REQ-003** The case file shall declare `schema: "pd.case/1"` and shall carry `integrity`: the SHA-256 of the canonical JSON of each top-level section and the SHA-256 of the canonical JSON of the whole document without `integrity`. It shall state that hashes verify integrity only and are not digital signatures.
- **IUI-REQ-004** The builder shall read the final DOM state (`dom/final-state.json`) of each run only after checking its SHA-256 against the sealed manifest, shall validate its fields by type, and shall store typed data only (never HTML).
- **IUI-REQ-005** The builder shall refuse to write into a non-empty output directory and shall never write under `lab/`, `packages/evidence-core` or the repository root files.
- **IUI-REQ-006** The builder shall produce an index of the prepared cases with the file name, size and SHA-256 of each case file. Prepared cases: repetition 1 (FAIL#1, PASS#1, CONTROL#1) of each of the three official batches of freeze 2.
- **IUI-REQ-007** No diagnostic value (first divergence, violation, hypothesis status) shall be a constant in the builder or the UI: each is computed from the events of the run (negative tests alter the input and the output shall change).

### Loading and integrity in the browser
- **IUI-REQ-010** The application shall open on a case selector listing the prepared cases from the index and shall load the chosen case without a production backend (static files).
- **IUI-REQ-011** Before showing any case the application shall validate its structure and recompute, with Web Crypto, the section hashes, the document hash and (for prepared cases) the hash recorded in the index; any mismatch shall show a specific error and no results.
- **IUI-REQ-012** The application shall allow loading another compatible case file from the user's disk; an invalid, incompatible, truncated or manipulated file shall show a real error and shall not fall back to default data.
- **IUI-REQ-013** The interface shall distinguish "verified at generation" (G2 verifier, raw files) from "checked now in this browser" (hashes of the case file) and shall never call a hash a signature.

### Time Rift SVG (P0-F)
- **IUI-REQ-020** The Time Rift shall draw one lane group per run (FAIL, PASS, CONTROL) with the events of requests A and B, the secondary request, responses, decisions, `StateCommit` and DOM updates, positioned by processing order and logical request, never by timestamps alone.
- **IUI-REQ-021** The Time Rift shall draw the causal chain of each request, the aligned relations between runs, and shall mark the first divergent decision and the first incorrect transition when the analysis contains them.
- **IUI-REQ-022** Unaligned and ambiguous events shall be visibly identified and listed.
- **IUI-REQ-023** Every event shall be selectable by pointer and keyboard; arrow keys shall move along the run and between runs, and the selection shall show fields, aligned counterpart and references.
- **IUI-REQ-024** From a selected event the user shall reach the same moment in Ghost DOM and the related findings in Evidence Board without losing the selection.

### Ghost DOM Diff (P0-G)
- **IUI-REQ-030** Ghost DOM shall show, for each commit of each run: the active query, the state before, the state after, the visible results, whether the response was applied or discarded, and the guard.
- **IUI-REQ-031** Ghost DOM shall compare two runs step by step, mark the differences, and identify the expected result (the latest issued query), the incorrect overwrite (INV-1 finding) and the final DOM state of each run.
- **IUI-REQ-032** Ghost DOM shall render typed data as text only; no `innerHTML`, `v-html` or HTML snapshots.

### Evidence Board Lite (P0-H, P0-E)
- **IUI-REQ-040** Evidence Board shall list the findings (first divergent decision, first incorrect transition, corroboration), the related events, the hypotheses with favorable and contradictory evidence and their state, the verifiable references and the limits.
- **IUI-REQ-041** Hypothesis "HTTP 429" shall be evaluated from the data: if a run has a 429 secondary response without an INV-1 violation, the hypothesis shall be reported as not sufficient under the observed conditions, never as "never causes errors".
- **IUI-REQ-042** Hypothesis "stale response A" shall be reported as supported by the observed data, stating that it is observational and that the interactive Guard OFF/ON confirmation belongs to G4.
- **IUI-REQ-043** Each evidence item shall link to its events (Time Rift) and its references; limits and uncertainties of the analysis shall be reachable from every view.

### Costume UX (P0-L) and quality
- **IUI-REQ-050** The interface shall have a coherent Phantom Debugger theme where Time Rift, Ghost DOM and Evidence Board metaphors each carry function, a clear hierarchy, sufficient contrast, visible focus, semantic landmarks, labelled controls and `prefers-reduced-motion` support.
- **IUI-REQ-051** The layout shall adapt to narrow (mobile), medium and wide viewports without loss of function.
- **IUI-REQ-052** Switching views shall preserve the case, the selected event, the compared run and the selected hypothesis.
- **IUI-REQ-053** The application shall add no runtime dependency beyond Vue 3, shall not use external network resources, and shall contain no credentials or private artifacts.
- **IUI-REQ-054** G1, G2, the root `package.json` / `package-lock.json` and the oracle shall remain byte-identical; dependencies are installed only inside the new packages.

## 3. Out of scope (G4 or later)
Interactive Guard OFF/ON experiment, case export and publication, new Playwright runs of the SearchRace fixture, universal DOM comparison, generative AI, new backend.

## 4. Working acceptance criteria (G3-W01 to G3-W12)
| ID | Criterion | Requirements |
|---|---|---|
| G3-W01 | The application builds (typecheck + production build) | 050..054 |
| G3-W02 | The case files are generated from authentic evidence and verified | 001..007 |
| G3-W03 | Case integrity is validated and manipulation is rejected | 003, 011, 012 |
| G3-W04 | Time Rift shows the runs, relations and first divergence | 020..022 |
| G3-W05 | Events are selectable and navigable by keyboard | 023, 024 |
| G3-W06 | Ghost DOM is exact against the data and safe | 030..032 |
| G3-W07 | Evidence Board shows findings, hypotheses and references | 040..043 |
| G3-W08 | Limits and uncertainties are presented | 043, 013 |
| G3-W09 | Invalid or manipulated input shows errors | 012 |
| G3-W10 | Accessibility and responsive behavior | 050, 051 |
| G3-W11 | No hardcoded results | 007 |
| G3-W12 | G1 and G2 are preserved; mandatory flow works end to end | 054, 010, 052 |
Mandatory flow: open the application → select a case → see the runs → identify the first divergence → inspect state changes → consult evidence and limits.

## 5. Consolidated audit R1 (G3-AUD-01 to G3-AUD-05)
Authority: "P09 — G3 — CONSOLIDATED AUDIT CORRECTIONS R1". The official criteria G3-AC01..G3-AC12 remain unavailable and are not invented; the working criteria G3-W01..W12 are unchanged (this section adds requirements, traceable to them in the last column).

| ID | Requirement | Finding | Working criteria |
|---|---|---|---|
| **IUI-REQ-060** | The application shall validate, before rendering, every datum the four views consume: cardinality, uniqueness, types, enumerations and relations between runs, events (ids, seq, predecessors, fields, noise, provenance), alignments (runs, pair events in their own run, differences), comparisons (alignment consistency, divergent decision matching the decision events it names), findings (commit of the run, references, earliest violation as first transition), verification (successful, non-empty checks, no discrepancies, comparisons of the analysis), Ghost DOM (one step per commit, consistency with commit events and findings), hypotheses and limits. | AUD-01 | W03, W09 |
| **IUI-REQ-061** | A mandatory structure that is empty or contradictory (no events, no ghost runs, null pairs, empty checks with discrepancies, empty provenance, a run with fewer than two issued requests or without commit and decision) shall be rejected with specific problems. | AUD-01 | W09 |
| **IUI-REQ-062** | No invalid structure shall raise an unhandled exception during rendering: the loader shall dry-run the view model and convert any failure into a load error. | AUD-01 | W09 |
| **IUI-REQ-063** | Canonicalization shall keep a `__proto__` JSON key as an own property (no prototype mutation) and the validator shall refuse the keys `__proto__`, `constructor` and `prototype` explicitly, even when every hash is recomputed. G2 canonicalization and contracts are not modified. | AUD-01 | W03 |
| **IUI-REQ-064** | The original `pd.case/1` files that are valid shall remain readable, flagged as legacy (some hypothesis evidence has no references). The builder writes `pd.case/2`. | AUD-01, AUD-03 | W12 |
| **IUI-REQ-065** | The interface shall state the confidence level by origin. Prepared case: hash matched against the distributed index, internal integrity checked now, verification recorded at generation. External imported file: internal integrity checked now; origin and verification are declarations of the file itself; authenticity is not confirmed. Invalid file: rejection, no diagnosis, no data. Hashes shall never be presented as proof of authorship, and the limitation that a re-sealed, structurally valid file passes the internal check shall be kept visible. | AUD-02 | W03, W08 |
| **IUI-REQ-066** | Every hypothesis item presented as evidence (`claim: evidence`) shall carry navigable event ids and original references; interpretations (`claim: interpretation`) shall carry none and be labelled as not evidence. The builder shall verify that each reference matches the sealed file list and the original raw line before writing the case; the validator shall check that references name files and hashes of the sealed list. | AUD-03 | W07 |
| **IUI-REQ-067** | A user shall be able to see and copy, for each reference, the run id, file, line, the full SHA-256 of the line and the full SHA-256 of the file. | AUD-03 | W07 |
| **IUI-REQ-068** | The builder shall validate the destination before creating anything: absolute and relative paths, `..` segments and symbolic links resolved; reject destinations equal to, inside or above the protected paths (G1, G2, protected specs, steering, root package files, existing G3 evidence and sources, evidence and manifest directories); publish a complete set only (staging directory, index last, one rename) and leave an incomplete generation marked and never at the target. | AUD-04 | W02, W12 |
| **IUI-REQ-069** | "Ver en Time Rift" in Ghost DOM shall switch to Time Rift keeping the selected event. | AUD-05 | W05 |
| **IUI-REQ-070** | The expected query of a run shall be the term of its latest issued request (from its own `request.issued` events), not the last commit or another run. | AUD-05 | W06 |
| **IUI-REQ-071** | The absence of violations shall not be positive evidence: a clean run supports the stale-response hypothesis only if its events show the stale response being discarded; a non-429 clean run is a neutral observation; without pertinent observations the hypothesis stays inconclusive. The divergent decision used as support shall be the decision that precedes the incorrect transition of the same request. | AUD-05 | W07, W11 |
| **IUI-REQ-072** | The recorded G1 contrast (runs with the same secondary status, different guard and different INV-1 outcome) shall be recognised from the data and kept distinct from the future interactive Guard OFF/ON demonstration of G4. | AUD-05 | W07, W08 |

## 6. Traceability of the R1 tests
| Requirement | Tests |
|---|---|
| 060-064 | `apps/phantom-web/tests/audit01.test.ts`; `e2e` block "G3-AUD-01" |
| 065 | `tests/audit02-05.test.ts` (AUD-02); `e2e` block "G3-AUD-02" |
| 066-067 | `packages/investigation-case-builder/tests/audit-r1.test.ts` (AUD-03); `tests/audit02-05.test.ts` (AUD-03); `e2e` block "G3-AUD-03" |
| 068 | `packages/investigation-case-builder/tests/audit-r1.test.ts` (AUD-04, temporary environments only) |
| 069-072 | `audit-r1.test.ts` builder (AUD-05); `tests/audit02-05.test.ts` (AUD-05); `e2e` block "G3-AUD-05" |

## 7. Residual corrections R2 (G3-AUD-01, G3-AUD-03, G3-AUD-05 residuals)
| ID | Requirement | Finding | Working criteria |
|---|---|---|---|
| **IUI-REQ-073** | Every derived Ghost DOM datum shall agree with the canonical events: before/after states equal the commit's stateBefore/stateAfter; logical request, label, request id, commitSeq, committed query, decision and reason equal those of the commit; the active query and latest issued number equal the latest `request.issued` before the commit; the decision event is the decision of the same request with the same outcome; the DOM update is the `dom.updated` of the same request; the first reference is the commit's provenance; steps are ordered and continuous from the initial state; types are checked (no objects where strings are consumed). | AUD-01 | W06, W09 |
| **IUI-REQ-074** | The final DOM state of each run shall equal the state after its last commit and the last `dom.updated` event (term, items, commitSeq, renderSeq, request). | AUD-01 | W06 |
| **IUI-REQ-075** | A case with two or more runs shall carry comparisons and alignments that connect every run (at least runs−1), equal to `verification.comparisons`; the first divergent decision of each comparison and the INV-1 findings shall be recomputed from the events, so that they cannot be hidden or invented (SearchRace scope; one decision per logical request). | AUD-01 | W04, W09 |
| **IUI-REQ-076** | The warning that SHA-256 is not a digital signature shall be defined by the application and shall not be read from `integrity.note` (outside the canonical seal) or any other field of the file; no component shall render `integrity.note`. File-declared notes are labelled as such. | AUD-01 (note) | W08 |
| **IUI-REQ-077** | The references of an evidence item shall be the provenance of the events that support it (including each of its events) plus legitimate companions (causal predecessors and the issued requests of the same run); authentic references of other runs or irrelevant events shall be rejected. | AUD-03 | W07 |
| **IUI-REQ-078** | The verdict of a hypothesis shall be backed by its items: supported needs favorable evidence; not-sufficient and not-necessary need contradictory evidence; not-tested carries none. An inconclusive hypothesis needs no positive evidence. | AUD-03 | W07 |
| **IUI-REQ-079** | Zero violations without evaluated mutating commits (INV-1 `checked` = 0) is not an observation: it shall not refute sufficiency, support or contradict a hypothesis, nor take part in contrasts; it is stated as an interpretation and kept as uncertainty in the verdict. | AUD-05 | W07, W11 |

Traceability: 073-076 → `apps/phantom-web/tests/audit-r2.test.ts` and e2e block "G3 R2 residual corrections"; 077-078 → the same file (AUD-03 residual) and e2e; 079 → `packages/investigation-case-builder/tests/audit-r2.test.ts`.
