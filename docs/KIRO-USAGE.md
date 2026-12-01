# How Kiro was used

This page lists what was actually done with Kiro in this repository. Nothing here is inferred or embellished.

## What exists in `.kiro/`

| Item | Where | Notes |
|---|---|---|
| Specs (requirements, design, tasks) | `.kiro/specs/search-race`, `first-divergence`, `investigation-ui`, `controlled-verification`, `publication-ready` | One folder per delivery phase, about 5,000 lines in total. Each has `requirements.md`, `design.md`, `tasks.md`. The requirements carry numbered IDs that the tests and reports cite. |
| Steering | `.kiro/steering/` (`development-workflow`, `evidence-policy`, `product`, `structure`, `tech`) | Persistent rules the agent followed in every session: spec-driven development, one gate at a time with human approval, evidence policy (never fabricate execution evidence, record SHA-256, never overwrite original evidence), pinned technology, repository layout. |
| Hooks | none | No agent hooks were configured. There is no `.kiro/hooks` folder. |
| MCP servers | none | No workspace MCP configuration was used. |

## How the work ran

- **Tool**: Kiro CLI (version pinned in `.kiro/steering/tech.md`) acting as the implementing agent.
- **Spec-driven phases (gates)**: G0 plan, G1 technical feasibility lab (real Playwright executions), G2 evidence engine, G3 investigation UI, G4 controlled Guard OFF/ON verification, G5 publication readiness (Case Export, documentation, release). Requirements, design and tasks were written before implementation in each phase.
- **Human approval between gates**: the steering rule "stop and wait for human approval before the next gate" was applied. G2, G3 and G4 each went through an independent audit by the human, and the audit findings were corrected in numbered rounds (R1, R2) before closing the gate. The audit findings and their fixes are recorded in the phase reports.
- **Evidence discipline**: the agent had to show real command output and exit codes, keep raw evidence immutable, and report failures as found. Example: in the G4 R1 round the agent reproduced three audit findings with failing tests before fixing them, and declared its own mistake of deleting an intermediate record.
- **Preservation check**: a script (`lab/g4/scripts/preservation-check.py`, not in the public repository) compared protected baselines before and after each round.

## What Kiro did not do

- It did not decide scope or approve gates; the human did.
- The demo recording script drives the real application with Playwright; the narration captions are written text, not generated audio.
- Publication steps that need accounts (GitHub, hosting, YouTube, Devpost) are performed by the owner.
