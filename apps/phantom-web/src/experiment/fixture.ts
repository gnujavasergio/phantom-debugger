// SearchRace application logic, in TypeScript, for the controlled experiment. It ports the decision, commit and render steps of the G1 page
// (lab/g1/scripts/searchrace/fixture/public/app.js): a NEW implementation, not G1 code and not G1 evidence. The response handler is synchronous on
// purpose: no await between deciding, committing and rendering, as in the G1 design.
import type { Guard, Json, Scenario, StateShape } from './contracts';
import { INITIAL_STATE } from './contracts';
import type { Recorder } from './recorder';
import type { ControlledTransport, TransportResponse } from './scheduler';

export type DecideFn = (guard: Guard, latestIssuedSeq: number, request: { issueSeq: number }) => { decision: 'accepted' | 'rejected'; reason: string };
/** Pure Guard decision. Inputs: the Guard setting, the latest issued number and the request; nothing from the secondary request. */
export const decide: DecideFn = (guard, latestIssuedSeq, request) => {
  if (guard === 'OFF') return { decision: 'accepted', reason: 'guard-off' };
  if (guard !== 'ON') throw new Error(`invalid guard: ${String(guard)}`);
  if (request.issueSeq < latestIssuedSeq) return { decision: 'rejected', reason: 'obsolete' };
  return { decision: 'accepted', reason: 'current' };
};

export interface ReadBack { term: string | null; requestId: string | null; commitSeq: number | null; renderSeq: number | null; itemIds: string[] }
/** In-memory view with real read-back (the equivalent of the G1 DOM region). */
export class MemoryView {
  private region: ReadBack = { term: null, requestId: null, commitSeq: null, renderSeq: null, itemIds: [] }; secondaryStatus: number | null = null;
  render(state: StateShape, commitSeq: number | null, renderSeq: number): void { this.region = { term: state.term, requestId: state.requestId, commitSeq, renderSeq, itemIds: [...state.itemIds] }; }
  readBack(): ReadBack { return { ...this.region, itemIds: [...this.region.itemIds] }; }
  setSecondaryStatus(s: number): void { this.secondaryStatus = s; }
}

export interface AppOptions { runId: string; guard: Guard; scenario: Scenario; transport: ControlledTransport; recorder: Recorder; view: MemoryView; decide?: DecideFn; onChange?: () => void }
interface Request { requestId: string; label: string; issueSeq: number; term: string }
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function createApp(o: AppOptions) {
  const decideFn = o.decide ?? decide; const sc = o.scenario; let state: StateShape = clone(INITIAL_STATE as StateShape); let latestIssuedSeq = 0; let commitCounter = 0;
  const handled = new Map<string, { promise: Promise<void>; resolve: () => void }>(); const issued: Request[] = [];
  const handledOf = (id: string) => { let h = handled.get(id); if (!h) { let resolve!: () => void; const promise = new Promise<void>((r) => { resolve = r; }); h = { promise, resolve }; handled.set(id, h); } return h; };
  const corrOf = (r: Request): Record<string, string | number | null> => ({ requestId: r.requestId, label: r.label, issueSeq: r.issueSeq });

  function handleSearchResponse(request: Request, res: TransportResponse): void {
    const corr = { ...corrOf(request), releaseId: res.releaseId };
    try {
      o.recorder.emit('response.processed', corr, { releaseId: res.releaseId, status: res.status });
      const d = decideFn(o.guard, latestIssuedSeq, request); const latest = latestIssuedSeq;
      o.recorder.emit('decision', corr, { decision: d.decision, reason: d.reason, guard: o.guard, latestIssuedSeq: latest });
      const accepted = d.decision === 'accepted'; const commitSeq = ++commitCounter; const before = state; let after = before;
      if (accepted) { const items = (res.body as { items: { id: string }[] }).items; after = { term: request.term, requestId: request.requestId, issueSeq: request.issueSeq, itemIds: items.map((i) => i.id), version: before.version + 1 }; state = after; }
      o.recorder.emit('state.commit', corr, { commitSeq, requestId: request.requestId, label: request.label, issueSeq: request.issueSeq, term: request.term, kind: d.decision, mutated: accepted, reason: d.reason, guard: o.guard, latestIssuedSeq: latest, stateBefore: clone(before) as unknown as Json, stateAfter: clone(after) as unknown as Json });
      if (accepted) {
        const renderSeq = o.recorder.nextSeq(); o.view.render(after, commitSeq, renderSeq); const rb = o.view.readBack();
        o.recorder.emit('dom.updated', corr, { commitSeq, renderSeq, term: after.term, itemIds: [...after.itemIds], readBack: rb as unknown as Json });
      }
    } catch (e) { o.recorder.emit('app.error', corrOf(request), { kind: 'handler-exception', message: String((e as Error).message ?? e) }); }
  }
  function handleSecondaryResponse(res: TransportResponse): void {
    try { const v = state.version; o.recorder.emit('secondary.processed', { requestId: 'rq-s', label: 'S' }, { status: res.status, versionBefore: v, versionAfter: state.version, simulated: true }); o.view.setSecondaryStatus(res.status); }
    catch (e) { o.recorder.emit('app.error', { requestId: 'rq-s' }, { kind: 'secondary-exception', message: String((e as Error).message ?? e) }); }
  }
  function submit(term: string): Request {
    const issueSeq = ++latestIssuedSeq; const request: Request = { requestId: `rq-${issueSeq}`, label: sc.labels[issueSeq - 1] ?? `R${issueSeq}`, issueSeq, term }; issued.push(request);
    const url = `/api/search?q=${encodeURIComponent(term)}`; o.recorder.emit('request.issued', corrOf(request), { term, url });
    const h = handledOf(request.requestId);
    // real asynchrony: the continuation runs when the controller releases the response
    void o.transport.fetch(url, request.requestId).then((res) => { try { handleSearchResponse(request, res); } finally { o.onChange?.(); h.resolve(); } });
    if (issueSeq === sc.afterIssueSeq) {
      o.recorder.emit('secondary.issued', { requestId: 'rq-s', label: 'S' }, { url: sc.secondary.path, afterIssueSeq: sc.afterIssueSeq, simulated: true });
      const hs = handledOf('rq-s'); void o.transport.fetch(sc.secondary.path, 'rq-s').then((res) => { try { handleSecondaryResponse(res); } finally { o.onChange?.(); hs.resolve(); } });
    }
    return request;
  }
  o.recorder.emit('app.ready', {}, { guard: o.guard, profile: 'controlled-experiment', labels: [...sc.labels], afterIssueSeq: sc.afterIssueSeq, transport: 'simulated-in-browser' });
  return { submit, whenHandled: (id: string) => handledOf(id).promise, requests: () => [...issued], state: () => clone(state), latestIssuedSeq: () => latestIssuedSeq };
}
