import { basename, join } from 'node:path';
import { INPUT_LIMITS, isSafeRunId } from '../contracts/catalogue.js';
import { issue, type Issue } from '../contracts/issues.js';
import type { FileSource, IntegrityRecord, LoadedRun, RawLine, RunSpec } from '../contracts/types.js';
import { sha256Hex } from '../util/hash.js';
import { readJsonl } from './jsonl.js';

export const REQUIRED_FILES = ['app-events.jsonl', 'state-commits.jsonl'] as const;
export const RELATION_FILES = ['server-events.jsonl', 'network.jsonl', 'harness-events.jsonl'] as const;
const HEX64 = /^[0-9a-f]{64}$/;

interface Sealing { sealed: boolean; receiptSha256: string | null; manifestSha256: string | null; manifest: { path: string; size: number; sha256: string }[] | null }

// Reads and checks receipt -> manifest (FD-REQ-011). Never writes.
async function readSeal(spec: RunSpec, source: FileSource, issues: Issue[]): Promise<Sealing> {
  const runId = spec.runId; const receiptPath = join(spec.manifestsDir, `${runId}.seal.json`);
  if (!(await source.exists(receiptPath))) return { sealed: false, receiptSha256: null, manifestSha256: null, manifest: null };
  const receiptBytes = await source.read(receiptPath); const receiptSha256 = sha256Hex(receiptBytes);
  let receipt: Record<string, unknown>;
  try { const parsed: unknown = JSON.parse(Buffer.from(receiptBytes).toString('utf8')); if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new TypeError('not an object'); receipt = parsed as Record<string, unknown>; } catch { issues.push(issue('receipt-invalid', 'error', 'the seal receipt does not parse or is not a JSON object', { runId, file: receiptPath })); return { sealed: true, receiptSha256, manifestSha256: null, manifest: null }; }
  if (receipt['schemaVersion'] !== 'sr.seal/1' || receipt['state'] !== 'sealed' || receipt['runId'] !== runId || typeof receipt['manifestPath'] !== 'string' || typeof receipt['manifestSha256'] !== 'string' || !HEX64.test(receipt['manifestSha256'])) {
    issues.push(issue('receipt-invalid', 'error', 'the seal receipt is not a valid sr.seal/1 for this run', { runId, file: receiptPath })); return { sealed: true, receiptSha256, manifestSha256: null, manifest: null };
  }
  // The receipt names its manifest by path; the manifest is a sibling of the receipt in the manifests directory.
  const manifestPath = join(spec.manifestsDir, basename(receipt['manifestPath']));
  if (!(await source.exists(manifestPath))) { issues.push(issue('manifest-invalid', 'error', 'the manifest named by the receipt does not exist', { runId, file: manifestPath })); return { sealed: true, receiptSha256, manifestSha256: null, manifest: null }; }
  const manifestBytes = await source.read(manifestPath); const manifestSha256 = sha256Hex(manifestBytes);
  if (manifestSha256 !== receipt['manifestSha256']) { issues.push(issue('hash-mismatch', 'error', `the manifest bytes hash to ${manifestSha256}, the receipt says ${receipt['manifestSha256']}`, { runId, file: manifestPath })); return { sealed: true, receiptSha256, manifestSha256, manifest: null }; }
  let m: Record<string, unknown>;
  try { const parsed: unknown = JSON.parse(Buffer.from(manifestBytes).toString('utf8')); if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new TypeError('not an object'); m = parsed as Record<string, unknown>; } catch { issues.push(issue('manifest-invalid', 'error', 'the manifest does not parse or is not a JSON object', { runId, file: manifestPath })); return { sealed: true, receiptSha256, manifestSha256, manifest: null }; }
  if (m['schemaVersion'] !== 'sr.manifest/1' || m['runId'] !== runId || !Array.isArray(m['files'])) { issues.push(issue('manifest-invalid', 'error', 'the manifest is not a valid sr.manifest/1 for this run', { runId, file: manifestPath })); return { sealed: true, receiptSha256, manifestSha256, manifest: null }; }
  const files: { path: string; size: number; sha256: string }[] = [];
  for (const f of m['files'] as unknown[]) { const o = (typeof f === 'object' && f !== null ? f : {}) as Record<string, unknown>; if (typeof o['path'] !== 'string' || typeof o['sha256'] !== 'string' || !HEX64.test(o['sha256']) || !Number.isInteger(o['size'])) { issues.push(issue('manifest-invalid', 'error', 'a manifest file entry is malformed', { runId })); continue; } files.push({ path: o['path'], size: o['size'] as number, sha256: o['sha256'] }); }
  return { sealed: true, receiptSha256, manifestSha256, manifest: files };
}

