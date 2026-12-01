// G3 consolidated audit R1 · builder side: AUD-03 (references), AUD-04 (output protection), AUD-05 (derivation rules).
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from '../../evidence-core/dist/index.js';
import { CaseBuildError, assertSafeOutDir, buildCase, buildPreparedCases, defaultProtectedRoots, deriveHypotheses, verifyEvidenceReferences, type CaseFile } from '../src/index.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); const EVIDENCE = join(REPO, 'lab/g1/evidence'); const MANIFESTS = join(REPO, 'lab/g1/manifests');
const BATCHES = ['B-20261126T021609Z-fd4b15', 'B-20261126T021859Z-cc8dfd', 'B-20261126T022006Z-5fbf17'];
const tmp: string[] = []; const mkTmp = (): string => { const d = mkdtempSync(join(tmpdir(), 'pd-g3r1-')); tmp.push(d); return d; }; afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });
const cases: CaseFile[] = [];
beforeAll(async () => { for (const b of BATCHES) cases.push((await buildCase({ batchId: b, repetition: 1, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS })).file); });
const listing = (root: string): string[] => readdirSync(root, { recursive: true, withFileTypes: true }).map((e) => join(e.parentPath, e.name).slice(root.length)).sort();

describe('G3-AUD-03 · hypothesis evidence is referenced and verifiable against the original files', () => {
  it('every evidence item of the three cases has navigable events and references that match the ORIGINAL files (line hash, file hash, manifest)', () => {
    for (const c of cases) { const ids = new Set(c.runs.flatMap((r) => r.events.map((e) => e.id))); let n = 0;
      for (const h of c.hypotheses) for (const e of h.evidence) {
        if (e.claim === 'interpretation') { expect(e.eventIds).toEqual([]); expect(e.refs).toEqual([]); continue; } expect(e.claim).toBe('evidence'); expect(e.eventIds.length).toBeGreaterThan(0); expect(e.refs.length).toBeGreaterThan(0); for (const id of e.eventIds) expect(ids.has(id)).toBe(true);
        for (const r of e.refs) { n++; const raw = readFileSync(join(EVIDENCE, r.runId, r.file)); expect(sha256Hex(raw)).toBe(r.fileSha256); expect(sha256Hex(raw.toString('utf8').split('\n')[r.line - 1] as string)).toBe(r.lineSha256);
          const man = JSON.parse(readFileSync(join(MANIFESTS, `${r.runId}.manifest.json`), 'utf8')); expect(man.files.find((f: { path: string }) => f.path === r.file).sha256).toBe(r.fileSha256); }
      } expect(n).toBeGreaterThan(20); }
  });
  it('the audited items now exist with references: h429-cmp, hstale-corr, hstale-clean and the confound/contrast note', () => {
    for (const c of cases) { const all = c.hypotheses.flatMap((h) => h.evidence); for (const prefix of ['h429-cmp', 'hstale-corr', 'hstale-clean']) { const items = all.filter((e) => e.id.startsWith(prefix)); expect(items.length, prefix).toBeGreaterThan(0); for (const e of items) { expect(e.eventIds.length).toBeGreaterThan(0); expect(e.refs.length).toBeGreaterThan(0); } }
      expect(all.filter((e) => e.id.startsWith('hstale-contrast-') && e.claim === 'evidence').length).toBe(1); expect(all.find((e) => e.id === 'hstale-contrast-scope')?.claim).toBe('interpretation'); }
  });
  it('verifyEvidenceReferences rejects missing references, unknown events, wrong lines, wrong files and references on interpretations', () => {
    const c = cases[0]!; const run = (mut: (hs: CaseFile['hypotheses']) => void): void => { const hs = structuredClone(c.hypotheses); mut(hs); verifyEvidenceReferences(hs, c.runs, c.source.runs, EVIDENCE); };
    expect(() => run(() => undefined)).not.toThrow();
    const ev = (hs: CaseFile['hypotheses']) => hs[1]!.evidence.find((e) => e.claim === 'evidence')!;
    for (const [name, m] of [['no refs', (hs: CaseFile['hypotheses']) => { ev(hs).refs = []; }], ['no events', (hs: CaseFile['hypotheses']) => { ev(hs).eventIds = []; }], ['unknown event', (hs: CaseFile['hypotheses']) => { ev(hs).eventIds = ['x#app#1']; }], ['wrong line hash', (hs: CaseFile['hypotheses']) => { ev(hs).refs[0]!.lineSha256 = '0'.repeat(64); }], ['wrong line number', (hs: CaseFile['hypotheses']) => { ev(hs).refs[0]!.line += 1; }], ['wrong file hash', (hs: CaseFile['hypotheses']) => { ev(hs).refs[0]!.fileSha256 = '1'.repeat(64); }], ['unknown file', (hs: CaseFile['hypotheses']) => { ev(hs).refs[0]!.file = 'console.jsonl'; }], ['missing claim', (hs: CaseFile['hypotheses']) => { delete ev(hs).claim; }], ['interpretation with refs', (hs: CaseFile['hypotheses']) => { const i = hs[1]!.evidence.find((e) => e.claim === 'interpretation')!; i.refs = [structuredClone(ev(hs).refs[0]!)]; }]] as const) expect(() => run(m), name).toThrow(CaseBuildError);
  });
});

