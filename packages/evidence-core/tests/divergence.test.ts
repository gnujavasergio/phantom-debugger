// Anti-hardcoding: the engine must analyze its input. Altered scratch copies must change the verdicts accordingly.
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeEvidence, alignRuns, importEvidenceSet, normalizeRuns, type CanonicalRun } from '../src/index.js';
import { editApp, firstOfficial, scratch, spec, type Files } from './helpers.js';

const dirs: string[] = []; afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const mk = (id: string, mutate: (f: Files) => void) => { const s = scratch(id, mutate, { reseal: true, newRunId: `${id}-alt` }); dirs.push(s.dir); return s.spec; };
const failId = firstOfficial('FAIL').runId; const passId = firstOfficial('PASS').runId;

/** FAIL -> request A is rejected as obsolete (guard ON): no stale commit happens. */
const healFail = (f: Files): void => editApp(f, (rows) => {
  const out = rows.filter((r) => !(r['type'] === 'dom.updated' && r['corr']['requestId'] === 'rq-1'));
  for (const r of out) if (r['corr']?.['requestId'] === 'rq-1') {
    if (r['type'] === 'decision') Object.assign(r['data'], { decision: 'rejected', reason: 'obsolete', guard: 'ON' });
    if (r['type'] === 'state.commit') { Object.assign(r['data'], { kind: 'rejected', mutated: false, reason: 'obsolete', guard: 'ON' }); r['data']['stateAfter'] = JSON.parse(JSON.stringify(r['data']['stateBefore'])); }
  }
  return out;
});
/** PASS -> request A is accepted with the guard off: a stale commit that the engine must find. */
const breakPass = (f: Files): void => editApp(f, (rows) => {
  const last = rows[rows.length - 1] as Record<string, any>; const seqs = rows.map((r) => r['seq'] as number);
  for (const r of rows) if (r['corr']?.['requestId'] === 'rq-1') {
    if (r['type'] === 'decision') Object.assign(r['data'], { decision: 'accepted', reason: 'guard-off', guard: 'OFF' });
    if (r['type'] === 'state.commit') { const b = r['data']['stateBefore']; Object.assign(r['data'], { kind: 'accepted', mutated: true, reason: 'guard-off', guard: 'OFF' }); r['data']['stateAfter'] = { term: 'kiro', requestId: 'rq-1', issueSeq: 1, itemIds: ['kiro-ide', 'kiro-cli', 'kiro-docs'], version: b['version'] + 1 }; }
  }
  const commit = rows.find((r) => r['type'] === 'state.commit' && r['corr']['requestId'] === 'rq-1') as Record<string, any>;
  rows.push({ ...last, seq: Math.max(...seqs) + 1, type: 'dom.updated', stage: 7, corr: { ...commit['corr'] }, data: { commitSeq: commit['data']['commitSeq'], renderSeq: Math.max(...seqs) + 1, term: 'kiro', itemIds: ['kiro-ide', 'kiro-cli', 'kiro-docs'], readBack: { term: 'kiro', requestId: 'rq-1', commitSeq: commit['data']['commitSeq'], renderSeq: Math.max(...seqs) + 1, itemIds: ['kiro-ide', 'kiro-cli', 'kiro-docs'] } } });
});

