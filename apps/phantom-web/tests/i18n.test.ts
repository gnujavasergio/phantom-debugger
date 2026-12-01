// G5 internationalization: default language, persistence rule, catalog completeness, no key leakage, presentation-only guarantee (exports do not depend on the language).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LOCALE, MESSAGES, STORAGE_KEY, currentLocale, errText, msgOf, setLocale, t, tOr, type MsgKey } from '../src/i18n';
import { appSignatureWarning, caseTitle, hypTitle, kindLabel, statusLabel, trustView } from '../src/lib/model';
import { layoutTimeRift, typeName } from '../src/lib/layout';
import { openCaseText } from '../src/lib/loader';
import { buildCaseExport } from '../src/export/build';
import { verifyCaseExportText } from '../src/export/verify';
import { ROOT, R1_DIR, caseText } from './helpers';
import { presentStatements } from '../src/experiment/present';
import { deriveArmResult } from '../src/experiment/comparison';
import { goodRecord, fakeClock } from './experiment/helpers';
import { buildRecord, runArm, armRunId } from '../src/experiment/runner';

const keys = Object.keys(MESSAGES) as MsgKey[];
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
function walk(dir: string, out: string[] = []): string[] { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; }
afterEach(() => { setLocale('es'); vi.unstubAllGlobals(); vi.resetModules(); });

describe('G5-I18N default language and storage', () => {
  it('English is the default, whatever the browser language is', async () => {
    vi.resetModules(); vi.stubGlobal('navigator', { language: 'es-ES', languages: ['es-ES'] }); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const m = await import('../src/i18n'); expect(DEFAULT_LOCALE).toBe('en'); expect(m.currentLocale()).toBe('en'); expect(m.t('view.limits')).toBe('Limits & Integrity');
  });
  it('an explicit earlier choice is honoured; garbage in storage is ignored', async () => {
    for (const [stored, want] of [['es', 'es'], ['en', 'en'], ['fr', 'en'], ['', 'en'], ['{"x":1}', 'en']] as const) { vi.resetModules(); vi.stubGlobal('localStorage', { getItem: () => stored, setItem: () => undefined }); expect((await import('../src/i18n')).currentLocale(), stored).toBe(want); }
  });
  it('only the language preference is stored, and only when the user chooses; a failing storage never breaks the switch', async () => {
    vi.resetModules(); const writes: [string, string][] = []; vi.stubGlobal('localStorage', { getItem: () => null, setItem: (k: string, v: string) => writes.push([k, v]) }); const m = await import('../src/i18n');
    expect(writes).toEqual([]); m.setLocale('es'); expect(writes).toEqual([]); m.setLocale('es', true); expect(writes).toEqual([[STORAGE_KEY, 'es']]); expect(STORAGE_KEY).toBe('pd.locale');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } }); m.setLocale('en', true); expect(m.currentLocale()).toBe('en');
  });
  it('setLocale updates the document language attribute', async () => {
    vi.resetModules(); const el = { lang: '' }; vi.stubGlobal('document', { documentElement: el }); const m = await import('../src/i18n'); expect(el.lang).toBe('en'); m.setLocale('es'); expect(el.lang).toBe('es'); m.setLocale('en'); expect(el.lang).toBe('en');
  });
});

