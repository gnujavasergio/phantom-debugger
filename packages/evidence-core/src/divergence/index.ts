import { hasErrors, type Issue } from '../contracts/issues.js';
import type { AnalysisResult, Alignment, CanonicalRun, Comparison, DivergentDecision, InputRecord, InvariantFinding, InvariantResult, LoadedRun, Uncertainty } from '../contracts/types.js';
import { alignRuns } from '../alignment/index.js';
import { DEFAULT_INVARIANTS, evaluateInvariants, type Invariant } from '../invariants/index.js';
import { canonicalJson, canonicalize } from '../util/canonical.js';
import { sha256Hex } from '../util/hash.js';

export const ENGINE = { name: '@phantom-debugger/evidence-core', version: '0.1.0' } as const;
export const LIMITS = {
  statement: 'The first divergent decision and the first incorrect transition are the first OBSERVABLE divergence in the recorded events of these runs, judged by the listed invariants. They are not a universal root cause.',
  doesNotShow: [
    'a cause beyond what a controlled comparison of the runs supports',
    'that the same behaviour holds in other applications, machines, timings or inputs',
    'any invariant other than the ones listed in `invariants`',
    'the correspondence between application events and the server and network records when those logs were not read (see `uncertainties`)',
  ],
} as const;

/** Per comparison: first divergent decision (FD-REQ-042), informational reason differences, corroboration (FD-REQ-044). Pure function of the alignment and the runs. */
export function compareRuns(base: CanonicalRun, other: CanonicalRun, alignment: Alignment): { comparison: Comparison; uncertainties: Uncertainty[] } {
  const byId = new Map<string, import('../contracts/types.js').CanonicalEvent>([...base.events, ...other.events].map((e) => [e.id, e] as const));
  const pairByBase = new Map(alignment.pairs.map((p) => [p.base, p] as const)); const uncertainties: Uncertainty[] = []; const informational: Comparison['informationalReasonDifferences'] = [];
  let first: DivergentDecision | null = null; let position = 0;
  for (const d of base.events.filter((e) => e.type === 'decision').sort((a, b) => a.seq - b.seq)) {
    position += 1; const p = pairByBase.get(d.id);
    if (!p) { uncertainties.push({ code: 'unmatched-decision', message: `the decision ${d.id} (request ${d.logicalRequest ?? '?'}) has no comparable counterpart in ${other.runId}`, runIds: [base.runId, other.runId], eventIds: [d.id] }); continue; }
    const o = byId.get(p.other); if (!o) continue;
    if (d.fields.decision !== o.fields.decision) { if (!first) first = { base: base.runId, other: other.runId, logicalRequest: d.logicalRequest ?? '', processingPosition: position, outcome: { base: d.fields.decision, other: o.fields.decision }, reason: { base: d.fields.reason, other: o.fields.reason }, baseEventId: d.id, otherEventId: o.id, refs: [d.prov, o.prov] }; }
    else if (d.fields.reason !== o.fields.reason) informational.push({ logicalRequest: d.logicalRequest ?? '', outcome: d.fields.decision, reason: { base: d.fields.reason, other: o.fields.reason }, refs: [d.prov, o.prov] });
  }
  for (const amb of alignment.ambiguities) if (amb.key.endsWith('|5|decision')) uncertainties.push({ code: 'ambiguous-decision', message: `the key ${amb.key} is not unique on the ${amb.side} side: those decisions were not paired`, runIds: [alignment.base, alignment.other], eventIds: amb.ids });
  let corroboration: Comparison['corroboration'] = null;
  for (const b of base.events.filter((e) => e.type === 'state.commit').sort((x, y) => x.seq - y.seq)) {
    const p = pairByBase.get(b.id); if (!p) continue; const o = byId.get(p.other); if (!o) continue;
    if (JSON.stringify(b.fields.stateAfter) !== JSON.stringify(o.fields.stateAfter)) { corroboration = { logicalRequest: b.logicalRequest ?? '', stateAfter: { base: b.fields.stateAfter, other: o.fields.stateAfter }, refs: [b.prov, o.prov] }; break; }
  }
  return { comparison: { base: base.runId, other: other.runId, alignedPairs: alignment.pairs.length, firstDivergentDecision: first, informationalReasonDifferences: informational, corroboration }, uncertainties };
}

