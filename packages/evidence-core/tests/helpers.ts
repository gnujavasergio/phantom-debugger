// Test helpers. Official G1 evidence is only READ; altered data lives in scratch copies under the OS tmp dir.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { RunSpec } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const PKG = resolve(here, '..');
export const REPO = resolve(PKG, '..', '..');
export const LAB = join(REPO, 'lab', 'g1');
export const EVIDENCE = join(LAB, 'evidence');
export const MANIFESTS = join(LAB, 'manifests');
export const OFFICIAL_BATCHES = ['B-20261126T021609Z-fd4b15', 'B-20261126T021859Z-cc8dfd', 'B-20261126T022006Z-5fbf17'] as const;
export const sha = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex');

export interface OfficialRun { runId: string; label: 'FAIL' | 'PASS' | 'CONTROL'; batch: string; profile: string }
export function officialRuns(): OfficialRun[] {
  const out: OfficialRun[] = [];
  for (const b of OFFICIAL_BATCHES) {
    const j = JSON.parse(readFileSync(join(MANIFESTS, 'batches', `${b}.batch.json`), 'utf8')) as { runs: { key: string; runId: string; profile: string }[] };
    for (const r of j.runs) out.push({ runId: r.runId, label: r.key.split('#')[0] as OfficialRun['label'], batch: b, profile: r.profile });
  }
  return out;
}
export const spec = (runId: string, label?: string): RunSpec => ({ runId, evidenceRoot: EVIDENCE, manifestsDir: MANIFESTS, ...(label ? { label } : {}) });
export function firstOfficial(label: OfficialRun['label'], n = 0): OfficialRun { const l = officialRuns().filter((r) => r.label === label); return l[n] as OfficialRun; }
export const triple = (): RunSpec[] => (['FAIL', 'PASS', 'CONTROL'] as const).map((l) => spec(firstOfficial(l).runId, l));

export type Files = Record<string, string>;
const LOGS = ['app-events.jsonl', 'state-commits.jsonl', 'server-events.jsonl', 'network.jsonl', 'harness-events.jsonl', 'metadata.start.json'];
/** Copies ONE official run to a scratch directory, applies `mutate`, and (optionally) re-seals the copy. */
export function scratch(runId: string, mutate: (f: Files) => void, opts: { reseal: boolean; newRunId?: string }): { spec: RunSpec; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'pd-g2-')); const id = opts.newRunId ?? runId; const rd = join(dir, 'evidence', id); mkdirSync(rd, { recursive: true }); mkdirSync(join(dir, 'manifests'), { recursive: true });
  const f: Files = {}; for (const n of LOGS) { const p = join(EVIDENCE, runId, n); if (existsSync(p)) f[n] = readFileSync(p, 'utf8'); }
  if (opts.newRunId) for (const n of Object.keys(f)) f[n] = (f[n] as string).split(runId).join(opts.newRunId);
  mutate(f);
  for (const [n, t] of Object.entries(f)) if (t !== null && t !== undefined) writeFileSync(join(rd, n), t);
  const oldManifest = JSON.parse(readFileSync(join(MANIFESTS, `${runId}.manifest.json`), 'utf8')) as { files: { path: string; size: number; sha256: string }[] } & Record<string, unknown>;
  if (!opts.reseal) { // keep the ORIGINAL manifest and receipt: altered bytes must then be detected
    cpSync(join(MANIFESTS, `${runId}.manifest.json`), join(dir, 'manifests', `${runId}.manifest.json`)); cpSync(join(MANIFESTS, `${runId}.seal.json`), join(dir, 'manifests', `${runId}.seal.json`));
    return { spec: { runId, evidenceRoot: join(dir, 'evidence'), manifestsDir: join(dir, 'manifests') }, dir };
  }
  const files = Object.entries(f).filter(([, t]) => typeof t === 'string').map(([n, t]) => ({ path: n, size: Buffer.byteLength(t), sha256: sha(t) })).sort((a, b) => a.path.localeCompare(b.path));
  const manifest = { ...oldManifest, runId: id, files }; const mText = JSON.stringify(manifest, null, 2) + '\n';
  writeFileSync(join(dir, 'manifests', `${id}.manifest.json`), mText);
  const receipt = { schemaVersion: 'sr.seal/1', runId: id, manifestPath: `${id}.manifest.json`, manifestSha256: sha(mText), manifestSize: Buffer.byteLength(mText), state: 'sealed' };
  writeFileSync(join(dir, 'manifests', `${id}.seal.json`), JSON.stringify(receipt, null, 2) + '\n');
  return { spec: { runId: id, evidenceRoot: join(dir, 'evidence'), manifestsDir: join(dir, 'manifests') }, dir };
}
export const lines = (t: string): string[] => t.split('\n').filter((l) => l.length > 0);
export const edit = (t: string, fn: (rows: Record<string, any>[]) => Record<string, any>[] | void): string => { const rows = lines(t).map((l) => JSON.parse(l) as Record<string, any>); const r = fn(rows) ?? rows; return r.map((x) => JSON.stringify(x)).join('\n') + '\n'; };
/** Mutates app-events and the identical state-commits lines together, so the two files stay consistent. */
export function editApp(f: Files, fn: (rows: Record<string, any>[]) => Record<string, any>[] | void): void {
  f['app-events.jsonl'] = edit(f['app-events.jsonl'] as string, fn);
  const commitSeqs = new Set(lines(f['app-events.jsonl']).map((l) => JSON.parse(l) as Record<string, any>).filter((r) => r['type'] === 'state.commit').map((r) => r['seq'] as number));
  const byseq = new Map(lines(f['app-events.jsonl']).map((l) => { const r = JSON.parse(l) as Record<string, any>; return [r['seq'] as number, l] as const; }));
  f['state-commits.jsonl'] = [...commitSeqs].sort((a, b) => a - b).map((s) => byseq.get(s) as string).join('\n') + '\n';
}
