// Derivations of the case file. Pure functions of canonical events and G2 results: no constant stands in for a finding.
import type { AnalysisResult, CanonicalEvent, CanonicalRun, InvariantFinding, Provenance } from '../../evidence-core/dist/index.js';
import type { CaseRun, EvidenceItem, FinalState, GhostRun, GhostStep, Hypothesis, HypothesisStatus, Role } from './contract.js';

const bySeq = (a: CanonicalEvent, b: CanonicalEvent): number => a.seq - b.seq;

/** Ghost DOM steps: one per state.commit, from the events of the run and its INV-1 findings. `guards` maps decision event id to the raw guard value. */
export function ghostSteps(run: CanonicalRun, findings: readonly InvariantFinding[], guards: ReadonlyMap<string, string>): GhostStep[] {
  const issued = run.events.filter((e) => e.type === 'request.issued').sort(bySeq); const byId = new Map(run.events.map((e) => [e.id, e] as const));
  const bad = new Set(findings.map((f) => f.commitEventId)); const steps: GhostStep[] = [];
  for (const c of run.events.filter((e) => e.type === 'state.commit').sort(bySeq)) {
    const before = issued.filter((i) => i.seq < c.seq); const latest = before.reduce<CanonicalEvent | null>((m, i) => (!m || (i.issueSeq ?? 0) > (m.issueSeq ?? 0) ? i : m), null);
    let decision: CanonicalEvent | null = null; for (let p = c.predecessor ? byId.get(c.predecessor) : undefined; p; p = p.predecessor ? byId.get(p.predecessor) : undefined) if (p.type === 'decision') { decision = p; break; }
    const dom = run.events.find((e) => e.type === 'dom.updated' && e.predecessor === c.id) ?? null; const sb = c.fields.stateBefore; const sa = c.fields.stateAfter;
    steps.push({
      eventId: c.id, seq: c.seq, logicalRequest: c.logicalRequest, label: c.label, requestId: c.requestId, commitSeq: c.fields.commitSeq,
      committedQuery: c.fields.term, activeQuery: latest ? latest.fields.term : null, latestIssuedSeq: latest?.issueSeq ?? 0,
      decision: c.fields.kind, reason: c.fields.reason, guard: decision ? (guards.get(decision.id) ?? null) : null, applied: c.fields.mutated === true,
      before: { term: sb?.term ?? null, itemIds: [...(sb?.itemIds ?? [])], version: sb?.version ?? 0 }, after: { term: sa?.term ?? null, itemIds: [...(sa?.itemIds ?? [])], version: sa?.version ?? 0 },
      correct: !bad.has(c.id), overwrite: bad.has(c.id), domUpdateEventId: dom ? dom.id : null, decisionEventId: decision ? decision.id : null, refs: [c.prov, ...(decision ? [decision.prov] : [])],
    });
  }
  return steps;
}
export function ghostRun(run: CaseRun, canonical: CanonicalRun, findings: readonly InvariantFinding[], guards: ReadonlyMap<string, string>, final: FinalState): GhostRun {
  return { runId: run.runId, role: run.role, steps: ghostSteps(canonical, findings, guards), final };
}

interface RunFacts { runId: string; role: Role; observed: boolean; secondary: number | null; secondaryEvent: CanonicalEvent | null; stateEffect: boolean | null; violations: InvariantFinding[]; guard: string | null }
function facts(runs: readonly CaseRun[], analysis: AnalysisResult, ghost: readonly GhostRun[]): RunFacts[] {
  return runs.map((r) => {
    const sec = r.events.find((e) => e.type === 'secondary.processed') ?? null; const inv = analysis.invariants.find((i) => i.runId === r.runId && i.invariantId === 'INV-1'); const g = ghost.find((x) => x.runId === r.runId);
    return { runId: r.runId, role: r.role, observed: !!inv && inv.checked > 0, secondary: sec ? sec.fields.status : null, secondaryEvent: sec, stateEffect: sec ? sec.fields.versionBefore !== sec.fields.versionAfter : null, violations: inv ? inv.violations : [], guard: g?.steps.find((s) => s.guard)?.guard ?? null };
  });
}
const ev = (id: string, kind: EvidenceItem['kind'], runId: string | null, summary: string, eventIds: string[], refs: Provenance[]): EvidenceItem => ({ id, kind, claim: 'evidence', runId, summary, eventIds, refs });
const note = (id: string, kind: EvidenceItem['kind'], summary: string): EvidenceItem => ({ id, kind, claim: 'interpretation', runId: null, summary, eventIds: [], refs: [] });