/** Loads one run read-only: integrity chain, then the JSONL files. Problems are issues; nothing is repaired or coerced. */
export async function loadRun(spec: RunSpec, source: FileSource, options: { allowUnsealed?: boolean; readRelationLogs?: boolean } = {}): Promise<LoadedRun> {
  const issues: Issue[] = []; const runId = spec.runId;
  const empty = (list: Issue[]): LoadedRun => ({ spec, runId: String(runId), label: spec.label ?? null, integrity: { sealed: false, receiptSha256: null, manifestSha256: null, files: [] }, lines: {}, metadata: { profile: null }, issues: list });
  // The run id becomes a path segment: it must not be able to leave the evidence directories (FD-REQ-010).
  if (!isSafeRunId(runId)) return empty([issue('unsafe-path', 'error', `the run identifier ${JSON.stringify(String(runId)).slice(0, 60)} is not a safe single path segment`, {})]);
  if (typeof spec.evidenceRoot !== 'string' || spec.evidenceRoot === '' || typeof spec.manifestsDir !== 'string' || spec.manifestsDir === '') return empty([issue('invalid-spec', 'error', 'evidenceRoot and manifestsDir must be non-empty strings', { runId })]);
  try { return await loadRunUnsafe(spec, source, options, issues); } catch (e) { return empty([...issues, issue('file-unreadable', 'error', `the run could not be loaded (${(e as Error).message.slice(0, 80)})`, { runId })]); }
}

async function loadRunUnsafe(spec: RunSpec, source: FileSource, options: { allowUnsealed?: boolean; readRelationLogs?: boolean }, issues: Issue[]): Promise<LoadedRun> {
  const runId = spec.runId; const runDir = join(spec.evidenceRoot, runId);
  const seal = await readSeal(spec, source, issues);
  if (!seal.sealed) issues.push(issue('unsealed', options.allowUnsealed ? 'warning' : 'error', 'the run has no seal receipt: its integrity cannot be verified', { runId }));
  const integrity: IntegrityRecord = { sealed: seal.sealed && seal.manifest !== null, receiptSha256: seal.receiptSha256, manifestSha256: seal.manifestSha256, files: [] };
  const lines: Record<string, RawLine[]> = {};
  const wanted: string[] = [...REQUIRED_FILES, ...(options.readRelationLogs === false ? [] : RELATION_FILES)];
  for (const name of wanted) {
    const path = join(runDir, name); const required = (REQUIRED_FILES as readonly string[]).includes(name);
    if (!(await source.exists(path))) { if (required) issues.push(issue('file-unreadable', 'error', `${name} does not exist`, { runId, file: name })); else issues.push(issue('unverifiable-relation', 'warning', `${name} is not available: the relations that depend on it cannot be verified`, { runId, file: name })); continue; }
    let bytes: Uint8Array; try { bytes = await source.read(path); } catch (e) { issues.push(issue('file-unreadable', 'error', `${name} cannot be read (${(e as Error).message.slice(0, 60)})`, { runId, file: name })); continue; }
    if (bytes.length > INPUT_LIMITS.maxFileBytes) { issues.push(issue('limit-exceeded', 'error', `${name} has ${bytes.length} bytes, the maximum is ${INPUT_LIMITS.maxFileBytes}`, { runId, file: name })); continue; }
    const sha = sha256Hex(bytes); const entry = seal.manifest ? seal.manifest.find((f) => f.path === name) : undefined;
    integrity.files.push({ path: name, sha256: sha, size: bytes.length, listedInManifest: !!entry });
    if (seal.manifest) {
      if (!entry) issues.push(issue('manifest-invalid', 'error', `${name} is not listed in the manifest`, { runId, file: name }));
      else if (entry.sha256 !== sha || entry.size !== bytes.length) { issues.push(issue('hash-mismatch', 'error', `${name} hashes to ${sha}, the manifest says ${entry.sha256}`, { runId, file: name })); continue; }
    }
    if (countNewlines(bytes) > INPUT_LIMITS.maxLinesPerFile) { issues.push(issue('limit-exceeded', 'error', `${name} has more than ${INPUT_LIMITS.maxLinesPerFile} lines`, { runId, file: name })); continue; }
    const parsed = readJsonl(name, bytes, runId); lines[name] = parsed.lines; issues.push(...parsed.issues);
  }
  let profile: string | null = null; const metaPath = join(runDir, 'metadata.start.json');
  if (await source.exists(metaPath)) { try { const j = JSON.parse(Buffer.from(await source.read(metaPath)).toString('utf8')) as Record<string, unknown>; if (typeof j['profile'] === 'string') profile = j['profile']; } catch { /* informational only */ } }
  return { spec, runId, label: spec.label ?? null, integrity, lines, metadata: { profile }, issues };
}

function countNewlines(b: Uint8Array): number { let n = 0; for (let i = 0; i < b.length; i++) if (b[i] === 10) n += 1; return n; }
