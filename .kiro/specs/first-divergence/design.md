# Design: first-divergence (G2)

## 1. Architecture

Package `packages/evidence-core/` (TypeScript 7.0.2, ES modules, Vitest 5.1.2; own `package.json` and lockfile; root `package.json`, lockfile and `lab/g1` untouched). The core is pure (values in, values out); only `ingestion/node-source.ts` and `util/hash.ts` use Node APIs. Output is plain JSON (no Map, Set, Date or class instances) so that a Vue application can consume it.

```
src/
  contracts/      types, catalogue, issue codes, schema policy        (no imports from other components)
  ingestion/      FileSource, NodeFileSource, run loader, integrity chain, JSONL reader
  validation/     envelope, state-commit, sequences, request chain, relations      -> contracts
  normalization/  canonical events, noise separation, logical requests -> contracts
  provenance/     Provenance builder and reference checks                          -> contracts
  alignment/      key-based alignment of two canonical runs             -> contracts
  invariants/     Invariant interface and INV-1                         -> contracts
  divergence/     first divergent decision, first incorrect transition, analysis    -> alignment, invariants
  verification/   independent verifier (own raw reader, own recomputation)           -> contracts only
  util/           canonical JSON, SHA-256
  index.ts        public API
```
Dependency rule (checked by a test): `contracts` and `util` import nothing from siblings; `verification` imports only `contracts` and `util`, never `ingestion`, `normalization`, `alignment`, `invariants` or `divergence`; no cycles.

## 2. Reuse of G1 and justification

Reused as contracts and algorithms, not as code: `sr.event/1` and `sr.state-commit/1` (re-expressed as TypeScript types and strict validators), the evidence layout, manifests and receipts (read and verified, never written), the `sr.norm/1` field set and the alignment key idea, INV-1, the first-transition procedure, the reference-resolution procedure, the fault-injection runs (used as negative test sources through the official evidence), and the hash and canonical-JSON conventions. Reimplemented because the lab code is CommonJS bound to the harness layout, throws instead of returning typed issues, and mixes IO with logic; the product needs ESM, typed values and a pure core. Zod was not added: the validators are small, explicit and give per-field issue codes; one fewer dependency. G1 verifier outputs (`first-transition.json`, reports) are used only as regression references in tests.

## 3. Data model (contracts)

`Provenance = { runId, source, file, line, lineSha256, fileSha256, manifestSha256|null, receiptSha256|null }`.
`CanonicalEvent = { id, runId, source, seq, type, stage|null, requestId|null, label|null, logicalRequest|null, issueSeq|null, releaseId|null, predecessor|null, fields: { decision, reason, kind, mutated, term, commitSeq, versionBefore, versionAfter, status, latestIssuedSeq, stateBefore, stateAfter, itemIds, ... }, noise: { tsWallMs, tsPerfMs, releaseId }, prov }`.
Identity: `id = runId#source#seq`. `logicalRequest = "<issueSeq>:<term>"` from the `request.issued` event of the request (the `requestId` is only a join key inside a run); the secondary request is `"secondary"`. `predecessor` is the id of the previous event of the same request chain (`issued` < `processed` < `decision` < `commit` < `dom.updated`), by `seq`.
`Issue = { code, severity: 'error'|'warning'|'info', message, runId?, file?, line?, seq?, field? }`.
`AnalysisResult = { schema: 'pd.analysis/1', status: 'analyzed'|'rejected', engine, inputs[], issues[], runs[], comparisons[], invariants[], divergences, uncertainties[], limits, integrity: { canonicalSha256 } }`. A rejected result carries inputs and issues only.

## 4. Algorithms

Ingestion: for each run, read `manifest`, `receipt`; check `sha256(manifest bytes) == receipt.manifestSha256`, then for each file read `sha256(bytes) == manifest.files[path].sha256`. Read `app-events.jsonl`, `state-commits.jsonl` and, when present and enabled, `server-events.jsonl`, `network.jsonl`, `harness-events.jsonl`, `metadata.start.json` (profile, informational only). JSONL lines keep their 1-based number and SHA-256; an unparsable or empty line is an error.

