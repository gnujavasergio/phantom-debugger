import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canonicalJson, sha256Hex } from '../../evidence-core/dist/index.js';
import { CASE_SCHEMA, CaseBuildError, buildCase, buildPreparedCases, checkCaseIntegrity, deriveHypotheses, parseFinalState, type CaseFile } from '../src/index.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); const EVIDENCE = join(REPO, 'lab/g1/evidence'); const MANIFESTS = join(REPO, 'lab/g1/manifests');
const BATCHES = ['B-20261126T021609Z-fd4b15', 'B-20261126T021859Z-cc8dfd', 'B-20261126T022006Z-5fbf17'];
const tmp: string[] = []; afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });
let first: { file: CaseFile; text: string };
beforeAll(async () => { first = await buildCase({ batchId: BATCHES[0]!, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS }); });

describe('case generation from authentic evidence (IUI-REQ-001..003)', () => {
  it('builds a verified, sealed pd.case/1 for each of the three official batches', async () => {
    for (const b of BATCHES) { const { file } = await buildCase({ batchId: b, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS }); expect(file.schema).toBe(CASE_SCHEMA); expect(file.verification.ok).toBe(true); expect(file.analysis.status).toBe('analyzed'); expect(checkCaseIntegrity(file)).toEqual([]); expect(file.source.batch).toBe(b); }
  });
  it('contains the canonical events of every run, the alignments and the references (G2-OBS-02)', () => {
    const f = first.file; expect(f.runs.map((r) => r.role)).toEqual(['FAIL', 'PASS', 'CONTROL']); expect(f.runs.map((r) => r.events.length)).toEqual([13, 12, 12]);
    for (const r of f.runs) for (const e of r.events) { expect(e.prov.lineSha256).toMatch(/^[0-9a-f]{64}$/); expect(e.prov.fileSha256).toMatch(/^[0-9a-f]{64}$/); }
    expect(f.analysis.alignments).toHaveLength(3); expect(f.analysis.comparisons).toHaveLength(3); expect(f.verification.comparisons).toHaveLength(3);
  });
  it('the written text is the canonical JSON of the file, and its hash is the document hash recorded in integrity', () => {
    expect(first.text).toBe(canonicalJson(first.file)); const { integrity, ...rest } = first.file; expect(integrity.canonicalSha256).toBe(sha256Hex(canonicalJson(rest))); expect(integrity.note).toMatch(/not a digital signature/);
  });
  it('the first incorrect transition and the first divergent decision are the G2 findings, not constants', () => {
    const f = first.file; const fail = f.runs[0]!; const t = f.analysis.firstIncorrectTransitions[fail.runId]!; expect(t).toMatchObject({ seq: 12, commitSeq: 2, issueSeq: 1, latest: 2, logicalRequest: '1:kiro' });
    expect(f.analysis.comparisons[0]!.firstDivergentDecision).toMatchObject({ logicalRequest: '1:kiro', outcome: { base: 'accepted', other: 'rejected' } });
    expect(f.analysis.comparisons[2]!.firstDivergentDecision).toBeNull(); // PASS vs CONTROL
  });
  it('is reproducible: two builds give the same bytes', async () => { const b = await buildCase({ batchId: BATCHES[0]!, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS }); expect(b.text).toBe(first.text); });
});

