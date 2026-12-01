// G4-AC01..AC06: the behaviour is EXECUTED; what is recorded is what the application code produced.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENARIO, type Scenario } from '../../src/experiment/contracts';
import { createApp, decide, MemoryView } from '../../src/experiment/fixture';
import { Recorder } from '../../src/experiment/recorder';
import { runArm, runExperiment } from '../../src/experiment/runner';
import { ControlledTransport, scenarioResponder } from '../../src/experiment/scheduler';
import { evaluateInv1 } from '../../src/experiment/invariant';
import { deriveArmResult } from '../../src/experiment/comparison';
import { validateExperiment } from '../../src/experiment/validation';
import { ID, fakeClock, goodRecord, normalized } from './helpers';

const arm = (guard: 'OFF' | 'ON', extra: object = {}) => runArm({ guard, runId: `EXP-T-${guard}`, clock: fakeClock(), ...extra });

describe('G4-AC01 Guard OFF reproduces the incorrect overwrite', () => {
  it('the obsolete response A is accepted after B, the visible state is «kiro» and INV-1 is violated at the commit of A', async () => {
    const a = await arm('OFF'); const r = deriveArmResult(a); expect(a.completed).toBe(true);
    expect(r.commits.map((c) => [c.label, c.decision, c.reason, c.mutated])).toEqual([['B', 'accepted', 'guard-off', true], ['A', 'accepted', 'guard-off', true]]);
    expect(r.visible).toEqual({ term: 'kiro', itemIds: DEFAULT_SCENARIO.responses['kiro']!.itemIds }); expect(r.finalState.version).toBe(2);
    expect(r.inv1).toMatchObject({ evaluated: true, violated: true, checked: 2 }); expect(r.inv1.violations).toEqual([expect.objectContaining({ label: 'A', issueSeq: 1, latest: 2, termBefore: 'kiroween', termAfter: 'kiro' })]);
  });
});
describe('G4-AC02 Guard ON avoids the overwrite', () => {
  it('A is rejected as obsolete, B is kept, INV-1 holds and the view is never re-rendered by A', async () => {
    const a = await arm('ON'); const r = deriveArmResult(a);
    expect(r.commits.map((c) => [c.label, c.decision, c.reason, c.mutated])).toEqual([['B', 'accepted', 'current', true], ['A', 'rejected', 'obsolete', false]]);
    expect(r.visible).toEqual({ term: 'kiroween', itemIds: DEFAULT_SCENARIO.responses['kiroween']!.itemIds }); expect(r.finalState.version).toBe(1); expect(r.inv1).toMatchObject({ evaluated: true, violated: false, checked: 1 });
    expect(a.events.filter((e) => e.type === 'dom.updated')).toHaveLength(1); const c = r.commits[1]!; expect(c.stateAfter).toEqual(c.stateBefore);
  });
});
describe('G4-AC03 equivalent stimuli, only the guard changes', () => {
  it('requests, response contents, release order and the secondary response are identical in both arms', async () => {
    const rec = await goodRecord(); expect(rec.comparison.stimulusEquivalent).toBe(true); expect(rec.comparison.stimulus.filter((x) => !x.equal).map((x) => x.name)).toEqual(['Guard (la única variable)']);
    const [off, on] = [rec.results.OFF!, rec.results.ON!]; expect(off.requests).toEqual(on.requests); expect(off.releaseOrder).toEqual(['rq-s', 'rq-2', 'rq-1']); expect(on.releaseOrder).toEqual(off.releaseOrder); expect(off.secondaryStatus).toBe(429); expect(on.secondaryStatus).toBe(429);
  });
  it('the events of both arms are identical except for guard-dependent fields', async () => {
    const rec = await goodRecord(); const strip = (e: any) => { const { ts, runId, ...x } = structuredClone(e); void ts; void runId; delete x.data.guard; delete x.data.runId; if (x.data.reason) x.data.reason = '*'; if (x.data.kind) x.data.kind = '*'; if (x.data.decision) x.data.decision = '*'; if (x.data.mutated !== undefined) x.data.mutated = '*'; if (x.data.stateAfter) x.data.stateAfter = '*'; if (x.data.readBack) x.data.readBack = '*'; return x; };
    const a = rec.arms[0]!.events.filter((e) => e.type !== 'dom.updated' && e.type !== 'arm.completed').map(strip); const b = rec.arms[1]!.events.filter((e) => e.type !== 'dom.updated' && e.type !== 'arm.completed').map(strip); expect(a).toEqual(b);
  });
});
describe('G4-AC04 decisions and states come from real asynchronous execution', () => {
  it('nothing is decided before the controller releases a response; the handler runs when the Promise settles', async () => {
    const sc = DEFAULT_SCENARIO; const rec = new Recorder('EXP-X', fakeClock()); const transport = new ControlledTransport(scenarioResponder(sc)); const app = createApp({ runId: 'EXP-X', guard: 'OFF', scenario: sc, transport, recorder: rec, view: new MemoryView() });
    app.submit('kiro'); app.submit('kiroween'); for (let i = 0; i < 5; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 20));
    expect(rec.events.some((e) => e.type === 'response.processed' || e.type === 'decision' || e.type === 'state.commit')).toBe(false); expect(app.state().version).toBe(0); expect(transport.pending().sort()).toEqual(['rq-1', 'rq-2', 'rq-s']);
    transport.release('rq-2'); expect(rec.events.some((e) => e.type === 'decision')).toBe(false); // settled, but the continuation is asynchronous: it has not run yet
    await app.whenHandled('rq-2'); expect(rec.events.filter((e) => e.type === 'decision').map((e) => e.corr['label'])).toEqual(['B']); expect(app.state().term).toBe('kiroween');
    transport.release('rq-1'); await app.whenHandled('rq-1'); expect(app.state().term).toBe('kiro');
  });
  it('the order is enforced by barriers: no handler event of a request appears between the release and the end of the previous handler', async () => {
    const a = await arm('OFF'); const seq = a.events.map((e) => `${e.type}:${String(e.corr['label'] ?? '')}`); const i = seq.indexOf('response.released:'); expect(i).toBeGreaterThan(0);
    const chains = a.events.filter((e) => ['response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'secondary.processed'].includes(e.type)).map((e) => e.type); expect(chains).toEqual(['response.released', 'secondary.processed', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated']);
  });
  it('the decision function is the one that decides: replacing it changes the recorded outcome (no precomputed result)', async () => {
    const acceptAll = await arm('ON', { decide: () => ({ decision: 'accepted', reason: 'mutant' }) }); const r = deriveArmResult(acceptAll); expect(r.visible.term).toBe('kiro'); expect(r.inv1.violated).toBe(true); expect(r.commits[1]!.reason).toBe('mutant');
    const rejectAll = await arm('OFF', { decide: (g: any, l: number, rq: any) => decide('ON', l, rq) }); const r2 = deriveArmResult(rejectAll); expect(r2.visible.term).toBe('kiroween'); expect(r2.inv1.violated).toBe(false);
  });
  it('a different release order changes the events and therefore the evaluation: A before B ends in «kiroween» for both guards, but with the guard OFF the commit of A is still stale (INV-1)', async () => {
    const sc: Scenario = { ...DEFAULT_SCENARIO, releasePolicy: ['S', 'A', 'B'] }; const off = deriveArmResult(await arm('OFF', { scenario: sc })); expect(off.releaseOrder).toEqual(['rq-s', 'rq-1', 'rq-2']); expect(off.visible.term).toBe('kiroween'); expect(off.inv1).toMatchObject({ evaluated: true, violated: true }); expect(off.inv1.violations[0]).toMatchObject({ label: 'A', termAfter: 'kiro' });
    const on = deriveArmResult(await arm('ON', { scenario: sc })); expect(on.commits.map((c) => [c.label, c.decision])).toEqual([['A', 'rejected'], ['B', 'accepted']]); expect(on.visible.term).toBe('kiroween'); expect(on.inv1).toMatchObject({ evaluated: true, violated: false });
  });
  it('different response contents are reflected in the recorded state', async () => {
    const sc: Scenario = { ...DEFAULT_SCENARIO, responses: { kiro: { itemIds: ['x-1'] }, kiroween: { itemIds: ['y-1', 'y-2'] } } }; const r = deriveArmResult(await arm('OFF', { scenario: sc })); expect(r.visible).toEqual({ term: 'kiro', itemIds: ['x-1'] });
  });
  it('the release policy cannot name a request that was never issued; an interrupted run is incomplete', async () => {
    await expect(arm('OFF', { scenario: { ...DEFAULT_SCENARIO, releasePolicy: ['S', 'B', 'X' as never] } })).rejects.toThrow(/never issued/); const inc = await arm('OFF', { stopAfterReleases: 2 }); expect(inc.completed).toBe(false); expect(inc.events.some((e) => e.type === 'arm.completed')).toBe(false);
  });
});
describe('G4-AC05 INV-1 comes from the observed events', () => {
  it('evaluating the recorded events gives the same result as the arm result and does not depend on the guard value', async () => {
    const a = await arm('OFF'); expect(evaluateInv1(a.events)).toEqual(deriveArmResult(a).inv1); const forged = structuredClone(a.events).map((e) => (e.type === 'state.commit' && e.corr['label'] === 'A' ? { ...e, corr: { ...e.corr, issueSeq: 3 } } : e)); expect(evaluateInv1(forged).violated).toBe(false); // the verdict follows the events
  });
  it('without mutating commits INV-1 reports "not evaluated", not "holds"', () => { const r = evaluateInv1([]); expect(r).toMatchObject({ checked: 0, evaluated: false, violated: false }); });
});
describe('repeatability (within this environment)', () => {
  it('the normalized events of an arm are identical in repeated runs', async () => { const a = await arm('OFF'); const b = await arm('OFF'); expect(normalized(a.events)).toBe(normalized(b.events)); const c = await arm('ON'); const d = await arm('ON'); expect(normalized(c.events)).toBe(normalized(d.events)); expect(normalized(a.events)).not.toBe(normalized(c.events)); });
  it('the whole experiment record is repeatable with a fixed clock and id', async () => { const r1 = await runExperiment({ experimentId: ID, clock: fakeClock() }); const r2 = await runExperiment({ experimentId: ID, clock: fakeClock() }); expect(r1.integrity.canonicalSha256).toBe(r2.integrity.canonicalSha256); expect((await validateExperiment(r1)).ok).toBe(true); });
});

describe('regression found by the browser E2E: the session store keeps arms in Vue reactive state', () => {
  it('buildRecord accepts reactive proxies of the arms (structuredClone cannot clone them)', async () => {
    const { reactive } = await import('vue'); const { buildRecord } = await import('../../src/experiment/runner'); const OFF = reactive(await arm('OFF', { runId: `${ID}-OFF` })); const ON = reactive(await arm('ON', { runId: `${ID}-ON` })); const rec = await buildRecord(ID, { OFF: OFF as never, ON: ON as never }); expect(rec.status).toBe('complete'); expect((await validateExperiment(rec)).ok).toBe(true);
  });
});
