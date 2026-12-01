// G4 R1: AUD-01 (event coherence: correlation, redundancy, cardinality), AUD-02 (provenance of imported evidence), AUD-03 (secondary status coherence).
import { describe, expect, it } from 'vitest';
import * as Cmp from '../../src/experiment/comparison';
const limitationsFor = (sc: any): string[] => ((Cmp as any).limitationsFor ? (Cmp as any).limitationsFor(sc) : Cmp.LIMITATIONS);
import { DEFAULT_SCENARIO } from '../../src/experiment/contracts';
import { runExperiment } from '../../src/experiment/runner';
import { validateExperiment } from '../../src/experiment/validation';
import { canonicalJson } from '../../src/lib/canonical';
import { ID, armOf, ev, fakeClock, goodRecord, resealedDerived } from './helpers';

/** The record is internally consistent for its own derived sections (recomputed) and hashes (re-sealed): only the semantic validation can reject it. */
const rejects = async (what: string, mut: (arms: any[], body: any) => void, re?: RegExp) => { const r = await resealedDerived(mut); const v = await validateExperiment(r); expect(v.integrityProblems, what + ' (hashes consistent)').toEqual([]); expect(v.ok, what).toBe(false); expect(v.problems.length, what).toBeGreaterThan(0); if (re) expect(v.problems.join(' | '), what).toMatch(re); };
const arm = (arms: any[], g: string) => arms.find((a) => a.guard === g);

describe('G4-AUD-01 reproductions of the audit (events edited, derived sections recomputed, record re-sealed)', () => {
  it('control: recomputing and re-sealing WITHOUT any edit is accepted (the helper is not what makes records fail)', async () => { const r = await resealedDerived(() => undefined); expect((await validateExperiment(r)).ok).toBe(true); });
  it('state.commit of A (OFF): corr.issueSeq 1 → 2 while data.issueSeq stays 1 would turn INV-1 into "holds" with the final state still «kiro»', async () => {
    const r = await resealedDerived((arms) => { ev(arm(arms, 'OFF'), 'state.commit', 'A').corr.issueSeq = 2; }); expect(r.results.OFF!.inv1.violated).toBe(false); expect(r.results.OFF!.visible.term).toBe('kiro'); // what the forger obtains
    const v = await validateExperiment(r); expect(v.ok).toBe(false); expect(v.problems.join(' | ')).toMatch(/correlation|issueSeq/);
  });
  it('response.processed: corr.releaseId and data.releaseId replaced by an invented id that no release event has', async () => { await rejects('releaseId', (arms) => { const e = ev(arm(arms, 'OFF'), 'response.processed', 'A'); e.corr.releaseId = 'rel-99'; e.data.releaseId = 'rel-99'; }, /releaseId|release/); });
  it('request.issued: url replaced by another search', async () => { await rejects('url', (arms) => { ev(arm(arms, 'ON'), 'request.issued', 'A').data.url = '/api/search?q=other'; }, /url/); });
  it('dom.updated: corr.requestId replaced by a request that does not exist', async () => { await rejects('dom requestId', (arms) => { ev(arm(arms, 'OFF'), 'dom.updated', 'A').corr.requestId = 'rq-9'; }, /correlation|requestId/); });
  it('secondary.issued: url replaced', async () => { await rejects('secondary url', (arms) => { ev(arm(arms, 'OFF'), 'secondary.issued').data.url = '/other'; }, /url/); });
  it('arm.completed: data.requests replaced by 999', async () => { await rejects('requests', (arms) => { ev(arm(arms, 'ON'), 'arm.completed').data.requests = 999; }, /requests/); });
});

