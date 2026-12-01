// G3 R2 residual corrections: AUD-01 (internal semantic coherence), AUD-03 (event/reference correspondence, verdict/evidence coherence), trusted warning text.
import { describe, expect, it } from 'vitest';
import { CaseLoadError, openCaseText } from '../src/lib/loader';
import { APP_SIGNATURE_WARNING, trustView } from '../src/lib/model';
import { LEGACY_DIR, R1_DIR, caseNames, caseText, loadCase, reseal } from './helpers';

const SETS: [string, string][] = [['pd.case/1 (original)', LEGACY_DIR], ['pd.case/2 (R1)', R1_DIR]];
const rejects = async (c: unknown, what: string, re?: RegExp) => { const e = await openCaseText(await reseal(c as Record<string, any>), 'import').catch((x) => x as unknown); expect(e, what).toBeInstanceOf(CaseLoadError); expect((e as CaseLoadError).problems.length, what).toBeGreaterThan(0); if (re) expect((e as CaseLoadError).problems.join(' | '), what).toMatch(re); };
const accepts = async (c: unknown, what: string) => { const e = await openCaseText(await reseal(c as Record<string, any>), 'import').catch((x) => x as unknown); expect(e instanceof CaseLoadError ? (e as CaseLoadError).problems.join(' | ') : 'ok', what).toBe('ok'); };

describe.each(SETS)('AUD-01 residual: Ghost DOM steps agree with their commit events (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  it('A: invented derived states are rejected (after.term / after.itemIds)', async () => { const c = fresh(); c.ghost.runs[0].steps[1].after.term = 'INVENTED'; c.ghost.runs[0].steps[1].after.itemIds = ['fake']; await rejects(c, 'A', /after/); });
  it.each([['before.term', (s: any) => { s.before.term = 'INVENTED'; }], ['before.itemIds', (s: any) => { s.before.itemIds = ['fake']; }], ['after.version', (s: any) => { s.after.version = 99; }], ['committedQuery', (s: any) => { s.committedQuery = 'zzz'; }], ['logicalRequest', (s: any) => { s.logicalRequest = '2:kiroween'; }], ['label', (s: any) => { s.label = 'Z'; }], ['requestId', (s: any) => { s.requestId = 'rq-9'; }], ['commitSeq', (s: any) => { s.commitSeq = 9; }], ['seq', (s: any) => { s.seq += 1; }], ['decision', (s: any) => { s.decision = s.decision === 'accepted' ? 'rejected' : 'accepted'; }], ['reason', (s: any) => { s.reason = 'made-up'; }], ['latestIssuedSeq', (s: any) => { s.latestIssuedSeq = 7; }], ['activeQuery text', (s: any) => { s.activeQuery = 'zzz'; }], ['guard', (s: any) => { s.guard = 'MAYBE'; }], ['correct', (s: any) => { s.correct = !s.correct; }], ['first ref', (s: any) => { s.refs[0] = structuredClone(s.refs[1] ?? s.refs[0]); s.refs[0].line += 1; }]] as [string, (s: any) => void][])('step field %s must agree with the events', async (name, mut) => { const c = fresh(); mut(c.ghost.runs[0].steps[1]); await rejects(c, name); });
  it('E: activeQuery as a JSON object (or any non-string) is rejected', async () => { for (const v of [{}, { a: 1 }, 5, ['x'], true]) { const c = fresh(); c.ghost.runs[0].steps[1].activeQuery = v; await rejects(c, 'activeQuery ' + JSON.stringify(v)); } });
  it('step types consumed by the view are checked (label, requestId, decision, reason, guard, committedQuery)', async () => { for (const k of ['label', 'requestId', 'decision', 'reason', 'guard', 'committedQuery', 'logicalRequest']) { const c = fresh(); c.ghost.runs[0].steps[1][k] = { x: 1 }; await rejects(c, k); } });
  it('the states are continuous: each step starts from the state left by the previous one', async () => { const c = fresh(); const s = c.ghost.runs[0].steps; s[1].before.term = s[1].before.term === 'a' ? 'b' : 'a'; await rejects(c, 'continuity'); });
  it('steps are in processing order', async () => { const c = fresh(); c.ghost.runs[0].steps.reverse(); await rejects(c, 'order'); });
  it('D: decisionEventId must be the decision of the same request: a non-decision event, a decision of another request or a missing event is rejected', async () => {
    const ev = (c: any, pred: (e: any) => boolean) => c.runs[0].events.find(pred).id;
    for (const pick of [(c: any) => ev(c, (e: any) => e.type === 'request.issued'), (c: any) => ev(c, (e: any) => e.type === 'app.ready'), (c: any) => ev(c, (e: any) => e.type === 'decision' && e.logicalRequest === '2:kiroween'), (c: any) => ev(c, (e: any) => e.type === 'state.commit'), () => 'x#app#1']) { const c = fresh(); c.ghost.runs[0].steps[1].decisionEventId = pick(c); await rejects(c, 'decisionEventId'); }
  });
  it('domUpdateEventId must be the dom.updated of the same commit', async () => { const c = fresh(); const s = c.ghost.runs[0].steps; s[1].domUpdateEventId = c.runs[0].events.find((e: any) => e.type === 'dom.updated' && e.requestId !== s[1].requestId)?.id ?? c.runs[0].events[0].id; await rejects(c, 'dom'); const d = fresh(); d.ghost.runs[0].steps[1].domUpdateEventId = d.runs[0].events.find((e: any) => e.type === 'decision').id; await rejects(d, 'dom type'); });
});

