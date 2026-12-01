---
inclusion: always
---

# Repository Structure

## Current
```
lab/g1/
  manifests/   environment manifests (G1-A01-environment.txt, immutable)
  scripts/     diagnostic scripts (CommonJS, e.g. chromium-smoke.cjs)
  evidence/    original evidence (png, trace zip), immutable
.kiro/steering/  persistent Kiro guidance
package.json, package-lock.json
```

## Conventions
- Each gate activity lives under `lab/<gate>/` with `manifests/`, `scripts/` and `evidence/`.
- New evidence goes in new, uniquely named files. Never reuse an existing evidence filename.
- Raw and normalized artifacts live in separate directories and are never mixed.
- Specs go under `.kiro/specs/<name>/` (requirements, design, tasks) and precede implementation.
- Product source layout (TypeScript/ESM, frontend) will be defined in a spec. Do not create it ahead of that spec.
- `lab/**/evidence/` and `lab/**/manifests/` must stay tracked by git.
