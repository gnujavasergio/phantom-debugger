// Verifier of `pd.case-export/1` files. Never throws; every failure is a listed problem. A file cannot confer trust: the result only reports what the file DECLARES.
import { canonicalJson } from '../lib/canonical';
import { sha256Hex } from '../lib/hash';
import { checkCaseIntegrity, forbiddenKeys, validateCaseShape } from '../lib/validate';
import { validateExperiment } from '../experiment/validation';
import { ANNEX_PROVENANCE, APP_LIMITATIONS, CASE_EXPORT_SCHEMA, GENERATOR, HASH_COVERS, HTML_RELATION, INTEGRITY_ALGORITHM, MAX_EXPORT_BYTES, SIGNATURE_NOTE, TOP_KEYS, originStatement, type CaseExport } from './contracts';
import { exportIdOf, sealBody } from './build';
import { deriveSummary } from './summary';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const sameKeys = (o: Obj, keys: readonly string[]): boolean => { const k = Object.getOwnPropertyNames(o).sort(); const w = [...keys].sort(); return k.length === w.length && k.every((x, i) => x === w[i]); };
const same = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);

export interface ExportVerification {
  ok: boolean; problems: string[]; exportId: string | null; caseId: string | null; declaredTrust: string | null; annex: 'none' | 'local-session' | 'external-imported' | null;
  fileSha256: string | null; canonicalSha256: string | null; statement: string;
}
/** Constant wording: verifying an export never says "prepared by the project". */
export const VERIFY_STATEMENT = 'Integrity and coherence were recomputed in this browser. The trust level and the origin are declared by the file; a verified export is not a digital signature and does not prove authorship or time.';

export async function verifyCaseExportText(text: string): Promise<ExportVerification> {
  const out: ExportVerification = { ok: false, problems: [], exportId: null, caseId: null, declaredTrust: null, annex: null, fileSha256: null, canonicalSha256: null, statement: VERIFY_STATEMENT };
  const bytes = new TextEncoder().encode(text).length; if (bytes > MAX_EXPORT_BYTES) { out.problems.push(`the file exceeds ${MAX_EXPORT_BYTES / 1024 / 1024} MiB`); return out; }
  let j: unknown; try { j = JSON.parse(text); } catch { out.problems.push('the file is not valid JSON'); return out; }
  out.problems.push(...(await validateCaseExport(j)));
  if (isObj(j)) { out.exportId = typeof j['exportId'] === 'string' ? j['exportId'] : null; out.caseId = isObj(j['origin']) && typeof j['origin']['caseId'] === 'string' ? j['origin']['caseId'] : null; out.declaredTrust = isObj(j['origin']) && typeof j['origin']['trust'] === 'string' ? j['origin']['trust'] : null; if (isObj(j['experimentAnnex'])) out.annex = j['experimentAnnex']['origin'] ?? null; else if (j['experimentAnnex'] === null) out.annex = 'none'; }
  if (out.problems.length === 0) { out.fileSha256 = await sha256Hex(text); out.canonicalSha256 = (j as CaseExport).integrity.canonicalSha256; if (text !== canonicalJson(j)) out.problems.push('the file is not in canonical form (its bytes differ from canonicalJson of its content)'); }
  out.ok = out.problems.length === 0; return out;
}

