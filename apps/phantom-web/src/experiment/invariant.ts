import type { ExpEvent, Inv1Result, Inv1Violation } from './contracts';

export const INV1_STATEMENT = 'For every mutating commit, issueSeq >= latest, where latest is the highest issueSeq among the request.issued events with a lower seq than the commit.';
const asNum = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);
const asStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** INV-1 over the OBSERVED events only. It knows nothing about the fixture, the Guard or the expected result. */
export function evaluateInv1(events: readonly ExpEvent[]): Inv1Result {
  const evs = [...events].sort((a, b) => a.seq - b.seq); const issued = evs.filter((e) => e.type === 'request.issued');
  const commits = evs.filter((e) => e.type === 'state.commit' && e.data['mutated'] === true); const violations: Inv1Violation[] = [];
  for (const c of commits) {
    const latest = issued.filter((i) => i.seq < c.seq).reduce((m, i) => Math.max(m, asNum(i.corr['issueSeq']) ?? 0), 0); const issueSeq = asNum(c.corr['issueSeq']);
    if (issueSeq === null || issueSeq < latest) { const before = c.data['stateBefore'] as { term?: unknown } | null; const after = c.data['stateAfter'] as { term?: unknown } | null;
      violations.push({ eventSeq: c.seq, commitSeq: asNum(c.data['commitSeq']) ?? -1, requestId: asStr(c.corr['requestId']) ?? '?', label: asStr(c.corr['label']) ?? '?', issueSeq: issueSeq ?? -1, latest, termBefore: asStr(before?.term), termAfter: asStr(after?.term) }); }
  }
  return { invariantId: 'INV-1', checked: commits.length, evaluated: commits.length > 0, violated: violations.length > 0, violations, statement: INV1_STATEMENT };
}
