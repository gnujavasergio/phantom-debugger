import { canonicalJson } from '../lib/canonical';
import { sha256Hex } from '../lib/hash';
import type { ExperimentRecord, Integrity } from './contracts';
import { SECTION_NAMES } from './contracts';

type Body = Omit<ExperimentRecord, 'integrity'>;
export function sectionOf(b: Body, name: (typeof SECTION_NAMES)[number]): unknown {
  switch (name) {
    case 'header': return { schema: b.schema, experimentId: b.experimentId, kind: b.kind, status: b.status, generator: b.generator };
    default: return (b as unknown as Record<string, unknown>)[name];
  }
}
/** Sealing is integrity only: not a signature. */
export async function sealRecord(b: Body): Promise<ExperimentRecord> {
  const sections: Record<string, string> = {}; for (const n of SECTION_NAMES) sections[n] = await sha256Hex(canonicalJson(sectionOf(b, n)));
  const integrity: Integrity = { algorithm: 'sha256 over canonical JSON', sections, canonicalSha256: await sha256Hex(canonicalJson(b)) }; return { ...b, integrity };
}
export async function checkRecordIntegrity(r: ExperimentRecord): Promise<string[]> {
  const { integrity, ...body } = r; const out: string[] = []; const b = body as Body;
  for (const n of SECTION_NAMES) if (integrity.sections?.[n] !== (await sha256Hex(canonicalJson(sectionOf(b, n))))) out.push(`la sección «${n}» no coincide con su hash`);
  if (integrity.canonicalSha256 !== (await sha256Hex(canonicalJson(b)))) out.push('el hash del documento no coincide');
  return out;
}
