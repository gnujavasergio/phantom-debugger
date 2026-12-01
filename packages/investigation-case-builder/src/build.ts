import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeEvidence, canonicalJson, importEvidenceSet, normalizeRuns, sha256Hex, verifyResult, type CanonicalRun, type RunSpec } from '../../evidence-core/dist/index.js';
import { CASE_SCHEMA, ROLES, type CaseFile, type CaseIndex, type CaseRun, type FinalState, type Hypothesis, type Role, type SourceRun } from './contract.js';
import { deriveHypotheses, ghostRun } from './derive.js';
import { sealCase } from './integrity.js';

export const BUILDER = { name: '@phantom-debugger/investigation-case-builder', version: '0.2.0' } as const;
const SAFE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string' && v !== '';
const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

export interface BuildSpec { batchId: string; repetition: number; evidenceRoot: string; manifestsDir: string; title?: string }
export class CaseBuildError extends Error { constructor(message: string, readonly detail: string[] = []) { super(message); this.name = 'CaseBuildError'; } }

/** Validates dom/final-state.json by type (never trusts its shape); only typed data survives, HTML is dropped (IUI-REQ-004). */
export function parseFinalState(text: string): FinalState {
  let j: unknown; try { j = JSON.parse(text); } catch { throw new CaseBuildError('final-state.json is not valid JSON'); }
  const r = isObj(j) ? j['results'] : null;
  if (!isObj(r) || !str(r['term']) || !Array.isArray(r['itemIds']) || !r['itemIds'].every((x) => typeof x === 'string') || !int(r['commitSeq']) || !int(r['renderSeq']) || !str(r['requestId']) || !str(r['secondaryShown']) || !str(r['regionSha256'])) throw new CaseBuildError('final-state.json does not have the expected typed results');
  return { term: r['term'], itemIds: [...(r['itemIds'] as string[])], commitSeq: r['commitSeq'], renderSeq: r['renderSeq'], requestId: r['requestId'], secondaryShown: r['secondaryShown'], regionSha256: r['regionSha256'] };
}

function batchRuns(spec: BuildSpec): { role: Role; runId: string; profile: string }[] {
  if (!SAFE.test(spec.batchId)) throw new CaseBuildError('unsafe batch id');
  const p = join(spec.manifestsDir, 'batches', `${spec.batchId}.batch.json`); if (!existsSync(p)) throw new CaseBuildError(`batch record not found: ${spec.batchId}`);
  const j = JSON.parse(readFileSync(p, 'utf8')) as { runs?: { key?: unknown; runId?: unknown; profile?: unknown }[] }; if (!Array.isArray(j.runs)) throw new CaseBuildError('batch record without runs');
  return ROLES.map((role) => {
    const r = j.runs!.find((x) => x.key === `${role}#${spec.repetition}`); if (!r || !str(r.runId) || !SAFE.test(r.runId)) throw new CaseBuildError(`the batch has no ${role}#${spec.repetition}`);
    return { role, runId: r.runId, profile: str(r.profile) ? r.profile : role };
  });
}

