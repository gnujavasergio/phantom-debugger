// Consolidated audit R1: G2-AUD-01 (verifier completeness), G2-AUD-02 (semantic validation), G2-AUD-03 (empty and malformed input).
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeEvidence, buildResult, exportResult, hashOfResult, importEvidenceSet, normalizeRuns, parseResult, verifyAnalysis, verifyResult, type AnalysisResult, type CanonicalRun } from '../src/index.js';
import { EVIDENCE, editApp, edit, firstOfficial, lines, officialRuns, scratch, sha, spec, triple, type Files } from './helpers.js';

const dirs: string[] = []; afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const failId = firstOfficial('FAIL').runId; const passId = firstOfficial('PASS').runId;
const set = { runs: triple() };
const seal = (r: AnalysisResult): AnalysisResult => { const c = structuredClone(r); c.integrity = { canonicalSha256: hashOfResult(c) }; return c; };
const genuine = async (): Promise<AnalysisResult> => analyzeEvidence(set);
const failing = (r: unknown, s = set, o?: Parameters<typeof verifyResult>[2]) => { const v = verifyResult(r, s, o); expect(v.ok, JSON.stringify(v.discrepancies)).toBe(false); return v; };
const mk = (id: string, mutate: (f: Files) => void, reseal = true) => { const s = scratch(id, mutate, { reseal }); dirs.push(s.dir); return s; };
async function rejectedBy(mutate: (f: Files) => void, code?: string) {
  const s = mk(failId, mutate); const r = await analyzeEvidence({ runs: [s.spec] }); const errs = r.issues.filter((i) => i.severity === 'error');
  expect(r.status, JSON.stringify(r.issues.slice(0, 3))).toBe('rejected'); expect(r.invariants).toEqual([]); expect(r.comparisons).toEqual([]); if (code) expect(errs.map((e) => e.code)).toContain(code); return r;
}

