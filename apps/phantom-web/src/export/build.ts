// Builds the sealed `pd.case-export/1` object and the three download texts (JSON, HTML, SHA-256 manifest).
import { canonicalJson } from '../lib/canonical';
import { sha256Hex } from '../lib/hash';
import { checkCaseIntegrity, validateCaseShape } from '../lib/validate';
import { trustLevel, type LoadedCase } from '../lib/loader';
import { validateExperiment } from '../experiment/validation';
import type { ExperimentRecord } from '../experiment/contracts';
import { ANNEX_PROVENANCE, APP_LIMITATIONS, CASE_EXPORT_SCHEMA, GENERATOR, HASH_COVERS, HTML_RELATION, INTEGRITY_ALGORITHM, MAX_EXPORT_BYTES, SIGNATURE_NOTE, originStatement, type AnnexOrigin, type CaseExport, type ExperimentAnnex } from './contracts';
import { deriveSummary } from './summary';
import { renderExportHtml } from './html';
import { msgOf, type Msg, type MsgKey, type Params } from '../i18n';

export class ExportError extends Error { constructor(message: string, readonly problems: string[] = [], readonly msg?: Msg) { super(message); this.name = 'ExportError'; } }
/** English message kept as the error's own text (stable for logs and tests); the key lets the view show it in the interface language. */
const exportErr = (message: string, key: MsgKey, problems: string[] = [], params?: Params): ExportError => new ExportError(message, problems, msgOf(key, params));

export const exportIdOf = (caseCanonicalSha256: string, annex: Pick<ExperimentAnnex, 'recordSha256'> | null): string => `CX-${caseCanonicalSha256.slice(0, 12)}-${annex ? 'X' + annex.recordSha256.slice(0, 8) : 'N'}`;
export const sealBody = async (body: Omit<CaseExport, 'integrity'>): Promise<string> => sha256Hex(canonicalJson(body));

export interface BuildInput { loaded: LoadedCase; annex?: { record: ExperimentRecord; origin: AnnexOrigin } | null; now?: () => Date }
export interface BuiltExport { export: CaseExport; jsonText: string; htmlText: string; manifestText: string; baseName: string; jsonSha256: string; htmlSha256: string }

export async function buildCaseExport(inp: BuildInput): Promise<BuiltExport> {
  const c = inp.loaded.file;
  // the case is re-checked at export time: nothing is exported from a state that no longer validates
  const shape = validateCaseShape(c); if (shape.length) throw exportErr('The open case no longer validates; nothing was exported', 'ce.err.caseShape', shape);
  const bad = await checkCaseIntegrity(c); if (bad.length) throw exportErr('The open case integrity does not hold; nothing was exported', 'ce.err.caseIntegrity', bad);
  let annex: ExperimentAnnex | null = null;
  if (inp.annex) {
    const v = await validateExperiment(inp.annex.record);
    if (!v.ok || !v.complete) throw exportErr('The experiment is not valid and complete; it cannot be attached', 'ce.err.annex', [...v.problems, ...v.integrityProblems].slice(0, 8));
    annex = { origin: inp.annex.origin, recordSha256: inp.annex.record.integrity.canonicalSha256, provenance: ANNEX_PROVENANCE, record: inp.annex.record };
  }
  const trust = trustLevel(inp.loaded);
  const body: Omit<CaseExport, 'integrity'> = {
    schema: CASE_EXPORT_SCHEMA, exportVersion: 1, exportId: exportIdOf(c.integrity.canonicalSha256, annex), exportedAt: (inp.now ?? (() => new Date()))().toISOString(), generator: GENERATOR,
    origin: { caseSchema: c.schema, caseId: c.caseId, title: c.title, trust, openedAs: inp.loaded.source, indexHashMatches: inp.loaded.indexHashMatches, caseFileSha256: inp.loaded.sha256, caseCanonicalSha256: c.integrity.canonicalSha256, integrityRecheckedInBrowser: true, statement: originStatement(trust) },
    case: c, summary: deriveSummary(c), experimentAnnex: annex, limitations: [...APP_LIMITATIONS],
  };
  const exp: CaseExport = { ...body, integrity: { algorithm: INTEGRITY_ALGORITHM, canonicalSha256: await sealBody(body), covers: [...HASH_COVERS], htmlRelation: HTML_RELATION, note: SIGNATURE_NOTE } };
  const jsonText = canonicalJson(exp); if (new TextEncoder().encode(jsonText).length > MAX_EXPORT_BYTES) throw exportErr(`The export would exceed ${MAX_EXPORT_BYTES / 1024 / 1024} MiB; nothing was exported`, 'ce.err.size', [], { mib: MAX_EXPORT_BYTES / 1024 / 1024 });
  const htmlText = renderExportHtml(exp); const baseName = `${exp.exportId}.case-export`;
  const jsonSha256 = await sha256Hex(jsonText); const htmlSha256 = await sha256Hex(htmlText);
  const manifestText = `${jsonSha256}  ${baseName}.json\n${htmlSha256}  ${baseName}.html\n`;
  return { export: exp, jsonText, htmlText, manifestText, baseName, jsonSha256, htmlSha256 };
}
