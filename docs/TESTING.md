# Testing

Results of the delivered version (Chromium 159, Node 24.22.1; real runs, logs kept in the project's audit package, not in this repository):

| Suite | Command | Result |
|---|---|---|
| Case builder package | `cd packages/investigation-case-builder && npx vitest run` | 44 passed (needs the original G1 evidence, not published) |
| Web unit tests | `cd apps/phantom-web && npx vitest run` | 409 passed |
| End-to-end (Chromium, production build) | `cd apps/phantom-web && npm run build && npx playwright test -c playwright.config.ts` | 96 passed |

What the Case Export tests cover: JSON and HTML build for every prepared case, deterministic output, hash coverage (`canonicalSha256` vs file hash vs manifest), trust preservation, annex provenance, hostile text in imported cases rendered inert, forged files re-sealed with recomputed hashes, downloads read from disk, the HTML opened from `file://` with no script, no remote request and no dialog, responsive layout and keyboard operation.

Production checks: no console errors or failed requests on load, only same-origin requests, Web Crypto in a secure context, case files served with their recorded hashes, relative asset URLs, no source maps, reload restarts cleanly, and the page CSP blocks inline script and remote images.

## What the public CI runs
The GitHub Actions workflow (`.github/workflows/ci-pages.yml`) does a clean `npm ci`, builds `evidence-core` and `investigation-case-builder`, builds the web app, then runs the **web unit tests (409) and the Chromium end-to-end tests (96): 505 tests**. The builder package tests (44) and the engine tests need the original G1 evidence (about 74 MB), which is not distributed, so they ran only in the development environment (549 tests in total there). The first CI run is the first real clean-install check of the public repository.