describe('G4-AUD-01 the whole event chain is coherent: correlation, redundant fields, cardinality', () => {
  const cases: [string, (arms: any[]) => void][] = [
    ['decision corr.issueSeq', (a) => { ev(arm(a, 'ON'), 'decision', 'A').corr.issueSeq = 2; }], ['decision corr.label', (a) => { ev(arm(a, 'ON'), 'decision', 'A').corr.label = 'B'; }], ['decision corr.releaseId', (a) => { ev(arm(a, 'ON'), 'decision', 'A').corr.releaseId = 'rel-1'; }], ['decision corr.requestId', (a) => { ev(arm(a, 'ON'), 'decision', 'A').corr.requestId = 'rq-2'; }],
    ['commit corr.label', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').corr.label = 'B'; }], ['commit corr.requestId', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').corr.requestId = 'rq-2'; }], ['commit corr.releaseId', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').corr.releaseId = 'rel-1'; }], ['commit data.issueSeq', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').data.issueSeq = 2; }],
    ['dom corr.issueSeq', (a) => { ev(arm(a, 'OFF'), 'dom.updated', 'A').corr.issueSeq = 2; }], ['dom corr.label', (a) => { ev(arm(a, 'OFF'), 'dom.updated', 'A').corr.label = 'B'; }], ['dom corr.releaseId', (a) => { ev(arm(a, 'OFF'), 'dom.updated', 'A').corr.releaseId = 'rel-1'; }],
    ['processed corr.issueSeq', (a) => { ev(arm(a, 'OFF'), 'response.processed', 'A').corr.issueSeq = 2; }], ['processed corr.label', (a) => { ev(arm(a, 'OFF'), 'response.processed', 'A').corr.label = 'B'; }], ['processed corr.requestId', (a) => { ev(arm(a, 'OFF'), 'response.processed', 'A').corr.requestId = 'rq-2'; }], ['processed data.releaseId only', (a) => { ev(arm(a, 'OFF'), 'response.processed', 'A').data.releaseId = 'rel-9'; }], ['processed corr.releaseId only', (a) => { ev(arm(a, 'OFF'), 'response.processed', 'A').corr.releaseId = 'rel-9'; }],
    ['release corr.releaseId', (a) => { arm(a, 'OFF').events.filter((e: any) => e.type === 'response.released')[1].corr.releaseId = 'rel-9'; }], ['release data.key', (a) => { arm(a, 'OFF').events.filter((e: any) => e.type === 'response.released')[1].data.key = 'A'; }], ['release data.policyIndex', (a) => { arm(a, 'OFF').events.filter((e: any) => e.type === 'response.released')[1].data.policyIndex = 7; }], ['release corr.requestId', (a) => { arm(a, 'OFF').events.filter((e: any) => e.type === 'response.released')[1].corr.requestId = 'rq-1'; }],
    ['request.issued corr.label', (a) => { ev(arm(a, 'ON'), 'request.issued', 'B').corr.label = 'A'; }], ['secondary.issued corr.requestId', (a) => { ev(arm(a, 'ON'), 'secondary.issued').corr.requestId = 'rq-1'; }], ['secondary.issued afterIssueSeq', (a) => { ev(arm(a, 'ON'), 'secondary.issued').data.afterIssueSeq = 1; }], ['secondary.issued simulated', (a) => { ev(arm(a, 'ON'), 'secondary.issued').data.simulated = false; }],
    ['secondary.processed corr.label', (a) => { ev(arm(a, 'ON'), 'secondary.processed').corr.label = 'A'; }], ['secondary.processed corr.requestId', (a) => { ev(arm(a, 'ON'), 'secondary.processed').corr.requestId = 'rq-1'; }],
    ['app.ready labels', (a) => { ev(arm(a, 'ON'), 'app.ready').data.labels = ['X', 'Y']; }], ['app.ready afterIssueSeq', (a) => { ev(arm(a, 'ON'), 'app.ready').data.afterIssueSeq = 1; }], ['app.ready profile', (a) => { ev(arm(a, 'ON'), 'app.ready').data.profile = 'other'; }], ['app.ready transport', (a) => { ev(arm(a, 'ON'), 'app.ready').data.transport = 'http'; }],
    ['arm.started runId', (a) => { ev(arm(a, 'ON'), 'arm.started').data.runId = 'EXP-X-ON'; }], ['arm.started scenario', (a) => { ev(arm(a, 'ON'), 'arm.started').data.scenario = 'Other'; }], ['arm.started transport', (a) => { ev(arm(a, 'ON'), 'arm.started').data.transport = 'http'; }], ['arm.completed guard', (a) => { ev(arm(a, 'ON'), 'arm.completed').data.guard = 'OFF'; }],
    ['extra data key', (a) => { ev(arm(a, 'ON'), 'decision', 'A').data.note = 'x'; }], ['extra corr key', (a) => { ev(arm(a, 'ON'), 'decision', 'A').corr.extra = 'x'; }], ['missing data key', (a) => { delete ev(arm(a, 'ON'), 'decision', 'A').data.reason; }], ['missing corr key', (a) => { delete ev(arm(a, 'OFF'), 'state.commit', 'A').corr.issueSeq; }], ['corr on app.ready', (a) => { ev(arm(a, 'ON'), 'app.ready').corr.requestId = 'rq-1'; }], ['processed status', (a) => { ev(arm(a, 'ON'), 'response.processed', 'A').data.status = 500; }],
    ['commit data.latestIssuedSeq', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').data.latestIssuedSeq = 1; }], ['commit data.guard', (a) => { ev(arm(a, 'OFF'), 'state.commit', 'A').data.guard = 'ON'; }], ['dom data.commitSeq', (a) => { ev(arm(a, 'OFF'), 'dom.updated', 'A').data.commitSeq = 1; }],
  ];
  it.each(cases)('rejects (re-sealed, derived sections recomputed): %s', async (name, mut) => { await rejects(name, (arms) => mut(arms)); });
  it('cardinality: a duplicated request.issued, response.processed, decision or commit is rejected', async () => { for (const t of ['request.issued', 'response.processed', 'decision', 'state.commit']) await rejects('dup ' + t, (arms) => { const a = arm(arms, 'ON'); const i = a.events.findIndex((e: any) => e.type === t); a.events.splice(i + 1, 0, structuredClone(a.events[i])); a.events.forEach((e: any, k: number) => { e.seq = k + 1; }); }); });
  it('logical order: dom.updated before its commit, decision before processed, release after processing are rejected', async () => { await rejects('swap commit/dom', (arms) => { const a = arm(arms, 'OFF'); const i = a.events.findIndex((e: any) => e.type === 'dom.updated'); [a.events[i - 1], a.events[i]] = [a.events[i], a.events[i - 1]]; a.events.forEach((e: any, k: number) => { e.seq = k + 1; }); }); await rejects('swap processed/decision', (arms) => { const a = arm(arms, 'OFF'); const i = a.events.findIndex((e: any) => e.type === 'decision'); [a.events[i - 1], a.events[i]] = [a.events[i], a.events[i - 1]]; a.events.forEach((e: any, k: number) => { e.seq = k + 1; }); }); });
});

