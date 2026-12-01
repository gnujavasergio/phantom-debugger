import type { CanonicalEvent, CaseFile, GhostRun, GhostStep, Hypothesis, Provenance } from './types';

export interface EventContext { event: CanonicalEvent; runId: string; role: string }
export function indexEvents(c: CaseFile): Map<string, EventContext> { const m = new Map<string, EventContext>(); for (const r of c.runs) for (const e of r.events) m.set(e.id, { event: e, runId: r.runId, role: r.role }); return m; }
export const refText = (p: Provenance): string => `${p.file}:${p.line} · línea ${p.lineSha256.slice(0, 12)}… · archivo ${p.fileSha256.slice(0, 12)}…`;
export const roleOf = (c: CaseFile, runId: string): string => c.runs.find((r) => r.runId === runId)?.role ?? runId;
/** The ghost step of the request the event belongs to (commit, decision, response or DOM update of the same request). */
export function stepForEvent(c: CaseFile, ctx: EventContext | undefined): { run: GhostRun; step: GhostStep } | null {
  if (!ctx) return null; const run = c.ghost.runs.find((g) => g.runId === ctx.runId); if (!run) return null;
  const step = run.steps.find((s) => s.eventId === ctx.event.id || (ctx.event.requestId !== null && s.requestId === ctx.event.requestId)); return step ? { run, step } : null;
}
export const statusText: Record<Hypothesis['status'], string> = { supported: 'Respaldada por los datos observados', 'not-sufficient': 'No suficiente (bajo las condiciones observadas)', 'not-necessary': 'No necesaria', inconclusive: 'No concluyente', 'not-tested': 'No evaluable con estos datos' };
export const kindText = { favorable: 'Favorable', contradictory: 'Contradictoria', neutral: 'Matiz' } as const;
/** The latest issued query of a run, from its own request.issued events (never from a commit or from another run). */
export function latestIssuedQuery(c: CaseFile, runId: string): string | null {
  const issued = (c.runs.find((r) => r.runId === runId)?.events ?? []).filter((e) => e.type === 'request.issued' && e.issueSeq !== null); if (issued.length === 0) return null;
  return issued.reduce((m, e) => ((e.issueSeq as number) > (m.issueSeq as number) ? e : m)).fields.term;
}
/** Warning defined by the application. It is NOT read from the case file (integrity.note is excluded from the canonical seal and could say anything). */
export const APP_SIGNATURE_WARNING = 'SHA-256 verifica integridad: no es una firma digital y no prueba autoría ni fecha.';
export interface TrustView { level: 'prepared' | 'external'; headline: string; badges: { text: string; tone: 'ok' | 'warn' }[]; statements: string[] }
/** Wording of the confidence level (G3-AUD-02). Hashes show integrity, never authorship; the verification inside an external file is that file's own claim. */
export function trustView(level: 'prepared' | 'external'): TrustView {
  if (level === 'prepared') return { level, headline: 'Caso preparado por el proyecto', badges: [{ text: 'Hash coincide con el índice distribuido', tone: 'ok' }, { text: 'Integridad interna comprobada ahora', tone: 'ok' }, { text: 'Verificación registrada al generar', tone: 'ok' }], statements: ['El archivo coincide byte a byte con el hash del índice de casos que se distribuye con la aplicación.', 'La verificación contra los archivos crudos de G1 se hizo cuando el proyecto generó el caso; este navegador no puede repetirla.'] };
  return { level, headline: 'Expediente externo importado', badges: [{ text: 'Integridad interna comprobada ahora', tone: 'ok' }, { text: 'Origen y verificación declarados por el propio archivo', tone: 'warn' }, { text: 'Autenticidad no confirmada', tone: 'warn' }], statements: ['La verificación que menciona este expediente es una declaración del propio archivo: el navegador no la comprobó ni conoce su origen.', 'Un expediente con todos los hashes recalculados supera la comprobación de integridad interna; los hashes no prueban autoría ni fecha.'] };
}
export const shortList = (ids: readonly string[]): string => (ids.length ? ids.join(', ') : '(vacío)');
