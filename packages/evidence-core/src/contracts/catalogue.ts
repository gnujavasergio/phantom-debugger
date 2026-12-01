// Event catalogue of `sr.event/1` (G1 Design 7.3), re-expressed as data. Source of the policy of FD-REQ-003 and FD-REQ-004.
export const EVENT_SCHEMA = 'sr.event/1';
export const STATE_COMMIT_SCHEMA = 'sr.state-commit/1';
export const SUPPORTED_EVENT_SCHEMAS: readonly string[] = [EVENT_SCHEMA];
export const SUPPORTED_COMMIT_SCHEMAS: readonly string[] = [STATE_COMMIT_SCHEMA];

export const SOURCES = ['app', 'harness', 'server', 'network', 'console'] as const;
export type Source = (typeof SOURCES)[number];
export const SEQ_FIELD: Record<Source, string> = { app: 'seq', harness: 'hseq', server: 'sseq', network: 'nseq', console: 'cseq' };
export const TS_FIELDS: Record<Source, readonly [string, string]> = {
  app: ['tsWallMs', 'tsPerfMs'], harness: ['wallIso', 'monoNs'], server: ['wallIso', 'monoNs'], network: ['wallIso', 'monoNs'], console: ['wallIso', 'monoNs'],
};
export const ENVELOPE_KEYS = ['schemaVersion', 'source', 'runId', 'type', 'stage', 'ts', 'corr', 'data'] as const;

export type FieldKind = 'string' | 'integer' | 'boolean' | 'object' | 'array' | 'string[]' | 'integer[]' | 'string|null' | 'integer|null' | 'any';
export interface TypeSpec {
  sources: readonly Source[]; stage: number | null;
  required: Readonly<Record<string, FieldKind>>;
  /** Correlation fields that must be present with this type (G1 design 7.3; checked against the 180 authentic runs). */
  corr: Readonly<Record<string, FieldKind>>;
  /** Fields that may be absent but, when present, must have this type. */
  optional: Readonly<Record<string, FieldKind>>;
  /** Closed vocabularies of semantic fields. */
  enums: Readonly<Record<string, readonly string[]>>;
}
/** Hard limits that bound the work done for any input (no disproportionate processing). */
export const INPUT_LIMITS = { maxFileBytes: 32 * 1024 * 1024, maxLinesPerFile: 20000, maxSeq: 1_000_000, maxRunIdLength: 128 } as const;
export const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** An identifier that can be used as a single path segment: no separators, no dot segments, bounded length. */
export const isSafeRunId = (v: unknown): v is string => typeof v === 'string' && v.length <= INPUT_LIMITS.maxRunIdLength && RUN_ID_PATTERN.test(v) && !v.includes('..');

