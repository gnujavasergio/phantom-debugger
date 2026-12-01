# Tasks: investigation-ui (G3)

| Task | Content | Requirements | Code | Tests |
|---|---|---|---|---|
| G3-T01 | Baselines, Git state, hashes recorded before writing | 054 | records outside the repo | `freeze` test |
| G3-T02 | Specs (this trio) | all | `.kiro/specs/investigation-ui/*` | review |
| G3-T03 | Isolated installation: Vue, Vite, plugin, vue-tsc, TypeScript, Vitest | 053, 054 | `apps/phantom-web/package*.json`, `packages/investigation-case-builder/package*.json` | build |
| G3-T04 | Builder: case contract, derivations, integrity, CLI | 001..007 | `packages/investigation-case-builder/src/*` | `tests/*.test.ts` |
| G3-T05 | Prepared cases (3) generated from the official batches | 006 | `apps/phantom-web/public/cases/*` | builder + e2e |
| G3-T06 | Web lib: canonical JSON, hashing, case validation, layout, ghost, hypotheses view | 011..013, 020, 031 | `apps/phantom-web/src/lib/*` | `tests/*.test.ts` |
| G3-T07 | Shell, selector, loader, store, theme | 010..013, 050..053 | `src/App.vue`, `src/store.ts`, `src/styles.css` | e2e |
| G3-T08 | Time Rift SVG | 020..024 | `src/components/TimeRift.vue` | e2e |
| G3-T09 | Ghost DOM Diff | 030..032 | `src/components/GhostDom.vue` | e2e |
| G3-T10 | Evidence Board Lite and limits view | 040..043 | `src/components/EvidenceBoard.vue`, `LimitsPanel.vue` | e2e |
| G3-T11 | E2E suite, accessibility and responsive checks, screenshots | 050, 051, 052 | `apps/phantom-web/e2e/*` | Playwright |
| G3-T12 | Final checks: typecheck, build, tests, G1/G2 integrity, Git state | 054 | logs | commands |
| G3-T13 | `P09-G3-FINAL-REPORT.md`, `P09-G3-TO-G4-HANDOFF.md` | all | documents | review |

## R1 tasks (consolidated audit)
| Task | Content | Requirements | Tests |
|---|---|---|---|
| G3-R1-T01 | Preservation check script and initial record; reproduction of the reported defects as failing tests | 054 | `lab/g3/evidence/r1-records/*` |
| G3-R1-T02 | AUD-01 validator, loader dry run, safe canonicalization | 060-064 | `audit01.test.ts`, e2e AUD-01 |
| G3-R1-T03 | AUD-02 trust levels and wording | 065 | `audit02-05.test.ts`, e2e AUD-02 |
| G3-R1-T04 | AUD-03 hypothesis evidence with references, `pd.case/2`, reference UI | 066, 067 | builder and web tests, e2e AUD-03 |
| G3-R1-T05 | AUD-04 output protection and atomic publication | 068 | builder `audit-r1.test.ts` |
| G3-R1-T06 | AUD-05 navigation, expected query, hypothesis rules, G1 contrast | 069-072 | builder, web, e2e AUD-05 |
| G3-R1-T07 | R1 cases generated into a new directory; final run, final preservation record, reports, package R1 | all | logs |

## R2 tasks (residuals)
| Task | Content | Requirements | Tests |
|---|---|---|---|
| G3-R2-T01 | Initial preservation record; negative reproductions saved before the fix | 054 | `lab/g3/evidence/r2-records/*` |
| G3-R2-T02 | Ghost/final/comparison/findings coherence; app-defined signature warning | 073-076 | `audit-r2.test.ts` (web), e2e R2 |
| G3-R2-T03 | Reference/event correspondence; verdict vs evidence | 077, 078 | same |
| G3-R2-T04 | Unevaluated runs are not observations | 079 | builder `audit-r2.test.ts` |
| G3-R2-T05 | Final run, final preservation record, reports, package R2 | all | logs |