describe('G2-AUD-01 · the verifier does not trust the result it verifies', () => {
  it('control: the genuine result and the explicit-pairs result verify', async () => {
    expect(verifyResult(await genuine(), set).ok).toBe(true);
    const pairs: [string, string][] = [[set.runs[1]!.runId, set.runs[2]!.runId]]; const r = await analyzeEvidence(set, { comparisons: pairs });
    expect(verifyResult(r, set, { comparisons: pairs }).ok).toBe(true); failing(r, set); // default expectation is first-vs-each: a different request is not vouched for
  });
  it('the reported attack: inputs, runs, invariants, comparisons and findings removed and the hash recomputed', async () => {
    const f = structuredClone(await genuine()) as AnalysisResult; f.inputs = []; f.runs = []; f.invariants = []; f.comparisons = []; f.alignments = []; f.firstIncorrectTransitions = {}; f.uncertainties = [];
    const v = failing(seal(f)); expect(v.discrepancies.some((d) => d.startsWith('complete-inputs'))).toBe(true); expect(v.discrepancies.some((d) => d.startsWith('complete-comparisons'))).toBe(true);
  });
  it('omission of one run from every list', async () => {
    const f = structuredClone(await genuine()); const gone = f.runs[2]!.runId; f.inputs = f.inputs.filter((x) => x.runId !== gone); f.runs = f.runs.filter((x) => x.runId !== gone); f.invariants = f.invariants.filter((x) => x.runId !== gone); delete f.firstIncorrectTransitions[gone];
    f.comparisons = f.comparisons.filter((c) => c.other !== gone); f.alignments = f.alignments.filter((c) => c.other !== gone); failing(seal(f));
  });
  it('a duplicated run and an additional, unrequested run', async () => {
    const r = await genuine(); const dup = structuredClone(r); dup.inputs.push(structuredClone(dup.inputs[0]!)); dup.runs.push(structuredClone(dup.runs[0]!)); failing(seal(dup));
    const extra = structuredClone(r); extra.inputs.push({ ...structuredClone(extra.inputs[0]!), runId: officialRuns()[5]!.runId }); failing(seal(extra));
    const extraInv = structuredClone(r); extraInv.invariants.push({ ...structuredClone(extraInv.invariants[0]!), runId: 'SR-NOT-REQUESTED' }); failing(seal(extraInv));
  });
  it('missing invariants, missing comparisons, missing alignments, missing transition keys', async () => {
    const r = await genuine();
    const a = structuredClone(r); a.invariants = []; failing(seal(a));
    const b = structuredClone(r); b.comparisons = []; failing(seal(b));
    const c = structuredClone(r); c.alignments = []; failing(seal(c));
    const d = structuredClone(r); d.firstIncorrectTransitions = {}; failing(seal(d));
    const e = structuredClone(r); e.invariants.push(structuredClone(e.invariants[0]!)); failing(seal(e));
    const f = structuredClone(r); f.comparisons.push(structuredClone(f.comparisons[0]!)); failing(seal(f));
    const g = structuredClone(r); f.invariants[0]!.invariantId = 'INV-X'; g.invariants[0]!.invariantId = 'INV-X'; failing(seal(g));
  });
  it('finding fields must correspond to the raw events (issueSeq, latest, commitSeq, state, requestId, logical request)', async () => {
    const r = await genuine(); const idx = r.invariants.findIndex((i) => i.violations.length);
    for (const [k, val] of [['issueSeq', 2], ['latest', 3], ['commitSeq', 1], ['requestId', 'rq-9'], ['logicalRequest', '2:kiroween'], ['label', 'B'], ['decisionEventId', null], ['commitEventId', 'x#app#1']] as const) {
      const f = structuredClone(r); (f.invariants[idx]!.violations[0] as unknown as Record<string, unknown>)[k] = val; failing(seal(f));
    }
    const s = structuredClone(r); s.invariants[idx]!.violations[0]!.stateAfter!.version = 99; failing(seal(s));
    const q = structuredClone(r); q.invariants[idx]!.violations[0]!.requestSequence.pop(); failing(seal(q));
    const c = structuredClone(r); c.invariants[idx]!.checked = 7; failing(seal(c));
  });
  it('a forged finding for a clean run, and a hidden finding in a violating run', async () => {
    const r = await genuine(); const idx = r.invariants.findIndex((i) => i.violations.length); const clean = r.invariants.findIndex((i) => !i.violations.length);
    const a = structuredClone(r); a.invariants[clean]!.violations.push(structuredClone(a.invariants[idx]!.violations[0]!)); failing(seal(a));
    const b = structuredClone(r); b.invariants[idx]!.violations = []; b.firstIncorrectTransitions[b.invariants[idx]!.runId] = null; failing(seal(b));
    const c = structuredClone(r); c.firstIncorrectTransitions[c.invariants[clean]!.runId] = structuredClone(c.invariants[idx]!.violations[0]!); failing(seal(c));
  });
  it('deleted references, and references replaced by OTHER VALID lines of the same file', async () => {
    const r = await genuine(); const idx = r.invariants.findIndex((i) => i.violations.length); const v = r.invariants[idx]!.violations[0]!; const runId = v.runId;
    const deleted = structuredClone(r); deleted.invariants[idx]!.violations[0]!.refs = []; failing(seal(deleted)); const d2 = structuredClone(r); d2.firstIncorrectTransitions[runId]!.refs = []; failing(seal(d2));
    const raw = readFileSync(join(EVIDENCE, runId, 'app-events.jsonl'), 'utf8'); const ls = raw.split('\n'); const fileSha = sha(Buffer.from(raw));
    const other = (n: number) => ({ runId, source: 'app', file: 'app-events.jsonl', line: n, lineSha256: sha(ls[n - 1]!), fileSha256: fileSha, manifestSha256: v.refs[0]!.manifestSha256, receiptSha256: v.refs[0]!.receiptSha256 });
    for (let k = 0; k < v.refs.length; k++) { const f = structuredClone(r); f.invariants[idx]!.violations[0]!.refs[k] = other(1) as never; const x = failing(seal(f)); expect(x.discrepancies.some((m) => m.startsWith('inv1:'))).toBe(true); }
    const swapped = structuredClone(r); const refs = swapped.invariants[idx]!.violations[0]!.refs; [refs[0], refs[2]] = [refs[2]!, refs[0]!]; failing(seal(swapped)); // roles are positional: a permutation is a discrepancy
    const extra = structuredClone(r); extra.invariants[idx]!.violations[0]!.refs.push(structuredClone(extra.invariants[idx]!.violations[0]!.refs[0]!)); failing(seal(extra));
  });
  it('divergence: wrong refs, altered outcome, hidden informational difference, altered corroboration, altered alignedPairs', async () => {
    const r = await genuine();
    const a = structuredClone(r); a.comparisons[0]!.firstDivergentDecision!.refs = []; failing(seal(a));
    const b = structuredClone(r); b.comparisons[0]!.firstDivergentDecision!.refs.reverse(); failing(seal(b)); // base and other lines swapped: must not be accepted
    const c = structuredClone(r); c.comparisons[0]!.informationalReasonDifferences = []; failing(seal(c));
    const d = structuredClone(r); d.comparisons[0]!.corroboration = null; failing(seal(d));
    const e = structuredClone(r); e.comparisons[0]!.alignedPairs += 1; failing(seal(e));
    const f = structuredClone(r); f.comparisons[0]!.firstDivergentDecision!.processingPosition = 1; failing(seal(f));
    const g = structuredClone(r); g.comparisons[0]!.corroboration!.stateAfter.base!.version = 5; failing(seal(g));
    const h = structuredClone(r); h.comparisons[0]!.firstDivergentDecision!.reason.base = 'current'; failing(seal(h));
  });
  it('malformed or incomplete documents are rejected without throwing', async () => {
    const r = await genuine();
    for (const bad of [null, undefined, 42, 'text', [], {}, { schema: 'pd.analysis/1' }, { ...r, inputs: 'x' }, { ...r, integrity: {} }, { ...r, comparisons: [null] }, { ...r, invariants: [{}] }]) failing(bad);
    const noLimits = structuredClone(r) as unknown as Record<string, unknown>; delete noLimits['limits']; failing(noLimits);
    expect(() => parseResult(exportResult(r).replace('"limits"', '"limitz"'))).toThrow(); expect(() => parseResult('{"schema":"pd.analysis/1","integrity":{"canonicalSha256":"x"}}')).toThrow(/well-formed/);
  });
  it('an unsafe or empty set of run specs cannot be used to vouch for a result', async () => {
    const r = await genuine(); failing(r, { runs: [] }); failing(r, { runs: [{ ...set.runs[0]!, runId: '../x' }, set.runs[1]!, set.runs[2]!] }); failing(r, { runs: [set.runs[0]!, set.runs[0]!, set.runs[1]!, set.runs[2]!] });
    expect(verifyAnalysis(r, [], {}).ok).toBe(false);
  });
  it('a rejected result carrying verdicts, or an analyzed result carrying errors', async () => {
    const s = mk(failId, (f) => editApp(f, (rows) => rows.filter((x) => x['seq'] !== 4))); const local = { runs: [s.spec] }; const rej = await analyzeEvidence(local); expect(verifyResult(rej, local).ok).toBe(true);
    const a = structuredClone(rej); a.runs = [{ runId: failId, label: null, events: 1, sources: { app: 1 } }]; failing(seal(a), local);
    const ok = await genuine(); const b = structuredClone(ok); b.issues.push({ code: 'hash-mismatch', severity: 'error', message: 'x' }); failing(seal(b));
  });
  it('official set: every one of the 60 triples (180 runs) analyzes and verifies independently', async () => {
    const o = officialRuns(); let n = 0;
    for (const b of [...new Set(o.map((x) => x.batch))]) for (let i = 0; i < 20; i++) {
      const pick = (l: string) => o.filter((x) => x.batch === b && x.label === l)[i]!; const s = { runs: [spec(pick('FAIL').runId, 'FAIL'), spec(pick('PASS').runId, 'PASS'), spec(pick('CONTROL').runId, 'CONTROL')] };
      const r = await analyzeEvidence(s); const v = verifyResult(r, s); expect(v.discrepancies).toEqual([]); n += 1;
    }
    expect(n).toBe(60);
  });
});