describe.each(SETS)('AUD-01 residual: final DOM state agrees with the last observable state (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  it('B: invented final term and itemIds are rejected', async () => { const c = fresh(); c.ghost.runs[0].final.term = 'INVENTED'; c.ghost.runs[0].final.itemIds = ['fake']; await rejects(c, 'B', /final/); });
  it.each([['term only', (f: any) => { f.term = 'INVENTED'; }], ['itemIds only', (f: any) => { f.itemIds = ['fake']; }], ['commitSeq', (f: any) => { f.commitSeq += 1; }], ['renderSeq', (f: any) => { f.renderSeq += 1; }], ['requestId', (f: any) => { f.requestId = 'rq-9'; }]] as [string, (f: any) => void][])('final %s', async (name, mut) => { for (const i of [0, 1, 2]) { const c = fresh(); mut(c.ghost.runs[i].final); await rejects(c, name + ' run ' + i); } });
  it('the final state of every run equals the state after its last commit', async () => { for (let i = 0; i < 3; i++) { const c = fresh(); const g = c.ghost.runs[i]; const last = g.steps[g.steps.length - 1]; expect(g.final.term).toBe(last.after.term); expect(g.final.itemIds).toEqual(last.after.itemIds); } });
});

describe.each(SETS)('AUD-01 residual: alignments, comparisons and recomputed findings (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  it('C: removing every alignment, comparison and verification comparison of a three-run case is rejected', async () => { const c = fresh(); c.analysis.alignments = []; c.analysis.comparisons = []; c.verification.comparisons = []; await rejects(c, 'C', /compar/i); });
  it('a case whose comparisons do not connect every run is rejected', async () => { for (const keep of [[0], [2], [0, 0]]) { const c = fresh(); c.analysis.comparisons = keep.slice(0, 1).map((i) => c.analysis.comparisons[i]); c.analysis.alignments = keep.slice(0, 1).map((i) => c.analysis.alignments[i]); c.verification.comparisons = c.analysis.comparisons.map((x: any) => [x.base, x.other]); await rejects(c, 'one comparison for three runs'); } });
  it('verification.comparisons must be the comparisons of the analysis', async () => { const c = fresh(); c.verification.comparisons = c.verification.comparisons.slice(1); await rejects(c, 'verification comparisons'); });
  it('a hidden divergence is rejected: the first divergent decision is recomputed from the events', async () => { const c = fresh(); c.analysis.comparisons[0].firstDivergentDecision = null; await rejects(c, 'hidden divergence'); });
  it('an invented divergence is rejected', async () => { const c = fresh(); const i = c.analysis.comparisons.findIndex((x: any) => x.firstDivergentDecision === null); const d = structuredClone(c.analysis.comparisons[0].firstDivergentDecision); c.analysis.comparisons[i].firstDivergentDecision = { ...d, base: c.analysis.comparisons[i].base, other: c.analysis.comparisons[i].other }; await rejects(c, 'invented divergence'); });
  it('a divergent decision that names another processing position is rejected', async () => { const c = fresh(); c.analysis.comparisons[0].firstDivergentDecision.processingPosition = 1; await rejects(c, 'position'); });
  it('findings are recomputed: hiding the violation together with its transition, or inventing one in a clean run, is rejected', async () => {
    const c = fresh(); const e = c.analysis.invariants.find((i: any) => i.violations.length); e.violations = []; c.analysis.firstIncorrectTransitions[e.runId] = null; await rejects(c, 'hidden finding');
    const d = fresh(); const bad = d.analysis.invariants.find((i: any) => i.violations.length); const clean = d.analysis.invariants.find((i: any) => !i.violations.length); const f = structuredClone(bad.violations[0]); const commit = d.runs.find((r: any) => r.runId === clean.runId).events.find((x: any) => x.type === 'state.commit'); Object.assign(f, { runId: clean.runId, commitEventId: commit.id }); clean.violations = [f]; d.analysis.firstIncorrectTransitions[clean.runId] = f; await rejects(d, 'invented finding');
  });
  it('a finding whose numbers differ from the events is rejected', async () => { for (const [k, v] of [['issueSeq', 1.5], ['latest', 9], ['commitSeq', 7], ['seq', 3]] as const) { const c = fresh(); const e = c.analysis.invariants.find((i: any) => i.violations.length); e.violations[0][k] = v; c.analysis.firstIncorrectTransitions[e.runId] = e.violations[0]; await rejects(c, k); } });
});

