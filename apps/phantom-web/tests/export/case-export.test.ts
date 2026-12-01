// G5 P0-J: Case Export (pd.case-export/1): build, derived summary, hashes, trust, HTML safety, verifier (positive, negative, re-sealed forgeries), G4 annex.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../src/lib/canonical';
import { sha256Hex } from '../../src/lib/hash';
import { openCaseText, type LoadedCase } from '../../src/lib/loader';
import { ExportError, buildCaseExport, sealBody } from '../../src/export/build';
import { deriveSummary } from '../../src/export/summary';
import { esc, renderExportHtml } from '../../src/export/html';
import { validateCaseExport, verifyCaseExportText } from '../../src/export/verify';
import { APP_LIMITATIONS, CASE_EXPORT_SCHEMA, MAX_EXPORT_BYTES } from '../../src/export/contracts';
import { R1_DIR, LEGACY_DIR, caseNames, caseText, reseal } from '../helpers';
import { goodRecord, resealed } from '../experiment/helpers';

const NOW = () => new Date('2026-12-01T12:00:00.000Z');
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const loadPrepared = async (i = 0, dir = R1_DIR): Promise<LoadedCase> => { const t = caseText(dir, i); return openCaseText(t, 'prepared', await sha256Hex(t)); };
const loadImported = async (text: string): Promise<LoadedCase> => openCaseText(text, 'import');
/** What a forger does to an export file: edit anything, then recompute integrity.canonicalSha256 (and optionally the exportId). */
async function sealExport(mut: (e: any) => void): Promise<any> { const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const e = structuredClone(b.export) as any; mut(e); const { integrity, ...body } = e; e.integrity = { ...integrity, canonicalSha256: await sealBody(body) }; return e; }
const problemsOf = (e: unknown) => validateCaseExport(e);

describe('G5-W01 P0-J: the JSON export of a real prepared case', () => {
  it.each([0, 1, 2])('case %i: builds, verifies and is canonical JSON with a stable id', async (i) => {
    const b = await buildCaseExport({ loaded: await loadPrepared(i), now: NOW });
    expect(b.export.schema).toBe(CASE_EXPORT_SCHEMA); expect(b.jsonText).toBe(canonicalJson(b.export)); expect(b.export.exportId).toMatch(/^CX-[0-9a-f]{12}-N$/);
    expect(await problemsOf(JSON.parse(b.jsonText))).toEqual([]); const v = await verifyCaseExportText(b.jsonText); expect(v).toMatchObject({ ok: true, problems: [], declaredTrust: 'prepared', annex: 'none', exportId: b.export.exportId }); expect(v.fileSha256).toBe(sha(b.jsonText));
  });
  it('is deterministic for the same case and clock; the embedded case is unchanged', async () => {
    const a = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW });
    expect(a.jsonText).toBe(b.jsonText); expect(a.htmlText).toBe(b.htmlText); expect(canonicalJson(a.export.case)).toBe(canonicalJson(JSON.parse(caseText(R1_DIR, 0))));
  });
  it('contains PASS, FAIL and CONTROL, the first divergence, INV-1, Ghost DOM and both hypotheses with evidence for and against', async () => {
    const e = (await buildCaseExport({ loaded: await loadPrepared(), now: NOW })).export; const s = e.summary;
    expect(s.rolesPresent.sort()).toEqual(['CONTROL', 'FAIL', 'PASS']); expect(s.rolesMissing).toEqual([]);
    expect(s.firstDivergence.length).toBeGreaterThan(0); expect(s.firstDivergence.some((d) => d.outcome.base === 'accepted' && d.outcome.other === 'rejected' && d.reason.base === 'guard-off' && d.reason.other === 'obsolete')).toBe(true);
    expect(s.firstIncorrectTransitions).toHaveLength(1); expect(s.firstIncorrectTransitions[0]!.commitEventId).toMatch(/#app#12$/); expect(s.inv1.reduce((n, i) => n + i.violations, 0)).toBe(1);
    expect(s.ghost).toHaveLength(3); expect(s.ghost.find((g) => g.role === 'FAIL')!.overwrites).toBeGreaterThan(0); expect(s.ghost.find((g) => g.role === 'PASS')!.overwrites).toBe(0);
    expect(s.hypotheses.map((h) => h.id).sort()).toEqual(['H-HTTP429', 'H-STALE-A']); const st = s.hypotheses.find((h) => h.id === 'H-STALE-A')!; expect(st.status).toBe('supported'); expect(st.favorable.length).toBeGreaterThan(0);
    const h429 = s.hypotheses.find((h) => h.id === 'H-HTTP429')!; expect(h429.status).toBe('not-sufficient'); expect(h429.contradictory.length).toBeGreaterThan(0);
    expect(e.limitations).toEqual([...APP_LIMITATIONS]); expect(e.integrity.note).toContain('not a digital signature');
  });
  it('the summary is derived from the case only (same function, same value)', async () => { const l = await loadPrepared(1); const e = (await buildCaseExport({ loaded: l, now: NOW })).export; expect(canonicalJson(e.summary)).toBe(canonicalJson(deriveSummary(l.file))); });
  it('also exports the original pd.case/1 files (legacy) without changing them', async () => { const t = caseText(LEGACY_DIR, 0); const l = await openCaseText(t, 'import'); const b = await buildCaseExport({ loaded: l, now: NOW }); expect(b.export.origin.caseSchema).toBe('pd.case/1'); expect((await verifyCaseExportText(b.jsonText)).ok).toBe(true); });
  it('lists every available case file', () => { expect(caseNames(R1_DIR)).toHaveLength(3); });
});

