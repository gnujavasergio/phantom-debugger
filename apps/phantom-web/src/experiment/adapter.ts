// Adapts an experiment record to the structural input of the Time Rift layout (shared with the G3 view). Derived data only; nothing is invented:
// lanes come from the logical request of each event, chains from the causal order of the handler, alignments from (logical request, stage, type).
import type { LayoutEvent, LayoutInput } from '../lib/layout';
import type { ArmRecord, ExpEvent, ExperimentRecord } from './contracts';
import { deriveArmResult } from './comparison';

export interface ExpLayoutEvent extends LayoutEvent { armId: 'OFF' | 'ON'; source: ExpEvent['source']; raw: ExpEvent; stage: number | null }
export const eventId = (runId: string, e: ExpEvent): string => `${runId}#${e.source}#${e.seq}`;

function toRun(arm: ArmRecord): { run: ExpRun; byRequest: Map<string, string> } {
  const terms = new Map<string, string>(); const logical = new Map<string, string>();
  for (const e of arm.events) if (e.type === 'request.issued') { const id = String(e.corr['requestId']); logical.set(id, `${String(e.corr['issueSeq'])}:${String(e.data['term'])}`); terms.set(id, String(e.data['term'])); }
  logical.set('rq-s', 'secondary');
  const lastOf = new Map<string, string>(); const byRequest = new Map<string, string>(); const events: ExpLayoutEvent[] = [];
  for (const e of [...arm.events].sort((a, b) => a.seq - b.seq)) {
    const rid = typeof e.corr['requestId'] === 'string' ? (e.corr['requestId'] as string) : typeof e.data['requestId'] === 'string' ? (e.data['requestId'] as string) : null; const id = eventId(arm.runId, e);
    const pred = rid && e.type !== 'request.issued' && e.type !== 'secondary.issued' ? (lastOf.get(rid) ?? null) : null;
    if (rid && ['request.issued', 'secondary.issued', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'secondary.processed'].includes(e.type)) lastOf.set(rid, id);
    events.push({ id, seq: e.seq, type: e.type, label: typeof e.corr['label'] === 'string' ? (e.corr['label'] as string) : null, logicalRequest: rid ? (logical.get(rid) ?? null) : null, predecessor: pred, fields: { term: rid ? (terms.get(rid) ?? null) : null }, armId: arm.guard, source: e.source, raw: e, stage: e.stage });
    if (rid) byRequest.set(id, rid);
  }
  return { run: { runId: arm.runId, role: arm.guard, title: `Guard ${arm.guard}`, events }, byRequest };
}
const key = (e: ExpLayoutEvent): string => `${e.logicalRequest ?? '-'}|${e.stage ?? '-'}|${e.type}`;

export interface ExpRun { runId: string; role: string; title: string; events: ExpLayoutEvent[] }
export interface ExpLayout extends LayoutInput { runs: ExpRun[]; eventById: Map<string, ExpLayoutEvent> }
/** Complete layout input for the arms present in the record. Alignment pairs and markers need both arms. */
export function recordToLayout(rec: Pick<ExperimentRecord, 'arms'>): ExpLayout {
  const arms = [...rec.arms].sort((a, b) => (a.guard === b.guard ? 0 : a.guard === 'OFF' ? -1 : 1)); const runs = arms.map((a) => toRun(a).run); const eventById = new Map(runs.flatMap((r) => r.events.map((e) => [e.id, e] as const)));
  const firstIncorrectTransitions: Record<string, { commitEventId: string } | null> = {}; const comparisons: ExpLayout['analysis']['comparisons'][number][] = []; const alignments: ExpLayout['analysis']['alignments'][number][] = [];
  for (const arm of arms) { const v = deriveArmResult(arm).inv1.violations[0]; const run = runs.find((r) => r.runId === arm.runId) as ExpRun; firstIncorrectTransitions[arm.runId] = v ? { commitEventId: (run.events.find((e) => e.type === 'state.commit' && e.seq === v.eventSeq) as ExpLayoutEvent).id } : null; }
  if (runs.length === 2) {
    const [a, b] = runs as [ExpRun, ExpRun]; const ga = new Map<string, ExpLayoutEvent[]>(); const gb = new Map<string, ExpLayoutEvent[]>();
    for (const e of a.events) ga.set(key(e), [...(ga.get(key(e)) ?? []), e]); for (const e of b.events) gb.set(key(e), [...(gb.get(key(e)) ?? []), e]);
    const pairs: { base: string; other: string }[] = []; const unmatchedBase: { id: string }[] = []; const unmatchedOther: { id: string }[] = []; const ambiguities: { side: 'base' | 'other'; ids: string[] }[] = [];
    for (const [k, g] of ga) { const o = gb.get(k); if (g.length > 1) ambiguities.push({ side: 'base', ids: g.map((x) => x.id) }); else if (!o) unmatchedBase.push({ id: (g[0] as ExpLayoutEvent).id }); else if (o.length === 1) pairs.push({ base: (g[0] as ExpLayoutEvent).id, other: (o[0] as ExpLayoutEvent).id }); }
    for (const [k, g] of gb) { if (g.length > 1) ambiguities.push({ side: 'other', ids: g.map((x) => x.id) }); else if (!ga.has(k)) unmatchedOther.push({ id: (g[0] as ExpLayoutEvent).id }); }
    alignments.push({ base: a.runId, other: b.runId, pairs, unmatchedBase, unmatchedOther, ambiguities });
    const ra = deriveArmResult(arms[0] as ArmRecord); const rb = deriveArmResult(arms[1] as ArmRecord); const d = ra.commits.map((c) => ({ c, o: rb.commits.find((x) => x.requestId === c.requestId) })).find((x) => x.o && x.o.decision !== x.c.decision);
    const dec = (r: ExpRun, rid: string) => r.events.find((e) => e.type === 'decision' && e.raw.corr['requestId'] === rid);
    const da = d ? dec(a, d.c.requestId) : undefined; const db = d ? dec(b, d.c.requestId) : undefined; comparisons.push({ firstDivergentDecision: da && db ? { baseEventId: da.id, otherEventId: db.id } : null });
  }
  return { runs, analysis: { alignments, firstIncorrectTransitions, comparisons }, eventById };
}