/**
 * Hypotheses of P0-E, evaluated from the runs of the case (rules in design.md). An absence of violations is never positive evidence by itself:
 * a clean run only counts when the events show the stale response being discarded. Evidence items always carry event ids and original references.
 */
export function deriveHypotheses(runs: readonly CaseRun[], analysis: AnalysisResult, ghost: readonly GhostRun[]): Hypothesis[] {
  const f = facts(runs, analysis, ghost); const label = (x: RunFacts): string => `${x.role} (${x.runId})`; const roleOf = (id: string): string => runs.find((r) => r.runId === id)?.role ?? id;
  // --- HTTP 429
  const ev429: EvidenceItem[] = []; let sufficient429Refuted = false; let necessaryRefuted = false; let any429 = false;
  for (const x of f) {
    if (x.secondary === null || !x.secondaryEvent) continue; const is429 = x.secondary === 429; const viol = x.violations.length > 0; if (is429) any429 = true; const ids = [x.secondaryEvent.id]; const refs = [x.secondaryEvent.prov];
    if (!x.observed) { ev429.push(note(`unevaluated-${x.runId}`, 'neutral', `${label(x)}: INV-1 was not evaluated (no mutating commit was observed). The absence of violations here is not evidence for or against the hypothesis.`)); if (is429 && x.stateEffect === false) ev429.push(ev(`h429-nostate-${x.runId}`, 'contradictory', x.runId, `${label(x)}: the 429 response did not change the application version (versionBefore equals versionAfter).`, ids, refs)); continue; }
    if (is429 && viol) ev429.push(ev(`h429-${x.runId}`, 'favorable', x.runId, `${label(x)}: the secondary response was 429 and INV-1 was violated (co-occurrence only, not causation).`, ids, refs));
    else if (is429) { sufficient429Refuted = true; ev429.push(ev(`h429-${x.runId}`, 'contradictory', x.runId, `${label(x)}: the secondary response was 429 and INV-1 was NOT violated${x.guard ? ` (guard ${x.guard})` : ''}: a 429 alone did not reproduce the defect.`, ids, refs)); }
    else if (viol) { necessaryRefuted = true; ev429.push(ev(`h429-${x.runId}`, 'contradictory', x.runId, `${label(x)}: INV-1 was violated with a ${String(x.secondary)} secondary response: a 429 is not necessary.`, ids, refs)); }
    else ev429.push(ev(`h429-${x.runId}`, 'neutral', x.runId, `${label(x)}: secondary response ${String(x.secondary)} and no violation. This observation does not discriminate between the hypothesis and its absence.`, ids, refs));
    if (is429 && x.stateEffect === false) ev429.push(ev(`h429-nostate-${x.runId}`, 'contradictory', x.runId, `${label(x)}: the 429 response did not change the application version (versionBefore equals versionAfter).`, ids, refs));
  }
  for (const c of analysis.comparisons) {
    const a = f.find((x) => x.runId === c.base); const b = f.find((x) => x.runId === c.other); if (!a?.secondaryEvent || !b?.secondaryEvent || a.secondary === b.secondary || !a.observed || !b.observed) continue;
    const al = analysis.alignments.find((x) => x.base === c.base && x.other === c.other); const diffKeys = al ? al.pairs.filter((p) => p.differences.length > 0).map((p) => p.key) : [];
    if (c.firstDivergentDecision === null && diffKeys.length > 0 && diffKeys.every((k) => k.includes('secondary'))) ev429.push(ev(`h429-cmp-${c.base}-${c.other}`, 'contradictory', null, `${a.role} vs ${b.role}: the secondary status differs (${a.secondary} vs ${b.secondary}) and it is the only aligned difference; there is no divergent decision.`, [a.secondaryEvent.id, b.secondaryEvent.id], [a.secondaryEvent.prov, b.secondaryEvent.prov]));
  }
  const unobserved = f.filter((x) => !x.observed); const unevalNote = unobserved.length ? ` INV-1 was not evaluated in ${unobserved.map((x) => x.role).join(', ')} (no mutating commit was observed): ${unobserved.length === 1 ? 'that run' : 'those runs'} neither support${unobserved.length === 1 ? 's' : ''} nor contradict${unobserved.length === 1 ? 's' : ''} the hypothesis.` : '';
  let status429: HypothesisStatus; let verdict429: string;
  if (!any429) { status429 = 'not-tested'; verdict429 = 'No run of this case has a 429 secondary response, so the hypothesis cannot be evaluated.'; }
  else if (sufficient429Refuted) { status429 = 'not-sufficient'; verdict429 = `HTTP 429 is not sufficient to reproduce the defect under the observed conditions: a run with a 429 secondary response kept the invariant.${necessaryRefuted ? ' It is also not necessary: the invariant was violated without a 429.' : ''} This does not show that a 429 can never cause errors.`; }
  else if (necessaryRefuted) { status429 = 'not-necessary'; verdict429 = 'HTTP 429 is not necessary: the invariant was violated without it. Sufficiency was not refuted by these runs.'; }
  else { status429 = 'inconclusive'; verdict429 = 'The runs do not separate a 429 from the other differences between them.'; }

  verdict429 += unevalNote;
  // --- stale response A
  const evS: EvidenceItem[] = []; for (const x of unobserved) evS.push(note(`unevaluated-${x.runId}`, 'neutral', `${label(x)}: INV-1 was not evaluated (no mutating commit was observed); this is not evidence for or against the hypothesis.`)); let violating = false; let matched = false; const supported = new Set<string>();
  for (const x of f) for (const v of x.violations) { violating = true; evS.push(ev(`hstale-${x.runId}-${v.seq}`, 'favorable', x.runId, `${label(x)}: the commit of request ${v.logicalRequest ?? '?'} (issueSeq ${String(v.issueSeq)}) replaced the state although issueSeq ${String(v.latest)} had already been issued (INV-1).`, [v.commitEventId], v.refs)); }
  for (const c of analysis.comparisons) {
    const d = c.firstDivergentDecision; if (!d || d.outcome.base !== 'accepted' || d.outcome.other !== 'rejected') continue;
    // the divergent decision must be the very decision that precedes the incorrect transition of the base run
    const v = f.find((x) => x.runId === c.base)?.violations.find((x) => x.decisionEventId === d.baseEventId && x.logicalRequest === d.logicalRequest); if (!v) continue;
    matched = true; supported.add(`${d.logicalRequest}`);
    evS.push(ev(`hstale-div-${c.base}-${c.other}`, 'favorable', c.base, `${d.logicalRequest}: accepted in ${roleOf(c.base)} and rejected in ${roleOf(c.other)} (reason ${String(d.reason.base)} vs ${String(d.reason.other)}); the accepted decision is the one that led to the incorrect commit.`, [d.baseEventId, d.otherEventId, v.commitEventId], [...d.refs, ...v.refs.filter((r) => r.file === 'state-commits.jsonl')]));
  }
  for (const c of analysis.comparisons) if (c.corroboration && supported.has(c.corroboration.logicalRequest)) {
    const co = c.corroboration; const ids = [...(runs.find((r) => r.runId === c.base)?.events ?? []), ...(runs.find((r) => r.runId === c.other)?.events ?? [])].filter((e) => e.type === 'state.commit' && e.logicalRequest === co.logicalRequest).map((e) => e.id);
    evS.push(ev(`hstale-corr-${c.base}-${c.other}`, 'favorable', c.base, `After the commit of ${co.logicalRequest} the visible state differs between ${roleOf(c.base)} and ${roleOf(c.other)}.`, ids, co.refs));
  }
  for (const x of f) if (x.observed && x.violations.length === 0) {
    const g = ghost.find((r) => r.runId === x.runId); for (const s of g?.steps ?? []) if (!s.applied && !s.overwrite && s.decisionEventId && s.committedQuery !== s.activeQuery) evS.push(ev(`hstale-clean-${x.runId}-${s.seq}`, 'favorable', x.runId, `${label(x)}: the response of request ${s.logicalRequest ?? '?'} («${s.committedQuery}») arrived after a newer query («${s.activeQuery}») and was discarded (${s.reason ?? '—'}${s.guard ? `, guard ${s.guard}` : ''}); INV-1 holds.`, [s.eventId, s.decisionEventId], s.refs));
  }
  // controlled contrast already recorded in G1: same secondary status, different guard, different INV-1 outcome
  let contrast = false;
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
    const a = f[i]!; const b = f[j]!; if (!a.observed || !b.observed || a.secondary === null || a.secondary !== b.secondary || !a.guard || !b.guard || a.guard === b.guard || (a.violations.length > 0) === (b.violations.length > 0)) continue;
    const bad = a.violations.length > 0 ? a : b; const ok = bad === a ? b : a; const v = bad.violations[0]!; const gb = ghost.find((r) => r.runId === bad.runId)?.steps.find((s) => s.commitSeq === v.commitSeq); const go = ghost.find((r) => r.runId === ok.runId)?.steps.find((s) => s.logicalRequest === gb?.logicalRequest);
    if (!gb?.decisionEventId || !go?.decisionEventId || !bad.secondaryEvent || !ok.secondaryEvent) continue; contrast = true;
    evS.push(ev(`hstale-contrast-${bad.runId}-${ok.runId}`, 'favorable', bad.runId, `Recorded contrast: ${bad.role} (guard ${bad.guard}) and ${ok.role} (guard ${ok.guard}) had the same secondary response (${String(bad.secondary)}); INV-1 was violated only with guard ${bad.guard}.`, [gb.decisionEventId, go.decisionEventId, bad.secondaryEvent.id, ok.secondaryEvent.id], [...gb.refs.slice(1), ...go.refs.slice(1), bad.secondaryEvent.prov, ok.secondaryEvent.prov]));
  }
  evS.push(contrast ? note('hstale-contrast-scope', 'neutral', 'This contrast compares runs already recorded in G1; it is not the interactive Guard OFF/ON demonstration of G4, and it does not establish a universal cause.') : note('hstale-confound', 'neutral', `No pair of runs in this case isolates the guard setting (${[...new Set(f.map((x) => x.guard).filter((g): g is string => g !== null))].join(' / ') || 'unknown'}); the difference stays confounded with other differences until a controlled comparison.`));
  const statusS: HypothesisStatus = violating && matched ? 'supported' : 'inconclusive';
  return [
    { id: 'H-HTTP429', title: 'HTTP 429 como sospechoso', statement: 'The 429 response of the secondary request explains the wrong final state.', status: status429, verdict: verdict429, scope: 'Limited to the runs of this case and the experiment conditions.', evidence: ev429 },
    { id: 'H-STALE-A', title: 'Respuesta obsoleta A', statement: 'The response of the older request A was applied after B and overwrote the newer state.', status: statusS,
      verdict: (statusS === 'supported' ? `Supported by the observed data: the first divergent decision and the first incorrect transition are the acceptance of the older request.${contrast ? ' The runs recorded in G1 give a contrast between guard settings under the same secondary response.' : ''} The interactive Guard OFF/ON demonstration belongs to G4, and no universal cause is claimed.` : 'The runs of this case do not show both an invariant violation and a divergent decision that corresponds to it.') + unevalNote, scope: 'Limited to the runs of this case; correlation and divergence are not universal causation.', evidence: evS },
  ];
}
