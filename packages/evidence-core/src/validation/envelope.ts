import { CATALOGUE, ENVELOPE_KEYS, INPUT_LIMITS, SEQ_FIELD, SOURCES, SUPPORTED_EVENT_SCHEMAS, TS_FIELDS, type Source } from '../contracts/catalogue.js';
import { issue, type Issue } from '../contracts/issues.js';
import type { RawLine } from '../contracts/types.js';
import { validateStateCommitData } from './state-commit.js';
import { at, err, isInt, isObject, matchesKind, type Where } from './primitives.js';

export interface ValidEvent {
  file: string; line: number; lineSha256: string; source: Source; seq: number; type: string; stage: number | null;
  runId: string; ts: Record<string, unknown>; corr: Record<string, unknown>; data: Record<string, unknown>;
}

const FILE_SOURCE: Record<string, Source> = { 'app-events.jsonl': 'app', 'state-commits.jsonl': 'app', 'server-events.jsonl': 'server', 'network.jsonl': 'network', 'harness-events.jsonl': 'harness' };

/** Validates one envelope line against `sr.event/1` and the catalogue. Returns the typed event only when there is no error (FD-REQ-001 to 004). */
export function validateEnvelopeLine(raw: RawLine, expectedRunId: string, seenDataFields: Set<string>): { event: ValidEvent | null; issues: Issue[] } {
  const issues: Issue[] = []; const v = raw.value; const w: Where = { runId: expectedRunId, file: raw.file, line: raw.line };
  if (!isObject(v)) return { event: null, issues: [err('invalid-type', 'the line is not a JSON object', w)] };
  const source = v['source'];
  if (typeof source !== 'string' || !(SOURCES as readonly string[]).includes(source)) return { event: null, issues: [err('invalid-enum', `source ${JSON.stringify(source)} is not one of ${SOURCES.join(', ')}`, w, 'source')] };
  const src = source as Source; const seqField = SEQ_FIELD[src]; const allowedKeys = new Set<string>([...ENVELOPE_KEYS, seqField]);
  const seq = v[seqField]; if (isInt(seq)) w.seq = seq;
  for (const k of Object.keys(v)) if (!allowedKeys.has(k)) issues.push(err('unknown-envelope-field', `unknown envelope field ${k}`, w, k));
  for (const k of [...ENVELOPE_KEYS, seqField]) if (!Object.prototype.hasOwnProperty.call(v, k)) issues.push(err('missing-field', `missing envelope field ${k}`, w, k));
  if (typeof v['schemaVersion'] !== 'string' || !SUPPORTED_EVENT_SCHEMAS.includes(v['schemaVersion'])) issues.push(err('unsupported-schema-version', `unsupported schemaVersion ${JSON.stringify(v['schemaVersion'])}`, w, 'schemaVersion'));
  if (FILE_SOURCE[raw.file] !== undefined && FILE_SOURCE[raw.file] !== src) issues.push(err('invalid-value', `a ${src} event in ${raw.file}`, w, 'source'));
  if (v['runId'] !== expectedRunId) issues.push(err('run-mismatch', `runId ${JSON.stringify(v['runId'])} differs from the run ${expectedRunId}`, w, 'runId'));
  if (Object.prototype.hasOwnProperty.call(v, seqField) && (!isInt(seq) || seq < 1)) issues.push(err('invalid-type', `${seqField} must be an integer >= 1, got ${JSON.stringify(seq)}`, w, seqField));
  else if (isInt(seq) && seq > INPUT_LIMITS.maxSeq) issues.push(err('limit-exceeded', `${seqField} ${seq} exceeds the supported maximum ${INPUT_LIMITS.maxSeq}`, w, seqField));
  const type = v['type']; const spec = typeof type === 'string' ? CATALOGUE[type] : undefined;
  if (typeof type !== 'string') issues.push(err('invalid-type', 'type must be a string', w, 'type'));
  else if (!spec) issues.push(err('unknown-event-type', `unknown event type ${type}`, w, 'type'));
  else if (!spec.sources.includes(src)) issues.push(err('unknown-event-type', `type ${type} is not valid for source ${src}`, w, 'type'));
  if (spec) {
    const stage = v['stage']; if (stage !== null && !isInt(stage)) issues.push(err('invalid-type', `stage must be an integer or null, got ${JSON.stringify(stage)}`, w, 'stage')); else if (stage !== spec.stage) issues.push(err('invalid-value', `stage ${JSON.stringify(stage)} differs from the stage ${spec.stage} of ${type as string}`, w, 'stage'));
  }
  const ts = v['ts']; if (!isObject(ts)) issues.push(err('invalid-type', 'ts must be an object', w, 'ts')); else {
    const [a, b] = TS_FIELDS[src]; const numeric = src === 'app';
    for (const k of [a, b]) { if (!(k in ts)) issues.push(err('missing-field', `ts.${k} is missing`, w, `ts.${k}`)); else if (numeric ? typeof ts[k] !== 'number' : typeof ts[k] !== 'string') issues.push(err('invalid-type', `ts.${k} has the wrong type`, w, `ts.${k}`)); }
  }
  const corr = v['corr'];
  if (!isObject(corr)) issues.push(err('invalid-type', 'corr must be an object', w, 'corr'));
  else if (spec) {
    for (const [k, kind] of Object.entries(spec.corr)) {
      if (!(k in corr)) issues.push(err('missing-field', `corr.${k} is missing`, w, `corr.${k}`));
      else if (!matchesKind(corr[k], kind)) issues.push(err('invalid-type', `corr.${k} must be ${kind}, got ${JSON.stringify(corr[k])?.slice(0, 40)}`, w, `corr.${k}`));
      else if (k === 'issueSeq' && (corr[k] as number) < 1) issues.push(err('invalid-value', 'corr.issueSeq must be >= 1', w, 'corr.issueSeq'));
      else if ((k === 'requestId' || k === 'label') && kind === 'string' && corr[k] === '') issues.push(err('invalid-value', `corr.${k} must not be empty`, w, `corr.${k}`));
    }
    for (const k of Object.keys(corr)) if (!(k in spec.corr)) seenDataFields.add(`${type as string}.corr.${k}`);
  }
  const data = v['data']; if (!isObject(data)) issues.push(err('invalid-type', 'data must be an object', w, 'data'));
  else if (spec) {
    if (type === 'state.commit') { for (const i of validateStateCommitData(data, w)) issues.push(i); }
    else {
      for (const [k, kind] of Object.entries(spec.required)) { if (!(k in data)) issues.push(err('missing-field', `data.${k} is missing`, w, `data.${k}`)); else if (!matchesKind(data[k], kind)) issues.push(err('invalid-type', `data.${k} must be ${kind}, got ${JSON.stringify(data[k])?.slice(0, 40)}`, w, `data.${k}`)); }
      for (const [k, kind] of Object.entries(spec.optional)) if (k in data && !matchesKind(data[k], kind)) issues.push(err('invalid-type', `data.${k} must be ${kind}, got ${JSON.stringify(data[k])?.slice(0, 40)}`, w, `data.${k}`));
      for (const [k, vocab] of Object.entries(spec.enums)) if (k in data && !vocab.includes(data[k] as string)) issues.push(err('invalid-enum', `data.${k} ${JSON.stringify(data[k])} is not one of ${vocab.join(', ')}`, w, `data.${k}`));
      if (type === 'dom.updated') checkReadBack(data, w, issues);
      for (const k of Object.keys(data)) if (!(k in spec.required) && !(k in spec.optional)) seenDataFields.add(`${type as string}.${k}`);
    }
  }
  if (issues.some((i) => i.severity === 'error')) return { event: null, issues };
  return { event: { file: raw.file, line: raw.line, lineSha256: raw.lineSha256, source: src, seq: seq as number, type: type as string, stage: v['stage'] as number | null, runId: expectedRunId, ts: ts as Record<string, unknown>, corr: v['corr'] as Record<string, unknown>, data: data as Record<string, unknown> }, issues };
}

