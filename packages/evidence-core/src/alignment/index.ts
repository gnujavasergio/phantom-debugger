import type { AlignedPair, Alignment, CanonicalEvent, CanonicalRun, Json, PairDifference } from '../contracts/types.js';

/** Alignment key: logical request, stage and type. Timestamps, transport ids and release numbers are never part of it (FD-REQ-030, 033). */
export const alignmentKey = (e: CanonicalEvent): string => `${e.logicalRequest ?? '-'}|${e.stage ?? '-'}|${e.type}`;

const SEMANTIC: readonly (keyof CanonicalEvent['fields'])[] = ['decision', 'reason', 'kind', 'mutated', 'term', 'commitSeq', 'versionBefore', 'versionAfter', 'status', 'latestIssuedSeq', 'stateBefore', 'stateAfter', 'itemIds'];

function index(run: CanonicalRun): { unique: Map<string, CanonicalEvent>; ambiguous: Map<string, CanonicalEvent[]> } {
  const groups = new Map<string, CanonicalEvent[]>(); for (const e of run.events) { const k = alignmentKey(e); const g = groups.get(k) ?? []; g.push(e); groups.set(k, g); }
  const unique = new Map<string, CanonicalEvent>(); const ambiguous = new Map<string, CanonicalEvent[]>();
  for (const [k, g] of groups) { if (g.length === 1) unique.set(k, g[0] as CanonicalEvent); else ambiguous.set(k, g); }
  return { unique, ambiguous };
}
const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Deterministic alignment of two canonical runs. A key that is not unique on a side is an ambiguity: its events are NOT paired and stay visible
 * (FD-REQ-031, 032). Events without a counterpart are listed. Timestamp deltas and processing-order differences are informational only.
 */
export function alignRuns(base: CanonicalRun, other: CanonicalRun): Alignment {
  const a = index(base); const b = index(other); const pairs: AlignedPair[] = []; const unmatchedBase: Alignment['unmatchedBase'] = []; const unmatchedOther: Alignment['unmatchedOther'] = []; const ambiguities: Alignment['ambiguities'] = [];
  for (const [k, g] of a.ambiguous) ambiguities.push({ key: k, side: 'base', ids: g.map((e) => e.id) });
  for (const [k, g] of b.ambiguous) ambiguities.push({ key: k, side: 'other', ids: g.map((e) => e.id) });
  for (const [k, e] of a.unique) {
    const o = b.unique.get(k);
    if (!o) { if (!b.ambiguous.has(k)) unmatchedBase.push({ id: e.id, key: k }); continue; }
    const differences: PairDifference[] = [];
    for (const f of SEMANTIC) if (!eq(e.fields[f], o.fields[f])) differences.push({ field: f, base: e.fields[f] as Json, other: o.fields[f] as Json });
    if (e.issueSeq !== o.issueSeq) differences.push({ field: 'issueSeq', base: e.issueSeq, other: o.issueSeq });
    pairs.push({ key: k, base: e.id, other: o.id, differences, temporal: { tsWallMsDelta: e.noise.tsWallMs !== null && o.noise.tsWallMs !== null ? o.noise.tsWallMs - e.noise.tsWallMs : null } });
  }
  for (const [k, e] of b.unique) if (!a.unique.has(k) && !a.ambiguous.has(k)) unmatchedOther.push({ id: e.id, key: k });
  const bySeq = (r: CanonicalRun): string[] => r.events.filter((e) => e.type === 'decision' && e.logicalRequest).sort((x, y) => x.seq - y.seq).map((e) => e.logicalRequest as string);
  const ob = bySeq(base); const oo = bySeq(other);
  const sort = <T extends { key?: string; id?: string }>(l: T[]): T[] => l.sort((x, y) => `${x.key ?? ''}${x.id ?? ''}`.localeCompare(`${y.key ?? ''}${y.id ?? ''}`));
  pairs.sort((x, y) => x.key.localeCompare(y.key)); ambiguities.sort((x, y) => `${x.key}${x.side}`.localeCompare(`${y.key}${y.side}`));
  return { base: base.runId, other: other.runId, pairs, unmatchedBase: sort(unmatchedBase), unmatchedOther: sort(unmatchedOther), ambiguities, orderDifferences: eq(ob, oo) ? null : { base: ob, other: oo }, unverifiable: [] };
}
