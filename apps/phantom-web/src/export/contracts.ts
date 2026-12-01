// Contract `pd.case-export/1` (P0-J): the complete, versioned investigation file. It embeds the validated case unchanged and a summary derived from it.
import type { CaseFile } from '../lib/types';
import type { ExperimentRecord } from '../experiment/contracts';

export const CASE_EXPORT_SCHEMA = 'pd.case-export/1';
export const MAX_EXPORT_BYTES = 8 * 1024 * 1024;
export const GENERATOR = { app: '@phantom-debugger/phantom-web', module: 'case-export', version: '0.1.0' } as const;
export const INTEGRITY_ALGORITHM = 'sha256 over canonical JSON of the export without the integrity member';

export type CaseTrust = 'prepared' | 'external';
export type AnnexOrigin = 'local-session' | 'external-imported';

export const HASH_COVERS = [
  'integrity.canonicalSha256 covers the canonical JSON (sorted keys, 2-space indent, trailing newline) of this file without its "integrity" member.',
  'The JSON file bytes are the canonical JSON of the whole object (with "integrity"); their SHA-256 is listed in the .sha256 manifest.',
  'The HTML file is a rendering of this JSON. It shows integrity.canonicalSha256 and never its own hash (that would be circular); its SHA-256 is listed in the .sha256 manifest only.',
] as const;
export const HTML_RELATION = 'case-export.html is generated from this JSON only and shows its integrity.canonicalSha256; its own SHA-256 is in the .sha256 manifest.';
export const SIGNATURE_NOTE = 'SHA-256 verifies integrity only. It is not a digital signature and does not prove authorship or time.';

/** Statements defined by the application. The verifier compares them with these constants: a file cannot rewrite them. */
export const APP_LIMITATIONS: readonly string[] = [
  'This export covers one SearchRace investigation: the recorded runs, the first divergence, INV-1 on the evaluated commits, the Ghost DOM steps and two hypotheses.',
  'The conclusions are limited to the recorded runs and the controlled conditions stated in the embedded case; they do not show that the same behavior holds elsewhere.',
  'H-STALE-A is supported by the observed runs; H-HTTP429 is not sufficient as a cause under the observed conditions. Correlation is not causation; only controlled contrasts support a causal statement.',
  'SHA-256 hashes verify integrity only. They are not digital signatures and do not prove authorship or time. The export date comes from the browser clock and is unverified.',
  'Trust is that of the source: a prepared case matched the distributed index; an imported case is an external statement of its own file. Exporting does not raise trust.',
  'The optional G4 annex is local, simulated-in-browser evidence: it was not processed by the G2 verifier and is not a G1 Playwright capture.',
];

export const ANNEX_PROVENANCE = {
  transport: 'simulated-in-browser', trust: 'local-unverified', verifiedByG2: false, g1PlaywrightCapture: false, signature: 'none',
  statement: 'Controlled Guard OFF/ON experiment (pd.experiment/1). Simulated transport in the browser. Not processed by the G2 verifier, not a G1 capture, not signed.',
} as const;

export interface CaseExportSummary {
  rolesPresent: string[]; rolesMissing: string[];
  runs: { runId: string; role: string; profile: string | null; events: number }[];
  firstDivergence: { base: string; other: string; baseEventId: string; otherEventId: string; logicalRequest: string; outcome: { base: string; other: string }; reason: { base: string; other: string }; refCount: number }[];
  firstIncorrectTransitions: { runId: string; commitEventId: string; decisionEventId: string; issueSeq: number; latest: number; label: string; statement: string; refCount: number }[];
  inv1: { runId: string; checked: number; violations: number; commitEventIds: string[] }[];
  ghost: { runId: string; role: string; steps: number; incorrectSteps: number; overwrites: number; finalTerm: string; finalItemIds: string[] }[];
  hypotheses: { id: string; title: string; status: string; verdict: string; scope: string; favorable: { id: string; summary: string; eventIds: string[]; refCount: number; claim: string }[]; contradictory: { id: string; summary: string; eventIds: string[]; refCount: number; claim: string }[]; neutral: { id: string; summary: string; eventIds: string[]; refCount: number; claim: string }[] }[];
  uncertainties: string[]; caseLimits: { statement: string; doesNotShow: string[] };
}
export interface CaseExportOrigin {
  caseSchema: string; caseId: string; title: string; trust: CaseTrust; openedAs: 'prepared' | 'import'; indexHashMatches: boolean | null;
  caseFileSha256: string; caseCanonicalSha256: string; integrityRecheckedInBrowser: true; statement: string;
}
export interface ExperimentAnnex { origin: AnnexOrigin; recordSha256: string; provenance: typeof ANNEX_PROVENANCE; record: ExperimentRecord }
export interface CaseExport {
  schema: typeof CASE_EXPORT_SCHEMA; exportVersion: 1; exportId: string; exportedAt: string; generator: typeof GENERATOR;
  origin: CaseExportOrigin; case: CaseFile; summary: CaseExportSummary; experimentAnnex: ExperimentAnnex | null; limitations: string[];
  integrity: { algorithm: typeof INTEGRITY_ALGORITHM; canonicalSha256: string; covers: string[]; htmlRelation: string; note: string };
}
export const TOP_KEYS = ['schema', 'exportVersion', 'exportId', 'exportedAt', 'generator', 'origin', 'case', 'summary', 'experimentAnnex', 'limitations', 'integrity'] as const;
export const originStatement = (trust: CaseTrust): string => (trust === 'prepared'
  ? 'Prepared case: its SHA-256 matched the index distributed with the application when it was opened.'
  : 'External case: imported by the user. Its origin and its recorded verification are statements of its own file; authenticity is not confirmed.');