/** Builds one verified case file from authentic G1 evidence using the G2 engine (IUI-REQ-001..007). Nothing is written here. */
export async function buildCase(spec: BuildSpec): Promise<{ file: CaseFile; text: string }> {
  const picks = batchRuns(spec); const specs: RunSpec[] = picks.map((p) => ({ runId: p.runId, evidenceRoot: spec.evidenceRoot, manifestsDir: spec.manifestsDir, label: p.role }));
  const set = { runs: specs }; const comparisons: [string, string][] = [[picks[0]!.runId, picks[1]!.runId], [picks[0]!.runId, picks[2]!.runId], [picks[1]!.runId, picks[2]!.runId]];
  const imported = await importEvidenceSet(set); const errs = imported.issues.filter((i) => i.severity === 'error');
  if (errs.length) throw new CaseBuildError('the evidence has validation errors; no case is built', errs.slice(0, 5).map((e) => `${e.code}: ${e.message}`));
  const analysis = await analyzeEvidence(set, { comparisons });
  if (analysis.status !== 'analyzed') throw new CaseBuildError('the analysis was rejected; no case is built', analysis.issues.filter((i) => i.severity === 'error').slice(0, 5).map((e) => e.message));
  const verification = verifyResult(analysis, set, { comparisons });
  if (!verification.ok) throw new CaseBuildError('the independent verifier did not vouch for the analysis; no case is built', verification.discrepancies.slice(0, 5));
  const canonical: CanonicalRun[] = normalizeRuns(imported); const runs: CaseRun[] = []; const source: SourceRun[] = []; const ghost = [];
  for (let k = 0; k < picks.length; k++) {
    const p = picks[k]!; const c = canonical[k]!; const input = analysis.inputs.find((i) => i.runId === p.runId)!;
    const runDir = join(spec.evidenceRoot, p.runId);
    const manifest = JSON.parse(readFileSync(join(spec.manifestsDir, `${p.runId}.manifest.json`), 'utf8')) as { files?: { path?: string; sha256?: string }[] };
    const fsPath = join(runDir, 'dom', 'final-state.json'); const bytes = readFileSync(fsPath); const sha = sha256Hex(bytes); const entry = manifest.files?.find((f) => f.path === 'dom/final-state.json');
    if (!entry || entry.sha256 !== sha) throw new CaseBuildError(`dom/final-state.json of ${p.runId} does not match the sealed manifest`);
    const final = parseFinalState(bytes.toString('utf8'));
    const rawGuards = new Map<string, string>(); for (const line of readFileSync(join(runDir, 'app-events.jsonl'), 'utf8').split('\n')) { if (!line) continue; const e = JSON.parse(line) as { type?: string; seq?: number; data?: { guard?: unknown } }; if (e.type === 'decision' && typeof e.data?.guard === 'string') rawGuards.set(`${p.runId}#app#${e.seq}`, e.data.guard); }
    const run: CaseRun = { runId: p.runId, role: p.role, profile: c.profile, events: c.events }; runs.push(run);
    const findings = analysis.invariants.find((i) => i.runId === p.runId && i.invariantId === 'INV-1')?.violations ?? [];
    ghost.push(ghostRun(run, c, findings, rawGuards, final));
    source.push({ role: p.role, runId: p.runId, receiptSha256: input.receiptSha256, manifestSha256: input.manifestSha256, files: input.files.map((f) => ({ path: f.path, sha256: f.sha256, size: f.size })), finalState: { path: 'dom/final-state.json', sha256: sha } });
  }
  const hypotheses = deriveHypotheses(runs, analysis, ghost); verifyEvidenceReferences(hypotheses, runs, source, spec.evidenceRoot);
  const body: Omit<CaseFile, 'integrity'> = {
    schema: CASE_SCHEMA, caseId: `${spec.batchId}.r${spec.repetition}`, title: spec.title ?? `SearchRace · ${spec.batchId} · repetición ${spec.repetition}`, builder: { ...BUILDER },
    source: { batch: spec.batchId, repetition: spec.repetition, runs: source, note: 'Raw G1 files are not copied here: they are referenced by run id, file, line and SHA-256. They were read in place and verified through the sealed manifests at generation time.' },
    analysis, verification: { performedBy: 'evidence-core verifyResult (independent verifier of G2)', moment: 'generation', ok: verification.ok, checks: verification.checks, discrepancies: verification.discrepancies, comparisons },
    runs, ghost: { runs: ghost }, hypotheses,
    limits: { statement: analysis.limits.statement, doesNotShow: [...analysis.limits.doesNotShow], notes: [
      'The comparison is observational and limited to the recorded runs. Runs that differ in the guard setting are a contrast already recorded in G1; the interactive Guard OFF/ON demonstration belongs to G4.',
      'HTTP 429 is evaluated only under the conditions of these runs. This case does not show that a 429 can never cause errors.',
      'Verification of the raw files happened when this case was generated. From a browser only the hashes of this case file can be recomputed.',
      'SHA-256 hashes verify integrity only. They are not digital signatures and do not prove authorship or time.',
      'Ghost DOM compares the SearchRace state (query and result ids). It is not a universal DOM comparison.'] },
  };
  const file = sealCase(body); return { file, text: canonicalJson(file) };
}

/** IUI-REQ-043 (G3-AUD-03): every evidence item is navigable and its references are real lines of the original files (hashes recomputed here from the raw files, read-only). */
export function verifyEvidenceReferences(hyps: readonly Hypothesis[], runs: readonly CaseRun[], source: readonly SourceRun[], evidenceRoot: string): void {
  const ids = new Set(runs.flatMap((r) => r.events.map((e) => e.id))); const cache = new Map<string, { sha: string; lines: string[] }>(); const bad: string[] = [];
  for (const h of hyps) for (const e of h.evidence) {
    if (e.claim === 'interpretation') { if (e.eventIds.length || e.refs.length) bad.push(`${h.id}/${e.id}: an interpretation must not carry references`); continue; }
    if (e.claim !== 'evidence') bad.push(`${h.id}/${e.id}: missing claim`);
    if (e.eventIds.length === 0) bad.push(`${h.id}/${e.id}: no event ids`); if (e.refs.length === 0) bad.push(`${h.id}/${e.id}: no references`);
    for (const id of e.eventIds) if (!ids.has(id)) bad.push(`${h.id}/${e.id}: event ${id} does not exist`);
    for (const r of e.refs) {
      const src = source.find((x) => x.runId === r.runId); const file = src?.files.find((f) => f.path === r.file); if (!src || !file || file.sha256 !== r.fileSha256) { bad.push(`${h.id}/${e.id}: reference ${r.runId}/${r.file} does not match the sealed file list`); continue; }
      const k = `${r.runId}/${r.file}`; let c = cache.get(k); if (!c) { const t = readFileSync(join(evidenceRoot, r.runId, r.file)); c = { sha: sha256Hex(t), lines: t.toString('utf8').split('\n') }; cache.set(k, c); }
      if (c.sha !== r.fileSha256 || c.lines[r.line - 1] === undefined || sha256Hex(c.lines[r.line - 1] as string) !== r.lineSha256) bad.push(`${h.id}/${e.id}: ${r.file}:${r.line} does not match the original file`);
    }
  }
  if (bad.length) throw new CaseBuildError('hypothesis evidence is not verifiable; no case is built', bad.slice(0, 8));
}

