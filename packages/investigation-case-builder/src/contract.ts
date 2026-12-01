// Contract `pd.case/1`: the versioned data the investigation UI consumes. Everything in it is derived from G2 outputs and authentic G1 files.
import type { AnalysisResult, CanonicalEvent, Provenance, VerificationReport } from '../../evidence-core/dist/index.js';

export const CASE_SCHEMA = 'pd.case/2';
/** pd.case/1 (G3 first delivery) is still readable by the web application, with a notice; the builder only writes pd.case/2 (G3 R1). */
export const LEGACY_CASE_SCHEMA = 'pd.case/1';
export type Role = 'FAIL' | 'PASS' | 'CONTROL';
export const ROLES: readonly Role[] = ['FAIL', 'PASS', 'CONTROL'];

export interface FinalState { term: string; itemIds: string[]; commitSeq: number; renderSeq: number; requestId: string; secondaryShown: string; regionSha256: string }
export interface SourceRun { role: Role; runId: string; receiptSha256: string | null; manifestSha256: string | null; files: { path: string; sha256: string; size: number }[]; finalState: { path: string; sha256: string } }
export interface CaseRun { runId: string; role: Role; profile: string | null; events: CanonicalEvent[] }
export interface GhostStep {
  eventId: string; seq: number; logicalRequest: string | null; label: string | null; requestId: string | null; commitSeq: number | null;
  committedQuery: string | null; activeQuery: string | null; latestIssuedSeq: number; decision: string | null; reason: string | null; guard: string | null; applied: boolean;
  before: { term: string | null; itemIds: string[]; version: number }; after: { term: string | null; itemIds: string[]; version: number };
  correct: boolean; overwrite: boolean; domUpdateEventId: string | null; decisionEventId?: string | null; refs: Provenance[];
}
export interface GhostRun { runId: string; role: Role; steps: GhostStep[]; final: FinalState }
export type EvidenceKind = 'favorable' | 'contradictory' | 'neutral';
/** `evidence` items must carry navigable event ids and original references (IUI-REQ-043); `interpretation` items are caveats and carry none. */
export type EvidenceClaim = 'evidence' | 'interpretation';
export interface EvidenceItem { id: string; kind: EvidenceKind; claim?: EvidenceClaim; runId: string | null; summary: string; eventIds: string[]; refs: Provenance[] }
export type HypothesisStatus = 'supported' | 'not-sufficient' | 'not-necessary' | 'inconclusive' | 'not-tested';
export interface Hypothesis { id: string; title: string; statement: string; status: HypothesisStatus; verdict: string; scope: string; evidence: EvidenceItem[] }
export interface CaseFile {
  schema: typeof CASE_SCHEMA | typeof LEGACY_CASE_SCHEMA; caseId: string; title: string; builder: { name: string; version: string };
  source: { batch: string; repetition: number; runs: SourceRun[]; note: string };
  analysis: AnalysisResult;
  verification: { performedBy: string; moment: 'generation'; ok: boolean; checks: VerificationReport['checks']; discrepancies: string[]; comparisons: [string, string][] };
  runs: CaseRun[]; ghost: { runs: GhostRun[] }; hypotheses: Hypothesis[];
  limits: { statement: string; doesNotShow: string[]; notes: string[] };
  integrity: { algorithm: 'sha256 over canonical JSON'; note: string; sections: Record<string, string>; canonicalSha256: string };
}
export interface CaseIndexEntry { caseId: string; title: string; file: string; bytes: number; sha256: string; batch: string; repetition: number }
export interface CaseIndex { schema: 'pd.case-index/1'; cases: CaseIndexEntry[]; note: string }