describe('G4-AUD-01 coherent alternative scenarios are still accepted (anti-hardcoding)', () => {
  it('other items, other release policy, secondary after request 1 and status 200 give valid records with their own results', async () => {
    const sc = structuredClone(DEFAULT_SCENARIO); sc.responses['kiro'] = { itemIds: ['x-1', 'x-2'] }; sc.releasePolicy = ['S', 'A', 'B']; sc.afterIssueSeq = 1; sc.secondary.status = 200;
    const r = await runExperiment({ experimentId: ID, clock: fakeClock(), scenario: sc }); const v = await validateExperiment(r); expect(v.problems).toEqual([]); expect(v.ok).toBe(true); expect(r.results.OFF!.inv1.violated).toBe(true); // A applied while B was already issued
    expect(r.results.OFF!.releaseOrder).toEqual(['rq-s', 'rq-1', 'rq-2']); expect(r.results.OFF!.visible.term).toBe('kiroween');
  });
});

describe('G4-AUD-03 statements agree with the scenario (secondary status)', () => {
  it('the official default scenario keeps HTTP 429 and says so', async () => { const r = await goodRecord(); expect(r.scenario.secondary.status).toBe(429); expect(r.limitations.join(' ')).toMatch(/\(429\)/); expect(r.limitations).toEqual(limitationsFor(DEFAULT_SCENARIO)); expect(r.limitations.join(' ')).toMatch(/does not show that HTTP 429 is harmless/); });
  it('a coherent scenario with secondary status 200 is accepted and its limitations do not claim 429', async () => {
    const sc = structuredClone(DEFAULT_SCENARIO); sc.secondary.status = 200; const r = await runExperiment({ experimentId: ID, clock: fakeClock(), scenario: sc }); const v = await validateExperiment(r); expect(v.problems).toEqual([]); expect(v.ok).toBe(true);
    const text = r.limitations.join(' ') + ' ' + r.statements.limitation.join(' '); expect(text).toMatch(/\(200\)/); expect(text).not.toMatch(/\(429\)|response \(429\)|secondary response \(429\)/); expect(text).toMatch(/G1 observation about HTTP 429 is unchanged/); expect(r.results.OFF!.secondaryStatus).toBe(200); expect(r.results.ON!.secondaryStatus).toBe(200);
  });
  it('a record of the 200 scenario that keeps the 429 wording (or the reverse) is rejected even when re-sealed', async () => {
    const sc = structuredClone(DEFAULT_SCENARIO); sc.secondary.status = 200; const r: any = await runExperiment({ experimentId: ID, clock: fakeClock(), scenario: sc }); const { integrity: _i, ...body } = r; void _i; body.limitations = limitationsFor(DEFAULT_SCENARIO); body.statements.limitation = limitationsFor(DEFAULT_SCENARIO); const { sealRecord } = await import('../../src/experiment/integrity'); const v = await validateExperiment(await sealRecord(body)); expect(v.ok).toBe(false); expect(v.problems.join(' | ')).toMatch(/limitations|statements/);
  });
  it('the text follows the data: the canonical JSON of both scenarios differs only where the status is mentioned', async () => { const a = await goodRecord(); const sc = structuredClone(DEFAULT_SCENARIO); sc.secondary.status = 503; const b = await runExperiment({ experimentId: ID, clock: fakeClock(), scenario: sc }); expect(canonicalJson(a.limitations)).not.toBe(canonicalJson(b.limitations)); expect(b.limitations.join(' ')).toMatch(/\(503\)/); expect((await validateExperiment(b)).ok).toBe(true); });
});

