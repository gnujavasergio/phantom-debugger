# G5 Publication Ready — Requirements

Authority: P09-G5 Integral Execution Plan/Prompt v1.0.0, human authorization of G5 execution (G0–G4 R1 closed). Scope: complete P0-J Case Export, integration/quality/security, Kiro evidence, documentation, publication artifacts, video and Devpost material. Out of scope: G6, external Java/Vue instrumentation, changes to G0–G4 baselines.

## 1. P0-J Case Export (contract `pd.case-export/1`)
| ID | Requirement |
|---|---|
| PR-REQ-001 | From a validated case open in the app, the user can export a versioned JSON investigation file (`pd.case-export/1`) and a simple, safe, navigable HTML rendering of the same data. |
| PR-REQ-002 | The JSON contains: schema/version, export id, export date (browser clock, unverified), generator, origin and trust level of the case, the complete embedded case file unchanged (`pd.case/1` or `/2`: runs PASS/FAIL/CONTROL with events and canonical references, analysis with first divergence and INV-1, Ghost DOM, hypotheses H-STALE-A and H-HTTP429 with evidence for and against, limits, uncertainties), a derived summary, application limitations and integrity. |
| PR-REQ-003 | The summary is derived only from the embedded case (roles present or missing, first divergent decision, first incorrect transitions with event ids and refs, INV-1 findings, Ghost DOM steps, hypotheses with favorable/contradictory evidence and event ids). Nothing is added that the case does not hold. |
| PR-REQ-004 | Integrity: `integrity.canonicalSha256` is SHA-256 over the canonical JSON of the export without the `integrity` member. The JSON file bytes are `canonicalJson(export)`. The HTML shows that hash and never embeds its own hash (circular); a plain-text manifest `<exportId>.sha256` (sha256sum format) lists the SHA-256 of the JSON file bytes and of the HTML file bytes. The text states exactly what each hash covers. SHA-256 is integrity only, not a signature, authorship or date. |
| PR-REQ-005 | Trust is preserved: `prepared` (hash matched the distributed index) vs `external` (imported by the user). An export never upgrades trust. A re-opened or verified export file is reported as declared by the file and never as prepared by the project. |
| PR-REQ-006 | Optional G4 annex: only when a valid, complete experiment exists in the session (own run or imported). It embeds the `pd.experiment/1` record unchanged, with its own origin (`local-session` or `external-imported`), and fixed provenance flags (simulated transport, `verifiedByG2=false`, no G1 Playwright capture, unsigned). It is never presented as G1/G2 evidence. Without the annex the export says so. |
| PR-REQ-007 | A verifier `validateCaseExport` checks: exact keys, forbidden keys, size, embedded case (shape + integrity), origin coherence with the embedded case, summary recomputed from the embedded case, application limitations equal to the application's text, annex (record validation, hash, provenance flags, origin), export id, canonical hash. Re-sealed forgeries are rejected. Unknown or missing members are rejected. |
| PR-REQ-008 | HTML safety: all data escaped; no script, no event handlers, no remote resources, no forms; strict CSP meta (`default-src 'none'`); links are only in-page anchors; text of `javascript:` or markup in imported data renders as inert text. Output is a pure function of the export object. |
| PR-REQ-009 | UI: a "Case Export" view (tab) available with an open case; shows what will be exported, trust level, annex option and its state, the real result of each download (file name, bytes, SHA-256) and clear errors. It never exports unavailable data and never claims an export that was not generated. A "verify an exported file" control validates a file without loading it as a case. |
| PR-REQ-010 | Nothing from G1–G4 is modified: `invariant.ts`, validators, contracts, case files, `sessionComplete`/`importedComplete` separation. |

## 2. Integration, quality, security
| ID | Requirement |
|---|---|
| PR-REQ-020 | Flow prepared case → Time Rift → Ghost DOM → Evidence Board → Guard OFF/ON → Case Export works in the production build (E2E). |
| PR-REQ-021 | Regression: builder 44, web 357, Chromium 83 (484) all still pass, plus new G5 tests (unit, E2E, negative cases, download open-locally test). |
| PR-REQ-022 | Production checks: build, relative URLs, `/cases-r1/` and index, refresh, console/network errors, Web Crypto in a secure context, responsive layout, keyboard navigation. |
| PR-REQ-023 | Security review: import size limits, HTML export tests with hostile payloads, hosting headers and CSP file, secret/path scan of the public tree, licenses of dependencies. |

## 3. Documentation and publication
| ID | Requirement |
|---|---|
| PR-REQ-030 | English README (problem, value, features, PASS/FAIL/CONTROL, quick demo, architecture, install, verified scripts, security, limitations, Kiro use, licenses), open-source LICENSE, judge guide in English, `.kiro/` visible at repository root. |
| PR-REQ-031 | A public-repository staging tree (selection of files) is prepared without secrets, absolute paths, audit ZIPs, raw lab evidence or private documents. |
| PR-REQ-032 | Git writes, GitHub, hosting, YouTube and Devpost actions are performed only when expressly authorized with a concrete target; otherwise artifacts and one grouped list of human steps are delivered. No URL or publication is claimed that is not publicly reachable. |
| PR-REQ-033 | Video script (target 2:45, < 3:00) with real screen captures of the working app, English narration/subtitles; Devpost draft text in English (Costume Contest proposed); final Devpost submission only on explicit human confirmation. |
| PR-REQ-034 | A single consolidated audit: `P09-G5-FINAL-REPORT.md` (matrix G5-W01..W15), `P09-G5-POST-CONTEST-HANDOFF.md`, `P09-G5-AUDIT-PACKAGE.zip`, SHA-256 manifest. G5 is not declared approved. |

## 4. G5 extension: English-first internationalization (authorized after the technical delivery)
| ID | Requirement |
|---|---|
| PR-REQ-040 | The interface is available in English and Spanish. A new visitor always starts in English, whatever the browser language; only an explicit earlier choice (localStorage key `pd.locale`) is honoured. |
| PR-REQ-041 | A visible, keyboard-operable EN / ES switch sits in the header; switching is immediate (no reload), updates `document.documentElement.lang` and announces the change. The open case, selected event, active tab, selected hypothesis and experiment state are kept. |
| PR-REQ-042 | Only the language preference is stored. |
| PR-REQ-043 | Translation is presentation only: evidence, case files, event ids, hashes, contracts (`pd.case/1,2`, `pd.case-index/1`, `pd.experiment/1`, `pd.experiment.event/1`, `pd.case-export/1`), validators, `invariant.ts`, the export JSON and the English export HTML do not depend on the language. Validator problem lists and recorded evidence wording are shown as emitted. |
| PR-REQ-044 | No translation key or untranslated interface text is visible in either language; both languages carry the same placeholders. |
| PR-REQ-045 | Product and technical names are kept (Phantom Debugger, Time Rift, Ghost DOM, Evidence Board, Case Export, SearchRace, PASS/FAIL/CONTROL, INV-1, Guard OFF/ON). |
