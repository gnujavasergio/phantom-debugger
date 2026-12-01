import type { CanonicalEvent, CanonicalRun, InvariantFinding, InvariantResult } from '../contracts/types.js';

/** Typed invariant interface (FD-REQ-041): further invariants plug in here without changing the engine. */
export interface Invariant { id: string; statement: string; evaluate(run: CanonicalRun): InvariantResult }

export const INV1_STATEMENT = 'The visible search state shall not be replaced by the results of a request that is older than a later issued request: for every mutating commit, issueSeq >= latest, where latest is the highest issueSeq among the request.issued events with a lower seq than the commit.';

/** INV-1 over canonical events, computed only from the events themselves (FD-REQ-040, 046). */
export const INV1: Invariant = {
  id: 'INV-1', statement: INV1_STATEMENT,
  evaluate(run: CanonicalRun): InvariantResult {
    const issued = run.events.filter((e) => e.type === 'request.issued').sort((a, b) => a.seq - b.seq); const byId = new Map(run.events.map((e) => [e.id, e] as const));
    const violations: InvariantFinding[] = []; let checked = 0;
    for (const c of run.events.filter((e) => e.type === 'state.commit' && e.fields.mutated === true).sort((a, b) => a.seq - b.seq)) {
      checked += 1; const before = issued.filter((i) => i.seq < c.seq); const latest = before.length ? Math.max(...before.map((i) => i.issueSeq as number)) : 0;
      if ((c.issueSeq as number) >= latest) continue;
      let decision: CanonicalEvent | null = null; for (let p = c.predecessor ? byId.get(c.predecessor) : undefined; p; p = p.predecessor ? byId.get(p.predecessor) : undefined) if (p.type === 'decision') { decision = p; break; }
      violations.push({
        invariantId: 'INV-1', runId: run.runId, requestId: c.requestId, logicalRequest: c.logicalRequest, label: c.label, commitEventId: c.id, decisionEventId: decision ? decision.id : null, seq: c.seq,
        commitSeq: c.fields.commitSeq, issueSeq: c.issueSeq, latest, stateBefore: c.fields.stateBefore, stateAfter: c.fields.stateAfter,
        requestSequence: before.map((i) => ({ eventId: i.id, seq: i.seq, issueSeq: i.issueSeq, logicalRequest: i.logicalRequest })),
        refs: [c.prov, ...(decision ? [decision.prov] : []), ...before.filter((i) => i.issueSeq === latest).map((i) => i.prov)],
        statement: `the commit of request ${c.requestId ?? '?'} (issueSeq ${String(c.issueSeq)}) replaced the state although request issueSeq ${latest} had already been issued`,
      });
    }
    return { invariantId: 'INV-1', runId: run.runId, checked, violations };
  },
};
export const DEFAULT_INVARIANTS: readonly Invariant[] = [INV1];
export function evaluateInvariants(runs: readonly CanonicalRun[], invariants: readonly Invariant[] = DEFAULT_INVARIANTS): InvariantResult[] {
  return runs.flatMap((r) => invariants.map((inv) => inv.evaluate(r)));
}
