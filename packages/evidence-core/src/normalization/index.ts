import type { CanonicalEvent, CanonicalRun, Fields, LoadedRun, StateShape } from '../contracts/types.js';
import { buildProvenance } from '../provenance/index.js';
import type { ValidEvent } from '../validation/envelope.js';
import type { ValidatedRun } from '../validation/run.js';

const emptyFields = (): Fields => ({ decision: null, reason: null, kind: null, mutated: null, term: null, commitSeq: null, versionBefore: null, versionAfter: null, status: null, latestIssuedSeq: null, stateBefore: null, stateAfter: null, itemIds: null });
const s = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);
const state = (v: unknown): StateShape | null => (v && typeof v === 'object' ? (JSON.parse(JSON.stringify(v)) as StateShape) : null);
/** Validated arrays of strings only: anything else is a defect of the caller, never silently dropped. */
function strings(v: unknown): string[] { if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new TypeError('itemIds must be an array of strings (validation should have rejected it)'); return [...(v as string[])]; }
const CHAIN = ['request.issued', 'response.processed', 'decision', 'state.commit', 'dom.updated'] as const;

/**
 * Canonical normalization of one validated run (FD-REQ-020 to 023). Every application event is kept (none is dropped to make runs match);
 * dynamic noise is separated into `noise` and never takes part in an alignment key; the output order is (source, seq), deterministic.
 */
export function normalizeRun(run: LoadedRun, valid: ValidatedRun): CanonicalRun {
  // Normalization never repairs: it only accepts input that validation has already accepted (FD-REQ-022).
  if (valid.issues.some((i) => i.severity === 'error')) throw new RangeError(`run ${run.runId} has validation errors and cannot be normalized`);
  const issuedByRequest = new Map<string, ValidEvent>(); for (const e of valid.app) if (e.type === 'request.issued') issuedByRequest.set(s(e.corr['requestId']) as string, e);
  const commitByLine = new Map<number, ValidEvent>(); for (const c of valid.commits) commitByLine.set(c.seq, c);
  const logical = (e: ValidEvent): string | null => {
    const rid = s(e.corr['requestId']); const i = rid ? issuedByRequest.get(rid) : undefined;
    if (i) return `${String(i.corr['issueSeq'])}:${String(i.data['term'])}`;
    return e.corr['label'] === 'S' || e.type.startsWith('secondary.') ? 'secondary' : null;
  };
  const sorted = [...valid.app].sort((a, b) => a.seq - b.seq); const idOf = (e: ValidEvent): string => `${run.runId}#${e.source}#${e.seq}`;
  const events: CanonicalEvent[] = sorted.map((e) => {
    const rid = s(e.corr['requestId']); const f = emptyFields(); const d = e.data;
    switch (e.type) {
      case 'request.issued': f.term = s(d['term']); break;
      case 'response.processed': f.status = n(d['status']); break;
      case 'secondary.processed': f.status = n(d['status']); f.versionBefore = n(d['versionBefore']); f.versionAfter = n(d['versionAfter']); break;
      case 'decision': f.decision = s(d['decision']); f.reason = s(d['reason']); f.latestIssuedSeq = n(d['latestIssuedSeq']); break;
      case 'state.commit': { f.kind = s(d['kind']); f.reason = s(d['reason']); f.mutated = d['mutated'] as boolean; f.term = s(d['term']); f.commitSeq = n(d['commitSeq']); f.latestIssuedSeq = n(d['latestIssuedSeq']); f.stateBefore = state(d['stateBefore']); f.stateAfter = state(d['stateAfter']); f.versionBefore = f.stateBefore ? f.stateBefore.version : null; f.versionAfter = f.stateAfter ? f.stateAfter.version : null; break; }
      case 'dom.updated': f.term = s(d['term']); f.commitSeq = n(d['commitSeq']); f.itemIds = strings(d['itemIds']); break;
      default: break;
    }
    const provSource = e.type === 'state.commit' ? (commitByLine.get(e.seq) ?? e) : e;
    return {
      id: idOf(e), runId: run.runId, source: e.source, seq: e.seq, type: e.type, stage: e.stage, requestId: rid, label: s(e.corr['label']), logicalRequest: logical(e),
      issueSeq: n(e.corr['issueSeq']), releaseId: s(e.corr['releaseId']) ?? s(d['releaseId']), predecessor: null, fields: f,
      noise: { tsWallMs: n(e.ts['tsWallMs']), tsPerfMs: typeof e.ts['tsPerfMs'] === 'number' ? e.ts['tsPerfMs'] : null, releaseId: s(e.corr['releaseId']) },
      prov: buildProvenance(run.runId, provSource, run.integrity),
    };
  });
  // Causal predecessor inside a request chain: the previous link that exists (issued < processed < decision < commit < dom.updated).
  const byRequest = new Map<string, CanonicalEvent[]>(); for (const e of events) if (e.requestId && (CHAIN as readonly string[]).includes(e.type)) { const l = byRequest.get(e.requestId) ?? []; l.push(e); byRequest.set(e.requestId, l); }
  for (const list of byRequest.values()) for (const e of list) { const i = CHAIN.indexOf(e.type as (typeof CHAIN)[number]); for (let k = i - 1; k >= 0; k--) { const p = list.find((x) => x.type === CHAIN[k]); if (p) { e.predecessor = p.id; break; } } }
  return { runId: run.runId, label: run.label, profile: run.metadata.profile, events, integrity: run.integrity };
}