describe('G5-W03 hashes cover exactly what is stated', () => {
  it('canonicalSha256 is the SHA-256 of the canonical JSON without the integrity member; file and HTML hashes go to the manifest', async () => {
    const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const { integrity, ...body } = b.export;
    expect(integrity.canonicalSha256).toBe(sha(canonicalJson(body))); expect(b.jsonSha256).toBe(sha(b.jsonText)); expect(b.htmlSha256).toBe(sha(b.htmlText));
    expect(b.manifestText).toBe(`${b.jsonSha256}  ${b.baseName}.json\n${b.htmlSha256}  ${b.baseName}.html\n`);
    expect(b.htmlText).toContain(integrity.canonicalSha256); expect(b.htmlText).not.toContain(b.htmlSha256); expect(JSON.stringify(b.export)).not.toContain(b.htmlSha256);
    expect(integrity.covers.join(' ')).toContain('never its own hash'); expect(integrity.note).toContain('not a digital signature');
  });
  it('the exportId depends on the case and the annex, never on itself', async () => { const a = await buildCaseExport({ loaded: await loadPrepared(0), now: NOW }); const b = await buildCaseExport({ loaded: await loadPrepared(1), now: NOW }); expect(a.export.exportId).not.toBe(b.export.exportId); expect(a.export.exportId).toBe(`CX-${a.export.origin.caseCanonicalSha256.slice(0, 12)}-N`); });
});

describe('G5-W04 trust and provenance are preserved', () => {
  it('an imported case exports as external; a prepared one as prepared; neither is upgraded', async () => {
    const imp = await buildCaseExport({ loaded: await loadImported(caseText(R1_DIR, 0)), now: NOW }); expect(imp.export.origin).toMatchObject({ trust: 'external', openedAs: 'import', indexHashMatches: null }); expect(imp.export.origin.statement).toContain('External case');
    const pre = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); expect(pre.export.origin).toMatchObject({ trust: 'prepared', openedAs: 'prepared', indexHashMatches: true });
  });
  it('a re-opened export is never reported as prepared by the project; the result only says what the file declares', async () => {
    const v = await verifyCaseExportText((await buildCaseExport({ loaded: await loadPrepared(), now: NOW })).jsonText); expect(v.ok).toBe(true); expect(v.statement).toContain('declared by the file'); expect(v.statement).toContain('not a digital signature'); expect(v).not.toHaveProperty('trustedAsPrepared');
  });
  it('a file claiming prepared trust without the index match is rejected, and the trust cannot be flipped after re-sealing', async () => {
    const imp = await buildCaseExport({ loaded: await loadImported(caseText(R1_DIR, 0)), now: NOW }); const e = structuredClone(imp.export) as any; e.origin.trust = 'prepared'; const { integrity, ...body } = e; e.integrity = { ...integrity, canonicalSha256: await sealBody(body) };
    expect((await problemsOf(e)).join(' ')).toMatch(/origin\.trust is inconsistent|origin\.statement/);
  });
});