describe('Ghost DOM data (IUI-REQ-004, 030, 031)', () => {
  it('FAIL: B applied correctly, then A overwrites (guard OFF); PASS/CONTROL: A discarded (guard ON)', () => {
    const g = first.file.ghost.runs; const [fail, pass, control] = g as [typeof g[0], typeof g[0], typeof g[0]];
    expect(fail.steps.map((s) => [s.logicalRequest, s.applied, s.correct, s.overwrite, s.guard])).toEqual([['2:kiroween', true, true, false, 'OFF'], ['1:kiro', true, false, true, 'OFF']]);
    expect(fail.steps[1]).toMatchObject({ activeQuery: 'kiroween', committedQuery: 'kiro', before: { term: 'kiroween', version: 1 }, after: { term: 'kiro', version: 2 }, decision: 'accepted' });
    for (const r of [pass, control]) { expect(r.steps.map((s) => [s.logicalRequest, s.applied, s.correct, s.guard])).toEqual([['2:kiroween', true, true, 'ON'], ['1:kiro', false, true, 'ON']]); expect(r.steps[1]!.after.term).toBe('kiroween'); expect(r.steps[1]!.decision).toBe('rejected'); }
  });
  it('the final DOM state equals the sealed dom/final-state.json of each run (typed data only, no HTML)', () => {
    for (const r of first.file.ghost.runs) { const raw = JSON.parse(readFileSync(join(EVIDENCE, r.runId, 'dom/final-state.json'), 'utf8')).results; expect(r.final).toEqual({ term: raw.term, itemIds: raw.itemIds, commitSeq: raw.commitSeq, renderSeq: raw.renderSeq, requestId: raw.requestId, secondaryShown: raw.secondaryShown, regionSha256: raw.regionSha256 }); }
    expect(first.text).not.toMatch(/regionHtml|<section|<li /);
  });
  it('rejects a malformed final state', () => {
    const ok = JSON.stringify({ results: { term: 'a', itemIds: ['x'], commitSeq: 1, renderSeq: 2, requestId: 'rq-1', secondaryShown: '200', regionSha256: 'h' } }); expect(parseFinalState(ok).itemIds).toEqual(['x']);
    for (const bad of ['{', 'null', '{}', ok.replace('["x"]', '[1]'), ok.replace('"commitSeq":1', '"commitSeq":"1"'), ok.replace('"term":"a"', '"term":null')]) expect(() => parseFinalState(bad)).toThrow(CaseBuildError);
  });
});

