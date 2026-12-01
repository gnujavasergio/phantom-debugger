import { COMMIT_FIELDS, COMMIT_KINDS, GUARDS, INITIAL_STATE, STATE_COMMIT_SCHEMA, STATE_KEYS, SUPPORTED_COMMIT_SCHEMAS } from '../contracts/catalogue.js';
import type { Issue } from '../contracts/issues.js';
import { deepEqual, err, isInt, isObject, type Where } from './primitives.js';

function validateState(s: unknown, name: string, w: Where, out: Issue[]): boolean {
  if (!isObject(s)) { out.push(err('invalid-type', `${name} must be an object`, w, name)); return false; }
  let ok = true;
  for (const k of Object.keys(s)) if (!(STATE_KEYS as readonly string[]).includes(k)) { out.push(err('unknown-envelope-field', `unknown field ${name}.${k}`, w, `${name}.${k}`)); ok = false; }
  for (const k of STATE_KEYS) if (!(k in s)) { out.push(err('missing-field', `${name}.${k} is missing`, w, `${name}.${k}`)); ok = false; }
  if (!ok) return false;
  if (s['term'] !== null && typeof s['term'] !== 'string') { out.push(err('invalid-type', `${name}.term must be string or null`, w, `${name}.term`)); ok = false; }
  if (s['requestId'] !== null && typeof s['requestId'] !== 'string') { out.push(err('invalid-type', `${name}.requestId must be string or null`, w, `${name}.requestId`)); ok = false; }
  if (s['issueSeq'] !== null && !isInt(s['issueSeq'])) { out.push(err('invalid-type', `${name}.issueSeq must be integer or null, got ${JSON.stringify(s['issueSeq'])}`, w, `${name}.issueSeq`)); ok = false; }
  if (!Array.isArray(s['itemIds']) || !s['itemIds'].every((x) => typeof x === 'string')) { out.push(err('invalid-type', `${name}.itemIds must be an array of strings`, w, `${name}.itemIds`)); ok = false; }
  if (!isInt(s['version']) || s['version'] < 0) { out.push(err('invalid-type', `${name}.version must be an integer >= 0`, w, `${name}.version`)); ok = false; }
  return ok;
}

/** Strict validation of the data of a `state.commit` event (`sr.state-commit/1`): field set, types, enumerations and semantics (FD-REQ-005). */
export function validateStateCommitData(d: Record<string, unknown>, w: Where): Issue[] {
  const out: Issue[] = [];
  for (const k of Object.keys(d)) if (!(COMMIT_FIELDS as readonly string[]).includes(k)) out.push(err('unknown-envelope-field', `unknown state.commit field ${k}`, w, `data.${k}`));
  for (const k of COMMIT_FIELDS) if (!(k in d)) out.push(err('missing-field', `state.commit data.${k} is missing`, w, `data.${k}`));
  if (out.length) return out;
  if (typeof d['schemaVersion'] !== 'string' || !SUPPORTED_COMMIT_SCHEMAS.includes(d['schemaVersion'])) out.push(err('unsupported-schema-version', `unsupported state-commit schema ${JSON.stringify(d['schemaVersion'])} (expected ${STATE_COMMIT_SCHEMA})`, w, 'data.schemaVersion'));
  if (!isInt(d['commitSeq']) || d['commitSeq'] < 1) out.push(err('invalid-type', 'commitSeq must be an integer >= 1', w, 'data.commitSeq'));
  for (const k of ['requestId', 'label', 'term', 'reason'] as const) if (typeof d[k] !== 'string' || d[k] === '') out.push(err('invalid-type', `${k} must be a non-empty string`, w, `data.${k}`));
  if (!isInt(d['issueSeq']) || d['issueSeq'] < 1) out.push(err('invalid-type', `issueSeq must be an integer >= 1, got ${JSON.stringify(d['issueSeq'])}`, w, 'data.issueSeq'));
  if (!isInt(d['latestIssuedSeq']) || d['latestIssuedSeq'] < 1) out.push(err('invalid-type', `latestIssuedSeq must be an integer >= 1, got ${JSON.stringify(d['latestIssuedSeq'])}`, w, 'data.latestIssuedSeq'));
  if (!(COMMIT_KINDS as readonly unknown[]).includes(d['kind'])) out.push(err('invalid-enum', `kind ${JSON.stringify(d['kind'])} is not accepted or rejected`, w, 'data.kind'));
  if (typeof d['mutated'] !== 'boolean') out.push(err('invalid-type', 'mutated must be a boolean', w, 'data.mutated'));
  if (!(GUARDS as readonly unknown[]).includes(d['guard'])) out.push(err('invalid-enum', `guard ${JSON.stringify(d['guard'])} is not ON or OFF`, w, 'data.guard'));
  const okB = validateState(d['stateBefore'], 'stateBefore', w, out); const okA = validateState(d['stateAfter'], 'stateAfter', w, out);
  if (out.length) return out;
  const before = d['stateBefore'] as Record<string, unknown>; const after = d['stateAfter'] as Record<string, unknown>;
  if (d['kind'] === 'accepted') {
    if (d['mutated'] !== true) out.push(err('commit-semantics', 'an accepted commit must have mutated true', w, 'data.mutated'));
    if (!['current', 'guard-off'].includes(d['reason'] as string)) out.push(err('commit-semantics', `invalid reason ${String(d['reason'])} for an accepted commit`, w, 'data.reason'));
    if (okB && okA && (after['version'] as number) !== (before['version'] as number) + 1) out.push(err('commit-semantics', 'an accepted commit must increase the version by exactly 1', w, 'data.stateAfter.version'));
    if (okA && after['term'] !== d['term']) out.push(err('commit-semantics', 'stateAfter.term must equal the term of the accepted commit', w, 'data.stateAfter.term'));
    if (okA && after['requestId'] !== d['requestId']) out.push(err('commit-semantics', 'stateAfter.requestId must equal the request of the accepted commit', w, 'data.stateAfter.requestId'));
    if (okA && after['issueSeq'] !== d['issueSeq']) out.push(err('commit-semantics', 'stateAfter.issueSeq must equal the issueSeq of the accepted commit', w, 'data.stateAfter.issueSeq'));
  } else if (d['kind'] === 'rejected') {
    if (d['mutated'] !== false) out.push(err('commit-semantics', 'a rejected commit must have mutated false', w, 'data.mutated'));
    if (d['reason'] !== 'obsolete') out.push(err('commit-semantics', `invalid reason ${String(d['reason'])} for a rejected commit`, w, 'data.reason'));
    if (okB && okA && !deepEqual(before, after)) out.push(err('commit-semantics', 'a rejected commit must leave the state unchanged', w, 'data.stateAfter'));
  }
  return out;
}
export { INITIAL_STATE };
