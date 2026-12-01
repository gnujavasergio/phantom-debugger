# Phantom Debugger: Prove the First Divergence

Phantom Debugger is a visual investigation tool for divergences between **real executions** of the same application. It finds the **first significant divergence**, shows the evidence behind it, and lets you run a **controlled experiment** (Guard OFF / Guard ON) to test your hypothesis. The whole investigation can be exported as a verifiable file.

Kiroween 2026 entry, proposed category: **Costume Contest**. License: MIT.

> The interface is available in **English (default) and Spanish**. Use the **EN / ES** switch in the header; the choice is remembered in your browser (only the language preference is stored). The recorded evidence (case files, experiment records) keeps its original wording; the exported HTML is always in English.

## The problem: SearchRace

A search box sends two requests ("kiroween", then "kiro"). The answer to the older request ("kiro") arrives last and overwrites the newer state, so the page shows results for the wrong query. It is a race condition between asynchronous responses. Reproducing it is easy; **proving where the runs first diverge, and why**, is the hard part.

The data are three real executions captured with Playwright in Chromium (phase G1):

| Role | Setup | Outcome |
|---|---|---|
| **FAIL** | Guard OFF | The older response overwrites the newer state (INV-1 violated) |
| **PASS** | Guard ON, secondary response 200 | The older response is rejected as obsolete |
| **CONTROL** | Guard ON, secondary response HTTP 429 | Same 429 as the failing scenario, no violation |

CONTROL is what refutes "HTTP 429 caused it" as a sufficient cause: the 429 alone did not reproduce the defect.

## Features

- **Time Rift**: aligned timeline of the runs. ⚠ marks the first incorrect transition, ◆ the first divergent decision.
- **Ghost DOM Diff**: visible state before and after each state commit, per run.
- **Evidence Board**: hypotheses `H-STALE-A` (supported) and `H-HTTP429` (not sufficient) with evidence for and against. Every evidence item links to events and to the original file, line and hashes.
- **Controlled experiment (Guard OFF/ON)**: runs the scenario live in the browser with the same stimulus in both arms; only the Guard changes. Records explicit `StateCommit` events, evaluates INV-1 independently and compares the arms. The transport is **simulated** and labelled as local evidence.
- **Case Export (P0-J)**: one versioned JSON file (`pd.case-export/1`), a simple, safe, navigable HTML page and a SHA-256 manifest. Includes an optional, separate-provenance annex with the Guard OFF/ON experiment. A built-in verifier re-checks integrity and coherence.
- **English / Spanish interface**: English is the default for every new visitor, whatever the browser language. Switching is immediate and keeps the open case, the selected event, the active tab and the experiment. Translation is presentation only: evidence, hashes, contracts and exports do not depend on the language.
- **Trust levels**: prepared cases (hash matches the distributed index), imported cases (external, declared by their own file), local experiments and imported experiment records stay distinct everywhere, including in exports.

## Quick start

Requirements: Node.js >= 24.22.1 and npm. Chromium for the end-to-end tests.

```bash
git clone https://github.com/gnujavasergio/phantom-debugger.git
cd phantom-debugger
npm ci                       # root: Playwright 1.65.1 (test runner)
npx playwright install chromium
(cd packages/evidence-core && npm ci && npm run build)             # the web app type-checks against this build
(cd packages/investigation-case-builder && npm ci && npm run build)
cd apps/phantom-web
npm ci
npm run build                # type check + production build (dist/)
npm run preview              # http://127.0.0.1:4173
```

Development server: `npm run dev` (http://127.0.0.1:5173).

### Tests

```bash
cd apps/phantom-web
npx vitest run                                   # unit tests
npx playwright test -c playwright.config.ts      # end-to-end tests in Chromium (needs `npm run build` first)
```

The test counts of the delivered version are in [docs/TESTING.md](docs/TESTING.md). Tests of `packages/evidence-core` and `packages/investigation-case-builder` regenerate the prepared cases from the original G1 evidence (about 74 MB), which is **not** included in this repository. The shipped prepared cases in `apps/phantom-web/public/cases-r1/` are verified by the web tests against their recorded SHA-256 hashes.

## Architecture

```
apps/phantom-web/            Vue 3 + Vite + TypeScript (ESM) single-page app, static output
  public/cases-r1/           prepared cases (pd.case/2) + index (pd.case-index/1)
  src/i18n/                  English/Spanish catalogs and the reactive translate function (presentation only)
  src/lib/                   case validation, canonical JSON, SHA-256 (Web Crypto)
  src/components/            Time Rift, Ghost DOM, Evidence Board, Limits, Controlled Experiment, Case Export
  src/experiment/            scheduler, fixture, recorder, runner, INV-1, comparison, validation (pd.experiment/1)
  src/export/                Case Export: contracts, summary, build, safe HTML renderer, verifier (pd.case-export/1)
packages/evidence-core/      event normalization, alignment, first divergence, INV-1 (frozen engine, G2)
packages/investigation-case-builder/   builds verified case files from G1 evidence
.kiro/                       specs and steering used to build the project
```

Technical validation details (the lists of problems found by the validators) and the original wording of recorded evidence are shown as emitted, not translated.

Contracts: `pd.case/1`, `pd.case/2`, `pd.case-index/1`, `pd.experiment/1`, `pd.experiment.event/1`, `pd.case-export/1`.

## Integrity and security model

- SHA-256 verifies **integrity only**. It is not a digital signature and does not prove authorship or time.
- Every loaded case and experiment is validated structurally and semantically, and its hashes are recomputed in the browser. Re-sealed forgeries (edit, then recompute hashes) are rejected when the content contradicts its own events.
- Case Export: `integrity.canonicalSha256` covers the JSON without its `integrity` member. The HTML shows that hash and never its own (circular); the `.sha256` manifest lists the SHA-256 of the JSON and HTML file bytes (`sha256sum -c` compatible).
- The exported HTML has no script, no remote resource and no form; all data are escaped; its CSP is `default-src 'none'`.
- The app ships a strict CSP (no inline script or style, same-origin only) as a meta tag and in `apps/phantom-web/public/_headers` for hosts that support it.
- Import limits: case 5 MiB, experiment record 2 MiB, export file 8 MiB.

## Limitations

- **Scope**: one scenario (SearchRace) and one invariant (INV-1). It is not a universal root-cause engine and does not instrument other applications.
- **Causality**: findings are limited to the recorded runs and the controlled comparison. Correlation is not causation.
- **Experiment transport is simulated** in the browser. It is not HTTP traffic and not a Playwright capture. It is not processed by the G2 verifier and is not signed.
- No server component and no accounts: everything runs in the browser. A secure context (HTTPS or localhost) is needed for Web Crypto.
- GitHub Pages cannot set HTTP headers; the CSP meta tag applies there.
- The prepared cases come from one batch of G1 runs; they are not a statistical sample.

## Built with Kiro

The project was built spec-first with Kiro CLI. See [docs/KIRO-USAGE.md](docs/KIRO-USAGE.md) for what was done and what was not. The `.kiro/` folder is at the repository root (specs and steering).

## For judges

Start with [docs/JUDGE-GUIDE.md](docs/JUDGE-GUIDE.md) (five-minute walkthrough). Third-party licenses: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