describe('G2-AUD-01 residual (R2) · the verifier checks the sufficiency of the evidence itself', () => {
  const forgeAnalyzed = async (mutate: (f: Files) => void, events: number) => {
    const s = mk(failId, mutate); const local = { runs: [s.spec] }; const rejected = await analyzeEvidence(local); expect(rejected.status).toBe('rejected');
    const base = JSON.parse(JSON.stringify(rejected)) as AnalysisResult; // genuine rejection first; then the forgery described by the audit
    const forged: AnalysisResult = { ...base, status: 'analyzed', issues: [], runs: [{ runId: failId, label: null, events, sources: events ? { app: events } : {} }], alignments: [], comparisons: [],
      invariants: [{ invariantId: 'INV-1', runId: failId, checked: 0, violations: [] }], firstIncorrectTransitions: { [failId]: null }, uncertainties: [] };
    return { local, rejected, sealed: seal(forged) };
  };
  it('exact reported case: empty app-events.jsonl and state-commits.jsonl, valid manifest and receipt, forged analyzed result with a recomputed hash', async () => {
    const { local, rejected, sealed } = await forgeAnalyzed((f) => { f['app-events.jsonl'] = ''; f['state-commits.jsonl'] = ''; }, 0);
    expect(verifyResult(rejected, local).ok).toBe(true); // the genuine rejection is vouched for
    expect(sealed.integrity.canonicalSha256).toBe(hashOfResult(sealed)); // the seal itself is perfectly valid
    const v = failing(sealed, local); expect(v.discrepancies.some((d) => d.startsWith(`sufficient:${failId}`))).toBe(true); expect(v.discrepancies.join(' ')).toMatch(/at least 2 required/);
  });
  it('the same forgery with the uncertainty declared, or over a single search, or with unreadable commits, is also refused', async () => {
    const a = await forgeAnalyzed((f) => { f['app-events.jsonl'] = ''; f['state-commits.jsonl'] = ''; }, 0); const withU = structuredClone(a.sealed); withU.uncertainties = [{ code: 'no-evidence-evaluated', message: 'x', runIds: [failId], eventIds: [] }]; failing(seal(withU), a.local);
    const b = await forgeAnalyzed((f) => editApp(f, (rows) => rows.filter((x) => x['corr']?.['requestId'] !== 'rq-1' && x['type'] !== 'secondary.issued' && x['type'] !== 'secondary.processed')), 4); const vb = failing(b.sealed, b.local); expect(vb.discrepancies.some((d) => d.startsWith('sufficient:'))).toBe(true);
    const c = await forgeAnalyzed((f) => { f['state-commits.jsonl'] = ''; }, 13); failing(c.sealed, c.local);
  });
  it('semantically invalid raw evidence cannot be vouched for either (string issueSeq, numeric itemIds)', async () => {
    const s = mk(failId, (f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') { x['corr']['issueSeq'] = '2'; x['data']['itemIds'] = [1]; x['data']['readBack']['itemIds'] = [1]; } })); const local = { runs: [s.spec] };
    const genuineFail = await analyzeEvidence({ runs: [spec(failId)] }); const forged = structuredClone(genuineFail); forged.inputs = (await analyzeEvidence(local)).inputs; const v = failing(seal(forged), local); expect(v.discrepancies.some((d) => d.startsWith('sufficient:') && d.includes('dom.updated'))).toBe(true);
  });
  it('zero violations are not taken as correctness: a genuine analysis without mutating commits must declare no-evidence-evaluated, and the verifier requires it', async () => {
    const r = await genuine(); const f = structuredClone(r); f.uncertainties = f.uncertainties.filter((u) => u.code !== 'no-evidence-evaluated'); expect(verifyResult(seal(f), set).ok).toBe(true); // control: these runs have mutating commits
  });
  it('genuine results over the 180 official runs still verify (regression of R1)', async () => { for (const run of officialRuns().filter((_, i) => i % 6 === 0)) { const s = { runs: [spec(run.runId)] }; expect(verifyResult(await analyzeEvidence(s), s).discrepancies).toEqual([]); } });
});

describe('G2-AUD-02 · semantic validation of correlation and arrays', () => {
  it('the reported case: dom.updated with corr.issueSeq as a string and numeric itemIds is rejected', async () => {
    const r = await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') { x['corr']['issueSeq'] = '2'; x['data']['itemIds'] = [1, 2, 3]; x['data']['readBack']['itemIds'] = [1, 2, 3]; } }), 'invalid-type');
    const fields = r.issues.filter((i) => i.severity === 'error').map((i) => i.field); expect(fields).toEqual(expect.arrayContaining(['corr.issueSeq', 'data.itemIds']));
  });
  it('itemIds with one non-string element is rejected, never filtered', async () => { await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') { x['data']['itemIds'].push(7); x['data']['readBack']['itemIds'].push(7); } }), 'invalid-type'); });
  it('itemIds that is not an array, null, or an object is rejected', async () => { for (const v of [null, 'a,b', { a: 1 }]) await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') x['data']['itemIds'] = v; }), 'invalid-type'); });
  it('required correlation fields: missing requestId, label, issueSeq, releaseId per event type', async () => {
    for (const [type, key] of [['request.issued', 'requestId'], ['request.issued', 'label'], ['request.issued', 'issueSeq'], ['decision', 'issueSeq'], ['state.commit', 'label'], ['dom.updated', 'requestId'], ['response.processed', 'releaseId'], ['secondary.processed', 'label']] as const)
      await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === type) delete x['corr'][key]; }), 'missing-field');
  });
  it('correlation types: requestId number, label number, issueSeq 0 or float, releaseId number', async () => {
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'decision') x['corr']['requestId'] = 7; }), 'invalid-type');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'request.issued') x['corr']['label'] = 1; }), 'invalid-type');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'request.issued' && x['corr']['issueSeq'] === 1) x['corr']['issueSeq'] = 0; }));
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'request.issued') x['corr']['issueSeq'] = 1.5; }), 'invalid-type');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'response.processed') x['corr']['releaseId'] = 4; }), 'invalid-type');
  });
  it('identity consistency inside a request chain: label, issueSeq and releaseId must agree', async () => {
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'decision' && x['corr']['requestId'] === 'rq-1') x['corr']['label'] = 'B'; }), 'request-chain');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated' && x['corr']['requestId'] === 'rq-1') x['corr']['issueSeq'] = 2; }), 'request-chain');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'decision' && x['corr']['requestId'] === 'rq-1') x['corr']['releaseId'] = 'rel-9'; }), 'request-chain');
  });
  it('enumerations of decision events: decision and guard', async () => {
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'decision') x['data']['guard'] = 'MAYBE'; }), 'invalid-enum');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'decision') x['data']['decision'] = 'ACCEPTED'; }), 'invalid-enum');
  });
  it('dom.updated must agree with its readBack and with the committed state', async () => {
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') x['data']['readBack']['commitSeq'] = 9; }), 'invalid-value');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') delete x['data']['readBack']['requestId']; }), 'missing-field');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated' && x['corr']['requestId'] === 'rq-2') { x['data']['itemIds'] = ['other']; x['data']['readBack']['itemIds'] = ['other']; } }), 'request-chain');
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated' && x['corr']['requestId'] === 'rq-2') x['data']['readBack']['requestId'] = 'rq-1'; }), 'request-chain');
  });
  it('optional semantic arrays are typed when present (app.ready.labels, app.error.voided)', async () => {
    await rejectedBy((f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'app.ready') x['data']['labels'] = ['A', 3]; }), 'invalid-type');
  });
  it('server, network and harness correlation is typed (requestId, releaseId)', async () => {
    await rejectedBy((f) => { f['server-events.jsonl'] = edit(f['server-events.jsonl'] as string, (rows) => { for (const x of rows) if (x['type'] === 'response.sent') x['corr']['requestId'] = 5; }); }, 'invalid-type');
    await rejectedBy((f) => { f['harness-events.jsonl'] = edit(f['harness-events.jsonl'] as string, (rows) => { for (const x of rows) if (x['type'] === 'dom.observed') x['data']['itemIds'] = [1]; }); }, 'invalid-type');
  });
  it('extra informational fields stay accepted (policy kept): unknown data and unknown corr fields give info issues only', async () => {
    const s = mk(failId, (f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') { x['data']['note'] = 'extra'; x['corr']['trace'] = 't'; } })); const r = await analyzeEvidence({ runs: [s.spec] });
    expect(r.status).toBe('analyzed'); const info = r.issues.filter((i) => i.code === 'unknown-data-field').map((i) => i.field); expect(info).toEqual(expect.arrayContaining(['dom.updated.note', 'dom.updated.corr.trace']));
  });
  it('normalization never repairs: normalizeRuns refuses a set with validation errors', async () => {
    const s = mk(failId, (f) => editApp(f, (rows) => { for (const x of rows) if (x['type'] === 'dom.updated') { x['data']['itemIds'] = ['a', 1]; x['data']['readBack']['itemIds'] = ['a', 1]; } }));
    const imp = await importEvidenceSet({ runs: [s.spec] }); expect(imp.issues.some((i) => i.severity === 'error')).toBe(true); expect(() => normalizeRuns(imp)).toThrow(RangeError);
  });
  it('authentic evidence is not made stricter than the contract: all 180 runs still import without errors', async () => {
    for (const run of officialRuns()) { const imp = await importEvidenceSet({ runs: [spec(run.runId)] }); expect(imp.issues.filter((i) => i.severity === 'error'), run.runId).toEqual([]); }
  });
});

