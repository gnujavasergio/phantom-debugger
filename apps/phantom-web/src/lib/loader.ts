import { checkCaseIntegrity, MAX_CASE_BYTES, validateCaseShape } from './validate';
import { sha256Hex } from './hash';
import { layoutTimeRift } from './layout';
import type { CaseFile, CaseIndex, CaseIndexEntry } from './types';

export class CaseLoadError extends Error { constructor(message: string, readonly problems: string[] = []) { super(message); this.name = 'CaseLoadError'; } }
export interface LoadedCase { file: CaseFile; sha256: string; bytes: number; source: 'prepared' | 'import'; checkedAt: 'browser'; indexHashMatches: boolean | null }
/** Where the case comes from decides what the browser can claim about it (IUI-REQ-065). */
export type TrustLevel = 'prepared' | 'external';

/** Parses, validates and hash-checks the text of a case file. Any failure throws CaseLoadError: there is no fallback data (IUI-REQ-012). */
export async function openCaseText(text: string, source: LoadedCase['source'], expectedSha256: string | null = null): Promise<LoadedCase> {
  const bytes = new TextEncoder().encode(text).length; if (bytes > MAX_CASE_BYTES) throw new CaseLoadError(`El archivo supera ${MAX_CASE_BYTES / 1024 / 1024} MiB`);
  let json: unknown; try { json = JSON.parse(text); } catch { throw new CaseLoadError('El archivo no es JSON válido'); }
  const problems = validateCaseShape(json); if (problems.length) throw new CaseLoadError('El expediente no es compatible o está incompleto', problems);
  const file = json as CaseFile; const bad = await checkCaseIntegrity(file); if (bad.length) throw new CaseLoadError('La integridad del expediente no se confirma: el contenido no coincide con sus hashes', bad);
  const sha256 = await sha256Hex(text); let indexHashMatches: boolean | null = null;
  if (expectedSha256 !== null) { indexHashMatches = sha256 === expectedSha256; if (!indexHashMatches) throw new CaseLoadError('El archivo no coincide con el hash registrado en el índice de casos', [`esperado ${expectedSha256}`, `calculado ${sha256}`]); }
  // dry run of the view models: a structure that cannot be drawn is rejected here, never during rendering
  try { layoutTimeRift(file); } catch (e) { throw new CaseLoadError('El expediente supera la validación estructural pero no se puede representar', [(e as Error).message]); }
  return { file, sha256, bytes, source, checkedAt: 'browser', indexHashMatches };
}
export function validateIndex(j: unknown): string[] {
  if (typeof j !== 'object' || j === null || (j as { schema?: unknown }).schema !== 'pd.case-index/1' || !Array.isArray((j as { cases?: unknown }).cases)) return ['el índice de casos no tiene el formato pd.case-index/1'];
  const bad: string[] = []; ((j as CaseIndex).cases as unknown[]).forEach((c, i) => { const e = c as Partial<CaseIndexEntry>; if (typeof e?.file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.case\.json$/.test(e.file) || typeof e.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(e.sha256) || typeof e.caseId !== 'string' || typeof e.title !== 'string') bad.push(`cases[${i}] es inválido`); }); return bad;
}
export async function fetchText(url: string): Promise<string> { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new CaseLoadError(`No se pudo leer ${url} (HTTP ${r.status})`); return r.text(); }
export const CASES_BASE = './cases-r1/';
export async function loadIndex(base = CASES_BASE): Promise<CaseIndex> {
  let j: unknown; try { j = JSON.parse(await fetchText(`${base}index.json`)); } catch (e) { throw e instanceof CaseLoadError ? e : new CaseLoadError('El índice de casos no es JSON válido'); }
  const bad = validateIndex(j); if (bad.length) throw new CaseLoadError('Índice de casos inválido', bad); return j as CaseIndex;
}
export async function loadPrepared(entry: CaseIndexEntry, base = CASES_BASE): Promise<LoadedCase> { return openCaseText(await fetchText(`${base}${entry.file}`), 'prepared', entry.sha256); }
export async function loadFromFile(f: File): Promise<LoadedCase> { if (f.size > MAX_CASE_BYTES) throw new CaseLoadError(`El archivo supera ${MAX_CASE_BYTES / 1024 / 1024} MiB`); return openCaseText(await f.text(), 'import'); }

/** Trust of a loaded case: a prepared case matched the distributed index; anything imported by the user is an external statement of its own file. */
export function trustLevel(l: LoadedCase): TrustLevel { return l.source === 'prepared' && l.indexHashMatches === true ? 'prepared' : 'external'; }