describe('the verdicts follow the input, not the expected SearchRace answer', () => {
  it('a FAIL-labelled run without the stale commit has NO INV-1 violation and NO first incorrect transition', async () => {
    const r = await analyzeEvidence({ runs: [mk(failId, healFail)] }); expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.invariants[0]?.violations).toEqual([]); expect(Object.values(r.firstIncorrectTransitions)).toEqual([null]);
  });
  it('a PASS-labelled run that was altered to accept the stale response IS reported as violating', async () => {
    const r = await analyzeEvidence({ runs: [mk(passId, breakPass)] }); expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(r.invariants[0]?.violations).toHaveLength(1); expect(r.invariants[0]?.violations[0]).toMatchObject({ logicalRequest: '1:kiro', issueSeq: 1, latest: 2 });
  });
  it('labels and profile names are metadata: swapping them changes no verdict', async () => {
    const a = await analyzeEvidence({ runs: [spec(failId, 'PASS'), spec(passId, 'FAIL')] }); const b = await analyzeEvidence({ runs: [spec(failId, 'FAIL'), spec(passId, 'PASS')] });
    expect(a.comparisons[0]?.firstDivergentDecision).toEqual(b.comparisons[0]?.firstDivergentDecision);
    expect(a.invariants.map((i) => [i.runId, i.violations.length])).toEqual(b.invariants.map((i) => [i.runId, i.violations.length]));
  });
  it('two identical runs have no divergent decision; healing the FAIL run removes the divergence from PASS', async () => {
    const healed = mk(failId, healFail); const r = await analyzeEvidence({ runs: [healed, spec(passId, 'PASS')] });
    expect(r.comparisons[0]?.firstDivergentDecision).toBeNull(); expect(r.comparisons[0]?.corroboration).toBeNull();
  });
  it('the divergence is found at the altered decision and nowhere else', async () => {
    const r = await analyzeEvidence({ runs: [spec(passId, 'PASS'), mk(passId, breakPass)] }); const d = r.comparisons[0]?.firstDivergentDecision;
    expect(d).toMatchObject({ logicalRequest: '1:kiro', outcome: { base: 'rejected', other: 'accepted' } });
  });
  it('the first incorrect transition is the lowest-seq violation across invariants', async () => {
    const r = await analyzeEvidence({ runs: [spec(failId, 'FAIL')] }); expect(Object.values(r.firstIncorrectTransitions)[0]?.seq).toBe(12);
  });
});
describe('alignment', () => {
  const load = async (specs: ReturnType<typeof spec>[]): Promise<CanonicalRun[]> => normalizeRuns(await importEvidenceSet({ runs: specs }));
  it('different timestamps change nothing: pairs, differences and keys stay identical', async () => {
    const shifted = mk(failId, (f) => editApp(f, (rows) => { for (const r of rows) { if (r['ts']?.['tsWallMs'] !== undefined) { r['ts']['tsWallMs'] += 987654; r['ts']['tsPerfMs'] += 31.5; } } }));
    const [a, b] = await load([spec(failId), shifted]); const [a2, c] = await load([spec(failId), spec(failId)]);
    const x = alignRuns(a!, b!); const y = alignRuns(a2!, c!);
    const strip = (al: typeof x) => al.pairs.map((p) => [p.key, p.differences]);
    expect(strip(x)).toEqual(strip(y)); expect(x.unmatchedBase).toEqual([]); expect(x.unmatchedOther).toEqual([]);
    expect(x.pairs.every((p) => p.temporal.tsWallMsDelta !== 0)).toBe(true);
  });
  it('an event without counterpart is unmatched, not invented (the stale render exists only in FAIL)', async () => {
    const [a, b] = await load([spec(failId), spec(passId)]); const al = alignRuns(a!, b!);
    expect(al.unmatchedBase.map((u) => u.key)).toEqual(['1:kiro|7|dom.updated']); expect(al.unmatchedOther).toEqual([]);
  });
  it('an ambiguous key is NOT paired and is listed as an ambiguity', async () => {
    const [a, b] = await load([spec(failId), spec(passId)]); const dup = structuredClone(b!); const src = dup.events.find((e) => e.type === 'decision' && e.logicalRequest === '1:kiro')!;
    dup.events.push({ ...structuredClone(src), id: `${src.id}-dup`, seq: 99 }); const al = alignRuns(a!, dup);
    expect(al.ambiguities.some((x) => x.side === 'other' && x.key.includes('1:kiro') && x.key.endsWith('decision'))).toBe(true);
    expect(al.pairs.some((p) => p.key.includes('1:kiro|5|decision'))).toBe(false);
  });
  it('alignment does not use transport ids: renaming requestIds yields the same pairs', async () => {
    const renamed = mk(failId, (f) => { for (const n of Object.keys(f)) f[n] = (f[n] as string).split('rq-').join('xx-'); });
    const rr = await analyzeEvidence({ runs: [spec(failId, 'FAIL'), renamed] }); expect(rr.issues.filter((i) => i.severity === 'error').map((i) => i.message)).toEqual([]);
    expect(rr.alignments[0]!.pairs).toHaveLength(13); expect(rr.alignments[0]!.pairs.every((p) => p.differences.every((d) => d.field.includes('requestId') === false))).toBe(true); expect(rr.alignments[0]!.unmatchedBase).toEqual([]);
  });
});
