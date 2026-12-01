# Design: controlled-verification (G4)

## Architecture
```
apps/phantom-web/src/experiment/
  contracts.ts    pd.experiment/1 types, constants (scenario, limits)
  fixture.ts      SearchRace app logic in TypeScript: decide(), createApp(), synchronous response handler (decide → commit → render), in-memory view with read-back
  scheduler.ts    ControlledTransport: requests are Promises settled only by release(); barriers (whenHandled)
  recorder.ts     event log (seq, ts noise, corr, data), stable ids
  runner.ts       runArm(), runExperiment(): issue A,B → release S,B,A with barriers → freeze → arm record
  invariant.ts    INV-1 over events only (independent of fixture)
  comparison.ts   stimulus equivalence, first divergent decision, final state, INV-1 outcomes, conclusions
  integrity.ts    sealing and checking (SHA-256 of canonical JSON per section and whole)
  validation.ts   semantic validation of pd.experiment/1 (recomputes everything)
  adapter.ts      experiment record → Time Rift layout input (shared layout code)
  store.ts        session state (arms, record, validation)
src/components/ControlledExperiment.vue, ExperimentTimeline.vue, ExperimentEvidence.vue
tests/experiment/*.test.ts (vitest, node), e2e/controlled-experiment.spec.ts (Playwright)
lab/g4/{scripts,evidence,manifests}
```
G3 integration (minimal): `App.vue` (tab and welcome entry), `store.ts` (view `experiment`), `lib/layout.ts` (accepts a structural `LayoutInput`, optional band `title`), `EvidenceBoard.vue` and `LimitsPanel.vue` (experiment section and investigation state). `validateCaseShape`, loaders, trust levels and canonicalization are untouched in behaviour.

## Execution model
The fixture is a TypeScript port of the decision, commit and render steps of the G1 SearchRace page (`lab/g1/scripts/searchrace/fixture/public/app.js`): `decide(guard, latestIssuedSeq, request)` (OFF → accepted/guard-off; ON → rejected/obsolete if `issueSeq < latestIssuedSeq`, else accepted/current), a synchronous handler (`response.processed` → `decision` → `state.commit` → render + read-back → `dom.updated`), and the secondary handler which never touches the search state. The port is a new implementation (not a copy of G1 code and not G1 evidence).
The transport is injected: `ControlledTransport.fetch(url)` returns a Promise settled by `release(requestId)`. The runner awaits each handler's completion (`whenHandled`) before the next release, so the order S, B, A is enforced by barriers. Between issue and release real asynchronous suspension happens (awaits on Promises). No timer decides the order.
Events: envelope `{schemaVersion:'pd.experiment.event/1', source:'app'|'controller', runId, seq, type, stage, ts{tsWallMs,tsPerfMs}, corr{requestId,label,issueSeq,releaseId}, data}`; types `app.ready`, `request.issued`, `secondary.issued`, `response.released` (controller), `response.processed`, `decision`, `state.commit`, `dom.updated`, `secondary.processed`, `arm.completed` (controller). `ts` is noise.

## pd.experiment/1
`{schema, experimentId, kind:'controlled-guard-contrast', generator{app, module, version}, scenario{queries, labels, responses, secondary{status, simulated:true}, afterIssueSeq, emissionOrder, releasePolicy}, provenance{origin:'local-browser-session', transport:'simulated-in-browser', trust:'local-unverified', verifiedByG2:false, g1PlaywrightCapture:false, signature:'none'}, browser{userAgent, language, platform}, arms:[{armId, guard, runId, events[], completed}], results{OFF{...}, ON{...}}, comparison{...}, statements{observation, inference, experimentalResult, limitation}, limitations[], warnings[], integrity{algorithm, sections{...}, canonicalSha256}}`.
`results` and `comparison` are derived and **recomputed** by the validator. Integrity: `sections[name] = sha256(canonicalJson(section))`; `canonicalSha256` = sha256 of the document without `integrity`. Same canonical JSON as G3 (`src/lib/canonical.ts`).

## Validation (validation.ts)
Schema and types; two arms OFF and ON; scenario constants; per arm: contiguous `seq`, monotone `tsPerfMs`, request chain per request (issued → processed → decision → commit [→ dom.updated if applied]), release events present and in policy order, decision equals `decide(guard, latestIssuedSeq, issueSeq)` recomputed from `request.issued` events, commit states continuous and equal to the fixture response for the request term, read-back equal to state, secondary status constant and equal in both arms, scenario equal in both arms except guard; recomputation of INV-1 and comparison and equality with the recorded ones; statements consistent with results (OFF violated and ON preserved ⇔ the experimental-result statement says so); completeness.

## UI
Tab "Experimento controlado" (always reachable). Controls: fieldset radio Guard OFF/ON, "Ejecutar escenario", "Ejecutar ambos brazos", "Reiniciar". Panels: current arm result (visible term and items, decision for A, commits, INV-1), comparison table, timeline (two bands, shared layout), events table with selection, evidence/integrity panel (record hashes, validation result, provenance badges), conclusions separated into four labelled groups, export and import. Evidence Board and Limits show the session's experimental result with the local-evidence label.

## Safety and trust
Local record label "Evidencia local nueva" is never upgraded. Import of an experiment file validates before showing. No HTML injection. The warning that SHA-256 is not a signature is defined by the application.

## R1 design notes
- `validation.ts`: `KEYS` tables with exact key sets per event type; `keysOk`, `shape()`; `ctx` carries `releaseId`; `chain()` checks `corr` of chain events against the request and release. Cross-arm stimulus equivalence is checked only when both arms are completed.
- `comparison.ts`: `limitationsFor(scenario)`; `LIMITATIONS = limitationsFor(DEFAULT_SCENARIO)`; `buildStatements(results, cmp, sc = DEFAULT_SCENARIO)`.
- `store.ts`: `run()` starts a fresh experiment when `source === 'imported'`; a failed import validates first and mutates nothing; computed `sessionComplete` and `importedComplete` (`complete` unchanged).
- UI: origin badge `exp-origin`; `ExperimentSummary` with session / imported / none states; `EvidenceBoard` `exp-state-done` only for `sessionComplete`, `exp-state-imported` for imports.
