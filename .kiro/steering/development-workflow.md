---
inclusion: always
---

# Development Workflow

- Spec-Driven Development: requirements, design and tasks are written and approved before implementation.
- Work only on the currently authorized gate and activity. Do not implement later gates.
- Stop and wait for human approval before moving to the next activity.
- Do only what the activity lists. Report extra findings instead of acting on them.
- No commits, pushes or publishing unless explicitly asked. No deleting files.
- Before changing anything under `lab/`, check it is not original evidence or the original manifest.
- Do not install dependencies or edit `package.json` / `package-lock.json` without approval.
- Prefer deterministic experiments (fixed seeds, controlled timing). When something is nondeterministic, say so and record it.
- Verify with real command output before reporting success. Show the output, not a paraphrase.
- Respond in Spanish unless asked otherwise. Keep reports short and factual.
