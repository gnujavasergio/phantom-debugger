# Design: investigation-ui (G3)

## Architecture
```
lab/g1 evidence ──read-only──> evidence-core (G2, dist) ──> investigation-case-builder (Node) ──> apps/phantom-web/public/cases/*.json
                                                                                              \--> apps/phantom-web (Vue 3, static) --Web Crypto--> hash checks
```
- `packages/investigation-case-builder` (TypeScript ESM, Node): `buildCase(spec)` and a CLI. It imports the built G2 package by relative path (`../../evidence-core/dist/index.js`) so that no dependency or G2 file changes. Resolves G2-OBS-01 (no Node engine in the browser) and G2-OBS-02 (events come from `normalizeRuns`).
- `apps/phantom-web` (Vue 3 + Vite + TypeScript): static. `src/lib` has the pure logic (case validation, canonical JSON, Web Crypto hashing, timeline layout, ghost comparison, hypothesis presentation), `src/components` the views. The browser never imports evidence-core.

## Contract `pd.case/1`
`schema, caseId, title, builder{name,version}, source{batch, repetition, runs[{role, runId, receiptSha256, manifestSha256, files[], finalState{path, sha256}}]}, analysis (AnalysisResult), verification{ok, performedBy, checks[], discrepancies[]}, runs[{runId, role, profile, events[CanonicalEvent]}], ghost{runs[{runId, role, steps[], final}]}, hypotheses[], limits{statement, doesNotShow[], notes[]}, integrity{algorithm, note, sections{name: sha256}, canonicalSha256}`.
Canonical JSON = evidence-core `canonicalJson` (sorted keys, 2 spaces, trailing newline); the browser reimplements the same algorithm (`src/lib/canonical.ts`) and a Node test proves byte equality on real case files.
Roles (`FAIL`, `PASS`, `CONTROL`) are labels from the batch record, used only for presentation and for choosing which hypothesis evidence to quote; every verdict is computed from events.

## Derivations (builder, from events only)
- **Ghost steps**: for each `state.commit` event in `seq` order: `activeQuery` = term of the `request.issued` with the highest `issueSeq` among those with lower `seq`; `latestQuery`; `committedQuery` = commit term; `applied` = `fields.mutated`; `decision`/`reason`/`guard` from the decision event; `before`/`after` state; `expectedVisible` = results belonging to the latest issued query when applied by a commit of that query (otherwise unchanged); `overwrite` = INV-1 finding present for that commit.
- **Hypotheses**: `H-HTTP429`: collects secondary status per run (`secondary.processed.fields.status`) and INV-1 violations per run. If a run with 429 has no violation ⇒ `not-sufficient` with contradictory evidence; if all runs with 429 have a violation and no 429-run is clean ⇒ `inconclusive`; no 429 ⇒ `not-tested`. `H-STALE-A`: supported when a run has an INV-1 violation for a request older than the latest issued, and a comparison has a first divergent decision where the base accepted and the other rejected that request; otherwise `inconclusive`. Evidence items quote event ids and references.

## UI
Views (tabs, state in a single reactive store `useInvestigation`): **Time Rift**, **Ghost DOM**, **Evidence Board**, **Límites e integridad**. Shared state: case, selected event id, compared run, selected hypothesis. Time Rift layout: x = processing order index inside the run (equal spacing) so the asynchronous crossing is visible, y = lane per logical request (A, B, secondary, app) inside a run band; dashed vertical links join aligned pairs; the first divergent decision and the first incorrect transition carry marker glyphs and text labels (not colour only). Events are SVG groups with `role="button"`, `tabindex` (roving), `aria-label`, keyboard arrows. Ghost DOM and Evidence Board render only text.
Accessibility: landmarks, skip link, focus-visible rings, text alternatives, colour plus shape/text, `prefers-reduced-motion`. Responsive: SVG scales by `viewBox`, panels stack under 900 px, horizontal scroll container for the Time Rift under 600 px.

## Safety
No `v-html`/`innerHTML`; typed JSON rendered as text; file import limited to 5 MiB, JSON only, validated before use; no external requests (CSP meta `default-src 'self'`).

## Tests
Builder unit/integration tests (Vitest, real evidence, negative tests altering the input), web `lib` unit tests (Vitest), E2E (Playwright from the root installation, reused, headless Chromium 159) for the flow, keyboard, tampering, responsive, accessibility checks and screenshots stored under `lab/g3/evidence/` with SHA-256.

## R1 design changes (consolidated audit)
- **Contract:** `pd.case/2` adds `EvidenceItem.claim` (`evidence` | `interpretation`) and `GhostStep.decisionEventId`. The web application reads `pd.case/1` (legacy, flagged) and `pd.case/2`. Prepared R1 cases live in `apps/phantom-web/public/cases-r1/`; the first-delivery cases in `public/cases/` are preserved unchanged and are used only as legacy fixtures.
- **Validation:** `validate.ts` is a full semantic validator (relations between runs, events, alignments, comparisons, findings, ghost steps, hypotheses and verification). `loader.ts` runs `layoutTimeRift` as a dry run. `canonical.ts` rebuilds objects with `Object.fromEntries`; `forbiddenKeys` refuses `__proto__`, `constructor`, `prototype`.
- **Trust:** `trustLevel(loaded)` = `prepared` only if the file came from the distributed index and its hash matched; everything imported is `external`. `trustView` holds the wording; `App.vue` and `LimitsPanel.vue` render it.
- **References:** `RefList.vue` shows run id, file, line and both full hashes with a copy button. The builder's `verifyEvidenceReferences` recomputes line and file hashes from the original files (read only).
- **Output protection:** `assertSafeOutDir` resolves symbolic links for the existing part of the path and compares with the protected roots (inside, equal or ancestor), then `buildPreparedCases` builds in memory, writes to `.pd-incomplete-*`, and publishes with one `renameSync`; failures leave `INCOMPLETE.txt`.
- **Derivations:** `deriveHypotheses` rules in IUI-REQ-071/072; the Ghost DOM expected query uses `latestIssuedQuery`.

## R2 design changes (residuals)
- `validate.ts` now checks the internal coherence of the derived data against the canonical events (steps, final state, comparisons, recomputed first divergent decision and INV-1 findings, references vs supporting events, verdict vs evidence). The case remains self-contained: it is checked against its own events, which is coherence, not external truth.
- `APP_SIGNATURE_WARNING` (model.ts) is the only signature warning shown; `integrity.note` is never rendered.
- `derive.ts`: `observed` = INV-1 `checked` > 0 per run; unobserved runs yield interpretations only. The R1 prepared cases did not change (regenerated in a temporary directory: byte-identical), so no new case version was produced.