export async function validateCaseExport(j: unknown): Promise<string[]> {
  const P: string[] = []; const need = (c: boolean, m: string): boolean => { if (!c && P.length < 40) P.push(m); return c; };
  if (!need(isObj(j), 'the export must be a JSON object')) return P; const e = j as Obj;
  const fk = forbiddenKeys(e); if (fk.length) return fk;
  if (!need(sameKeys(e, TOP_KEYS), `top-level members must be exactly: ${TOP_KEYS.join(', ')}`)) return P;
  need(e['schema'] === CASE_EXPORT_SCHEMA, `schema must be ${CASE_EXPORT_SCHEMA}`); need(e['exportVersion'] === 1, 'exportVersion must be 1'); need(same(e['generator'], GENERATOR), 'generator does not match this application');
  need(typeof e['exportedAt'] === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(e['exportedAt']) && !Number.isNaN(Date.parse(e['exportedAt'])), 'exportedAt must be an ISO UTC timestamp');
  // embedded case: the same validators as opening a case file
  const c = e['case']; const shape = validateCaseShape(c); if (shape.length) { P.push(...shape.map((x) => `case: ${x}`).slice(0, 10)); return P; }
  const ci = await checkCaseIntegrity(c); if (ci.length) { P.push(...ci.map((x) => `case integrity: ${x}`).slice(0, 10)); return P; }
  // origin coherence with the embedded case
  const o = e['origin'];
  if (need(isObj(o) && sameKeys(o, ['caseSchema', 'caseId', 'title', 'trust', 'openedAs', 'indexHashMatches', 'caseFileSha256', 'caseCanonicalSha256', 'integrityRecheckedInBrowser', 'statement']), 'origin members are not the expected ones')) {
    need(o['caseSchema'] === c.schema && o['caseId'] === c.caseId && o['title'] === c.title, 'origin does not describe the embedded case (schema, id or title)');
    need(o['caseCanonicalSha256'] === c.integrity.canonicalSha256, 'origin.caseCanonicalSha256 does not match the embedded case');
    need(o['trust'] === 'prepared' || o['trust'] === 'external', 'origin.trust must be prepared or external'); need(o['openedAs'] === 'prepared' || o['openedAs'] === 'import', 'origin.openedAs is invalid');
    need((o['trust'] === 'prepared') === (o['openedAs'] === 'prepared' && o['indexHashMatches'] === true), 'origin.trust is inconsistent with openedAs/indexHashMatches');
    need(o['indexHashMatches'] === null || typeof o['indexHashMatches'] === 'boolean', 'origin.indexHashMatches is invalid'); need(/^[0-9a-f]{64}$/.test(String(o['caseFileSha256'])), 'origin.caseFileSha256 is not a SHA-256');
    need(o['integrityRecheckedInBrowser'] === true, 'origin.integrityRecheckedInBrowser must be true'); if (o['trust'] === 'prepared' || o['trust'] === 'external') need(o['statement'] === originStatement(o['trust']), 'origin.statement is not the application wording');
  }
  // the summary is recomputed from the embedded case: a re-sealed file cannot say anything the case does not hold
  need(same(e['summary'], deriveSummary(c)), 'summary does not match the one derived from the embedded case');
  need(same(e['limitations'], APP_LIMITATIONS), 'limitations do not match the application wording');
  // annex
  const a = e['experimentAnnex'];
  if (a !== null) {
    if (need(isObj(a) && sameKeys(a, ['origin', 'recordSha256', 'provenance', 'record']), 'experimentAnnex members are not the expected ones')) {
      need(a['origin'] === 'local-session' || a['origin'] === 'external-imported', 'experimentAnnex.origin must be local-session or external-imported');
      need(same(a['provenance'], ANNEX_PROVENANCE), 'experimentAnnex.provenance must keep simulated transport, verifiedByG2=false, no G1 capture and no signature');
      const v = await validateExperiment(a['record']); if (!v.ok || !v.complete) P.push(...[`experimentAnnex.record is not a valid complete experiment`, ...v.problems, ...v.integrityProblems].slice(0, 6));
      else need(a['recordSha256'] === a['record'].integrity.canonicalSha256, 'experimentAnnex.recordSha256 does not match the record');
    }
  }
  const annexSha = isObj(a) && typeof a['recordSha256'] === 'string' ? a['recordSha256'] : null;
  need(e['exportId'] === exportIdOf(c.integrity.canonicalSha256, annexSha ? { recordSha256: annexSha } : null), 'exportId does not match the case and the annex');
  // integrity
  const ig = e['integrity'];
  if (need(isObj(ig) && sameKeys(ig, ['algorithm', 'canonicalSha256', 'covers', 'htmlRelation', 'note']), 'integrity members are not the expected ones')) {
    need(ig['algorithm'] === INTEGRITY_ALGORITHM && same(ig['covers'], HASH_COVERS) && ig['htmlRelation'] === HTML_RELATION && ig['note'] === SIGNATURE_NOTE, 'integrity wording does not match the application');
    const { integrity: _i, ...body } = e; void _i; need(ig['canonicalSha256'] === (await sealBody(body as Omit<CaseExport, 'integrity'>)), 'integrity.canonicalSha256 does not match the content');
  }
  return P;
}
