import { canonicalJson, sha256Hex } from '../../evidence-core/dist/index.js';
import type { CaseFile } from './contract.js';

export const INTEGRITY_NOTE = 'SHA-256 hashes verify integrity only. They are not a digital signature and do not prove authorship or time.';
export const SECTION_NAMES = ['header', 'source', 'analysis', 'verification', 'runs', 'ghost', 'hypotheses', 'limits'] as const;

export function sectionOf(c: Omit<CaseFile, 'integrity'>, name: (typeof SECTION_NAMES)[number]): unknown {
  switch (name) {
    case 'header': return { schema: c.schema, caseId: c.caseId, title: c.title, builder: c.builder };
    case 'ghost': return c.ghost;
    default: return c[name];
  }
}
export function sealCase(c: Omit<CaseFile, 'integrity'>): CaseFile {
  const sections: Record<string, string> = {}; for (const n of SECTION_NAMES) sections[n] = sha256Hex(canonicalJson(sectionOf(c, n)));
  const canonicalSha256 = sha256Hex(canonicalJson(c));
  return { ...c, integrity: { algorithm: 'sha256 over canonical JSON', note: INTEGRITY_NOTE, sections, canonicalSha256 } };
}
export function checkCaseIntegrity(c: CaseFile): string[] {
  const { integrity, ...rest } = c; const out: string[] = []; const body = rest as Omit<CaseFile, 'integrity'>;
  for (const n of SECTION_NAMES) if (integrity.sections[n] !== sha256Hex(canonicalJson(sectionOf(body, n)))) out.push(`section ${n} hash differs`);
  if (integrity.canonicalSha256 !== sha256Hex(canonicalJson(body))) out.push('document hash differs');
  return out;
}