describe('G3-AUD-05 · hypothesis rules do not turn absence into evidence', () => {
  const base = () => structuredClone(cases[0]!);
  it('a run with no violation is evidence only when its events show the stale response being discarded', () => {
    const c = base(); const clean = deriveHypotheses(c.runs, c.analysis, c.ghost.runs)[1]!.evidence.filter((e) => e.id.startsWith('hstale-clean')); expect(clean.map((e) => e.runId).sort()).toEqual([c.runs[1]!.runId, c.runs[2]!.runId].sort());
    const g = structuredClone(c.ghost.runs); for (const r of g) for (const s of r.steps) { s.applied = true; s.reason = 'current'; } // nothing was discarded: no observation about the stale response
    expect(deriveHypotheses(c.runs, c.analysis, g)[1]!.evidence.filter((e) => e.id.startsWith('hstale-clean'))).toEqual([]);
  });
  it('without any pertinent observation the hypothesis stays inconclusive', () => {
    const c = base(); const a = structuredClone(c.analysis); for (const i of a.invariants) i.violations = []; for (const x of a.comparisons) { x.firstDivergentDecision = null; x.corroboration = null; } const g = structuredClone(c.ghost.runs); for (const r of g) for (const s of r.steps) { s.applied = true; s.overwrite = false; }
    const h = deriveHypotheses(c.runs, a, g)[1]!; expect(h.status).toBe('inconclusive'); expect(h.evidence.filter((e) => e.claim === 'evidence' && e.kind === 'favorable')).toEqual([]);
  });
  it('a non-429 run without violation is a neutral observation, not favorable evidence', () => {
    const c = base(); const h = deriveHypotheses(c.runs, c.analysis, c.ghost.runs)[0]!; const pass = h.evidence.find((e) => e.id === `h429-${c.runs[1]!.runId}`)!; expect(pass.kind).toBe('neutral'); expect(pass.summary).toMatch(/does not discriminate/);
  });
  it('the divergent decision must be the decision that precedes the incorrect transition of the same request', () => {
    const c = base(); expect(deriveHypotheses(c.runs, c.analysis, c.ghost.runs)[1]!.status).toBe('supported');
    const a = structuredClone(c.analysis); const other = c.runs[0]!.events.find((e) => e.type === 'decision' && e.logicalRequest === '2:kiroween')!; for (const x of a.comparisons) if (x.firstDivergentDecision) x.firstDivergentDecision.baseEventId = other.id; // a decision for ANOTHER request
    const h = deriveHypotheses(c.runs, a, c.ghost.runs)[1]!; expect(h.status).toBe('inconclusive'); expect(h.evidence.some((e) => e.id.startsWith('hstale-div'))).toBe(false);
    const b = structuredClone(c.analysis); for (const x of b.comparisons) if (x.firstDivergentDecision) x.firstDivergentDecision.logicalRequest = '2:kiroween'; expect(deriveHypotheses(c.runs, b, c.ghost.runs)[1]!.evidence.some((e) => e.id.startsWith('hstale-div'))).toBe(false);
  });
  it('the recorded G1 contrast (same secondary status, different guard, different outcome) is recognised and kept distinct from the G4 demonstration', () => {
    const c = base(); const h = deriveHypotheses(c.runs, c.analysis, c.ghost.runs)[1]!; const k = h.evidence.find((e) => e.id.startsWith('hstale-contrast-') && e.claim === 'evidence')!; expect(k.summary).toMatch(/same secondary response \(429\)/); expect(k.eventIds).toHaveLength(4); expect(h.verdict).toMatch(/G1/); expect(h.verdict).toMatch(/G4/);
    expect(h.evidence.find((e) => e.id === 'hstale-contrast-scope')!.summary).toMatch(/not the interactive Guard OFF\/OFF?|not the interactive Guard OFF\/ON demonstration of G4/);
  });
  it('without a pair that isolates the guard there is no contrast and the confound is stated as an interpretation', () => {
    const c = base(); const g = structuredClone(c.ghost.runs); for (const r of g) for (const s of r.steps) s.guard = 'OFF'; const h = deriveHypotheses(c.runs, c.analysis, g)[1]!; expect(h.evidence.some((e) => e.id.startsWith('hstale-contrast-') && e.claim === 'evidence')).toBe(false); expect(h.evidence.find((e) => e.id === 'hstale-confound')?.claim).toBe('interpretation');
    const r2 = structuredClone(c.runs); for (const r of r2) if (r.role === 'FAIL') for (const e of r.events) if (e.type === 'secondary.processed') e.fields.status = 200; const k = deriveHypotheses(r2, c.analysis, c.ghost.runs)[1]!.evidence.find((e) => e.id.startsWith('hstale-contrast-') && e.claim === 'evidence'); expect(k?.summary).toMatch(/same secondary response \(200\)/); // the rule follows the data: FAIL and PASS now share status 200
  });
});