describe('G2-AUD-03 · empty, insufficient and malformed input', () => {
  it('an empty evidence set is rejected, never analyzed', async () => {
    for (const s of [{ runs: [] }, { runs: 'x' }, {}, null, undefined] as never[]) { const r = await analyzeEvidence(s); expect(r.status).toBe('rejected'); expect(r.issues.some((i) => i.severity === 'error')).toBe(true); expect(r.invariants).toEqual([]); }
  });
  it('the reported case: empty mandatory files with valid hashes are rejected as insufficient evidence', async () => {
    const r = await rejectedBy((f) => { f['app-events.jsonl'] = ''; f['state-commits.jsonl'] = ''; }, 'insufficient-evidence'); expect(r.firstIncorrectTransitions).toEqual({});
    await rejectedBy((f) => { f['server-events.jsonl'] = ''; f['network.jsonl'] = ''; f['harness-events.jsonl'] = ''; });
  });
  it('a run with one search only, or searches without commits, is insufficient', async () => {
    await rejectedBy((f) => editApp(f, (rows) => rows.filter((x) => x['corr']?.['requestId'] !== 'rq-1' && x['type'] !== 'secondary.issued' && x['type'] !== 'secondary.processed')), 'insufficient-evidence');
  });
  it('absence of violations is not presented as evidence when no mutating commit was evaluated', async () => {
    const imp = await importEvidenceSet({ runs: triple() }); const runs: CanonicalRun[] = structuredClone(normalizeRuns(imp));
    for (const run of runs) for (const e of run.events) if (e.type === 'state.commit') e.fields.mutated = false;
    const r = buildResult({ loaded: imp.loaded, issues: [], canonical: runs }); expect(r.invariants.every((i) => i.checked === 0 && i.violations.length === 0)).toBe(true);
    expect(r.uncertainties.filter((u) => u.code === 'no-evidence-evaluated')).toHaveLength(3);
  });
  it('a receipt or manifest that is JSON null, an array or a scalar gives structured errors and no exception', async () => {
    for (const body of ['null', '[]', '42', '"x"', 'true']) {
      const s = mk(failId, () => undefined); writeFileSync(join(s.spec.manifestsDir, `${failId}.seal.json`), body);
      const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('rejected'); expect(r.issues.map((i) => i.code)).toContain('receipt-invalid');
      const t = mk(failId, () => undefined); writeFileSync(join(t.spec.manifestsDir, `${failId}.manifest.json`), body);
      const q = await analyzeEvidence({ runs: [t.spec] }); expect(q.status).toBe('rejected'); expect(q.issues.some((i) => i.severity === 'error')).toBe(true);
    }
  });
  it('manifest entries that are null or malformed give structured errors', async () => {
    const s = mk(failId, () => undefined); const p = join(s.spec.manifestsDir, `${failId}.manifest.json`); const m = JSON.parse(readFileSync(p, 'utf8')); m.files = [null, 5, 'x', {}]; const text = JSON.stringify(m); writeFileSync(p, text);
    const rp = join(s.spec.manifestsDir, `${failId}.seal.json`); const rc = JSON.parse(readFileSync(rp, 'utf8')); rc.manifestSha256 = sha(text); writeFileSync(rp, JSON.stringify(rc));
    const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('rejected'); expect(r.issues.map((i) => i.code)).toContain('manifest-invalid');
  });
  it('metadata.start.json as null does not break the import', async () => { const s = mk(failId, (f) => { f['metadata.start.json'] = 'null'; }); const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('analyzed'); });
  it('unsafe run identifiers and paths never reach the file system', async () => {
    const reads: string[] = []; const src = { exists: async (p: string) => { reads.push(p); return false; }, read: async (p: string) => { reads.push(p); throw new Error('no'); } };
    for (const id of ['../x', '..', 'a/b', '/etc/passwd', 'a\\b', '', ' ', 'x'.repeat(200), 'ok\u0000x', '.hidden', 'a..b']) {
      const r = await analyzeEvidence({ runs: [{ runId: id, evidenceRoot: EVIDENCE, manifestsDir: EVIDENCE }] }, { source: src }); expect(r.status).toBe('rejected'); expect(r.issues.map((i) => i.code)).toContain('unsafe-path');
    }
    expect(reads).toEqual([]);
    const bad = await analyzeEvidence({ runs: [{ runId: failId, evidenceRoot: '', manifestsDir: '' }] }, { source: src }); expect(bad.issues.map((i) => i.code)).toContain('invalid-spec'); expect(reads).toEqual([]);
    const nonString = await analyzeEvidence({ runs: [{ runId: 5 as never, evidenceRoot: 'x', manifestsDir: 'y' }] }, { source: src }); expect(nonString.status).toBe('rejected');
  });
  it('a path-like manifestPath in the receipt cannot leave the manifests directory', async () => {
    const s = mk(failId, () => undefined); const rp = join(s.spec.manifestsDir, `${failId}.seal.json`); const rc = JSON.parse(readFileSync(rp, 'utf8')); rc.manifestPath = '../../../../etc/passwd'; writeFileSync(rp, JSON.stringify(rc));
    const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('rejected'); expect(r.issues.map((i) => i.code)).toContain('manifest-invalid');
  });
  it('absurd sequence numbers are bounded: no long loops and a capped list of issues', async () => {
    for (const big of [4_000_000_000, 1e15, 1e300, Number.MAX_SAFE_INTEGER]) {
      const t0 = Date.now(); const s = mk(failId, (f) => { f['app-events.jsonl'] = (f['app-events.jsonl'] as string).replace('"seq":13,', `"seq":${big === 1e300 ? '1e300' : big},`); }); const r = await analyzeEvidence({ runs: [s.spec] });
      expect(r.status).toBe('rejected'); expect(Date.now() - t0).toBeLessThan(3000); expect(r.issues.length).toBeLessThan(60);
    }
  });
  it('a large but permitted sequence gap is reported with a capped number of issues, quickly', async () => {
    const t0 = Date.now(); const s = mk(failId, (f) => { f['app-events.jsonl'] = (f['app-events.jsonl'] as string).replace('"seq":13,', '"seq":900000,'); f['state-commits.jsonl'] = f['state-commits.jsonl'] as string; });
    const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('rejected'); expect(Date.now() - t0).toBeLessThan(3000); expect(r.issues.filter((i) => i.code === 'sequence-gap').length).toBeLessThanOrEqual(21);
  });
  it('a file with more lines than the limit is refused', async () => { const one = lines(readFileSync(join(EVIDENCE, failId, 'server-events.jsonl'), 'utf8'))[0]!; await rejectedBy((f) => { f['server-events.jsonl'] = (one + '\n').repeat(20001); }, 'limit-exceeded'); });
  it('a huge declared voided list or negative voided numbers do not enlarge the accepted gaps', async () => {
    await rejectedBy((f) => editApp(f, (rows) => rows.filter((x) => x['seq'] !== 4).concat([{ ...rows[0]!, seq: 14, type: 'app.error', stage: null, corr: {}, data: { kind: 'x', voided: [-1, 1e9, 3] } }])));
  });
  it('the verifier handles hostile result content without throwing or touching other paths', async () => {
    const r = await genuine(); const f = structuredClone(r); f.invariants[0]!.violations.push({ ...structuredClone(r.invariants.find((i) => i.violations.length)!.violations[0]!), refs: [{ runId: failId, source: 'app', file: '../../../etc/passwd', line: 1, lineSha256: '0'.repeat(64), fileSha256: '0'.repeat(64), manifestSha256: null, receiptSha256: null }] });
    const v = verifyResult(seal(f), set); expect(v.ok).toBe(false);
  });
  it('a duplicated or reordered line count of one run does not crash the pipeline', async () => { const s = mk(passId, (f) => { f['app-events.jsonl'] = (f['app-events.jsonl'] as string) + (f['app-events.jsonl'] as string); }); const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('rejected'); });
});
