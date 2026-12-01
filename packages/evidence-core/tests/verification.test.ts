import { rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeEvidence, canonicalJson, exportResult, hashOfResult, parseResult, verifyResult, type AnalysisResult } from '../src/index.js';
import { editApp, firstOfficial, scratch, triple } from './helpers.js';

const dirs: string[] = []; afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const spec = { runs: triple() };
const reseal = (r: AnalysisResult): AnalysisResult => { const c = structuredClone(r); c.integrity = { canonicalSha256: hashOfResult(c) }; return c; };

describe('independent verifier', () => {
  it('confirms a genuine result against the raw files', async () => {
    const r = await analyzeEvidence(spec); const v = verifyResult(r, spec); expect(v.discrepancies).toEqual([]); expect(v.ok).toBe(true);
    expect(v.checks.map((c) => c.id)).toEqual(expect.arrayContaining(['result-hash', 'provenance', 'inv1:' + r.runs[0]!.runId]));
  });
  it('rejects a result edited after sealing (hash mismatch)', async () => {
    const r = await analyzeEvidence(spec); const f = structuredClone(r); f.invariants[0]!.violations = []; const v = verifyResult(f, spec);
    expect(v.ok).toBe(false); expect(v.discrepancies.some((d) => d.startsWith('result-hash'))).toBe(true);
  });
  it('rejects a forged finding even when the forger re-seals the hash (recomputation from raw events)', async () => {
    const r = await analyzeEvidence(spec); const f = structuredClone(r); const pass = f.invariants.find((i) => i.runId.includes('PASS'))!; pass.violations.push(structuredClone(f.invariants.find((i) => i.violations.length)!.violations[0]!));
    const v = verifyResult(reseal(f), spec); expect(v.ok).toBe(false); expect(v.discrepancies.some((d) => d.startsWith('inv1:'))).toBe(true);
  });
  it('rejects a forged first divergent decision', async () => {
    const r = await analyzeEvidence(spec); const f = structuredClone(r); f.comparisons[0]!.firstDivergentDecision!.logicalRequest = '2:kiroween'; const v = verifyResult(reseal(f), spec);
    expect(v.ok).toBe(false); expect(v.discrepancies.some((d) => d.startsWith('divergence:'))).toBe(true);
  });
  it('rejects a result that hides a real divergence', async () => {
    const r = await analyzeEvidence(spec); const f = structuredClone(r); f.comparisons[0]!.firstDivergentDecision = null; const v = verifyResult(reseal(f), spec); expect(v.ok).toBe(false);
  });
  it('rejects a reference that does not resolve (nonexistent line / wrong line hash)', async () => {
    const r = await analyzeEvidence(spec); const a = structuredClone(r); const prov = a.invariants.find((i) => i.violations.length)!.violations[0]!.refs[0]!; prov.line = 9999;
    expect(verifyResult(reseal(a), spec).discrepancies.some((d) => d.startsWith('provenance'))).toBe(true);
    const b = structuredClone(r); b.invariants.find((i) => i.violations.length)!.violations[0]!.refs[0]!.lineSha256 = '0'.repeat(64);
    expect(verifyResult(reseal(b), spec).discrepancies.some((d) => d.startsWith('provenance'))).toBe(true);
  });
  it('rejects when the raw evidence changed after the analysis (altered file hash)', async () => {
    const fail = firstOfficial('FAIL').runId; const s = scratch(fail, () => undefined, { reseal: true }); dirs.push(s.dir);
    const local = { runs: [s.spec] }; const r = await analyzeEvidence(local); expect(verifyResult(r, local).ok).toBe(true);
    const p = join(s.spec.evidenceRoot, fail, 'app-events.jsonl'); writeFileSync(p, readFileSync(p, 'utf8').replace('"kiroween"', '"kiroweeN"'));
    const v = verifyResult(r, local); expect(v.ok).toBe(false); expect(v.discrepancies.some((d) => d.startsWith('input:'))).toBe(true);
  });
  it('rejects a result of a rejected analysis that carries verdicts', async () => {
    const fail = firstOfficial('FAIL').runId; const s = scratch(fail, (f) => editApp(f, (rows) => rows.filter((r) => r['seq'] !== 4)), { reseal: true }); dirs.push(s.dir);
    const local = { runs: [s.spec] }; const r = await analyzeEvidence(local); expect(r.status).toBe('rejected'); expect(verifyResult(r, local).ok).toBe(true);
    const f = structuredClone(r); f.invariants = [{ invariantId: 'INV-1', runId: fail, checked: 1, violations: [] }]; expect(verifyResult(reseal(f), local).ok).toBe(false);
  });
});
describe('export', () => {
  it('is canonical JSON, round-trips, and carries a verifiable seal', async () => {
    const r = await analyzeEvidence(spec); const t = exportResult(r); expect(t).toBe(canonicalJson(r)); expect(t.endsWith('\n')).toBe(true);
    const back = parseResult(t); expect(back).toEqual(JSON.parse(t)); expect(hashOfResult(back)).toBe(back.integrity.canonicalSha256);
    const keys = (o: unknown): string[] => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : []); for (const o of [r, r.engine, r.limits]) expect(keys(JSON.parse(canonicalJson(o)))).toEqual([...keys(o)].sort());
  });
  it('parseResult refuses a tampered or foreign document', async () => {
    const r = await analyzeEvidence(spec); const t = exportResult(r);
    expect(() => parseResult(t.replace('"analyzed"', '"rejected"'))).toThrow(); expect(() => parseResult('{"schema":"other"}')).toThrow(); expect(() => parseResult('not json')).toThrow();
  });
  it('the result states what it does not show (limits)', async () => { const r = await analyzeEvidence(spec); expect(r.limits.doesNotShow.length).toBeGreaterThan(0); expect(r.limits.statement).toMatch(/not a universal root cause/); });
});