describe('G5-W02 HTML is simple, navigable and inert', () => {
  const HOSTILE = '<script>window.__pwn=1</script>"><img src=x onerror=alert(1)> javascript:alert(2) &amp; <svg onload=alert(3)>';
  async function hostileExport() {
    const c: any = JSON.parse(caseText(R1_DIR, 0)); c.title = HOSTILE; c.hypotheses[0].title = HOSTILE; c.hypotheses[0].verdict = HOSTILE; c.hypotheses[0].evidence[0].summary = HOSTILE; c.limits.statement = HOSTILE; c.limits.doesNotShow[0] = HOSTILE;
    const l = await loadImported(await reseal(c)); return buildCaseExport({ loaded: l, now: NOW });
  }
  it('no script, no event handler, no remote resource, no form; strict CSP; only in-page anchors', async () => {
    const h = (await buildCaseExport({ loaded: await loadPrepared(), now: NOW })).htmlText;
    expect(h).not.toMatch(/<script/i); expect(h).not.toMatch(/\son[a-z]+\s*=/i); expect(h).not.toMatch(/<(img|iframe|object|embed|link|form|input|base)\b/i); expect(h).not.toMatch(/(https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i); expect(h).toContain("default-src 'none'");
    const hrefs = [...h.matchAll(/href="([^"]*)"/g)].map((m) => m[1]); expect(hrefs.length).toBeGreaterThan(5); expect(hrefs.every((x) => /^#[a-z0-9-]+$/i.test(x!))).toBe(true);
    for (const id of ['origin', 'runs', 'first', 'inv1', 'ghost', 'hyp', 'limits', 'annex', 'integrity']) expect(h).toContain(`id="${id}"`);
  });
  it('hostile text from an imported case is escaped everywhere it is shown', async () => {
    const b = await hostileExport(); const h = b.htmlText; expect(h).not.toContain('<script>window'); expect(h).not.toContain('<img'); expect(h).not.toContain('<svg'); expect(h).toContain(esc(HOSTILE)); expect(h).not.toMatch(/<[a-z][^>]*\son[a-z]+\s*=/i);
    expect([...h.matchAll(/<script/gi)]).toHaveLength(0); expect((await verifyCaseExportText(b.jsonText)).ok).toBe(true);
  });
  it('is a pure function of the export object', async () => { const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); expect(renderExportHtml(JSON.parse(b.jsonText))).toBe(b.htmlText); });
  it('esc() handles the five special characters', () => { expect(esc(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;'); });
  it('says explicitly when there is no annex and keeps the signature warning', async () => { const h = (await buildCaseExport({ loaded: await loadPrepared(), now: NOW })).htmlText; expect(h).toContain('No experiment annex is included'); expect(h).toContain('not a digital signature'); expect(h).toContain('(browser clock, unverified)'); });
});

describe('G5-W05 the verifier rejects altered files, including re-sealed forgeries', () => {
  it.each([
    ['summary edited (first divergence outcome)', (e: any) => { e.summary.firstDivergence[0].outcome.base = 'rejected'; }, /summary does not match/],
    ['hypothesis status in the summary', (e: any) => { e.summary.hypotheses[0].status = 'supported'; e.summary.hypotheses[1].status = 'supported'; }, /summary does not match/],
    ['an INV-1 violation removed from the summary', (e: any) => { e.summary.inv1.forEach((i: any) => { i.violations = 0; i.commitEventIds = []; }); }, /summary does not match/],
    ['limitations rewritten', (e: any) => { e.limitations = ['Everything is proven']; }, /limitations do not match/],
    ['integrity note rewritten (signature claim)', (e: any) => { e.integrity.note = 'CERTIFIED DIGITAL SIGNATURE'; }, /integrity wording/],
    ['origin points to another case id', (e: any) => { e.origin.caseId = 'other'; }, /origin does not describe/],
    ['origin canonical hash changed', (e: any) => { e.origin.caseCanonicalSha256 = '0'.repeat(64); }, /origin\.caseCanonicalSha256/],
    ['export id invented', (e: any) => { e.exportId = 'CX-aaaaaaaaaaaa-N'; }, /exportId/],
    ['generator changed', (e: any) => { e.generator = { app: 'x', module: 'y', version: '9' }; }, /generator/],
    ['bad timestamp', (e: any) => { e.exportedAt = 'yesterday'; }, /exportedAt/],
    ['schema changed', (e: any) => { e.schema = 'pd.case-export/2'; }, /schema must be/],
    ['unknown member added', (e: any) => { e.extra = 1; }, /top-level members/],
    ['member removed', (e: any) => { delete e.summary; }, /top-level members/],
    ['embedded case edited and its own hashes re-sealed, summary left stale', (e: any) => { e.case.hypotheses[0].verdict = 'changed after the fact'; }, /case integrity|summary|case:/],
  ])('re-sealed: %s', async (_n, mut, re) => { const e = await sealExport(mut); const p = (await problemsOf(e)).join(' | '); expect(p).toMatch(re); });
  it('hash not recomputed after an edit', async () => { const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const e = JSON.parse(b.jsonText); e.summary.runs[0].events = 99; expect((await problemsOf(e)).join(' ')).toMatch(/summary does not match|integrity\.canonicalSha256/); const e2 = JSON.parse(b.jsonText); e2.exportedAt = '2026-12-02T00:00:00.000Z'; expect((await problemsOf(e2)).join(' ')).toContain('integrity.canonicalSha256 does not match the content'); });
  it('embedded case edited without re-sealing its hashes', async () => { const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const e = JSON.parse(b.jsonText); e.case.runs[0].events[1].fields.term = 'zzz'; expect((await problemsOf(e)).join(' ')).toMatch(/case/); });
  it('embedded case with a removed run (missing reference) is rejected', async () => { const e = await sealExport((x) => { x.case.runs.pop(); }); expect((await problemsOf(e)).length).toBeGreaterThan(0); });
  it('not JSON, forbidden keys, oversize and non-canonical bytes', async () => {
    expect((await verifyCaseExportText('{nope')).problems[0]).toContain('not valid JSON'); expect((await verifyCaseExportText('[]')).ok).toBe(false); expect((await verifyCaseExportText('null')).ok).toBe(false);
    expect((await verifyCaseExportText('{"__proto__":{"x":1}}')).problems.join(' ')).toContain('__proto__'); expect((await verifyCaseExportText(' '.repeat(MAX_EXPORT_BYTES + 1))).problems[0]).toContain('exceeds');
    const b = await buildCaseExport({ loaded: await loadPrepared(), now: NOW }); const compact = JSON.stringify(JSON.parse(b.jsonText)); const v = await verifyCaseExportText(compact); expect(v.ok).toBe(false); expect(v.problems.join(' ')).toContain('canonical form');
  });
  it('build refuses a case that no longer validates or whose integrity broke after loading', async () => {
    const l = await loadPrepared(); (l.file as any).runs[0].events[0].fields.term = 'tampered'; await expect(buildCaseExport({ loaded: l, now: NOW })).rejects.toBeInstanceOf(ExportError);
    const l2 = await loadPrepared(); (l2.file as any).hypotheses = []; await expect(buildCaseExport({ loaded: l2, now: NOW })).rejects.toBeInstanceOf(ExportError);
  });
});

describe('G5-W04 optional G4 annex keeps its own provenance', () => {
  it('session experiment: attached with local-session origin, fixed provenance flags and the record unchanged', async () => {
    const rec = await goodRecord(); const b = await buildCaseExport({ loaded: await loadPrepared(), annex: { record: rec, origin: 'local-session' }, now: NOW }); const a = b.export.experimentAnnex!;
    expect(a.origin).toBe('local-session'); expect(a.provenance).toMatchObject({ transport: 'simulated-in-browser', verifiedByG2: false, g1PlaywrightCapture: false, signature: 'none', trust: 'local-unverified' }); expect(canonicalJson(a.record)).toBe(canonicalJson(rec)); expect(a.recordSha256).toBe(rec.integrity.canonicalSha256);
    expect(b.export.exportId).toMatch(/^CX-[0-9a-f]{12}-X[0-9a-f]{8}$/); expect(b.export.origin.trust).toBe('prepared'); expect((await verifyCaseExportText(b.jsonText))).toMatchObject({ ok: true, annex: 'local-session' });
    expect(b.htmlText).toContain('Separate provenance'); expect(b.htmlText).toContain('Executed in this browser session'); expect(b.htmlText).toContain('Not processed by the G2 verifier');
  });
  it('imported experiment: external-imported origin; it does not change the case trust', async () => {
    const b = await buildCaseExport({ loaded: await loadImported(caseText(R1_DIR, 0)), annex: { record: await goodRecord(), origin: 'external-imported' }, now: NOW }); expect(b.export.origin.trust).toBe('external'); expect(b.export.experimentAnnex!.origin).toBe('external-imported'); expect(b.htmlText).toContain('Imported external record'); expect((await verifyCaseExportText(b.jsonText)).annex).toBe('external-imported');
  });
  it('an incomplete or invalid experiment cannot be attached', async () => {
    const bad: any = structuredClone(await goodRecord()); bad.arms[1].events.find((e: any) => e.type === 'decision' && e.corr.label === 'A').data.decision = 'accepted'; await expect(buildCaseExport({ loaded: await loadPrepared(), annex: { record: bad, origin: 'local-session' }, now: NOW })).rejects.toBeInstanceOf(ExportError);
    const inc: any = structuredClone(await goodRecord()); inc.status = 'incomplete'; await expect(buildCaseExport({ loaded: await loadPrepared(), annex: { record: inc, origin: 'local-session' }, now: NOW })).rejects.toBeInstanceOf(ExportError);
  });
  it.each([
    ['provenance upgraded to G2-verified', (e: any) => { e.experimentAnnex.provenance.verifiedByG2 = true; }, /provenance/],
    ['provenance says Playwright capture', (e: any) => { e.experimentAnnex.provenance.g1PlaywrightCapture = true; e.experimentAnnex.provenance.trust = 'verified'; }, /provenance/],
    ['origin invented', (e: any) => { e.experimentAnnex.origin = 'g1-official'; }, /origin must be/],
    ['record hash replaced', (e: any) => { e.experimentAnnex.recordSha256 = '1'.repeat(64); }, /recordSha256|exportId/],
    ['record decision flipped (not re-sealed inside)', (e: any) => { e.experimentAnnex.record.arms[1].events.find((x: any) => x.type === 'decision' && x.corr.label === 'A').data.decision = 'accepted'; }, /experiment/],
    ['unknown member in the annex', (e: any) => { e.experimentAnnex.note = 'trust me'; }, /experimentAnnex members/],
  ])('re-sealed export with annex: %s', async (_n, mut, re) => {
    const b = await buildCaseExport({ loaded: await loadPrepared(), annex: { record: await goodRecord(), origin: 'local-session' }, now: NOW }); const e = structuredClone(b.export) as any; mut(e); const { integrity, ...body } = e; e.integrity = { ...integrity, canonicalSha256: await sealBody(body) }; expect((await problemsOf(e)).join(' | ')).toMatch(re);
  });
  it('a record re-sealed with a forged provenance inside is rejected by the G4 validator through the annex', async () => {
    const forged = await resealed((r) => { r.provenance.verifiedByG2 = true; }); const b = await buildCaseExport({ loaded: await loadPrepared(), annex: { record: await goodRecord(), origin: 'local-session' }, now: NOW }); const e = structuredClone(b.export) as any; e.experimentAnnex.record = forged; e.experimentAnnex.recordSha256 = forged.integrity.canonicalSha256;
    e.exportId = `CX-${e.origin.caseCanonicalSha256.slice(0, 12)}-X${forged.integrity.canonicalSha256.slice(0, 8)}`; const { integrity, ...body } = e; e.integrity = { ...integrity, canonicalSha256: await sealBody(body) }; expect((await problemsOf(e)).join(' ')).toContain('not a valid complete experiment');
  });
});