// ---- output directory protection (IUI-REQ-005, G3-AUD-04)
const HERE = dirname(fileURLToPath(import.meta.url)); const REPO = resolve(HERE, '..', '..', '..');
/** Paths the builder must never write into, over, or above (frozen G1/G2, protected specs, root files, existing G3 evidence and sources). */
export function defaultProtectedRoots(repo: string = REPO): string[] {
  return ['lab/g1', 'packages/evidence-core', '.kiro/specs/search-race', '.kiro/specs/first-divergence', '.kiro/specs/investigation-ui', '.kiro/steering', 'package.json', 'package-lock.json', 'lab/g3/evidence', 'lab/g3/manifests', 'lab/g3/scripts', 'packages/investigation-case-builder/src', 'packages/investigation-case-builder/tests', 'apps/phantom-web/src', 'apps/phantom-web/e2e', 'apps/phantom-web/tests'].map((p) => join(repo, p));
}
/** Absolute path with symbolic links resolved for the part that exists; a dangling link is refused. */
export function realResolve(p: string): string {
  let cur = resolve(p); const rest: string[] = [];
  for (;;) { let st; try { st = lstatSync(cur); } catch { st = null; }
    if (st) { if (st.isSymbolicLink()) { try { return join(realpathSync(cur), ...rest); } catch { throw new CaseBuildError(`the path goes through a dangling symbolic link: ${cur}`); } } return join(realpathSync(cur), ...rest); }
    const parent = dirname(cur); if (parent === cur) return join(cur, ...rest); rest.unshift(basename(cur)); cur = parent; }
}
export function assertSafeOutDir(outDir: string, protectedRoots: readonly string[], extraReadOnly: readonly string[] = []): string {
  if (typeof outDir !== 'string' || outDir.trim() === '') throw new CaseBuildError('the output directory must be a non-empty path');
  const out = realResolve(outDir); const roots = [...protectedRoots, ...extraReadOnly].map((r) => realResolve(r));
  for (const r of roots) { if (out === r || out.startsWith(r + sep)) throw new CaseBuildError(`refusing to write inside a protected path: ${r}`); if (r.startsWith(out + sep)) throw new CaseBuildError(`refusing to write into a directory that contains a protected path: ${r}`); }
  if (existsSync(out) && !lstatSync(out).isDirectory()) throw new CaseBuildError(`the output path exists and is not a directory: ${out}`);
  if (existsSync(out) && readdirSync(out).length > 0) throw new CaseBuildError(`refusing to write into a non-empty directory: ${outDir}`);
  return out;
}

/** Writes the prepared cases to a NEW directory: it refuses a non-empty output (evidence policy 8). */
export interface PreparedOptions { evidenceRoot: string; manifestsDir: string; batches: { batchId: string; repetition: number }[]; outDir: string; protectedRoots?: readonly string[]; /** test hook: runs after every file is written and before the directory is published */ beforePublish?: () => void }
export async function buildPreparedCases(opts: PreparedOptions): Promise<CaseIndex> {
  // 1. the destination is validated BEFORE anything is built or created
  const out = assertSafeOutDir(opts.outDir, opts.protectedRoots ?? defaultProtectedRoots(), [opts.evidenceRoot, opts.manifestsDir]);
  // 2. everything is built in memory first: an invalid case aborts with nothing on disk
  const built = []; for (const b of opts.batches) built.push(await buildCase({ ...b, evidenceRoot: opts.evidenceRoot, manifestsDir: opts.manifestsDir }));
  // 3. files go to a hidden staging directory next to the target; only a complete set (index last) is published by one rename
  const parent = dirname(out); mkdirSync(parent, { recursive: true }); const staging = mkdtempSync(join(parent, '.pd-incomplete-'));
  try {
    const cases = [];
    for (const { file, text } of built) { const name = `${file.caseId}.case.json`; writeFileSync(join(staging, name), text, { flag: 'wx' }); cases.push({ caseId: file.caseId, title: file.title, file: name, bytes: Buffer.byteLength(text), sha256: sha256Hex(text), batch: file.source.batch, repetition: file.source.repetition }); }
    const index: CaseIndex = { schema: 'pd.case-index/1', cases, note: 'SHA-256 of each case file as written. Integrity only; not a signature.' };
    writeFileSync(join(staging, 'index.json'), canonicalJson(index), { flag: 'wx' }); opts.beforePublish?.();
    renameSync(staging, out); return index;
  } catch (e) {
    try { writeFileSync(join(staging, 'INCOMPLETE.txt'), `This directory is an INCOMPLETE generation and must not be used as a case set.\nReason: ${(e as Error).message}\n`, { flag: 'wx' }); } catch { /* the staging directory itself is the marker */ }
    throw new CaseBuildError(`generation did not complete; the partial output stays marked as incomplete at ${staging}`, [(e as Error).message]);
  }
}
