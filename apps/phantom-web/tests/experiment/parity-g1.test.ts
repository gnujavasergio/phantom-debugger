// Parity of the TypeScript fixture with the G1 SearchRace page logic. The G1 source is only READ (loaded as a module, never modified): the experiment
// is a new implementation and these tests show that, under the same controlled releases, it takes the same decisions and produces the same commits.
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENARIO } from '../../src/experiment/contracts';
import { decide } from '../../src/experiment/fixture';
import { runArm } from '../../src/experiment/runner';
import { fakeClock } from './helpers';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'); const g1 = createRequire(import.meta.url)(join(REPO, 'lab/g1/scripts/searchrace/fixture/public/app.js')) as { decide: (g: string, l: number, r: { issueSeq: number }) => { decision: string; reason: string }; createApp: (env: unknown) => any };

describe('the Guard policy equals the one of the G1 page', () => {
  it('decide() agrees on the whole grid of guards, latest numbers and issue numbers', () => { for (const guard of ['OFF', 'ON'] as const) for (let latest = 1; latest <= 4; latest++) for (let issueSeq = 1; issueSeq <= latest; issueSeq++) expect(decide(guard, latest, { issueSeq })).toEqual(g1.decide(guard, latest, { issueSeq })); });
  it('an invalid guard is refused by both', () => { expect(() => decide('MAYBE' as never, 2, { issueSeq: 1 })).toThrow(); expect(() => g1.decide('MAYBE', 2, { issueSeq: 1 })).toThrow(); });
});

/** Runs the G1 page logic under the same release order (secondary, B, A) with a controlled fetch; returns its decision/commit data. */
async function g1Run(guard: 'OFF' | 'ON') {
  const sc = DEFAULT_SCENARIO; const pending = new Map<string, (r: unknown) => void>(); const dom: { render: (s: any, c: number, r: number) => void; readBack: () => any; setSecondaryStatus: (s: number) => void } = { render() {}, readBack() { return { term: null, requestId: null, commitSeq: null, renderSeq: null, itemIds: [] }; }, setSecondaryStatus() {} };
  let render: any = null; dom.render = (s, c, r) => { render = { s, c, r }; }; dom.readBack = () => ({ term: render?.s.term ?? null, requestId: render?.s.requestId ?? null, commitSeq: render?.c ?? null, renderSeq: render?.r ?? null, itemIds: render?.s.itemIds ?? [] });
  const cfg = { runId: 'G1-PARITY', guard, profile: 'parity', labels: sc.labels, searchPath: '/api/search', secondary: { requestId: 'rq-s', path: sc.secondary.path, afterIssueSeq: sc.afterIssueSeq } };
  let rel = 0; const fetchFn = (url: string, o: { headers: Record<string, string> }) => new Promise((resolveP) => { pending.set(o.headers['X-SR-Request-Id']!, (isSearch: unknown) => { const search = url.startsWith('/api/search'); const q = decodeURIComponent(url.split('?q=')[1] ?? ''); const rid = search ? `rel-${++rel}` : null; resolveP({ status: search ? 200 : sc.secondary.status, headers: { get: () => rid }, json: async () => ({ items: (sc.responses[q]?.itemIds ?? []).map((id) => ({ id })) }), text: async () => '' }); void isSearch; }); });
  const app = g1.createApp({ config: cfg, fetch: fetchFn, view: dom, now: () => 0, perfNow: () => 0, binding: undefined, console: { debug() {} } });
  app.submit('kiro'); app.submit('kiroween');
  for (const id of ['rq-s', 'rq-2', 'rq-1']) { pending.get(id)!(null); for (let i = 0; i < 12; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); }
  return app.SR.events as { type: string; corr: any; data: any }[];
}
describe('the TypeScript fixture takes the same decisions and commits as the G1 page logic under the same release order', () => {
  for (const guard of ['OFF', 'ON'] as const) it(`Guard ${guard}: decision, state.commit and dom.updated data are equal`, async () => {
    const pick = (events: { type: string; corr: any; data: any }[]) => events.filter((e) => ['request.issued', 'decision', 'state.commit', 'dom.updated', 'secondary.processed'].includes(e.type)).map((e) => {
      const d = e.data; switch (e.type) {
        case 'request.issued': return [e.type, e.corr.requestId, e.corr.label, e.corr.issueSeq, d.term];
        case 'decision': return [e.type, e.corr.requestId, d.decision, d.reason, d.guard, d.latestIssuedSeq];
        case 'state.commit': return [e.type, d.commitSeq, d.requestId, d.label, d.issueSeq, d.term, d.kind, d.mutated, d.reason, d.guard, d.latestIssuedSeq, d.stateBefore, d.stateAfter];
        case 'dom.updated': return [e.type, d.commitSeq, d.term, d.itemIds, d.readBack.term, d.readBack.requestId, d.readBack.commitSeq, d.readBack.itemIds];
        default: return [e.type, d.status, d.versionBefore, d.versionAfter];
      } });
    const mine = await runArm({ guard, runId: `EXP-P-${guard}`, clock: fakeClock() }); const theirs = await g1Run(guard);
    expect(theirs.some((e) => e.type === 'state.commit')).toBe(true); expect(pick(mine.events as never)).toEqual(pick(theirs));
  });
});
