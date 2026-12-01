# G5 Publication Ready — Tasks

| ID | Task | Requirements | Verification |
|---|---|---|---|
| G5-T01 | Preservation initial (read-only) and repository inventory | PR-REQ-010 | `lab/g5/evidence/records/preservation-initial.txt` |
| G5-T02 | Specs (this folder) | all | review |
| G5-T03 | `export/contracts.ts`, `summary.ts`, `build.ts` | 001-006 | unit |
| G5-T04 | `export/html.ts` safe renderer | 008 | unit with hostile payloads |
| G5-T05 | `export/verify.ts` verifier incl. forged re-sealed files | 007 | unit negative cases |
| G5-T06 | `CaseExport.vue`, tab, download, verify control | 009 | e2e |
| G5-T07 | E2E: full flow, downloads on disk, HTML opened locally, negative imports | 020 | Playwright |
| G5-T08 | Regression 484 + new tests; fix defects | 021 | logs with exit codes |
| G5-T09 | Production checks: preview build, relative URLs, refresh, console/network, headers file, responsive, keyboard | 022, 023 | e2e + script |
| G5-T10 | Public tree script, secret/path scan, LICENSE, README, judge guide | 030, 031 | scan log |
| G5-T11 | Kiro evidence (specs, steering, hooks present, logs) | 030 | factual inventory |
| G5-T12 | Video script, real screen captures, subtitles; Devpost draft | 033 | files |
| G5-T13 | External publication steps (authorized only) and human step list | 032 | statuses |
| G5-T14 | Preservation final, manifest, report, handoff, single audit ZIP | 034 | commands |

## G5 extension tasks
| ID | Task | Requirements | Verification |
|---|---|---|---|
| G5-T15 | i18n module, catalogs, selector | 040-042, 045 | unit + e2e |
| G5-T16 | Localize all views, stores, layout, errors; presentation-only statements | 043, 044 | `tests/i18n.test.ts`, `e2e/i18n.spec.ts` |
| G5-T17 | Keep existing suites on the Spanish wording; regression | 043 | full unit + e2e |
| G5-T18 | Publish to the authorized repository, CI, Pages, public check in both languages | PR-REQ-032 | public-check |
| G5-T19 | New English video, captions, metadata | PR-REQ-033 | ffprobe, frames |
