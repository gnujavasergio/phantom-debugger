// Public API of @phantom-debugger/evidence-core (FD-REQ-053, 054). Everything returned is plain, serializable data.
import { hasErrors, type Issue } from './contracts/issues.js';
import type { Alignment, AnalysisResult, CanonicalRun, EvidenceSetSpec, FileSource, InvariantResult, LoadedRun } from './contracts/types.js';
import { alignRuns } from './alignment/index.js';
import { buildResult, compareRuns, hashOfResult } from './divergence/index.js';
import { loadRun } from './ingestion/load-run.js';
import { NodeFileSource } from './ingestion/node-source.js';
import { evaluateInvariants, type Invariant } from './invariants/index.js';
import { normalizeRun } from './normalization/index.js';
import { canonicalJson } from './util/canonical.js';
import { validateRun, type ValidatedRun } from './validation/run.js';
import { validateResultShape } from './contracts/result-shape.js';
import { verifyAnalysis, type VerificationReport, type VerifyOptions } from './verification/index.js';

export * from './contracts/index.js';
export { alignRuns, alignmentKey } from './alignment/index.js';
export { buildResult, compareRuns, firstIncorrectTransitions, hashOfResult, ENGINE, LIMITS } from './divergence/index.js';
export { DEFAULT_INVARIANTS, INV1, evaluateInvariants, type Invariant } from './invariants/index.js';
export { normalizeRun } from './normalization/index.js';
export { NodeFileSource } from './ingestion/node-source.js';
export { loadRun } from './ingestion/load-run.js';
export { validateRun, type ValidatedRun } from './validation/run.js';
export { canonicalJson, canonicalize, sha256Hex } from './util/index.js';
export { verifyAnalysis, type VerificationReport, type VerificationCheck, type VerifyOptions } from './verification/index.js';

export interface ImportedSet { loaded: LoadedRun[]; validated: ValidatedRun[]; issues: import('./contracts/issues.js').Issue[] }

/** The request itself must be well formed and non-empty (FD-REQ-009): an empty set is not an analysis with no findings. */
function checkSpec(spec: EvidenceSetSpec): Issue[] {
  const bad = (m: string): Issue[] => [{ code: 'invalid-spec', severity: 'error', message: m }];
  if (typeof spec !== 'object' || spec === null || !Array.isArray(spec.runs)) return bad('the evidence set must be an object with a runs array');
  if (spec.runs.length === 0) return [{ code: 'insufficient-evidence', severity: 'error', message: 'the evidence set contains no runs' }];
  for (const r of spec.runs) if (typeof r !== 'object' || r === null || typeof r.runId !== 'string') return bad('every run must be an object with a runId string');
  return [];
}
/** Reads and validates the runs. No coercion; every problem is an issue. */
export async function importEvidenceSet(spec: EvidenceSetSpec, source: FileSource = new NodeFileSource()): Promise<ImportedSet> {
  const loaded: LoadedRun[] = []; const validated: ValidatedRun[] = [];
  const specIssues = checkSpec(spec); if (specIssues.length) return { loaded, validated, issues: specIssues };
  for (const r of spec.runs) { const l = await loadRun(r, source, spec.options ?? {}); loaded.push(l); validated.push(validateRun(l)); }
  const issues = validated.flatMap((v) => v.issues); const seen = new Set<string>();
  for (const l of loaded) { if (seen.has(l.runId)) issues.push({ code: 'run-mismatch', severity: 'error', message: `run ${l.runId} appears more than once in the evidence set`, runId: l.runId }); seen.add(l.runId); }
  return { loaded, validated, issues };
}
export function normalizeRuns(set: ImportedSet): CanonicalRun[] { return set.loaded.map((l, i) => normalizeRun(l, set.validated[i] as ValidatedRun)); }
export function computeAlignments(runs: readonly CanonicalRun[], pairs?: [string, string][]): Alignment[] {
  const by = new Map(runs.map((r) => [r.runId, r] as const)); const ps = pairs ?? runs.slice(1).map((r) => [(runs[0] as CanonicalRun).runId, r.runId] as [string, string]);
  return ps.map(([b, o]) => alignRuns(by.get(b) as CanonicalRun, by.get(o) as CanonicalRun));
}
export function computeInvariants(runs: readonly CanonicalRun[], invariants?: readonly Invariant[]): InvariantResult[] { return evaluateInvariants(runs, invariants); }
/** First divergent decision (and corroboration) for each explicit pair; the default pairs the first run with each other run. */
export function computeDivergences(runs: readonly CanonicalRun[], pairs?: [string, string][]): { comparisons: import('./contracts/types.js').Comparison[]; uncertainties: import('./contracts/types.js').Uncertainty[] } {
  const by = new Map(runs.map((r) => [r.runId, r] as const)); const ps = pairs ?? runs.slice(1).map((r) => [(runs[0] as CanonicalRun).runId, r.runId] as [string, string]);
  const out = ps.map(([b, o]) => { const rb = by.get(b); const ro = by.get(o); if (!rb || !ro) throw new RangeError(`unknown run in comparison (${b}, ${o})`); return compareRuns(rb, ro, alignRuns(rb, ro)); });
  return { comparisons: out.map((x) => x.comparison), uncertainties: out.flatMap((x) => x.uncertainties) };
}

export interface AnalyzeOptions { comparisons?: [string, string][]; invariants?: readonly Invariant[]; source?: FileSource }
/** Full pipeline. Any error issue gives status `rejected` and no verdict. */
export async function analyzeEvidence(spec: EvidenceSetSpec, options: AnalyzeOptions = {}): Promise<AnalysisResult> {
  const set = await importEvidenceSet(spec, options.source);
  const canonical = hasErrors(set.issues) ? [] : normalizeRuns(set);
  return buildResult({ loaded: set.loaded, issues: set.issues, canonical, ...(options.comparisons ? { comparisons: options.comparisons } : {}), ...(options.invariants ? { invariants: options.invariants } : {}) });
}

export const exportResult = (r: AnalysisResult): string => canonicalJson(r);
/** Parses an exported result and checks its own seal; throws on malformed input. */
export function parseResult(text: string): AnalysisResult {
  const parsed: unknown = JSON.parse(text); const problems = validateResultShape(parsed);
  if (problems.length) throw new TypeError(`not a well-formed pd.analysis/1 result: ${problems.slice(0, 3).join('; ')}`);
  const j = parsed as AnalysisResult;
  if (hashOfResult(j) !== j.integrity.canonicalSha256) throw new Error('the result seal does not match its content');
  return j;
}
export const verifyResult = (r: unknown, spec: EvidenceSetSpec, options?: VerifyOptions): VerificationReport => verifyAnalysis(r, spec.runs, options);
