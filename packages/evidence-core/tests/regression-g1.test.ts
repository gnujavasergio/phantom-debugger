// Regression over the three official G1 matrices (180 runs, freeze 2). The G1 results are a REFERENCE for comparison only; nothing here re-runs G1.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeEvidence, type AnalysisResult } from '../src/index.js';
import { LAB, officialRuns, spec, triple, firstOfficial } from './helpers.js';

const all = officialRuns();
describe('official set shape', () => {
  it('180 runs: 3 batches x (20 FAIL, 20 PASS, 20 CONTROL), every runId distinct', () => {
    expect(all).toHaveLength(180); expect(new Set(all.map((r) => r.runId)).size).toBe(180);
    for (const l of ['FAIL', 'PASS', 'CONTROL']) expect(all.filter((r) => r.label === l)).toHaveLength(60);
  });
});
describe('every official run, analyzed on its own', () => {
  const results: { run: (typeof all)[number]; r: AnalysisResult }[] = [];
  it('imports and analyzes all 180 runs without any error issue', async () => {
    for (const run of all) results.push({ run, r: await analyzeEvidence({ runs: [spec(run.runId, run.label)] }) });
    const bad = results.filter((x) => x.r.status !== 'analyzed').map((x) => `${x.run.runId}: ${x.r.issues.filter((i) => i.severity === 'error').map((i) => i.code).join(',')}`);
    expect(bad).toEqual([]);
    for (const x of results) { expect(x.r.inputs[0]?.sealed).toBe(true); expect(x.r.issues.filter((i) => i.severity !== 'info')).toEqual([]); }
  });
  it('INV-1 outcome per label (observed, reported as found)', () => {
    const count = (label: string, pred: (n: number) => boolean) => results.filter((x) => x.run.label === label && pred((x.r.invariants[0]?.violations.length ?? -1))).length;
    const observed = { FAIL: { violating: count('FAIL', (n) => n > 0), clean: count('FAIL', (n) => n === 0) }, PASS: { violating: count('PASS', (n) => n > 0), clean: count('PASS', (n) => n === 0) }, CONTROL: { violating: count('CONTROL', (n) => n > 0), clean: count('CONTROL', (n) => n === 0) } };
    console.log('INV-1 observed over 180 official runs:', JSON.stringify(observed));
    expect(observed.PASS).toEqual({ violating: 0, clean: 60 }); expect(observed.CONTROL).toEqual({ violating: 0, clean: 60 }); expect(observed.FAIL).toEqual({ violating: 60, clean: 0 });
  });
  it('each FAIL violation is the commit of request A (issueSeq 1) older than the latest issued (2)', () => {
    for (const x of results.filter((y) => y.run.label === 'FAIL')) { const v = x.r.invariants[0]?.violations ?? []; expect(v).toHaveLength(1); expect(v[0]).toMatchObject({ logicalRequest: '1:kiro', issueSeq: 1, latest: 2, commitSeq: 2, seq: 12 }); }
  });
});
describe('official triples (FAIL vs PASS, FAIL vs CONTROL), per repetition', () => {
  it('the first divergent decision is the decision for A (accepted vs rejected) in all 60 repetitions; B differs only in reason', async () => {
    const byBatch = (b: string, l: string) => all.filter((r) => r.batch === b && r.label === l);
    let n = 0;
    for (const b of [...new Set(all.map((r) => r.batch))]) for (let i = 0; i < 20; i++) {
      const f = byBatch(b, 'FAIL')[i]!; const p = byBatch(b, 'PASS')[i]!; const c = byBatch(b, 'CONTROL')[i]!;
      const r = await analyzeEvidence({ runs: [spec(f.runId, 'FAIL'), spec(p.runId, 'PASS'), spec(c.runId, 'CONTROL')] }); n += 1;
      expect(r.status).toBe('analyzed'); expect(r.comparisons).toHaveLength(2);
      for (const cmp of r.comparisons) { expect(cmp.firstDivergentDecision).toMatchObject({ logicalRequest: '1:kiro', outcome: { base: 'accepted', other: 'rejected' }, reason: { base: 'guard-off', other: 'obsolete' } }); expect(cmp.informationalReasonDifferences.map((x) => x.logicalRequest)).toEqual(['2:kiroween']); }
    }
    expect(n).toBe(60);
  });
});
describe('agreement with the G1 analysis output (regression reference only)', () => {
  it('first-transition.json: same transition, same decision, same raw line hashes', async () => {
    const ref = JSON.parse(readFileSync(join(LAB, 'normalized', 'N-20261126T021845Z-4f6558', 'first-transition.json'), 'utf8'));
    const runs = (['FAIL', 'PASS', 'CONTROL'] as const).map((k) => spec(ref.inputs[k].runId, k));
    const r = await analyzeEvidence({ runs });
    expect(r.status).toBe('analyzed');
    const t = r.firstIncorrectTransitions[ref.inputs.FAIL.runId]!; const g = ref.firstIncorrectTransition.FAIL;
    expect({ seq: t.seq, commitSeq: t.commitSeq, issueSeq: t.issueSeq, latest: t.latest, stateBefore: t.stateBefore, stateAfter: t.stateAfter }).toEqual({ seq: g.seq, commitSeq: g.commitSeq, issueSeq: g.issueSeq, latest: g.latest, stateBefore: g.stateBefore, stateAfter: g.stateAfter });
    expect(t.refs[0]).toMatchObject({ file: 'state-commits.jsonl', line: g.refs[0].line, lineSha256: g.refs[0].lineSha256 });
    expect(t.refs.some((x) => x.file === 'app-events.jsonl' && x.line === g.refs[1].line && x.lineSha256 === g.refs[1].lineSha256)).toBe(true);
    expect(r.firstIncorrectTransitions[ref.inputs.PASS.runId]).toBeNull(); expect(r.firstIncorrectTransitions[ref.inputs.CONTROL.runId]).toBeNull();
    for (const [i, k] of [[0, 'PASS'], [1, 'CONTROL']] as const) { const d = r.comparisons[i]!.firstDivergentDecision!; const gd = ref.firstDivergentDecision[`FAIL_vs_${k}`]; expect(d.outcome).toEqual({ base: gd.outcome.FAIL, other: gd.outcome[k] }); expect(d.processingPosition).toBe(gd.processingPosition); expect(d.refs[0]?.lineSha256).toBe(gd.records.FAIL.ref.lineSha256); expect(d.refs[1]?.lineSha256).toBe(gd.records[k].ref.lineSha256); }
  });
  it('PASS vs CONTROL: the secondary request status differs (200 vs 429) and the decisions do not diverge', async () => {
    const r = await analyzeEvidence({ runs: [spec(firstOfficial('PASS').runId, 'PASS'), spec(firstOfficial('CONTROL').runId, 'CONTROL')] });
    expect(r.comparisons[0]?.firstDivergentDecision).toBeNull();
    const diffs = r.alignments[0]!.pairs.flatMap((p) => p.differences.map((d) => `${p.key}:${d.field}`));
    expect(diffs.filter((d) => !d.includes('secondary'))).toEqual([]); expect(diffs.some((d) => d.includes('secondary.processed') && d.includes('status'))).toBe(true);
  });
  it('triple helper selects distinct runs', () => { expect(new Set(triple().map((s) => s.runId)).size).toBe(3); });
});
