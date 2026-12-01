// Test helper: recomputes every hash of a case file, as a builder (or a forger) would. Used to prove that the UI renders the data it is given.
import { createHash } from 'node:crypto';
import { canonicalJson } from '../src/lib/canonical';
const h = (t: string) => createHash('sha256').update(t).digest('hex');
export function reseal(c: Record<string, any>): string {
  const { integrity, ...body } = c; const secs: Record<string, unknown> = { header: { schema: body.schema, caseId: body.caseId, title: body.title, builder: body.builder }, source: body.source, analysis: body.analysis, verification: body.verification, runs: body.runs, ghost: body.ghost, hypotheses: body.hypotheses, limits: body.limits };
  const sections: Record<string, string> = {}; for (const [k, v] of Object.entries(secs)) sections[k] = h(canonicalJson(v));
  return canonicalJson({ ...body, integrity: { ...integrity, sections, canonicalSha256: h(canonicalJson(body)) } });
}