const t = (sources: Source[], stage: number | null, required: Record<string, FieldKind> = {}, extra: { corr?: Record<string, FieldKind>; optional?: Record<string, FieldKind>; enums?: Record<string, readonly string[]> } = {}): TypeSpec => ({ sources, stage, required, corr: extra.corr ?? {}, optional: extra.optional ?? {}, enums: extra.enums ?? {} });
const DECISIONS_ = ['accepted', 'rejected'] as const;
const GUARDS_ = ['ON', 'OFF'] as const;
const REQ = { requestId: 'string', label: 'string', issueSeq: 'integer' } as const;
const CHAIN_CORR = { ...REQ, releaseId: 'string|null' } as const;
export const CATALOGUE: Readonly<Record<string, TypeSpec>> = {
  'request.issued': t(['app'], 1, { term: 'string', url: 'string' }, { corr: REQ }),
  'secondary.issued': t(['app'], 1, { url: 'string', afterIssueSeq: 'integer' }, { corr: { requestId: 'string', label: 'string' } }),
  'request.arrived': t(['server'], 2, { requestId: 'string', path: 'string', query: 'string' }, { corr: { requestId: 'string' } }),
  'request.held': t(['server'], 2, { requestId: 'string', path: 'string', query: 'string' }, { corr: { requestId: 'string' } }),
  'response.released': t(['harness'], 2, { requestId: 'string', releaseId: 'string', appHighWater: 'integer' }, { corr: { requestId: 'string', releaseId: 'string' } }),
  'response.sent': t(['server'], 2, { requestId: 'string', releaseId: 'string|null', status: 'integer', bodySha256: 'string' }, { corr: { requestId: 'string', releaseId: 'string|null' } }),
  'net.request': t(['network'], 3, { requestId: 'string|null', method: 'string', path: 'string' }, { corr: { requestId: 'string|null' } }),
  'net.response': t(['network'], 3, { requestId: 'string|null', method: 'string', path: 'string', status: 'integer' }, { corr: { requestId: 'string|null', releaseId: 'string|null' } }),
  'net.requestfinished': t(['network'], 3, { requestId: 'string|null' }, { corr: { requestId: 'string|null' } }),
  'net.requestfailed': t(['network'], 3, { requestId: 'string|null' }, { corr: { requestId: 'string|null' } }),
  'response.received': t(['harness'], 3, { requestId: 'string', nseq: 'integer' }, { corr: { requestId: 'string' } }),
  'response.processed': t(['app'], 4, { releaseId: 'string|null', status: 'integer' }, { corr: CHAIN_CORR }),
  'secondary.processed': t(['app'], 4, { status: 'integer', versionBefore: 'integer', versionAfter: 'integer' }, { corr: { requestId: 'string', label: 'string' } }),
  decision: t(['app'], 5, { decision: 'string', reason: 'string', guard: 'string', latestIssuedSeq: 'integer' }, { corr: CHAIN_CORR, enums: { decision: DECISIONS_, guard: GUARDS_ } }),
  'state.commit': t(['app'], 6, {}, { corr: CHAIN_CORR }),
  'dom.updated': t(['app'], 7, { commitSeq: 'integer', renderSeq: 'integer', term: 'string', itemIds: 'string[]', readBack: 'object' }, { corr: CHAIN_CORR }),
  'dom.observed': t(['harness'], 8, { checkpoint: 'string', term: 'string|null', itemIds: 'string[]', commitSeq: 'integer|null', renderSeq: 'integer|null', regionSha256: 'string' }, { corr: { requestId: 'string|null' } }),
  'app.ready': t(['app'], null, { bindingPresent: 'boolean', profile: 'string', guard: 'string' }, { optional: { labels: 'string[]' }, enums: { guard: GUARDS_ } }),
  'app.error': t(['app'], null, { kind: 'string' }, { optional: { voided: 'integer[]' } }),
  'instrumentation.error': t(['app'], null, { kind: 'string', reason: 'string' }),
  'request.failed': t(['app'], null, { requestId: 'string', reason: 'string' }),
  'gate.proof': t(['harness'], null, { proof: 'string' }, { corr: { proof: 'string' } }),
  'gate.timeout': t(['harness'], null), 'settle.timeout': t(['harness'], null), 'gate.aborted': t(['server'], null, { requestId: 'string' }),
  checkpoint: t(['harness'], null), 'run.started': t(['harness'], null), 'run.stopped': t(['harness'], null), 'run.finalized': t(['harness'], null),
  'persistence.barrier': t(['harness'], null), 'persistence.timeout': t(['harness'], null), 'ingest.anomaly': t(['harness'], null),
};

export const DECISIONS = ['accepted', 'rejected'] as const;
export const GUARDS = ['ON', 'OFF'] as const;
export const COMMIT_KINDS = ['accepted', 'rejected'] as const;
export const COMMIT_FIELDS = ['schemaVersion', 'commitSeq', 'requestId', 'label', 'issueSeq', 'term', 'kind', 'mutated', 'reason', 'guard', 'latestIssuedSeq', 'stateBefore', 'stateAfter'] as const;
export const STATE_KEYS = ['term', 'requestId', 'issueSeq', 'itemIds', 'version'] as const;
export const INITIAL_STATE = Object.freeze({ term: null, requestId: null, issueSeq: null, itemIds: [] as string[], version: 0 });