describe('G5-I18N catalogs', () => {
  it('every key has a non-empty Spanish and English text with the same placeholders (no key exists in one language only)', () => {
    expect(keys.length).toBeGreaterThan(300);
    for (const k of keys) { const [es, en] = MESSAGES[k] as readonly [string, string]; expect(es.trim().length, k).toBeGreaterThan(0); expect(en.trim().length, k).toBeGreaterThan(0); expect(placeholders(en), k).toEqual(placeholders(es)); }
  });
  it('English texts contain no Spanish characters and only product or technical names are identical in both languages', () => {
    const SAME = new Set(['view.rift', 'view.ghost', 'view.board', 'view.export', 'rift.legend.com', 'ev.state.commit', 'exp.guard.legend', 'exp.arm.title', 'exp.no', 'exp.cmp.no', 'exp.cmp.noVar', 'kind.favorable', 'ghost.badge', 'ce.dl.sha', 'exp.dec.accepted']);
    for (const k of keys) { const [es, en] = MESSAGES[k] as readonly [string, string]; expect(en.replace('Español', ''), k).not.toMatch(/[áéíóúñ¿¡]/); /* «» quote the search terms like the recorded data; 'Español' is the language's own name */ if (es === en) expect(SAME.has(k) || /^[^a-z]*$/i.test(en) || !/[a-z]{4,}/.test(en.replace(/\{\w+\}/g, '')), `identical in both languages: ${k}`).toBe(true); }
  });
  it('t() never returns a key, an empty string or an unreplaced placeholder when its parameters are given', () => {
    for (const lang of ['en', 'es'] as const) { setLocale(lang); for (const k of keys) { const params = Object.fromEntries(placeholders((MESSAGES[k] as readonly [string, string])[0]).map((p) => [p, 'X'])); const out = t(k, params); expect(out, `${lang} ${k}`).not.toBe(k); expect(out.length, k).toBeGreaterThan(0); expect(out, k).not.toMatch(/\{\w+\}/); } }
  });
  it('every key used in the source exists in the catalog (static t(...) calls and the closed dynamic families)', () => {
    const used = new Set<string>(); for (const f of walk(join(ROOT, 'src')).filter((x) => /\.(vue|ts)$/.test(x) && !x.includes('/i18n/'))) for (const m of readFileSync(f, 'utf8').matchAll(/\bt[x]?\(\s*'([a-z0-9.\-]+)'/g)) used.add(m[1]!);
    const missing = [...used].filter((k) => !(k in MESSAGES)); expect(missing).toEqual([]); expect(used.size).toBeGreaterThan(250);
    for (const fam of ['status.supported', 'status.not-sufficient', 'status.not-necessary', 'status.inconclusive', 'status.not-tested', 'kind.favorable', 'kind.contradictory', 'kind.neutral', 'hyp.H-STALE-A.title', 'hyp.H-HTTP429.title', 'ev.app.ready', 'ev.request.issued', 'ev.secondary.issued', 'ev.secondary.processed', 'ev.response.processed', 'ev.decision', 'ev.state.commit', 'ev.dom.updated', 'ev.response.released', 'ev.arm.started', 'ev.arm.completed', 'exp.row.queries', 'exp.row.guard']) expect(fam in MESSAGES, fam).toBe(true);
  });
  it('tOr falls back to the raw value for unknown codes instead of showing a key', () => { setLocale('en'); expect(tOr('ev.something-new', 'something-new')).toBe('something-new'); expect(typeName('something-new')).toBe('something-new'); });
});

describe('G5-I18N presentation helpers follow the language', () => {
  it('trust wording, statuses, labels and event names change with the language and nothing else', () => {
    setLocale('en'); expect(trustView('prepared').headline).toBe('Case prepared by the project'); expect(trustView('external').badges.map((b) => b.tone)).toEqual(['ok', 'warn', 'warn']); expect(appSignatureWarning()).toMatch(/not a digital signature/); expect(statusLabel('not-sufficient')).toMatch(/^Not sufficient/); expect(kindLabel('contradictory')).toBe('Contradictory'); expect(typeName('state.commit')).toBe('StateCommit'); expect(typeName('decision')).toBe('decision');
    setLocale('es'); expect(trustView('prepared').headline).toBe('Caso preparado por el proyecto'); expect(appSignatureWarning()).toMatch(/no es una firma digital/); expect(statusLabel('not-sufficient')).toMatch(/^No suficiente/); expect(typeName('decision')).toBe('decisión');
  });
  it('known hypothesis titles and the case title are localized; unknown titles stay as recorded', () => {
    setLocale('en'); expect(hypTitle({ id: 'H-STALE-A', title: 'Respuesta obsoleta A' })).toBe('Stale response A'); expect(hypTitle({ id: 'H-X', title: 'Recorded title' })).toBe('Recorded title'); expect(caseTitle('SearchRace · B-1 · repetición 1')).toBe('SearchRace · B-1 · repetition 1'); expect(caseTitle('Other title')).toBe('Other title');
    setLocale('es'); expect(hypTitle({ id: 'H-STALE-A', title: 'x' })).toBe('Respuesta obsoleta A'); expect(caseTitle('SearchRace · B-1 · repetición 1')).toBe('SearchRace · B-1 · repetición 1');
  });
  it('the timeline layout labels follow the language but ids, order and geometry do not', async () => {
    const f = (await openCaseText(caseText(R1_DIR), 'import')).file; setLocale('en'); const en = layoutTimeRift(f); setLocale('es'); const es = layoutTimeRift(f);
    expect(en.bands.flatMap((b) => b.nodes.map((n) => [n.id, n.x, n.y, n.short]))).toEqual(es.bands.flatMap((b) => b.nodes.map((n) => [n.id, n.x, n.y, n.short]))); expect(en.markers.map((m) => [m.eventId, m.kind])).toEqual(es.markers.map((m) => [m.eventId, m.kind]));
    expect(en.markers[0]!.text).toMatch(/first (incorrect transition|divergent decision)/); expect(es.markers[0]!.text).toMatch(/primera/); expect(en.bands[0]!.nodes[1]!.ariaLabel).toMatch(/event 2 of/); expect(es.bands[0]!.nodes[1]!.ariaLabel).toMatch(/evento 2 de/);
  });
  it('an error keeps its key so the view can re-translate it when the language changes', () => {
    const e = { message: 'x', problems: [], msg: msgOf('exp.err.importFailed', { msg: 'boom' }) }; setLocale('en'); expect(errText(e)).toBe('The imported record was not loaded (the view stays unchanged): boom'); setLocale('es'); expect(errText(e)).toBe('El registro importado no se cargó (la vista queda sin cambios): boom');
    expect(errText({ message: 'raw text', problems: [] })).toBe('raw text');
  });
});

describe('G5-I18N the language never reaches evidence or exports', () => {
  it('Case Export JSON, its hashes and its HTML are byte-identical in English and Spanish', async () => {
    const run = async (lang: 'en' | 'es') => { setLocale(lang); const l = await openCaseText(caseText(R1_DIR), 'import'); return buildCaseExport({ loaded: l, now: () => new Date('2026-12-01T12:00:00.000Z') }); };
    const en = await run('en'); const es = await run('es'); expect(en.jsonText).toBe(es.jsonText); expect(en.htmlText).toBe(es.htmlText); expect(en.manifestText).toBe(es.manifestText); expect(en.export.integrity.canonicalSha256).toBe(es.export.integrity.canonicalSha256);
    expect(en.htmlText).toContain('Origin and trust'); expect(en.htmlText).not.toMatch(/Origen y confianza/); setLocale('es'); expect((await verifyCaseExportText(en.jsonText)).ok).toBe(true);
  });
  it('the canonical case file is not modified by presenting it in either language', async () => {
    const text = caseText(R1_DIR); const a = await openCaseText(text, 'import'); setLocale('en'); trustView('external'); layoutTimeRift(a.file); const b = await openCaseText(text, 'import'); expect(b.sha256).toBe(a.sha256); expect(JSON.stringify(a.file)).toBe(JSON.stringify(b.file));
  });
  it('current locale getter reflects the last setLocale call', () => { setLocale('en'); expect(currentLocale()).toBe('en'); setLocale('es'); expect(currentLocale()).toBe('es'); });
});

describe('G5-I18N experiment statements: presentation only', () => {
  const resultsOf = (r: any) => ({ OFF: r.arms[0] ? deriveArmResult(r.arms[0]) : null, ON: r.arms[1] ? deriveArmResult(r.arms[1]) : null });
  it('Spanish shows the sealed record text untouched; English rebuilds the same sentences from the same results without touching the record', async () => {
    const rec = await goodRecord(); const before = JSON.stringify(rec); setLocale('es'); expect(presentStatements(rec, resultsOf(rec), rec.comparison)).toEqual(rec.statements);
    setLocale('en'); const en = presentStatements(rec, resultsOf(rec), rec.comparison);
    for (const k of ['observation', 'inference', 'experimentalResult'] as const) { expect(en[k].length, k).toBe(rec.statements[k].length); for (const line of en[k]) expect(line, k).not.toMatch(/[áéíóúñ¿¡]/); }
    expect(en.observation[0]).toContain('Guard OFF: request B («kiroween») was accepted (guard-off); request A («kiro») was accepted (guard-off)'); expect(en.observation[0]).toContain('INV-1 violated (1)'); expect(en.observation[1]).toContain('request B («kiroween») was accepted (current); request A («kiro») was rejected (obsolete)'); expect(en.observation[1]).toContain('INV-1 holds');
    expect(en.inference[0]).toContain('the guard decision explains the change in outcome'); expect(en.experimentalResult[0]).toBe('Guard OFF: INV-1 violated, final visible state «kiro». Guard ON: INV-1 holds, final visible state «kiroween».'); expect(en.experimentalResult[1]).toBe('First divergent decision: request A («kiro»): accepted (guard-off) with OFF against rejected (obsolete) with ON.');
    expect(en.limitation).toEqual(rec.statements.limitation); expect(JSON.stringify(rec)).toBe(before);
  });
  it('an incomplete experiment (one arm) is presented as having no comparison, in both languages', async () => {
    const off = await runArm({ guard: 'OFF', runId: armRunId('EXP-20261127T100000Z-0a1b2c3d', 'OFF'), clock: fakeClock() }); const rec = await buildRecord('EXP-20261127T100000Z-0a1b2c3d', { OFF: off, ON: undefined });
    setLocale('en'); const en = presentStatements(rec, { OFF: deriveArmResult(off), ON: null }, rec.comparison); expect(en.observation).toHaveLength(1); expect(en.inference[0]).toMatch(/^There is no comparison/); expect(en.experimentalResult[0]).toMatch(/not available until both arms/);
    setLocale('es'); expect(presentStatements(rec, { OFF: deriveArmResult(off), ON: null }, rec.comparison).inference[0]).toMatch(/^No hay comparación/);
  });
});
