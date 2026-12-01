# Tasks: controlled-verification (G4)

| Task | Content | Requirements | Code | Tests |
|---|---|---|---|---|
| G4-T01 | Preservation check (initial) and Git state | 040 | `lab/g4/scripts/preservation-check.py` | records |
| G4-T02 | Specs (this trio) | all | `.kiro/specs/controlled-verification/*` | review |
| G4-T03 | Contracts and fixture (SearchRace TS port) | 001, 002, 010 | `src/experiment/{contracts,fixture,recorder}.ts` | unit |
| G4-T04 | Controlled transport, scheduler and runner | 001, 003, 004, 005, 006 | `scheduler.ts`, `runner.ts` | unit, determinism |
| G4-T05 | INV-1 and comparison from events | 011, 012, 034 | `invariant.ts`, `comparison.ts` | unit |
| G4-T06 | Integrity and semantic validation | 020-024 | `integrity.ts`, `validation.ts` | negative tests |
| G4-T07 | Anti-hardcoding and mutation tests | 041 | tests | unit |
| G4-T08 | Time Rift adapter, store, UI components | 030-035 | `adapter.ts`, `components/*`, `layout.ts` | e2e |
| G4-T09 | Evidence Board, Limits and navigation integration | 032, 033 | `EvidenceBoard.vue`, `LimitsPanel.vue`, `App.vue`, `store.ts` | e2e |
| G4-T10 | E2E (Chromium), downloaded evidence records, screenshots | 042, AC09-AC11 | `e2e/controlled-experiment.spec.ts` | Playwright |
| G4-T11 | Regression of G3 (builder, web, e2e) and preservation (final) | 040 | logs | commands |
| G4-T12 | Reports, handoff, single consolidated package | all | documents | review |

## R1 tasks
| ID | Task | Requirement | Verification |
|---|---|---|---|
| G4-R1-T01 | Reproduce AUD-01..03 before the fix (`lab/g4/evidence/records-r1/repro-before-fix-R1.log`) | 044-049 | vitest `tests/experiment/audit-r1.test.ts` against unfixed code |
| G4-R1-T02 | Strict event schema and correlation checks | 044, 045 | unit |
| G4-R1-T03 | Store provenance and non-mutating failed import; UI origin labels | 046-048 | unit + `e2e/g4-r1.spec.ts` |
| G4-R1-T04 | Scenario-derived limitations and statements | 049 | unit + e2e |
| G4-R1-T05 | Final run, preservation-final, manifest, reports, R1 package | all | commands |
