# Tasks: first-divergence (G2)

All tasks are executed under the integral authorization. Trace: Requirement -> Design section -> Task -> Code -> Test.

| Task | Content | Requirements | Code | Tests |
|---|---|---|---|---|
| G2-T01 | Pre-checks: baselines, freeze fingerprint, Git state, hashes of `lab/g1` before and after | FD-REQ-054 | `evidence/` records | `freeze-protection.test.ts` |
| G2-T02 | Package scaffold, isolated dependencies, build and test configuration | 054 | `package.json`, `tsconfig*.json`, `vitest.config.ts` | build output |
| G2-T03 | Contracts: types, catalogue, issue codes, schema policy | 001 to 004 | `src/contracts/*` | `contracts.test.ts` |
| G2-T04 | Utilities: canonical JSON, SHA-256 | 052 | `src/util/*` | `util.test.ts` |
| G2-T05 | Ingestion: file source, JSONL reader, integrity chain | 010, 011, 013 | `src/ingestion/*` | `ingestion.test.ts` |
| G2-T06 | Validation: envelope, state-commit, sequences, request chain, relations (AUD-O02) | 001 to 009 | `src/validation/*` | `validation-*.test.ts` |
| G2-T07 | Provenance | 012 | `src/provenance/*` | `provenance.test.ts` |
| G2-T08 | Normalization and noise separation | 020 to 023 | `src/normalization/*` | `normalization.test.ts` |
| G2-T09 | Alignment | 030 to 033 | `src/alignment/*` | `alignment.test.ts` |
| G2-T10 | INV-1 and invariant interface | 040, 041 | `src/invariants/*` | `invariants.test.ts` |
| G2-T11 | Divergence: first divergent decision, first incorrect transition, analysis assembly | 042 to 046 | `src/divergence/*` | `divergence.test.ts` |
| G2-T12 | Independent verifier | 050, 051 | `src/verification/*` | `verification.test.ts` |
| G2-T13 | Public API, export and import of results | 052, 053 | `src/index.ts` | `api.test.ts` |
| G2-T14 | Regression over the 180 official runs, negative and anti-hardcoding tests, reproducibility | 046, 061, 062 | tests | `regression-g1.test.ts`, `negative.test.ts`, `reproducibility.test.ts` |
| G2-T15 | Architecture checks (no cycles, verifier independence), G1 non-modification | 054 | tests | `architecture.test.ts`, `freeze-protection.test.ts` |
| G2-T16 | Final checks, acceptance matrix, reports and the single audit ZIP | all | documents outside the package | final commands |

Execution cycle: analyze, specify, design, implement, test, correct, verify, document. Defects found while testing are fixed without changing an expectation and are listed in the final report.

## Realized test layout (recorded at G2 close)

The per-module test files planned above were consolidated into eight files; the coverage of each task is unchanged.

| Test file | Tasks | Content |
|---|---|---|
| `tests/negative.test.ts` | T03, T05, T06, T07 | schema, types (no coercion), unknown fields, sequences, request chain, latest-issued disagreement, hash/receipt/manifest, missing optional logs |
| `tests/api.test.ts` | T04, T08, T13 | API composition, provenance on every event, noise separation, logical ids, duplicate run, FileSource, util vectors |
| `tests/divergence.test.ts` | T09, T10, T11, T14 | anti-hardcoding (heal/break runs), label-independence, alignment with shifted timestamps, missing and ambiguous events |
| `tests/verification.test.ts` | T12, T13 | independent verifier on genuine, edited, forged and re-sealed-forged results; export and parse |
| `tests/regression-g1.test.ts` | T14 | 180 official runs, 60 repetition triples, agreement with the G1 reference |
| `tests/reproducibility.test.ts` | T14 | byte-identical export, explicit pairs |
| `tests/architecture.test.ts` | T15 | cycles, verifier independence, Node API use, no write API, determinism, no G1 outputs, no profile names |
| `tests/freeze-protection.test.ts` | T01, T15 | `lab/g1`, root package files and oracle unchanged |

Deviation noted: `state-commits.jsonl` shares the application sequence numbers (it is a subset), so FD-REQ-006 (start at 1, no gaps) is applied to the application log and to the server, network and harness logs; for the commits file the check is uniqueness plus exact equality with the `state.commit` events of the application log (FD-REQ-005).

## R1 (consolidated audit) tasks
| Task | Content | Tests |
|---|---|---|
| G2-R1-T01 | G2-AUD-01: verifier completeness and semantic reference checks; result shape validation | `tests/audit-r1.test.ts` (AUD-01) |
| G2-R1-T02 | G2-AUD-02: corr, array elements, enums, chain identity, readBack agreement; no silent repair | `tests/audit-r1.test.ts` (AUD-02) |
| G2-R1-T03 | G2-AUD-03: empty sets, minimum evidence, receipt/manifest structure, safe ids, limits | `tests/audit-r1.test.ts` (AUD-03) |
| G2-R1-T04 | Handoff observations G2-OBS-01, G2-OBS-02; reports, matrix, package R1 | documents |
| G2-R2-T01 | Residual AUD-01: independent sufficiency of evidence in the verifier (FD-REQ-082) | `tests/audit-r1.test.ts` (AUD-01 residual R2) |
