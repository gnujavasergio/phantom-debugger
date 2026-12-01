import type { CanonicalEvent, FileSource, IntegrityRecord, Provenance } from '../contracts/types.js';
import { sha256Hex } from '../util/hash.js';
import type { ValidEvent } from '../validation/envelope.js';
import { join } from 'node:path';

/** Builds the provenance of one validated line (FD-REQ-012). The file hash is the one that was verified against the manifest at ingestion. */
export function buildProvenance(runId: string, ev: ValidEvent, integrity: IntegrityRecord): Provenance {
  const f = integrity.files.find((x) => x.path === ev.file);
  return { runId, source: ev.file === 'state-commits.jsonl' ? 'state-commits' : ev.source, file: ev.file, line: ev.line, lineSha256: ev.lineSha256, fileSha256: f ? f.sha256 : '', manifestSha256: integrity.manifestSha256, receiptSha256: integrity.receiptSha256 };
}

export interface ProvenanceCheck { ok: boolean; problems: string[]; checked: number }
/** Resolves provenance records against the files on disk: the file hash, the line number and the line hash must all match (FD-REQ-012, 013). */
export async function checkProvenance(provs: readonly Provenance[], evidenceRoot: (runId: string) => string, source: FileSource): Promise<ProvenanceCheck> {
  const problems: string[] = []; const cache = new Map<string, { sha: string; lines: string[] } | null>();
  for (const p of provs) {
    const path = join(evidenceRoot(p.runId), p.file); let entry = cache.get(path);
    if (entry === undefined) { try { const b = await source.read(path); entry = { sha: sha256Hex(b), lines: Buffer.from(b).toString('utf8').split('\n') }; } catch { entry = null; } cache.set(path, entry); }
    if (!entry) { problems.push(`${p.runId}/${p.file}: the file cannot be read`); continue; }
    if (entry.sha !== p.fileSha256) problems.push(`${p.runId}/${p.file}: file hash differs`);
    const text = entry.lines[p.line - 1];
    if (text === undefined || sha256Hex(text) !== p.lineSha256) problems.push(`${p.runId}/${p.file}:${p.line}: the line does not match its recorded hash`);
  }
  return { ok: problems.length === 0, problems, checked: provs.length };
}
export type { CanonicalEvent };
