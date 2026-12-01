import { rmSync, writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeEvidence, importEvidenceSet } from '../src/index.js';
import { editApp, edit, firstOfficial, lines, scratch, type Files } from './helpers.js';

const dirs: string[] = []; afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const fail = firstOfficial('FAIL').runId;
async function run(mutate: (f: Files) => void, reseal = true, pre?: (dir: string, id: string) => void) {
  const s = scratch(fail, mutate, { reseal }); dirs.push(s.dir); pre?.(s.dir, s.spec.runId);
  const r = await analyzeEvidence({ runs: [s.spec] }); return { r, codes: r.issues.filter((i) => i.severity === 'error').map((i) => i.code), s };
}
const expectRejected = (x: { r: { status: string; invariants: unknown[]; comparisons: unknown[]; firstIncorrectTransitions: object } }) => { expect(x.r.status).toBe('rejected'); expect(x.r.invariants).toEqual([]); expect(x.r.comparisons).toEqual([]); expect(x.r.firstIncorrectTransitions).toEqual({}); };

describe('control: the unaltered scratch copy is accepted (the negative cases below are caused by their own alteration)', () => {
  it('resealed copy without changes is analyzed', async () => { const x = await run(() => undefined); expect(x.r.issues.filter((i) => i.severity === 'error')).toEqual([]); expect(x.r.status).toBe('analyzed'); });
});
describe('schema, types and fields', () => {
  it('issueSeq as the string "2" is NOT coerced', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) if (r['type'] === 'request.issued' && r['corr']['issueSeq'] === 2) r['corr']['issueSeq'] = '2'; })); expect(x.codes).toContain('invalid-type'); expectRejected(x); });
  it('an unsupported event schema version is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { (rows[2] as Record<string, unknown>)['schemaVersion'] = 'sr.event/2'; })); expect(x.codes).toContain('unsupported-schema-version'); expectRejected(x); });
  it('a missing schema version is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { delete (rows[2] as Record<string, unknown>)['schemaVersion']; })); expect(x.codes.length).toBeGreaterThan(0); expectRejected(x); });
  it('an unknown envelope field is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { (rows[2] as Record<string, unknown>)['surprise'] = 1; })); expect(x.codes).toContain('unknown-envelope-field'); });
  it('an unknown field in state.commit data is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) if (r['type'] === 'state.commit') r['data']['extra'] = 1; })); expect(x.codes.length).toBeGreaterThan(0); });
  it('mutated as the string "true" is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) if (r['type'] === 'state.commit') r['data']['mutated'] = 'true'; })); expect(x.codes).toContain('invalid-type'); });
  it('an invalid enum (decision) is rejected', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) if (r['type'] === 'decision') r['data']['decision'] = 'maybe'; })); expect(x.codes.length).toBeGreaterThan(0); });
  it('an unknown event type is reported', async () => { const x = await run((f) => editApp(f, (rows) => { (rows[2] as Record<string, unknown>)['type'] = 'made.up'; })); expect(x.codes.length).toBeGreaterThan(0); });
  it('a line that is not JSON is reported', async () => { const x = await run((f) => { f['app-events.jsonl'] += '{not json\n'; }); expect(x.codes).toContain('json-parse'); });
  it('events of another run are rejected', async () => { const x = await run((f) => editApp(f, (rows) => { (rows[3] as Record<string, unknown>)['runId'] = 'SR-OTHER'; })); expect(x.codes.length).toBeGreaterThan(0); });
});
describe('sequences and missing/inconsistent events', () => {
  it('a duplicated sequence number', async () => { const x = await run((f) => { const l = lines(f['app-events.jsonl'] as string); l.splice(4, 0, l[4] as string); f['app-events.jsonl'] = l.join('\n') + '\n'; }); expect(x.codes).toContain('sequence-duplicate'); });
  it('a gap in the sequence', async () => { const x = await run((f) => editApp(f, (rows) => rows.filter((r) => r['seq'] !== 4))); expect(x.codes).toContain('sequence-gap'); });
  it('a missing decision breaks the request chain', async () => { const x = await run((f) => editApp(f, (rows) => rows.filter((r) => !(r['type'] === 'decision' && r['seq'] === 11)))); expect(x.codes).toContain('request-chain'); });
  it('a missing commit file line (commits differ from app events)', async () => { const x = await run((f) => { f['state-commits.jsonl'] = lines(f['state-commits.jsonl'] as string).slice(0, 1).join('\n') + '\n'; }); expect(x.codes).toContain('commit-semantics'); });
  it('latestIssuedSeq that disagrees with the issued events is an input error, not a verdict', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) { if (r['type'] === 'decision' && r['seq'] === 11) r['data']['latestIssuedSeq'] = 1; if (r['type'] === 'state.commit' && r['seq'] === 12) r['data']['latestIssuedSeq'] = 1; } })); expect(x.codes).toContain('latest-issued-disagrees'); expectRejected(x); });
  it('state discontinuity', async () => { const x = await run((f) => editApp(f, (rows) => { for (const r of rows) if (r['type'] === 'state.commit' && r['seq'] === 12) { r['data']['stateBefore']['version'] = 7; r['data']['stateAfter']['version'] = 8; } })); expect(x.codes).toContain('state-continuity'); });
  it('a processed response without a matching server record', async () => { const x = await run((f) => { f['server-events.jsonl'] = edit(f['server-events.jsonl'] as string, (rows) => rows.filter((r) => r['type'] !== 'response.sent')); }); expect(x.codes.length).toBeGreaterThan(0); });
});
describe('integrity: hashes, receipt, manifest', () => {
  it('an altered file (original manifest kept) is a hash mismatch', async () => { const x = await run((f) => { f['app-events.jsonl'] = (f['app-events.jsonl'] as string).replace('"kiroween"', '"kiroweeN"'); }, false); expect(x.codes).toContain('hash-mismatch'); expectRejected(x); });
  it('an invalid receipt', async () => { const x = await run(() => undefined, true, (d, id) => writeFileSync(join(d, 'manifests', `${id}.seal.json`), '{"schemaVersion":"sr.seal/1"')); expect(x.codes).toContain('receipt-invalid'); });
  it('a receipt in the wrong state', async () => { const x = await run(() => undefined, true, (d, id) => { const p = join(d, 'manifests', `${id}.seal.json`); const j = JSON.parse(readFileSync(p, 'utf8')); j.state = 'open'; writeFileSync(p, JSON.stringify(j)); }); expect(x.codes).toContain('receipt-invalid'); });
  it('a manifest whose bytes do not match the receipt', async () => { const x = await run(() => undefined, true, (d, id) => { const p = join(d, 'manifests', `${id}.manifest.json`); writeFileSync(p, readFileSync(p, 'utf8') + ' '); }); expect(x.codes).toContain('hash-mismatch'); });
  it('a run with no receipt is rejected unless explicitly allowed; allowed gives a warning and never a "sealed" input', async () => {
    const mk = (): ReturnType<typeof scratch> => { const s = scratch(fail, () => undefined, { reseal: true }); dirs.push(s.dir); unlinkSync(join(s.dir, 'manifests', `${fail}.seal.json`)); return s; };
    const a = await analyzeEvidence({ runs: [mk().spec] }); expect(a.status).toBe('rejected'); expect(a.issues.some((i) => i.code === 'unsealed' && i.severity === 'error')).toBe(true);
    const b = await analyzeEvidence({ runs: [mk().spec], options: { allowUnsealed: true } }); expect(b.status).toBe('analyzed'); expect(b.inputs[0]?.sealed).toBe(false); expect(b.issues.some((i) => i.code === 'unsealed' && i.severity === 'warning')).toBe(true);
  });
  it('a file that does not exist', async () => { const x = await run(() => undefined, true, (d) => unlinkSync(join(d, 'evidence', fail, 'state-commits.jsonl'))); expect(x.codes.length).toBeGreaterThan(0); expectRejected(x); });
});
describe('optional logs', () => {
  it('a missing server log is an explicit unverifiable-relation warning, never verified', async () => {
    const s = scratch(fail, (f) => { delete f['server-events.jsonl']; }, { reseal: true }); dirs.push(s.dir);
    const r = await analyzeEvidence({ runs: [s.spec] }); expect(r.status).toBe('analyzed');
    expect(r.issues.some((i) => i.code === 'unverifiable-relation' && i.severity === 'warning')).toBe(true); expect(r.uncertainties.some((u) => u.code === 'unverifiable-relation')).toBe(true);
  });
  it('import alone exposes the same issues without producing any verdict', async () => { const s = scratch(fail, (f) => editApp(f, (rows) => rows.filter((r) => r['seq'] !== 4)), { reseal: true }); dirs.push(s.dir); const set = await importEvidenceSet({ runs: [s.spec] }); expect(set.issues.some((i) => i.severity === 'error')).toBe(true); });
});