/** First incorrect transition per run: the violating mutation with the lowest seq across all invariants (FD-REQ-043). */
export function firstIncorrectTransitions(results: readonly InvariantResult[]): Record<string, InvariantFinding | null> {
  const out: Record<string, InvariantFinding | null> = {};
  for (const r of results) { const cur = out[r.runId] ?? null; for (const v of r.violations) if (!cur || v.seq < (out[r.runId] as InvariantFinding).seq) out[r.runId] = v; if (!(r.runId in out)) out[r.runId] = null; }
  return out;
}

export interface BuildInput { loaded: LoadedRun[]; issues: Issue[]; canonical: CanonicalRun[]; comparisons?: [string, string][]; invariants?: readonly Invariant[] }
const inputRecord = (r: LoadedRun): InputRecord => ({ runId: r.runId, label: r.label, profileMetadata: r.metadata.profile, sealed: r.integrity.sealed, receiptSha256: r.integrity.receiptSha256, manifestSha256: r.integrity.manifestSha256, files: r.integrity.files });

/** Assembles the serializable result. With any error issue the status is `rejected` and NO verdict is produced (FD-REQ-009). */
export function buildResult(input: BuildInput): AnalysisResult {
  const inputs = input.loaded.map(inputRecord); const issues = [...input.issues];
  const base = { schema: 'pd.analysis/1' as const, engine: { ...ENGINE }, inputs, issues, limits: { statement: LIMITS.statement, doesNotShow: [...LIMITS.doesNotShow] } };
  if (hasErrors(issues)) return seal({ ...base, status: 'rejected', runs: [], alignments: [], comparisons: [], invariants: [], firstIncorrectTransitions: {}, uncertainties: [] });
  const runs = input.canonical; const byId = new Map(runs.map((r) => [r.runId, r] as const));
  const pairs = input.comparisons ?? runs.slice(1).map((r) => [(runs[0] as CanonicalRun).runId, r.runId] as [string, string]);
  const alignments: Alignment[] = []; const comparisons: Comparison[] = []; const uncertainties: Uncertainty[] = [];
  for (const [b, o] of pairs) { const rb = byId.get(b); const ro = byId.get(o); if (!rb || !ro) { issues.push({ code: 'run-mismatch', severity: 'error', message: `comparison names an unknown run (${b}, ${o})` }); continue; } const al = alignRuns(rb, ro); alignments.push(al); const c = compareRuns(rb, ro, al); comparisons.push(c.comparison); uncertainties.push(...c.uncertainties); for (const a of al.ambiguities.filter((x) => !x.key.endsWith('|5|decision'))) uncertainties.push({ code: 'ambiguous-key', message: `the key ${a.key} is not unique on the ${a.side} side`, runIds: [b, o], eventIds: a.ids }); }
  if (hasErrors(issues)) return seal({ ...base, issues, status: 'rejected', runs: [], alignments: [], comparisons: [], invariants: [], firstIncorrectTransitions: {}, uncertainties: [] });
  for (const i of issues) if (i.code === 'unverifiable-relation') uncertainties.push({ code: 'unverifiable-relation', message: i.message, runIds: i.runId ? [i.runId] : [], eventIds: [] });
  const inv = evaluateInvariants(runs, input.invariants ?? DEFAULT_INVARIANTS);
  for (const r of inv) if (r.checked === 0) uncertainties.push({ code: 'no-evidence-evaluated', message: `${r.invariantId} found no mutating commit to evaluate in ${r.runId}: the absence of violations is not evidence of correctness`, runIds: [r.runId], eventIds: [] });
  const summary = runs.map((r) => { const sources: Record<string, number> = {}; for (const e of r.events) sources[e.source] = (sources[e.source] ?? 0) + 1; return { runId: r.runId, label: r.label, events: r.events.length, sources }; });
  return seal({ ...base, issues, status: 'analyzed', runs: summary, alignments, comparisons, invariants: inv, firstIncorrectTransitions: firstIncorrectTransitions(inv), uncertainties: dedupe(uncertainties) });
}
function dedupe(u: Uncertainty[]): Uncertainty[] { const seen = new Set<string>(); return u.filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true; }); }

export const hashOfResult = (r: Omit<AnalysisResult, 'integrity'> | AnalysisResult): string => { const { integrity: _i, ...rest } = r as AnalysisResult; void _i; return sha256Hex(canonicalJson(rest)); };
function seal(r: Omit<AnalysisResult, 'integrity'>): AnalysisResult { const clean = canonicalize(r) as unknown as Omit<AnalysisResult, 'integrity'>; return { ...clean, integrity: { canonicalSha256: hashOfResult(clean) } }; }