describe('G3-AUD-04 · output directory protection (IUI-REQ-005) — temporary environments only', () => {
  let fake: string; let protectedRoots: string[]; let before: string[];
  beforeAll(() => { fake = mkTmp(); for (const d of ['lab/g1/evidence', 'lab/g3/evidence/run', 'packages/evidence-core/src', '.kiro/specs/search-race', '.kiro/specs/first-divergence', '.kiro/steering', 'apps/phantom-web/src', 'apps/phantom-web/public', 'packages/investigation-case-builder/src']) mkdirSync(join(fake, d), { recursive: true }); writeFileSync(join(fake, 'package.json'), '{}'); writeFileSync(join(fake, 'package-lock.json'), '{}'); writeFileSync(join(fake, 'lab/g1/evidence/x.txt'), 'x'); protectedRoots = defaultProtectedRoots(fake); before = listing(fake); });
  const opts = (out: string, extra: object = {}) => ({ evidenceRoot: join(fake, 'lab/g1/evidence'), manifestsDir: join(fake, 'lab/g1/manifests'), batches: [{ batchId: BATCHES[0]!, repetition: 1 }], outDir: out, protectedRoots, ...extra });
  const refuse = async (out: string, re: RegExp | undefined, extra: object = {}) => { await expect(buildPreparedCases(opts(out, extra))).rejects.toThrow(re ?? CaseBuildError); expect(listing(fake)).toEqual(before); };
  it('the default protected roots cover G1, G2, protected specs, steering, root files and existing G3 evidence', () => { const r = defaultProtectedRoots(REPO).map((p) => p.slice(REPO.length + 1)); for (const x of ['lab/g1', 'packages/evidence-core', '.kiro/specs/search-race', '.kiro/specs/first-divergence', '.kiro/steering', 'package.json', 'package-lock.json', 'lab/g3/evidence']) expect(r).toContain(x); });
  it('real paths are classified without touching the disk (pure check, nothing is created)', () => { const d = defaultProtectedRoots(REPO); for (const bad of ['lab/g1/new', 'lab/g1/evidence', 'packages/evidence-core/dist/x', '.kiro/specs/search-race/new', 'lab', 'packages', '.', 'lab/g3/evidence/run-new']) expect(() => assertSafeOutDir(join(REPO, bad), d), bad).toThrow(CaseBuildError); expect(() => assertSafeOutDir(join(tmpdir(), 'pd-never-created-' + process.pid), d)).not.toThrow(); expect(existsSync(join(tmpdir(), 'pd-never-created-' + process.pid))).toBe(false); });
  it('rejects a destination inside or equal to a protected root, nothing is created', async () => {
    for (const p of ['lab/g1/new-dir', 'lab/g1/evidence', 'lab/g1', 'packages/evidence-core/dist', '.kiro/specs/search-race/x', '.kiro/specs/first-divergence', '.kiro/steering/x', 'lab/g3/evidence/run-new', 'apps/phantom-web/src/cases']) await refuse(join(fake, p), /protected path/);
  });
  it('rejects a destination that contains a protected root (ancestors), nothing is created', async () => { for (const p of ['', 'lab', 'packages', 'apps', '.kiro', '.kiro/specs']) await refuse(join(fake, p), /contains a protected path/); });
  it('resolves ".." segments and relative paths before checking', async () => { await refuse(join(fake, 'apps/phantom-web/public/../../../lab/g1/new'), /protected path/); const cwd = process.cwd(); process.chdir(join(fake, 'lab/g1')); try { await refuse('./new-relative', /protected path/); await refuse('../g1/evidence/new', /protected path/); } finally { process.chdir(cwd); } });
  it('follows symbolic links: a link outside that points into a protected root, or to an ancestor, is rejected; dangling links too', async () => {
    const out = mkTmp(); symlinkSync(join(fake, 'lab/g1'), join(out, 'to-g1')); symlinkSync(fake, join(out, 'to-repo')); symlinkSync(join(fake, 'does-not-exist'), join(out, 'dangling'));
    await refuse(join(out, 'to-g1', 'new'), /protected path/); await refuse(join(out, 'to-g1'), /protected path/); await refuse(join(out, 'to-repo'), /contains a protected path/);
    await expect(buildPreparedCases(opts(join(out, 'dangling', 'x')))).rejects.toThrow(CaseBuildError); expect(listing(fake)).toEqual(before); expect(lstatSync(join(out, 'to-g1')).isSymbolicLink()).toBe(true);
  });
  it('rejects the evidence and manifest directories as destinations, a file as destination, and a non-empty directory', async () => {
    await refuse(join(fake, 'lab/g1/evidence/sub'), /protected path/); const d = mkTmp(); writeFileSync(join(d, 'keep'), 'x'); await expect(buildPreparedCases(opts(d))).rejects.toThrow(/non-empty/); expect(readdirSync(d)).toEqual(['keep']); const f = join(d, 'afile'); writeFileSync(f, 'x'); await expect(buildPreparedCases(opts(f))).rejects.toThrow(/not a directory/);
  });
  it('rejects empty or non-string destinations', async () => { for (const bad of ['', '   ']) await expect(buildPreparedCases(opts(bad))).rejects.toThrow(/non-empty path/); expect(listing(fake)).toEqual(before); });
});

