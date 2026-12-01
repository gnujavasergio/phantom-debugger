import type { CanonicalEvent, CaseFile, GhostRun, GhostStep, Hypothesis, Provenance } from './types';
import { t, tOr } from '../i18n';

export interface EventContext { event: CanonicalEvent; runId: string; role: string }
export function indexEvents(c: CaseFile): Map<string, EventContext> { const m = new Map<string, EventContext>(); for (const r of c.runs) for (const e of r.events) m.set(e.id, { event: e, runId: r.runId, role: r.role }); return m; }
export const refText = (p: Provenance): string => `${p.file}:${p.line} · línea ${p.lineSha256.slice(0, 12)}… · archivo ${p.fileSha256.slice(0, 12)}…`;
export const roleOf = (c: CaseFile, runId: string): string => c.runs.find((r) => r.runId === runId)?.role ?? runId;
/** The ghost step of the request the event belongs to (commit, decision, response or DOM update of the same request). */
export function stepForEvent(c: CaseFile, ctx: EventContext | undefined): { run: GhostRun; step: GhostStep } | null {
  if (!ctx) return null; const run = c.ghost.runs.find((g) => g.runId === ctx.runId); if (!run) return null;
  const step = run.steps.find((s) => s.eventId === ctx.event.id || (ctx.event.requestId !== null && s.requestId === ctx.event.requestId)); return step ? { run, step } : null;
}
/** Label of a hypothesis status (presentation only; the canonical status code is untouched). */
export const statusLabel = (st: Hypothesis['status']): string => t(`status.${st}` as 'status.supported');
export const kindLabel = (k: 'favorable' | 'contradictory' | 'neutral'): string => t(`kind.${k}` as 'kind.favorable');
/** Localized label of the two known hypotheses; any other title is shown as recorded in the case. */
export const hypTitle = (h: Pick<Hypothesis, 'id' | 'title'>): string => tOr(`hyp.${h.id}.title`, h.title);
/** Case titles are recorded data; the repetition word is the only localized part. */
export function caseTitle(title: string): string { const m = /^(.*) · repetición (\d+)$/.exec(title); return m ? `${m[1]} · ${t('case.repetition')} ${m[2]}` : title; }
/** The latest issued query of a run, from its own request.issued events (never from a commit or from another run). */
export function latestIssuedQuery(c: CaseFile, runId: string): string | null {
  const issued = (c.runs.find((r) => r.runId === runId)?.events ?? []).filter((e) => e.type === 'request.issued' && e.issueSeq !== null); if (issued.length === 0) return null;
  return issued.reduce((m, e) => ((e.issueSeq as number) > (m.issueSeq as number) ? e : m)).fields.term;
}
/** Warning defined by the application. It is NOT read from the case file (integrity.note is excluded from the canonical seal and could say anything). */
export const appSignatureWarning = (): string => t('sig.warning');
export interface TrustView { level: 'prepared' | 'external'; headline: string; badges: { text: string; tone: 'ok' | 'warn' }[]; statements: string[] }
/** Wording of the confidence level (G3-AUD-02). Hashes show integrity, never authorship; the verification inside an external file is that file's own claim. */
export function trustView(level: 'prepared' | 'external'): TrustView {
  if (level === 'prepared') return { level, headline: t('trust.prepared.headline'), badges: [{ text: t('trust.prepared.b1'), tone: 'ok' }, { text: t('trust.prepared.b2'), tone: 'ok' }, { text: t('trust.prepared.b3'), tone: 'ok' }], statements: [t('trust.prepared.s1'), t('trust.prepared.s2')] };
  return { level, headline: t('trust.external.headline'), badges: [{ text: t('trust.external.b1'), tone: 'ok' }, { text: t('trust.external.b2'), tone: 'warn' }, { text: t('trust.external.b3'), tone: 'warn' }], statements: [t('trust.external.s1'), t('trust.external.s2')] };
}
export const shortList = (ids: readonly string[]): string => (ids.length ? ids.join(', ') : t('list.empty'));
