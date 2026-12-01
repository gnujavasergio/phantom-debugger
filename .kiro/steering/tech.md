---
inclusion: always
---

# Technology

## Pinned environment (see lab/g1/manifests/G1-A01-environment.txt)
- Node.js 24.22.1, npm 11.19.1
- Playwright / @playwright/test 1.65.1 (exact version, no ranges)
- Chromium 159.0.8154.6 (Chrome for Testing, Playwright build 1255)
- Kiro CLI 3.4.0 (Harness V3), Git

## Language and modules
- Product code: TypeScript, ESM.
- Future frontend: Vue 3 + Vite.
- Existing G1 diagnostic scripts stay CommonJS (`.cjs`). `package.json` has `"type": "commonjs"`; resolve any module-type change in a spec before touching it.

## Rules
- Do not install dependencies, or edit `package.json` / `package-lock.json`, without explicit approval.
- Keep dependency versions exact and the lockfile committed.
- Vue 3, Vite and TypeScript are planned and not installed yet. Do not assume they are available.
- Scripts must not depend on the current working directory. Resolve paths from the script location or the repo root explicitly.
- Never read or write credentials. Never put secrets in code, logs or steering.
