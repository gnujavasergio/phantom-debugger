import { describe, expect, it } from 'vitest';
import { analyzeEvidence, importEvidenceSet, normalizeRuns, computeAlignments, computeDivergences, computeInvariants, canonicalJson, sha256Hex, canonicalize, ISSUE_CODES, hasErrors, NodeFileSource, type FileSource } from '../src/index.js';
import { firstOfficial, spec, triple } from './helpers.js';

describe('public API', () => {
  it('the step functions compose to the same verdicts as analyzeEvidence', async () => {
    const set = await importEvidenceSet({ runs: triple() }); expect(hasErrors(set.issues)).toBe(false);
    const runs = normalizeRuns(set); expect(runs).toHaveLength(3); const inv = computeInvariants(runs); const al = computeAlignments(runs);
    const full = await analyzeEvidence({ runs: triple() }); const full0 = full; expect(inv.map((i) => i.violations.length)).toEqual(full.invariants.map((i) => i.violations.length)); expect(al).toHaveLength(2); expect(computeDivergences(runs).comparisons).toEqual(full0.comparisons); expect(() => computeDivergences(runs, [['x', 'y']])).toThrow();
  });
  it('the result is plain JSON: it survives JSON.parse(JSON.stringify()) unchanged', async () => { const r = await analyzeEvidence({ runs: triple() }); expect(JSON.parse(JSON.stringify(r))).toEqual(r); });
  it('every normalized event keeps the raw hash reference (file, line, line hash, file hash, manifest, receipt)', async () => {
    const runs = normalizeRuns(await importEvidenceSet({ runs: triple() }));
    for (const r of runs) for (const e of r.events) { expect(e.prov.fileSha256).toMatch(/^[0-9a-f]{64}$/); expect(e.prov.lineSha256).toMatch(/^[0-9a-f]{64}$/); expect(e.prov.manifestSha256).toMatch(/^[0-9a-f]{64}$/); expect(e.prov.receiptSha256).toMatch(/^[0-9a-f]{64}$/); expect(e.prov.line).toBeGreaterThan(0); }
  });
  it('dynamic noise (timestamps, release ids) is kept in `noise`, never in the stable fields', async () => {
    const [f] = normalizeRuns(await importEvidenceSet({ runs: [spec(firstOfficial('FAIL').runId)] })); for (const e of f!.events) { expect(typeof e.noise.tsWallMs === 'number' || e.noise.tsWallMs === null).toBe(true); expect(JSON.stringify(e.fields)).not.toContain('tsWallMs'); }
  });
  it('the same logical request has the same id across runs (issueSeq:term), independent of transport ids', async () => {
    const runs = normalizeRuns(await importEvidenceSet({ runs: triple() })); for (const r of runs) { expect([...new Set(r.events.map((e) => e.logicalRequest))].filter((x) => x !== null).sort()).toEqual(['1:kiro', '2:kiroween', 'secondary']); expect(r.events.filter((e) => e.logicalRequest === null).map((e) => e.type)).toEqual(['app.ready']); }
  });
  it('a duplicated run in the evidence set is rejected', async () => { const s = spec(firstOfficial('FAIL').runId); const r = await analyzeEvidence({ runs: [s, s] }); expect(r.status).toBe('rejected'); expect(r.issues.some((i) => i.code === 'run-mismatch')).toBe(true); });
  it('a comparison naming an unknown run is an error, not a silent skip', async () => { const r = await analyzeEvidence({ runs: triple() }, { comparisons: [['nope', 'nada']] }); expect(r.status).toBe('rejected'); });
  it('accepts any FileSource (no Node dependency in the pipeline): a read-only in-memory source gives the same result', async () => {
    const node = new NodeFileSource(); const cache = new Map<string, Uint8Array>();
    const src: FileSource = { exists: (p) => node.exists(p), read: async (p) => { let b = cache.get(p); if (!b) { b = await node.read(p); cache.set(p, b); } return b; } };
    const a = await analyzeEvidence({ runs: triple() }, { source: src }); const b = await analyzeEvidence({ runs: triple() }); expect(a.integrity).toEqual(b.integrity);
  });
  it('the file source exposes no write operation', () => { expect(Object.getOwnPropertyNames(NodeFileSource.prototype).sort()).toEqual(['constructor', 'exists', 'read']); });
  it('issue codes are unique and stable identifiers', () => { expect(new Set(ISSUE_CODES).size).toBe(ISSUE_CODES.length); expect(ISSUE_CODES).toEqual(expect.arrayContaining(['unsupported-schema-version', 'invalid-type', 'hash-mismatch', 'sequence-gap', 'latest-issued-disagrees', 'unverifiable-relation'])); });
});
describe('util', () => {
  it('sha256Hex has the known test vector', () => { expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); });
  it('canonicalJson sorts keys, is 2-space indented and ends with a newline; undefined is dropped', () => { expect(canonicalJson({ b: 1, a: { d: 2, c: undefined } })).toBe('{\n  "a": {\n    "d": 2\n  },\n  "b": 1\n}\n'); });
  it('canonicalize refuses non-finite numbers and functions', () => { expect(() => canonicalize({ a: NaN })).toThrow(); expect(() => canonicalize({ a: () => 1 })).toThrow(); });
});
