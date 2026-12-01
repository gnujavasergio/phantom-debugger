// Contract `pd.experiment/1` and the event envelope of the controlled experiment (G4, P0-I).
export const EXPERIMENT_SCHEMA = 'pd.experiment/1' as const;
export const EVENT_SCHEMA = 'pd.experiment.event/1' as const;
export type Guard = 'OFF' | 'ON';
export const GUARDS: readonly Guard[] = ['OFF', 'ON'];
export type Source = 'app' | 'controller';
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export interface StateShape { term: string | null; requestId: string | null; issueSeq: number | null; itemIds: string[]; version: number }
export const INITIAL_STATE: Readonly<StateShape> = Object.freeze({ term: null, requestId: null, issueSeq: null, itemIds: [] as string[], version: 0 });

export type ReleaseKey = 'S' | 'A' | 'B';
export interface Scenario {
  name: string;
  queries: { A: string; B: string };
  labels: [string, string];
  responses: Record<string, { itemIds: string[] }>;
  secondary: { path: string; status: number; simulated: true };
  afterIssueSeq: number;
  emissionOrder: ['A', 'B'];
  releasePolicy: ReleaseKey[];
}
/** The scenario of the plan: A = kiro, B = kiroween; B is delivered before A. Items are those of the G1 fixture data (same ids as the authentic runs). */
export const DEFAULT_SCENARIO: Scenario = {
  name: 'SearchRace', queries: { A: 'kiro', B: 'kiroween' }, labels: ['A', 'B'],
  responses: { kiro: { itemIds: ['kiro-ide', 'kiro-cli', 'kiro-docs'] }, kiroween: { itemIds: ['kiroween-2026', 'kiroween-rules', 'kiroween-gallery'] } },
  secondary: { path: '/api/status', status: 429, simulated: true }, afterIssueSeq: 2, emissionOrder: ['A', 'B'], releasePolicy: ['S', 'B', 'A'],
};

export const EVENT_TYPES = ['arm.started', 'app.ready', 'request.issued', 'secondary.issued', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'secondary.processed', 'app.error', 'arm.completed'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const STAGE: Record<EventType, number | null> = { 'arm.started': null, 'app.ready': null, 'request.issued': 1, 'secondary.issued': 1, 'response.released': 2, 'response.processed': 4, decision: 5, 'state.commit': 6, 'dom.updated': 7, 'secondary.processed': 4, 'app.error': null, 'arm.completed': null };
export const SOURCE_OF: Record<EventType, Source> = { 'arm.started': 'controller', 'app.ready': 'app', 'request.issued': 'app', 'secondary.issued': 'app', 'response.released': 'controller', 'response.processed': 'app', decision: 'app', 'state.commit': 'app', 'dom.updated': 'app', 'secondary.processed': 'app', 'app.error': 'app', 'arm.completed': 'controller' };

export interface ExpEvent {
  schemaVersion: typeof EVENT_SCHEMA; source: Source; runId: string; seq: number; type: EventType; stage: number | null;
  ts: { tsWallMs: number; tsPerfMs: number }; corr: Record<string, string | number | null>; data: Record<string, Json>;
}
export interface ArmRecord { armId: Guard; guard: Guard; runId: string; completed: boolean; events: ExpEvent[] }

export interface Inv1Violation { eventSeq: number; commitSeq: number; requestId: string; label: string; issueSeq: number; latest: number; termBefore: string | null; termAfter: string | null }
export interface Inv1Result { invariantId: 'INV-1'; checked: number; evaluated: boolean; violated: boolean; violations: Inv1Violation[]; statement: string }
export interface CommitSummary { requestId: string; label: string; issueSeq: number; term: string; decision: string; reason: string; mutated: boolean; commitSeq: number; stateBefore: StateShape; stateAfter: StateShape }
export interface ArmResult {
  guard: Guard; requests: { requestId: string; label: string; issueSeq: number; term: string }[]; releaseOrder: string[]; commits: CommitSummary[];
  finalState: StateShape; visible: { term: string | null; itemIds: string[] }; secondaryStatus: number | null; inv1: Inv1Result; handledAll: boolean;
}
export interface StimulusRow { name: string; off: Json; on: Json; equal: boolean }
export interface Comparison {
  complete: boolean; stimulusEquivalent: boolean; stimulus: StimulusRow[];
  firstDivergentDecision: { requestId: string; label: string; term: string; off: { decision: string; reason: string }; on: { decision: string; reason: string }; processingPosition: number } | null;
  outcome: { offVisibleTerm: string | null; onVisibleTerm: string | null; offViolated: boolean | null; onViolated: boolean | null; differ: boolean };
  guardExplainsOutcome: boolean;
}
export interface Statements { observation: string[]; inference: string[]; experimentalResult: string[]; limitation: string[] }
export interface Provenance { origin: 'local-browser-session'; transport: 'simulated-in-browser'; trust: 'local-unverified'; verifiedByG2: false; g1PlaywrightCapture: false; signature: 'none'; note: string }
export interface BrowserInfo { userAgent: string; language: string; platform: string }
export interface Integrity { algorithm: 'sha256 over canonical JSON'; sections: Record<string, string>; canonicalSha256: string }
export interface ExperimentRecord {
  schema: typeof EXPERIMENT_SCHEMA; experimentId: string; kind: 'controlled-guard-contrast'; status: 'complete' | 'incomplete';
  generator: { app: string; module: string; version: string }; scenario: Scenario; provenance: Provenance; browser: BrowserInfo;
  arms: ArmRecord[]; results: { OFF: ArmResult | null; ON: ArmResult | null }; comparison: Comparison; statements: Statements; limitations: string[]; warnings: string[]; integrity: Integrity;
}
export const SECTION_NAMES = ['header', 'scenario', 'provenance', 'browser', 'arms', 'results', 'comparison', 'statements', 'limitations'] as const;
export const GENERATOR = { app: '@phantom-debugger/phantom-web', module: 'experiment', version: '0.1.0' } as const;
export const MAX_EVENTS_PER_ARM = 200;
export const MAX_RECORD_BYTES = 2 * 1024 * 1024;
