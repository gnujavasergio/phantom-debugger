# Requirements: first-divergence (G2, Evidence and Divergence)

Status: written and executed under the human's integral authorization of G2 (2026-11-26). Authorities read: `P09-G0-STARTUP-PLAN-v0.2.0.md` (P0-C Normalization, P0-D Divergence engine), `P09-G1-FINAL-REPORT.md`, `P09-G1-TO-G2-HANDOFF.md`, `.kiro/steering/*.md`, and the approved G1 specs (`search-race/*`, immutable). All were available. Decisions in force: G1 is APPROVED and CLOSED; the second G1 freeze (fingerprint `a0b1fa96bf9f2e3addf366d1aca1a810d202dc4211aa23ab19da782e427c3c0a`) is definitive; CD-5 (evidence outside Git), CD-9 accepted, CD-17 (ABLATION is tool-test only), AUD-O01 and I-01 closed, AUD-O02 (semantic validation of the contracts) is carried into this gate.

## 1. Scope

In: P0-C and P0-D for the SearchRace scenario, as a new TypeScript/ESM package `packages/evidence-core/`: validated ingestion of real G1 evidence, canonical normalization with provenance, deterministic alignment, noise treatment, INV-1, first divergent decision, first incorrect transition, independent verification of the derived result, and a typed, serializable API for G3.

Out (belong to other gates or are excluded by G0): Time Rift SVG, Ghost DOM Diff visual, Evidence Board UI, interactive Guard OFF/ON laboratory, hosting, universal causal engine, universal trace importer, generative diagnosis, unforeseen multiple failures, P1 features, Vue/Vite code.

Glossary: *run* a real G1 execution directory with its manifest and receipt. *Evidence set* a list of runs analyzed together. *Canonical event* the product model of one raw line. *Provenance* the exact raw source of a canonical event. *Logical request* a request identified by `(issueSeq, term)` taken from its `request.issued` event, not by a transport identifier. *First divergent decision* the first comparable decision whose outcome differs between two runs. *First incorrect transition* the first observable mutation of one run that violates an invariant.

## 2. Requirements (EARS)

### Contracts and validation (AUD-O02)

- **FD-REQ-001** The system shall accept only events whose `schemaVersion` is a supported version (`sr.event/1`, and for commits `sr.state-commit/1`); an unknown or missing version shall produce an error issue and no event of that line shall be used.
- **FD-REQ-002** When a field has a type other than the contract's (for example `issueSeq` as the string `"2"`), the system shall report an `invalid-type` error and shall not coerce the value.
- **FD-REQ-003** The system shall validate the envelope fields, the sequence field per source (`seq`, `hseq`, `sseq`, `nseq`, `cseq`), the event type per source, the stage of each type, the enumerations (`kind`, `decision`, `guard`, `source`) and the required data fields of each type.
- **FD-REQ-004** The system shall apply an explicit unknown-field policy: unknown envelope fields and unknown fields inside `state.commit` data are errors; unknown fields inside the data of other catalogued events are accepted and reported as `info` issues.
- **FD-REQ-005** The system shall validate the semantics of `sr.state-commit/1`: accepted implies `mutated` true and `stateAfter.version = stateBefore.version + 1`; rejected implies `mutated` false and equal states; reasons are consistent with the kind; `commitSeq` starts at 1 and increases by 1; `stateBefore` equals the previous `stateAfter` (the first equals the initial state).
- **FD-REQ-006** The system shall validate sequences per source: they start at 1, never repeat, and every missing number is either declared void by an `app.error` `voided` list or an error; arrival-order reversals of application events are reported as `delivery-reordered` warnings.
- **FD-REQ-007** The system shall validate the request chain: for each request, `request.issued`, `response.processed`, `decision`, `state.commit` and (when accepted) `dom.updated` carry the same request identity, label and `issueSeq` and follow increasing `seq`; the decision equals the commit kind; a commit reports a `latestIssuedSeq` equal to the highest `issueSeq` issued before it.
- **FD-REQ-008** Where the server, network and harness logs are part of the set, the system shall verify that each processed response joins one server `response.sent`, one network response and one harness release by request identity and release identifier with equal status; where a log is absent the relation shall be reported as `unverifiable-relation`, never as verified.
- **FD-REQ-009** If any error issue exists for a run, the analysis shall be `rejected`: no divergence, transition or invariant verdict shall be produced for that evidence set.

### Ingestion, integrity and provenance