describe('hypotheses are derived from the data (IUI-REQ-007, 041, 042)', () => {
  it('real case: HTTP 429 is not sufficient (CONTROL has 429 and keeps INV-1); stale A is supported and observational', () => {
    const [h429, hs] = first.file.hypotheses as [typeof first.file.hypotheses[0], typeof first.file.hypotheses[0]];
    expect(h429.status).toBe('not-sufficient'); expect(h429.verdict).toMatch(/does not show that a 429 can never cause errors/); expect(h429.evidence.some((e) => e.kind === 'contradictory' && e.runId === first.file.runs[2]!.runId)).toBe(true);
    expect(hs.status).toBe('supported'); expect(hs.verdict).toMatch(/G4/); expect(hs.evidence.some((e) => e.claim === 'interpretation' && /not the interactive Guard OFF\/ON demonstration of G4/.test(e.summary))).toBe(true); expect(hs.evidence.some((e) => /Recorded contrast/.test(e.summary))).toBe(true);
    for (const e of [...h429.evidence, ...hs.evidence]) for (const r of e.refs) expect(r.lineSha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it('altering the data changes the verdicts: no 429 in any run => not-tested; no violation => stale A inconclusive; 429 only with violation => inconclusive', () => {
    const f = structuredClone(first.file); const ghost = f.ghost.runs;
    const no429 = structuredClone(f.runs); for (const r of no429) for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = 200; expect(deriveHypotheses(no429, f.analysis, ghost)[0]!.status).toBe('not-tested');
    const clean = structuredClone(f.analysis); for (const i of clean.invariants) i.violations = []; for (const c of clean.comparisons) { c.firstDivergentDecision = null; c.corroboration = null; } expect(deriveHypotheses(f.runs, clean, ghost)[1]!.status).toBe('inconclusive');
    const only = structuredClone(f.runs); for (const r of only) if (r.role !== 'FAIL') for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = 200; expect(deriveHypotheses(only, f.analysis, ghost)[0]!.status).toBe('inconclusive');
    const necessary = structuredClone(f.runs); for (const r of necessary) for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = r.role === 'FAIL' ? 200 : 429; expect(deriveHypotheses(necessary, f.analysis, ghost)[0]!.status).toBe('not-sufficient');
    const nec2 = structuredClone(f.runs); for (const r of nec2) for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = r.role === 'FAIL' ? 200 : 200; expect(deriveHypotheses(nec2, f.analysis, ghost)[0]!.status).toBe('not-tested');
    const notNec = structuredClone(f.runs); for (const r of notNec) for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = r.role === 'CONTROL' ? 429 : 200; // CONTROL clean with 429 => not sufficient, FAIL violated with 200 => also not necessary
    const h = deriveHypotheses(notNec, f.analysis, ghost)[0]!; expect(h.status).toBe('not-sufficient'); expect(h.verdict).toMatch(/not necessary/);
  });
});

describe('integrity and refusals (IUI-REQ-003, 005)', () => {
  it('any edit of a section breaks the hashes; a section edit that is re-sealed differs in the document hash', () => {
    const f = structuredClone(first.file); f.hypotheses[0]!.status = 'supported'; expect(checkCaseIntegrity(f)).toEqual(expect.arrayContaining(['section hypotheses hash differs', 'document hash differs']));
    const g = structuredClone(first.file); g.title = 'x'; expect(checkCaseIntegrity(g).length).toBeGreaterThan(0); const h = structuredClone(first.file); h.integrity.canonicalSha256 = '0'.repeat(64); expect(checkCaseIntegrity(h)).toEqual(['document hash differs']);
  });
  it('refuses to write into a non-empty directory and writes only into a new one', async () => {
    const d = mkdtempSync(join(tmpdir(), 'pd-g3-')); tmp.push(d); writeFileSync(join(d, 'keep.txt'), 'x');
    await expect(buildPreparedCases({ evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS, batches: [{ batchId: BATCHES[0]!, repetition: 1 }], outDir: d })).rejects.toThrow(/non-empty/); expect(readdirSync(d)).toEqual(['keep.txt']);
    const out = join(d, 'new'); const idx = await buildPreparedCases({ evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS, batches: [{ batchId: BATCHES[0]!, repetition: 1 }], outDir: out });
    expect(readdirSync(out).sort()).toEqual(['B-20261126T021609Z-fd4b15.r1.case.json', 'index.json']); expect(idx.cases[0]!.sha256).toBe(sha256Hex(readFileSync(join(out, idx.cases[0]!.file), 'utf8')));
  });
  it('unsafe batch ids, missing batches and repetitions are refused', async () => {
    for (const b of ['../x', 'a/b', '']) await expect(buildCase({ batchId: b, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS })).rejects.toThrow(CaseBuildError);
    await expect(buildCase({ batchId: 'B-nope', repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS })).rejects.toThrow(/not found/); await expect(buildCase({ batchId: BATCHES[0]!, repetition: 99, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS })).rejects.toThrow(/no FAIL#99/);
  });
  it('a final-state.json that does not match the sealed manifest aborts the build (copy of one triple, original untouched)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'pd-g3-')); tmp.push(d); const ev = join(d, 'evidence'); mkdirSync(ev);
    for (const r of first.file.runs) cpSync(join(EVIDENCE, r.runId), join(ev, r.runId), { recursive: true });
    await expect(buildCase({ batchId: BATCHES[0]!, repetition: 1, evidenceRoot: ev, manifestsDir: MANIFESTS })).resolves.toBeTruthy(); // control: the copy builds
    const p = join(ev, first.file.runs[0]!.runId, 'dom/final-state.json'); writeFileSync(p, readFileSync(p, 'utf8').replace('"kiro"', '"kirX"'));
    await expect(buildCase({ batchId: BATCHES[0]!, repetition: 1, evidenceRoot: ev, manifestsDir: MANIFESTS })).rejects.toThrow(CaseBuildError);
  });
  it('altered evidence aborts the build and produces no case (an event file edited after sealing)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'pd-g3-')); tmp.push(d); const ev = join(d, 'evidence'); mkdirSync(ev);
    for (const r of first.file.runs) cpSync(join(EVIDENCE, r.runId), join(ev, r.runId), { recursive: true });
    const p = join(ev, first.file.runs[1]!.runId, 'app-events.jsonl'); writeFileSync(p, readFileSync(p, 'utf8').replace('"accepted"', '"acceptex"'));
    await expect(buildCase({ batchId: BATCHES[0]!, repetition: 1, evidenceRoot: ev, manifestsDir: MANIFESTS })).rejects.toThrow(/validation errors/);
  });
  it('the builder never writes under lab/ or evidence-core (source check)', () => {
    const src = readFileSync(join(REPO, 'packages/investigation-case-builder/src/build.ts'), 'utf8'); const writes = [...src.matchAll(/writeFileSync\(([^;]+);/g)].map((m) => m[1] as string); expect(writes).toHaveLength(3); for (const w of writes) expect(w.startsWith('join(staging')).toBe(true); expect(src).toMatch(/renameSync\(staging, out\)/); expect(src).not.toMatch(/rmSync|unlinkSync|appendFileSync/); expect((src.match(/renameSync\(/g) ?? []).length).toBe(1);
  });
});
