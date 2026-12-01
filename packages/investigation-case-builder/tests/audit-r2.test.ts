// G3 R2 · AUD-05 residual: zero violations without evaluated mutating commits is NOT an observation.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildCase, deriveHypotheses, type CaseFile } from '../src/index.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); const EVIDENCE = join(REPO, 'lab/g1/evidence'); const MANIFESTS = join(REPO, 'lab/g1/manifests');
const BATCHES = ['B-20261126T021609Z-fd4b15', 'B-20261126T021859Z-cc8dfd', 'B-20261126T022006Z-5fbf17']; const cases: CaseFile[] = [];
beforeAll(async () => { for (const b of BATCHES) cases.push((await buildCase({ batchId: b, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS })).file); });
/** The variant reported by the audit: INV-1 checked = 0, no violation, no mutating commit evaluated, HTTP 429 events kept. */
const unevaluated = (c: CaseFile, only?: string[]) => { const a = structuredClone(c.analysis); for (const i of a.invariants) if (!only || only.includes(i.runId)) { i.checked = 0; i.violations = []; } for (const r of Object.keys(a.firstIncorrectTransitions)) if (!only || only.includes(r)) a.firstIncorrectTransitions[r] = null; if (!only) for (const x of a.comparisons) { x.firstDivergentDecision = null; x.corroboration = null; } return a; };

describe('the three prepared cases keep their correct verdicts', () => {
  it('H-HTTP429 not-sufficient and H-STALE-A supported in every case, with the same evidence sets', () => { for (const c of cases) { const h = deriveHypotheses(c.runs, c.analysis, c.ghost.runs); expect(h.map((x) => x.status)).toEqual(['not-sufficient', 'supported']); expect(h.map((x) => x.evidence.length)).toEqual([6, 9]); } });
});
describe('AUD-05 residual (R2): absence of evaluated observations is not evidence', () => {
  it('reported variant: nothing evaluated => H-HTTP429 is inconclusive (not not-sufficient) and H-STALE-A inconclusive', () => {
    const c = cases[0]!; const h = deriveHypotheses(c.runs, unevaluated(c), c.ghost.runs); expect(h[0]!.status).toBe('inconclusive'); expect(h[1]!.status).toBe('inconclusive');
    expect(h[0]!.evidence.filter((e) => e.kind === 'contradictory' && /was NOT violated|only aligned difference/.test(e.summary))).toEqual([]); expect(h[0]!.verdict).not.toMatch(/kept the invariant|not sufficient/); expect(h[0]!.verdict).toMatch(/not evaluated|no mutating commit/i);
    expect(h[1]!.evidence.filter((e) => e.kind === 'favorable')).toEqual([]);
  });
  it('the unevaluated runs are stated as an interpretation, not as favorable or contradictory evidence', () => { const c = cases[0]!; for (const h of deriveHypotheses(c.runs, unevaluated(c), c.ghost.runs)) { const n = h.evidence.filter((e) => e.id.startsWith('unevaluated')); expect(n.length).toBeGreaterThan(0); for (const e of n) { expect(e.claim).toBe('interpretation'); expect(e.kind).toBe('neutral'); expect(e.refs).toEqual([]); expect(e.eventIds).toEqual([]); } } });
  it('a run that is not evaluated cannot refute sufficiency: only CONTROL unevaluated => the 429 hypothesis is not-sufficient no more', () => { const c = cases[0]!; const control = c.runs.find((r) => r.role === 'CONTROL')!.runId; const h = deriveHypotheses(c.runs, unevaluated(c, [control]), c.ghost.runs)[0]!; expect(h.status).toBe('inconclusive'); expect(h.evidence.some((e) => e.id === `h429-${control}`)).toBe(false); });
  it('an evaluated clean run still refutes sufficiency when the other run is unevaluated', () => { const c = cases[0]!; const fail = c.runs.find((r) => r.role === 'FAIL')!.runId; const h = deriveHypotheses(c.runs, unevaluated(c, [fail]), c.ghost.runs)[0]!; expect(h.status).toBe('not-sufficient'); });
  it('the PASS-vs-CONTROL contradiction needs both runs evaluated', () => { const c = cases[0]!; const pass = c.runs.find((r) => r.role === 'PASS')!.runId; expect(deriveHypotheses(c.runs, c.analysis, c.ghost.runs)[0]!.evidence.some((e) => e.id.startsWith('h429-cmp'))).toBe(true); expect(deriveHypotheses(c.runs, unevaluated(c, [pass]), c.ghost.runs)[0]!.evidence.some((e) => e.id.startsWith('h429-cmp') && e.id.includes(pass))).toBe(false); });
  it('the recorded G1 contrast and the clean-run observations need evaluated runs', () => { const c = cases[0]!; const h = deriveHypotheses(c.runs, unevaluated(c, c.runs.filter((r) => r.role !== 'FAIL').map((r) => r.runId)), c.ghost.runs)[1]!; expect(h.evidence.some((e) => e.id.startsWith('hstale-contrast-') && e.claim === 'evidence')).toBe(false); expect(h.evidence.some((e) => e.id.startsWith('hstale-clean'))).toBe(false); });
  it('a hypothesis with no pertinent contrast keeps its uncertainty in the verdict', () => { const c = cases[1]!; const h = deriveHypotheses(c.runs, unevaluated(c), c.ghost.runs); for (const x of h) expect(x.verdict).toMatch(/not evaluated|no pertinent|cannot be evaluated|do not show/i); });
});
