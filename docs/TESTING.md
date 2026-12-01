# Testing

Results of the delivered version (Chromium 159, Node 24.22.1; real runs, logs kept in the project's audit package, not in this repository):

| Suite | Command | Result |
|---|---|---|
| Case builder package | `cd packages/investigation-case-builder && npx vitest run` | 44 passed (needs the original G1 evidence, not published; unchanged by the i18n work) |
| Web unit tests | `cd apps/phantom-web && npx vitest run` | 427 passed |
| End-to-end (Chromium, production build) | `cd apps/phantom-web && npm run build && npx playwright test -c playwright.config.ts` | 113 passed |

What the Case Export tests cover: JSON and HTML build for every prepared case, deterministic output, hash coverage (`canonicalSha256` vs file hash vs manifest), trust preservation, annex provenance, hostile text in imported cases rendered inert, forged files re-sealed with recomputed hashes, downloads read from disk, the HTML opened from `file://` with no script, no remote request and no dialog, responsive layout and keyboard operation.

Production checks: no console errors or failed requests on load, only same-origin requests, Web Crypto in a secure context, case files served with their recorded hashes, relative asset URLs, no source maps, reload restarts cleanly, and the page CSP blocks inline script and remote images.

## What the public CI runs
The GitHub Actions workflow (`.github/workflows/ci-pages.yml`) does a clean `npm ci`, builds `evidence-core` and `investigation-case-builder`, builds the web app, then runs the **web unit tests (427) and the Chromium end-to-end tests (113): 540 tests**. The builder package tests (44) and the engine tests need the original G1 evidence (about 74 MB), which is not distributed, so they ran only in the development environment (584 tests in total there). The first CI run is the first real clean-install check of the public repository.

## Language tests
`tests/i18n.test.ts` (18 tests) and `e2e/i18n.spec.ts` (17 tests) cover: English as the default even with a Spanish browser, EN to ES and back without reload, `lang` attribute, persistence after reload (only `pd.locale` is stored), catalog completeness (same placeholders in both languages, no key used in the source is missing, no key visible on screen), a complete English interface in every view, the investigation state and the experiment kept across switches, errors re-translated when the language changes, exports byte-identical in both languages, keyboard operation and layout at 360, 390, 820 and 1600 px in both languages.
The pre-existing suites assert the Spanish wording, so they run with the stored preference `es` (`tests/setup-locale.ts` for unit tests, `storageState` in `playwright.config.ts` for E2E). Their expectations were not changed, except where the text itself moved (see the project report).
