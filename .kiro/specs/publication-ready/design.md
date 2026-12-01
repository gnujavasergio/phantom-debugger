# G5 Publication Ready — Design

## Module `apps/phantom-web/src/export/`
- `contracts.ts`: `CASE_EXPORT_SCHEMA = 'pd.case-export/1'`, types, `APP_LIMITATIONS`, `MAX_EXPORT_BYTES`, fixed annex provenance.
- `summary.ts`: `deriveSummary(case)` pure; reads only the embedded case (roles, first divergent decision, first incorrect transitions, INV-1 findings, ghost steps, hypotheses and evidence). Missing roles are listed, not invented.
- `build.ts`: `buildCaseExport({ loaded, annex?, clock })` returns the sealed export object and the file texts. Rejects when the case fails shape/integrity again, or the annex is not valid and complete. `exportBaseName`, `manifestText`.
- `html.ts`: `renderExportHtml(exp)` pure; `esc()` for every string; fixed template, no script, CSP meta, anchors only.
- `verify.ts`: `validateCaseExport(text)` full verifier (see PR-REQ-007), reusing `validateCaseShape`, `checkCaseIntegrity`, `forbiddenKeys`, `validateExperiment`, `canonicalJson`, `sha256Hex`. Result states trust is *declared by the file*.
- Component `CaseExport.vue`, view id `export`, tab "Case Export". The store gets only the new view id; `experiment` store is read-only here (`record`, `complete`, `source`).

## Contract shape
`{ schema, exportVersion:1, exportId, exportedAt, generator, origin{caseSchema,caseId,title,trust,openedAs,indexHashMatches,caseFileSha256,caseCanonicalSha256,integrityRecheckedInBrowser}, case, summary, experimentAnnex|null, limitations[], integrity{algorithm,canonicalSha256,covers,htmlRelation,note} }`.
`exportId = CX-<caseCanonicalSha256[0..12]>-<annex ? 'X'+recordSha[0..8] : 'N'>` (deterministic, no hash of itself).

## Hashes (no circularity)
1. `integrity.canonicalSha256` = SHA-256(canonicalJson(export minus `integrity`)).
2. JSON file bytes = canonicalJson(export) (includes integrity). File SHA-256 shown in UI and manifest.
3. HTML file bytes = UTF-8 of `renderExportHtml(export)`; it contains hash (1); its own SHA-256 goes to the manifest only.
4. Manifest `<exportId>.sha256`: `sha256sum -c` compatible lines for the JSON and HTML files.

## Trust
`origin.trust` copies `trustLevel(loaded)`. The verifier never returns "prepared by project": the result carries `declaredTrust` and a fixed sentence. The annex carries its own origin; `sessionComplete` → `local-session`, `importedComplete` → `external-imported`; neither raises the case trust.

## Security
Verifier limits: bytes (MAX_EXPORT_BYTES 8 MiB), depth, forbidden keys. HTML: see PR-REQ-008. Hosting: `public/_headers` (CSP, nosniff, referrer, frame) for Netlify/Cloudflare Pages style hosts; GitHub Pages cannot set headers (documented limit); `index.html` CSP meta.

## Tests
Unit `tests/export/*.test.ts` (build, summary, html hostile payloads, verify positive/negative, resealed forgeries, annex). E2E `e2e/case-export.spec.ts` (flow, downloads read from disk, HTML opened in a fresh page with scripts blocked check, verify control, negative import). Regression of the 484.

## Publication tree
`lab/g5/scripts/make-public-tree.py` copies an allowlist (apps, packages, root manifests, `.kiro`, docs, README, LICENSE, selected prepared cases) into a staging directory outside the repo, scans for secrets/absolute paths, and writes a manifest. No Git write operations.

## G5 extension: internationalization design
- Decision: no i18n library. Two typed catalogs and a reactive `t()` are enough for two languages and one SPA, add no dependency and keep the build unchanged. A library (vue-i18n) would add a dependency and runtime for no feature needed here (no plurals, no date or number formatting, no lazy loading).
- `src/i18n/index.ts`: `locale` ref (default `en`; stored `pd.locale` honoured), `t(key, params)`, `tOr`, `setLocale(l, persist)`, `errText`. `src/i18n/msgs-*.ts`: entries `[spanish, english]`, so a key cannot exist in one language only; `MsgKey` is derived from the catalog, so a wrong key fails type checking.
- Strings built outside templates (layout labels, trust wording, load errors, live status) call `t()` when read and keep their key (`Msg`, `ErrInfo`), so what is on screen is re-translated on a language switch.
- Recorded wording that is data (Spanish statements inside `pd.experiment/1`, stimulus row names, the two hypothesis titles, the case title word "repetición") is mapped or rebuilt only for display (`experiment/present.ts`); the record is never edited.
- Existing suites assert the Spanish wording and run with the stored preference `es` (`tests/setup-locale.ts`, Playwright `storageState`).