describe('G3-AUD-04 · allowed destinations and partial writes', () => {
  const real = (out: string, extra: object = {}) => ({ evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS, batches: [{ batchId: BATCHES[0]!, repetition: 1 }], outDir: out, protectedRoots: defaultProtectedRoots(mkTmp()), ...extra });
  it('writes a complete set to a new external directory, and over an existing EMPTY directory', async () => {
    const d = mkTmp(); const out = join(d, 'a', 'b'); const idx = await buildPreparedCases(real(out)); expect(readdirSync(out).sort()).toEqual(['B-20261126T021609Z-fd4b15.r1.case.json', 'index.json']); expect(listing(d).some((p) => p.includes('.pd-incomplete-'))).toBe(false); expect(idx.cases).toHaveLength(1);
    const empty = join(d, 'empty'); mkdirSync(empty); await buildPreparedCases(real(empty)); expect(readdirSync(empty)).toContain('index.json');
  });
  it('a failure before publishing leaves NO target directory and marks the partial output as incomplete', async () => {
    const d = mkTmp(); const out = join(d, 'cases'); await expect(buildPreparedCases(real(out, { beforePublish: () => { throw new Error('simulated interruption'); } }))).rejects.toThrow(/did not complete/);
    expect(existsSync(out)).toBe(false); const partial = readdirSync(d).filter((n) => n.startsWith('.pd-incomplete-')); expect(partial).toHaveLength(1); expect(readdirSync(join(d, partial[0]!))).toEqual(expect.arrayContaining(['INCOMPLETE.txt', 'index.json'])); expect(readFileSync(join(d, partial[0]!, 'INCOMPLETE.txt'), 'utf8')).toMatch(/INCOMPLETE generation.*simulated interruption/s);
    await expect(buildPreparedCases(real(out))).resolves.toBeTruthy(); expect(existsSync(join(out, 'index.json'))).toBe(true); // a later complete run is independent of the marked partial output
  });
  it('an invalid case aborts before anything is written (no target, no staging)', async () => {
    const d = mkTmp(); await expect(buildPreparedCases(real(join(d, 'out'), { batches: [{ batchId: BATCHES[0]!, repetition: 99 }] }))).rejects.toThrow(/no FAIL#99/); expect(readdirSync(d)).toEqual([]);
  });
});