/** dom.updated.readBack repeats what the application read back from the DOM; it must be well typed and agree with the event. */
function checkReadBack(data: Record<string, unknown>, w: Where, out: Issue[]): void {
  const rb = data['readBack']; if (!isObject(rb)) return;
  const kinds = { term: 'string', requestId: 'string', commitSeq: 'integer', renderSeq: 'integer', itemIds: 'string[]' } as const;
  for (const [k, kind] of Object.entries(kinds)) { if (!(k in rb)) out.push(err('missing-field', `data.readBack.${k} is missing`, w, `data.readBack.${k}`)); else if (!matchesKind(rb[k], kind)) out.push(err('invalid-type', `data.readBack.${k} must be ${kind}`, w, `data.readBack.${k}`)); }
  if (out.some((i) => i.severity === 'error' && i.field?.startsWith('data.readBack'))) return;
  for (const k of ['term', 'commitSeq', 'renderSeq'] as const) if (rb[k] !== data[k]) out.push(err('invalid-value', `data.readBack.${k} differs from data.${k}`, w, `data.readBack.${k}`));
  if (JSON.stringify(rb['itemIds']) !== JSON.stringify(data['itemIds'])) out.push(err('invalid-value', 'data.readBack.itemIds differs from data.itemIds', w, 'data.readBack.itemIds'));
}

export const unknownFieldIssue = (runId: string, key: string): Issue => issue('unknown-data-field', 'info', `${key}: data field outside the required set of the catalogue (accepted by policy for this event type)`, { runId, field: key });
export { at };
