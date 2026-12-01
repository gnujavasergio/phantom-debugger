import type { Issue } from './issues.js';
import type { Source } from './catalogue.js';

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export interface JsonObject { [k: string]: Json }

export interface FileSource {
  /** Reads the bytes of a file; rejects when it does not exist. Implementations never write. */
  read(path: string): Promise<Uint8Array>;
  exists(path: string): Promise<boolean>;
}

export interface RunSpec { runId: string; evidenceRoot: string; manifestsDir: string; label?: string }
export interface EvidenceSetSpec { runs: RunSpec[]; options?: { allowUnsealed?: boolean; readRelationLogs?: boolean } }

export interface Provenance {
  runId: string;
  source: Source | 'state-commits';
  file: string;
  line: number;
  lineSha256: string;
  fileSha256: string;
  manifestSha256: string | null;
  receiptSha256: string | null;
}

export interface RawLine { file: string; line: number; text: string; lineSha256: string; value: unknown }

export interface IntegrityRecord {
  sealed: boolean;
  receiptSha256: string | null;
  manifestSha256: string | null;
  files: { path: string; sha256: string; size: number; listedInManifest: boolean }[];
}

export interface LoadedRun {
  spec: RunSpec;
  runId: string;
  label: string | null;
  integrity: IntegrityRecord;
  /** Parsed lines per file name (relative to the run directory). Lines that did not parse are absent and reported as issues. */
  lines: Record<string, RawLine[]>;
  /** Informational metadata (never an input of a verdict). */
  metadata: { profile: string | null };
  issues: Issue[];
}

export interface Fields {
  decision: string | null; reason: string | null; kind: string | null; mutated: boolean | null; term: string | null;
  commitSeq: number | null; versionBefore: number | null; versionAfter: number | null; status: number | null;
  latestIssuedSeq: number | null; stateBefore: StateShape | null; stateAfter: StateShape | null; itemIds: string[] | null;
}
export interface StateShape { term: string | null; requestId: string | null; issueSeq: number | null; itemIds: string[]; version: number }

export interface CanonicalEvent {
  id: string;
  runId: string;
  source: Source;
  seq: number;
  type: string;
  stage: number | null;
  requestId: string | null;
  label: string | null;
  logicalRequest: string | null;
  issueSeq: number | null;
  releaseId: string | null;
  predecessor: string | null;
  fields: Fields;
  noise: { tsWallMs: number | null; tsPerfMs: number | null; releaseId: string | null };
  prov: Provenance;
}

export interface CanonicalRun { runId: string; label: string | null; profile: string | null; events: CanonicalEvent[]; integrity: IntegrityRecord }

export interface PairDifference { field: string; base: Json; other: Json }
export interface AlignedPair { key: string; base: string; other: string; differences: PairDifference[]; temporal: { tsWallMsDelta: number | null } }
export interface Alignment {
  base: string; other: string;
  pairs: AlignedPair[];
  unmatchedBase: { id: string; key: string }[];
  unmatchedOther: { id: string; key: string }[];
  ambiguities: { key: string; side: 'base' | 'other'; ids: string[] }[];
  orderDifferences: { base: string[]; other: string[] } | null;
  unverifiable: string[];
}

export interface InvariantFinding {
  invariantId: string; runId: string; requestId: string | null; logicalRequest: string | null; label: string | null;
  commitEventId: string; decisionEventId: string | null; seq: number; commitSeq: number | null; issueSeq: number | null; latest: number | null;
  stateBefore: StateShape | null; stateAfter: StateShape | null; requestSequence: { eventId: string; seq: number; issueSeq: number | null; logicalRequest: string | null }[];
  refs: Provenance[]; statement: string;
}
export interface InvariantResult { invariantId: string; runId: string; checked: number; violations: InvariantFinding[] }

export interface DivergentDecision {
  base: string; other: string; logicalRequest: string; processingPosition: number;
  outcome: { base: string | null; other: string | null }; reason: { base: string | null; other: string | null };
  baseEventId: string; otherEventId: string; refs: Provenance[];
}
export interface Corroboration { logicalRequest: string; stateAfter: { base: StateShape | null; other: StateShape | null }; refs: Provenance[] }
export interface Uncertainty { code: string; message: string; runIds: string[]; eventIds: string[] }
export interface Comparison {
  base: string; other: string; alignedPairs: number;
  firstDivergentDecision: DivergentDecision | null; informationalReasonDifferences: { logicalRequest: string; outcome: string | null; reason: { base: string | null; other: string | null }; refs: Provenance[] }[];
  corroboration: Corroboration | null;
}

export interface InputRecord { runId: string; label: string | null; profileMetadata: string | null; sealed: boolean; receiptSha256: string | null; manifestSha256: string | null; files: IntegrityRecord['files'] }
export interface AnalysisResult {
  schema: 'pd.analysis/1';
  status: 'analyzed' | 'rejected';
  engine: { name: string; version: string };
  inputs: InputRecord[];
  issues: Issue[];
  runs: { runId: string; label: string | null; events: number; sources: Record<string, number> }[];
  alignments: Alignment[];
  comparisons: Comparison[];
  invariants: InvariantResult[];
  firstIncorrectTransitions: Record<string, InvariantFinding | null>;
  uncertainties: Uncertainty[];
  limits: { statement: string; doesNotShow: string[] };
  integrity: { canonicalSha256: string };
}