describe('G4-AUD-02 provenance of imported evidence (session store)', () => {
  it('running after importing a complete record starts a NEW local experiment: new id, no imported arms, session provenance', async () => {
    const { experiment } = await import('../../src/experiment/store'); experiment.reset(); const imported = await runExperiment({ experimentId: ID, clock: fakeClock() }); await experiment.importText(canonicalJson(imported));
    expect(experiment.state.source).toBe('imported'); expect(experiment.state.experimentId).toBe(ID); expect(experiment.state.record?.status).toBe('complete');
    experiment.setGuard('OFF'); await experiment.runSelected(); expect(experiment.state.source).toBe('session'); expect(experiment.state.experimentId).not.toBe(ID); expect(experiment.state.arms.ON).toBeUndefined(); expect(experiment.state.arms.OFF?.runId).toBe(`${experiment.state.experimentId}-OFF`); expect(experiment.state.record?.status).toBe('incomplete'); expect(experiment.state.record?.arms).toHaveLength(1); expect(experiment.sessionComplete.value).toBe(false);
    await experiment.runBoth(); expect(experiment.state.source).toBe('session'); expect(experiment.state.record?.status).toBe('complete'); expect(experiment.state.record?.arms.every((a) => a.runId.startsWith(experiment.state.experimentId!))).toBe(true); expect(experiment.sessionComplete.value).toBe(true); expect(experiment.importedComplete.value).toBe(false);
  });
  it('an imported complete record is NOT a session confirmation', async () => {
    const { experiment } = await import('../../src/experiment/store'); experiment.reset(); await experiment.importText(canonicalJson(await runExperiment({ experimentId: ID, clock: fakeClock() }))); expect(experiment.sessionComplete.value).toBe(false); expect(experiment.importedComplete.value).toBe(true); expect(experiment.complete.value).toBe(true);
  });
  it('a failed import changes nothing and says so (the session results stay as they were, never mixed with the rejected file)', async () => {
    const { experiment } = await import('../../src/experiment/store'); experiment.reset(); await experiment.runBoth(); const before = experiment.state.record!.integrity.canonicalSha256; const id = experiment.state.experimentId;
    const bad = JSON.parse(canonicalJson(await runExperiment({ experimentId: ID, clock: fakeClock() }))); bad.arms[1].events[10].data.decision = 'accepted'; await experiment.importText(JSON.stringify(bad));
    expect(experiment.state.error).not.toBeNull(); expect(experiment.state.error!.message).toMatch(/no se cargó|sin cambios/i); expect(experiment.state.source).toBe('session'); expect(experiment.state.experimentId).toBe(id); expect(experiment.state.record!.integrity.canonicalSha256).toBe(before); expect(experiment.state.announce).toMatch(/conserva/);
    await experiment.importText('{'); expect(experiment.state.source).toBe('session'); expect(experiment.state.record!.integrity.canonicalSha256).toBe(before);
  });
  it('a failed import on an empty lab leaves the lab empty', async () => { const { experiment } = await import('../../src/experiment/store'); experiment.reset(); await experiment.importText('nope'); expect(experiment.state.record).toBeNull(); expect(experiment.state.source).toBeNull(); expect(Object.keys(experiment.state.arms)).toHaveLength(0); });
});