Validation: per line envelope and data validators (strict types via `typeof` and `Number.isInteger`, no coercion); per run sequence accounting, state-commit continuity, request chain and, with logs present, joins by `(requestId, releaseId)` with equal status.

Normalization: sort by `(source, seq)`; compute logical requests, predecessors, noise; deterministic key order in serialization (canonical JSON sorts keys).

Alignment `alignRuns(a, b)`: index each run by `key = logicalRequest|stage|type`; a key present twice in a run is an ambiguity (those events are excluded from pairing and listed); pair equal keys; list unmatched on each side; compare semantic fields of pairs (`decision, reason, kind, mutated, term, versionBefore, versionAfter, status, commitSeq, stateBefore, stateAfter, itemIds`) and record differences; timestamp deltas and processing-order differences are informational. Output sorted by key.

INV-1: for each commit with `mutated` true: `latest = max(issueSeq of request.issued with seq < commit.seq)`; violation iff `commit.issueSeq < latest`; the commit's own `latestIssuedSeq` must equal `latest` (else validation error earlier). Finding carries decision, commit, state before and after, the request sequence (all issued events before the commit) and every provenance.

First divergent decision: iterate the base run's `decision` events by `seq`; for each, find the aligned counterpart in the other run; if absent: uncertainty `unmatched-decision`; if `decision` differs: finding (stop); if only `reason` differs: informational. First incorrect transition: among INV-1 violations of a run, the one with the lowest commit `seq`. Corroboration: first aligned commit (by base `seq`) with differing `stateAfter`.

Verification: an independent module re-reads the raw files itself (no shared code with ingestion), resolves every provenance reference (file hash, line hash) and the manifest chain, recomputes per run the INV-1 violations and per comparison the first divergent decision by `(issueSeq, term)` identities straight from the raw JSON, compares sets and ordering with the result, recomputes the canonical hash, and returns `VerificationReport { ok, checks[], discrepancies[] }`.

Export: canonical JSON (sorted keys, 2-space indent, trailing newline); `integrity.canonicalSha256` is the hash of the canonical JSON of the result with `integrity` removed.

## 5. Decisions

D-G2-01 pure core plus Node adapters (future Vue use). D-G2-02 no coercion, strict policy, rejection instead of best-effort diagnosis. D-G2-03 logical request identity from `(issueSeq, term)` rather than from transport ids. D-G2-04 comparisons are explicit pairs (default: first run against each other run); profile names are metadata and never an input of a verdict. D-G2-05 uncertainty is first-class output. D-G2-06 the verifier shares no code with the engine. D-G2-07 official G1 evidence is read in place (no copy); tests that need altered data copy one run to a scratch directory and re-seal the copy.

## 6. Risks

Contract drift between G1 and the validators: mitigated by validating all 180 official runs. Over-strict validation rejecting real evidence: mitigated by the regression over the official matrices. Verifier and engine sharing a misreading: mitigated by separate code and by tests with altered data.

## R1 corrections (consolidated audit)
- Verifier: expectation derived from the request (`specs`, optional `comparisons`), raw recomputation of findings, divergence, informational differences, corroboration and aligned pair count; references are checked by position and by the content of the line they resolve to. Imports remain `contracts` and `util` only (`validateResultShape` lives in `contracts`).
- Validation: `CATALOGUE` now declares `corr`, `optional` and `enums` per event type, derived from the shapes found in the 180 authentic runs; kinds `string[]` and `integer[]` check array elements. `dom.updated.readBack` is typed and must agree with the event and with the committed state. Chain checks add label, releaseId and state agreement.
- Input safety: `isSafeRunId`, `INPUT_LIMITS`, structural checks of receipt and manifest, bounded gap walk, minimum-evidence check, `checkSpec` for empty or malformed requests.
- Normalization throws on invalid input instead of filtering.
