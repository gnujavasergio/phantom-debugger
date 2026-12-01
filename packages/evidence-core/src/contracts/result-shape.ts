// Structural validation of an exported `pd.analysis/1` document (used by parseResult and by the verifier).
// It checks shape only: it never decides whether the content is true. Pure, no imports besides types.
import { ISSUE_CODES } from './issues.js';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const HEX64 = /^[0-9a-f]{64}$/;

export function validateResultShape(r: unknown): string[] {
  const p: string[] = []; const need = (ok: boolean, m: string): boolean => { if (!ok) p.push(m); return ok; };
  if (!need(isObj(r), 'the document is not an object')) return p; const d = r as Obj;
  need(d['schema'] === 'pd.analysis/1', 'schema is not pd.analysis/1');
  need(d['status'] === 'analyzed' || d['status'] === 'rejected', 'status is not analyzed or rejected');
  need(isObj(d['engine']) && isStr((d['engine'] as Obj)['name']) && isStr((d['engine'] as Obj)['version']), 'engine must have name and version');
  need(isObj(d['integrity']) && isStr((d['integrity'] as Obj)['canonicalSha256']) && HEX64.test((d['integrity'] as Obj)['canonicalSha256'] as string), 'integrity.canonicalSha256 must be 64 hex characters');
  for (const k of ['inputs', 'issues', 'runs', 'alignments', 'comparisons', 'invariants', 'uncertainties'] as const) need(Array.isArray(d[k]), `${k} must be an array`);
  need(isObj(d['firstIncorrectTransitions']), 'firstIncorrectTransitions must be an object');
  need(isObj(d['limits']) && isStr((d['limits'] as Obj)['statement']) && Array.isArray((d['limits'] as Obj)['doesNotShow']) && ((d['limits'] as Obj)['doesNotShow'] as unknown[]).every(isStr), 'limits must have statement and doesNotShow[]');
  if (p.length) return p;
  (d['inputs'] as unknown[]).forEach((x, i) => {
    if (!need(isObj(x) && isStr(x['runId']) && typeof x['sealed'] === 'boolean' && Array.isArray(x['files']), `inputs[${i}] must have runId, sealed and files`)) return;
    (x as Obj)['files'] && ((x as Obj)['files'] as unknown[]).forEach((f, j) => need(isObj(f) && isStr(f['path']) && isStr(f['sha256']) && HEX64.test(f['sha256']) && isInt(f['size']), `inputs[${i}].files[${j}] must have path, sha256, size`));
  });
  (d['issues'] as unknown[]).forEach((x, i) => need(isObj(x) && (ISSUE_CODES as readonly string[]).includes(x['code'] as string) && ['error', 'warning', 'info'].includes(x['severity'] as string) && isStr(x['message']), `issues[${i}] is malformed`));
  (d['runs'] as unknown[]).forEach((x, i) => need(isObj(x) && isStr(x['runId']) && isInt(x['events']) && isObj(x['sources']), `runs[${i}] must have runId, events, sources`));
  (d['alignments'] as unknown[]).forEach((x, i) => need(isObj(x) && isStr(x['base']) && isStr(x['other']) && Array.isArray(x['pairs']) && Array.isArray(x['unmatchedBase']) && Array.isArray(x['unmatchedOther']) && Array.isArray(x['ambiguities']), `alignments[${i}] is malformed`));
  const provOk = (x: unknown): boolean => isObj(x) && isStr(x['runId']) && isStr(x['file']) && isInt(x['line']) && isStr(x['lineSha256']) && HEX64.test(x['lineSha256']) && isStr(x['fileSha256']) && HEX64.test(x['fileSha256']);
  const finding = (x: unknown): boolean => isObj(x) && isStr(x['invariantId']) && isStr(x['runId']) && isInt(x['seq']) && isInt(x['issueSeq']) && isInt(x['latest']) && isInt(x['commitSeq']) && isStr(x['commitEventId']) && Array.isArray(x['requestSequence']) && Array.isArray(x['refs']) && (x['refs'] as unknown[]).every(provOk);
  (d['comparisons'] as unknown[]).forEach((x, i) => {
    if (!need(isObj(x) && isStr(x['base']) && isStr(x['other']) && isInt(x['alignedPairs']) && Array.isArray(x['informationalReasonDifferences']) && 'firstDivergentDecision' in x && 'corroboration' in x, `comparisons[${i}] is malformed`)) return;
    const f = (x as Obj)['firstDivergentDecision']; if (f !== null) need(isObj(f) && isStr(f['logicalRequest']) && isInt(f['processingPosition']) && isObj(f['outcome']) && isObj(f['reason']) && Array.isArray(f['refs']) && (f['refs'] as unknown[]).every(provOk), `comparisons[${i}].firstDivergentDecision is malformed`);
    const c = (x as Obj)['corroboration']; if (c !== null) need(isObj(c) && isStr(c['logicalRequest']) && isObj(c['stateAfter']) && Array.isArray(c['refs']) && (c['refs'] as unknown[]).every(provOk), `comparisons[${i}].corroboration is malformed`);
  });
  (d['invariants'] as unknown[]).forEach((x, i) => need(isObj(x) && isStr(x['invariantId']) && isStr(x['runId']) && isInt(x['checked']) && Array.isArray(x['violations']) && (x['violations'] as unknown[]).every(finding), `invariants[${i}] is malformed`));
  for (const [k, v] of Object.entries(d['firstIncorrectTransitions'] as Obj)) need(v === null || finding(v), `firstIncorrectTransitions[${k}] is malformed`);
  (d['uncertainties'] as unknown[]).forEach((x, i) => need(isObj(x) && isStr(x['code']) && isStr(x['message']) && Array.isArray(x['runIds']) && Array.isArray(x['eventIds']), `uncertainties[${i}] is malformed`));
  return p;
}