- **FD-REQ-010** The system shall read a run through a file-source interface (a Node implementation is provided) and shall never open a file for writing.
- **FD-REQ-011** When a manifest and a receipt exist, the system shall verify the chain receipt to manifest to each file read (SHA-256 recomputed) and report `hash-mismatch`, `receipt-invalid` or `manifest-invalid` errors; an unsealed run shall be rejected unless the caller explicitly allows it, in which case the result shall say so.
- **FD-REQ-012** Every canonical event shall carry provenance: `runId`, source, file, line number, SHA-256 of the line, SHA-256 of the file and the manifest and receipt hashes.
- **FD-REQ-013** The system shall expose the identity of the evidence that was read (files and hashes) in the result so that it can be re-verified later.

### Normalization

- **FD-REQ-020** The system shall normalize each valid line into a canonical event with: runId, source, stable id, logical sequence, type, stage, request identity (`requestId`, `label`, `logicalRequest`), release identifier, state information, causal predecessor and provenance.
- **FD-REQ-021** The system shall separate dynamic noise (wall and performance timestamps, numeric release identifiers) from semantic fields; noise shall be kept, labeled, and excluded from alignment keys.
- **FD-REQ-022** The system shall not drop a relevant event to make two runs match and shall not alter the meaning of a record.
- **FD-REQ-023** Normalization shall be deterministic: the same evidence gives the same canonical events and the same bytes when serialized.

### Alignment

- **FD-REQ-030** The system shall align the events of two runs by the key `(logicalRequest, stage, type)`, never by timestamps.
- **FD-REQ-031** The alignment shall report aligned pairs, events without counterpart, semantic differences (field by field), informational temporal differences, ambiguities (a key that is not unique) and unverifiable relations.
- **FD-REQ-032** The system shall not force a correspondence when the data are insufficient: an ambiguous or unmatched event stays visible as an uncertainty.
- **FD-REQ-033** Alignment shall give identical results when only timestamps change.

### Invariants and divergences

- **FD-REQ-040** The system shall evaluate INV-1 on every mutating commit: `issueSeq >= latest`, where `latest` is computed from the `request.issued` events with lower `seq`; a disagreement with the `latestIssuedSeq` reported by the commit is an input error (FD-REQ-007).
- **FD-REQ-041** The system shall provide a typed invariant interface so that further invariants can be added without changing the engine.
- **FD-REQ-042** The system shall find, per comparison, the first divergent decision by scanning the base run's decisions in processing order and comparing aligned counterparts; an unmatched decision is an uncertainty; a different reason with the same outcome is informational.
- **FD-REQ-043** The system shall find, per run, the first incorrect transition as the first mutating commit (by `seq`) that violates an invariant, with the decision, mutation, state before and after, request sequence, invariant and original references.
- **FD-REQ-044** The system shall report as corroboration the first aligned commit whose `stateAfter` differs between the runs.
- **FD-REQ-045** The result shall state that a first observable divergence is not a universal root cause and shall list what it does not show.
- **FD-REQ-046** The engine shall not consult any table of expected outcomes, profile names or run identifiers to produce a finding: the findings are a function of the events.

### Verification and API

- **FD-REQ-050** The system shall provide a verifier that, from the raw files and with code independent of ingestion, normalization, alignment and divergence, resolves every reference, recomputes the invariant violations and the first divergent decisions, and compares them with the result.
- **FD-REQ-051** The verifier shall detect a result that was forged or edited (a hash that does not match, a reference that does not resolve, a finding that the raw data do not support).
- **FD-REQ-052** The exported result shall carry its canonical SHA-256 (without self-reference inside the hashed content) and shall be reproducible byte for byte from the same evidence.
- **FD-REQ-053** The public API shall be small and typed: `importEvidenceSet`, `normalizeRuns`, `alignRuns`, `evaluateInvariants`, `computeDivergences`, `analyzeEvidence`, `exportResult`, `verifyResult`; all outputs shall be plain JSON values consumable by a Vue application.
- **FD-REQ-054** The package shall use TypeScript and ES modules, have no circular dependency between its components and shall not modify `lab/g1`, the root `package.json`, the lockfile, the oracle or the approved specs.

### Non-functional

- **FD-REQ-060** The analysis of one run set shall complete without network access and shall not use generative AI.
- **FD-REQ-061** Tests shall include negative cases that fail if the engine returns the expected SearchRace answer without analyzing its input.
- **FD-REQ-062** Official G1 matrices are regression sources: all 180 official runs shall be analyzed in tests without being re-executed or modified.

## 3. Inputs, outputs, limits and errors

