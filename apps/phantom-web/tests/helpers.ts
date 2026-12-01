import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson } from '../src/lib/canonical';
import { sha256Hex } from '../src/lib/hash';
import { SECTION_NAMES } from '../src/lib/validate';
import type { CaseFile } from '../src/lib/types';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LEGACY_DIR = join(ROOT, 'public/cases'); export const R1_DIR = join(ROOT, 'public/cases-r1');
export const caseNames = (dir: string): string[] => readdirSync(dir).filter((n) => n.endsWith('.case.json')).sort();
export const caseText = (dir: string, i = 0): string => readFileSync(join(dir, caseNames(dir)[i]!), 'utf8');
export const loadCase = (dir: string, i = 0): CaseFile => JSON.parse(caseText(dir, i)) as CaseFile;
/** Recomputes every hash of an altered case, as a builder or a forger would (documented limit: hashes are not signatures). */
export async function reseal(c: Record<string, any>): Promise<string> {
  const { integrity, ...body } = c; const secs: Record<string, unknown> = { header: { schema: body.schema, caseId: body.caseId, title: body.title, builder: body.builder }, source: body.source, analysis: body.analysis, verification: body.verification, runs: body.runs, ghost: body.ghost, hypotheses: body.hypotheses, limits: body.limits };
  const sections: Record<string, string> = {}; for (const n of SECTION_NAMES) sections[n] = await sha256Hex(canonicalJson(secs[n]));
  return canonicalJson({ ...body, integrity: { ...integrity, sections, canonicalSha256: await sha256Hex(canonicalJson(body)) } });
}
