// Summary derived ONLY from the embedded case. Pure and deterministic: the verifier recomputes it and compares (a re-sealed file cannot change it).
import type { CaseFile } from '../lib/types';
import type { CaseExportSummary } from './contracts';

const ROLES = ['FAIL', 'PASS', 'CONTROL'] as const;
type Loose = Record<string, any>; // the case was already validated by validateCaseShape; here it is only read

export function deriveSummary(c: CaseFile): CaseExportSummary {
  const a = c.analysis as unknown as Loose;
  const present = ROLES.filter((r) => c.runs.some((x) => x.role === r));
  const firstDivergence = ((a['comparisons'] ?? []) as Loose[]).filter((x) => x['firstDivergentDecision']).map((x) => {
    const d = x['firstDivergentDecision'] as Loose;
    return { base: String(d['base']), other: String(d['other']), baseEventId: String(d['baseEventId']), otherEventId: String(d['otherEventId']), logicalRequest: String(d['logicalRequest']), outcome: { base: String(d['outcome']?.base), other: String(d['outcome']?.other) }, reason: { base: String(d['reason']?.base), other: String(d['reason']?.other) }, refCount: ((d['refs'] ?? []) as unknown[]).length };
  });
  const first = (a['firstIncorrectTransitions'] ?? {}) as Record<string, Loose | null>;
  const firstIncorrectTransitions = Object.keys(first).sort().filter((k) => first[k]).map((k) => { const t = first[k] as Loose; return { runId: k, commitEventId: String(t['commitEventId']), decisionEventId: String(t['decisionEventId']), issueSeq: Number(t['issueSeq']), latest: Number(t['latest']), label: String(t['label']), statement: String(t['statement']), refCount: ((t['refs'] ?? []) as unknown[]).length }; });
  const inv1 = ((a['invariants'] ?? []) as Loose[]).map((i) => ({ runId: String(i['runId']), checked: Number(i['checked']), violations: ((i['violations'] ?? []) as unknown[]).length, commitEventIds: ((i['violations'] ?? []) as Loose[]).map((v) => String(v['commitEventId'])) }));
  const ghost = c.ghost.runs.map((g) => ({ runId: g.runId, role: g.role, steps: g.steps.length, incorrectSteps: g.steps.filter((s) => !s.correct).length, overwrites: g.steps.filter((s) => s.overwrite).length, finalTerm: g.final.term, finalItemIds: [...g.final.itemIds] }));
  const pick = (h: CaseFile['hypotheses'][number], kind: string) => h.evidence.filter((e) => e.kind === kind).map((e) => ({ id: e.id, summary: e.summary, eventIds: [...e.eventIds], refCount: e.refs.length, claim: e.claim ?? 'evidence' }));
  const hypotheses = c.hypotheses.map((h) => ({ id: h.id, title: h.title, status: h.status, verdict: h.verdict, scope: h.scope, favorable: pick(h, 'favorable'), contradictory: pick(h, 'contradictory'), neutral: pick(h, 'neutral') }));
  return {
    rolesPresent: [...present], rolesMissing: ROLES.filter((r) => !present.includes(r)),
    runs: c.runs.map((r) => ({ runId: r.runId, role: r.role, profile: r.profile, events: r.events.length })),
    firstDivergence, firstIncorrectTransitions, inv1, ghost, hypotheses,
    uncertainties: ((a['uncertainties'] ?? []) as Loose[]).map((u) => `${String(u['code'])}: ${String(u['message'])}`),
    caseLimits: { statement: c.limits.statement, doesNotShow: [...c.limits.doesNotShow] },
  };
}
