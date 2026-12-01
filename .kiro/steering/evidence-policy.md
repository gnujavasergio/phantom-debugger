---
inclusion: always
---

# Evidence Policy

1. Evidence first. Claims about executions must point to a real artifact.
2. Never fabricate execution evidence. Synthetic or fictional data is never presented or stored as experimental evidence. If data is a fixture, label it as one.
3. Never overwrite or edit original evidence or the original manifest. A correction is a new file that references the old one.
4. Keep raw and normalized artifacts separate. Normalization is a reproducible, documented transformation of raw data.
5. Record SHA-256 for every evidence artifact, the lockfile, and the source of each script that produced it. SHA-256 verifies integrity only. It is not a digital signature and does not prove authorship or time.
6. Distinguish correlation from causation. Call something a cause only when a controlled experiment (e.g. Guard OFF/ON) supports it. State what the evidence does not show.
7. Report failures and inconsistencies as found. Do not tune results to pass.
8. Scripts that generate evidence must refuse to overwrite existing evidence files.

## Baseline G1-A01 hashes (recorded at G1-02, read-only check)
- package-lock.json: 43bc5112ad133c13900caf392393578df85a6b6737780ac3a0c7a8a62cdb9730
- lab/g1/scripts/chromium-smoke.cjs: 93f51c3ce7ea6181fc0553bdeaaeae638564cd0d6308b4ede49cb1e48902dace (matches the copy inside chromium-smoke.zip)
- lab/g1/evidence/chromium-smoke.png: d308708359ac20e60b13216349d048dcc678c6cbd8cdb9b903a8d172f3eeeee0
- lab/g1/evidence/chromium-smoke.zip: d1a17dc9a55157275489d235e2cd403205900687ff11a8bf993feac1f25f8c32
- lab/g1/manifests/G1-A01-environment.txt: 619e12c0670361544008d9d62aa768275c908d9d94cfa2cade34b078e44726f0