describe.each(SETS)('AUD-03 residual: references correspond to the events that support each item (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  const item = (c: any, h = 1) => c.hypotheses[h].evidence.find((e: any) => e.refs.length > 0 && e.eventIds.length > 0 && e.kind === 'favorable');
  it('references replaced by the provenance of an event of ANOTHER run are rejected', async () => { const c = fresh(); const e = item(c); const other = c.runs.find((r: any) => !e.refs.some((x: any) => x.runId === r.runId)); e.refs = [structuredClone(other.events[2].prov)]; await rejects(c, 'other run', /referenc|event/i); });
  it('references replaced by an authentic but irrelevant event of the same run are rejected', async () => { const c = fresh(); const e = item(c); const run = c.runs.find((r: any) => r.runId === e.refs[0].runId); e.refs = [structuredClone(run.events.find((x: any) => x.type === 'app.ready').prov)]; await rejects(c, 'irrelevant'); });
  it('an item whose events are not covered by its references is rejected', async () => { const c = fresh(); const e = c.hypotheses[1].evidence.find((x: any) => x.eventIds.length >= 2 && x.refs.length >= 2); if (e) { e.refs = e.refs.slice(0, 1); await rejects(c, 'uncovered events'); } });
  it('events replaced by events unrelated to the references are rejected', async () => { const c = fresh(); const e = item(c); const run = c.runs.find((r: any) => r.runId === e.refs[0].runId); e.eventIds = [run.events.find((x: any) => x.type === 'app.ready').id]; await rejects(c, 'unrelated event'); });
  it('legitimate companion references (decision and latest-issued lines of a StateCommit) are accepted', async () => { const c = fresh(); expect(c.hypotheses[1].evidence.some((x: any) => x.refs.length >= 3)).toBe(true); await accepts(c, 'unchanged'); });
  it('a concluding hypothesis without the evidence for its verdict is rejected', async () => {
    for (const [i, status] of [[1, 'supported'], [0, 'not-sufficient']] as const) { const c = fresh(); expect(c.hypotheses[i].status).toBe(status); c.hypotheses[i].evidence = []; await rejects(c, 'no evidence ' + status, /evidence|verdict|status/i); }
    const d = fresh(); d.hypotheses[1].evidence = d.hypotheses[1].evidence.filter((e: any) => e.kind !== 'favorable'); await rejects(d, 'supported without favorable'); const e = fresh(); e.hypotheses[0].evidence = e.hypotheses[0].evidence.filter((x: any) => x.kind !== 'contradictory'); await rejects(e, 'not-sufficient without contradictory');
  });
  it('an inconclusive or untested hypothesis needs no positive evidence', async () => { const c = fresh(); c.hypotheses[1].status = 'inconclusive'; c.hypotheses[1].evidence = []; await accepts(c, 'inconclusive'); const d = fresh(); d.hypotheses[0].status = 'not-tested'; d.hypotheses[0].evidence = []; await accepts(d, 'not-tested'); const e = fresh(); e.hypotheses[0].status = 'not-tested'; await rejects(e, 'not-tested with concluding evidence'); });
});

describe('trusted warning (integrity.note is not trusted)', () => {
  it('the application defines the warning; integrity.note is not part of the sealed content and is never shown', async () => {
    expect(APP_SIGNATURE_WARNING).toMatch(/no es una firma digital/i); const c = structuredClone(loadCase(R1_DIR)) as any; c.integrity.note = 'CERTIFIED DIGITAL SIGNATURE'; const l = await openCaseText(JSON.stringify(c), 'import'); expect(l.file.integrity.note).toBe('CERTIFIED DIGITAL SIGNATURE'); // opens, as designed
    const shown = [APP_SIGNATURE_WARNING, ...trustView('prepared').badges.map((b) => b.text), ...trustView('prepared').statements, ...trustView('external').badges.map((b) => b.text), ...trustView('external').statements].join(' | '); expect(shown).not.toMatch(/CERTIFIED/);
  });
  it('no component renders integrity.note or other integrity text of the file', async () => { const { readFileSync, readdirSync } = await import('node:fs'); const { join } = await import('node:path'); const dir = join(__dirname, '..', 'src'); const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])); for (const f of walk(dir)) if (f.endsWith('.vue')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/integrity\.note|integrity\.algorithm/); });
});

describe('the valid cases still open', () => {
  it.each(SETS)('%s: every case opens', async (_n, dir) => { for (let i = 0; i < caseNames(dir).length; i++) { const l = await openCaseText(caseText(dir, i), 'import'); expect(l.file.runs).toHaveLength(3); } });
});