Input: `EvidenceSetSpec = { runs: [{ runId, evidenceRoot, manifestsDir, label? }], options?: { allowUnsealed?, readNetworkLogs? } }`. Output: `AnalysisResult` (see design). Errors: issues with stable codes (`unsupported-schema-version`, `unknown-envelope-field`, `invalid-type`, `invalid-enum`, `missing-field`, `sequence-duplicate`, `sequence-gap`, `state-continuity`, `commit-semantics`, `request-chain`, `latest-issued-disagrees`, `hash-mismatch`, `receipt-invalid`, `manifest-invalid`, `unsealed`, `relation-mismatch`, `unverifiable-relation`, `delivery-reordered`, `unknown-data-field`, `file-unreadable`, `json-parse`). Limits: SearchRace scenario (two search requests and one secondary request); one invariant (INV-1); G1 evidence layout; no causal claim beyond the observable first divergence.

## 4. Acceptance criteria

AC-1 contracts and semantic validation (FD-REQ-001 to 009); AC-2 normalization and provenance (010 to 013, 020 to 023); AC-3 alignment (030 to 033); AC-4 INV-1 and divergences on the 180 official runs with PASS and CONTROL clean (040 to 046); AC-5 negative tests and independence (050, 051, 061); AC-6 API and export (052 to 054, 060, 062). Each criterion is verified by the tests named in `tasks.md`.

## 5. Consolidated audit R1 (G2-AUD-01, G2-AUD-02, G2-AUD-03)

- **FD-REQ-070** The verifier shall derive the expected set of runs, invariants, comparisons and transition keys from the requested run specifications, never from the result under verification, and shall reject omitted, duplicated and unrequested runs, invariants, comparisons, alignments and transitions.
- **FD-REQ-071** The verifier shall recompute from the raw events every essential field of each INV-1 finding (request, label, issueSeq, latest, commitSeq, states, logical request, event ids, request sequence), the first divergent decision (including position, outcome, reason and event ids), the informational reason differences, the corroboration and the number of aligned pairs.
- **FD-REQ-072** The verifier shall check the semantics of every reference: the position fixes its role, the line it resolves to shall be of the expected type, sequence and request, in addition to file hash, line existence and line hash. Missing, extra, swapped or substituted references are discrepancies.
- **FD-REQ-073** The verifier and `parseResult` shall validate the structure of a result (`validateResultShape`) and report malformed or incomplete documents as discrepancies or errors, never as exceptions.
- **FD-REQ-074** The validator shall check the correlation fields required for each event type (requestId, label, issueSeq, releaseId), the types of the elements of semantic arrays (`itemIds`, `labels`, `voided`), the vocabularies of decision events and the agreement of `dom.updated` with its read-back and with the committed state, without being stricter than the 180 authentic runs.
- **FD-REQ-075** Within a request chain, label, issueSeq and releaseId shall agree; disagreement is an error.
- **FD-REQ-076** Normalization shall refuse input with validation errors and shall never drop or repair elements.
- **FD-REQ-077** Additional informational fields (data or correlation) that do not compromise semantic fields remain accepted with an `info` issue.
- **FD-REQ-078** An empty evidence set, a malformed request, or a run without the minimum SearchRace evidence (at least two `request.issued`, one commit and one decision) shall give `rejected` with `insufficient-evidence` or `invalid-spec`. When no mutating commit was evaluated, the result shall state `no-evidence-evaluated` as an uncertainty.
- **FD-REQ-079** Receipts, manifests and their entries shall be validated structurally before use; malformed input shall give structured errors.
- **FD-REQ-080** Run identifiers shall be safe single path segments (`unsafe-path` otherwise); the receipt shall name its manifest only by base name; no path outside the evidence and manifest directories shall be read.
- **FD-REQ-081** Work shall be bounded: sequence numbers above 1,000,000, files above 32 MiB or 20,000 lines are refused (`limit-exceeded`); gap detection walks the existing numbers and lists at most 20 gaps.

## 6. Residual correction R2 (G2-AUD-01)
- **FD-REQ-082** Before vouching for a result with status `analyzed`, the verifier shall check independently, on the raw files of every requested run, the SearchRace minimum of FD-REQ-078, the typing of the identity and state fields of the chain events, the uniqueness of `seq`, the agreement between `state-commits.jsonl` and the commits of the application log, and, when no mutating commit exists, the declaration of the `no-evidence-evaluated` uncertainty. Zero violations over insufficient or invalid evidence shall never be vouched for.
