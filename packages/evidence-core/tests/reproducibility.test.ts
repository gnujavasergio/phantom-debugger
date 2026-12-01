import { describe, expect, it } from 'vitest';
import { analyzeEvidence, exportResult } from '../src/index.js';
import { triple, officialRuns, spec } from './helpers.js';

describe('reproducibility', () => {
  it('the same input gives a byte-identical export', async () => { const a = exportResult(await analyzeEvidence({ runs: triple() })); const b = exportResult(await analyzeEvidence({ runs: triple() })); expect(a).toBe(b); });
  it('the export does not depend on the working directory or the clock (no timestamps of analysis in the result)', async () => {
    const t = exportResult(await analyzeEvidence({ runs: triple() })); expect(t).not.toMatch(/analy[sz]edAt|generatedAt|createdUtc/); const cwd = process.cwd(); process.chdir('/'); try { expect(exportResult(await analyzeEvidence({ runs: triple() }))).toBe(t); } finally { process.chdir(cwd); }
  });
  it('10 consecutive analyses produce one single hash', async () => { const h = new Set<string>(); for (let i = 0; i < 10; i++) h.add((await analyzeEvidence({ runs: triple() })).integrity.canonicalSha256); expect(h.size).toBe(1); });
  it('explicit comparison pairs are honoured and ordered as given', async () => {
    const o = officialRuns(); const f = o.find((r) => r.label === 'FAIL')!; const p = o.find((r) => r.label === 'PASS')!; const c = o.find((r) => r.label === 'CONTROL')!;
    const r = await analyzeEvidence({ runs: [spec(f.runId), spec(p.runId), spec(c.runId)] }, { comparisons: [[p.runId, c.runId], [f.runId, c.runId]] });
    expect(r.comparisons.map((x) => [x.base, x.other])).toEqual([[p.runId, c.runId], [f.runId, c.runId]]);
  });
});
