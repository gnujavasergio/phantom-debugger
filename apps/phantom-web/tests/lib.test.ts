import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { canonicalJson as nodeCanonical, sha256Hex as nodeSha } from '../../../packages/evidence-core/dist/index.js';
import { canonicalJson } from '../src/lib/canonical';
import { sha256Hex } from '../src/lib/hash';
import { layoutTimeRift, neighbour } from '../src/lib/layout';
import { CaseLoadError, openCaseText, validateIndex } from '../src/lib/loader';
import { checkCaseIntegrity, validateCaseShape } from '../src/lib/validate';
import type { CaseFile } from '../src/lib/types';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const CASES = join(ROOT, 'public/cases');
const names = readdirSync(CASES).filter((n) => n.endsWith('.case.json')).sort(); const texts = names.map((n) => readFileSync(join(CASES, n), 'utf8'));
const load = (i = 0): CaseFile => JSON.parse(texts[i]!) as CaseFile;
const resealed = (c: CaseFile): string => { /* a forger who recomputes every hash: used to document the limits of hashes */ return canonicalJson(c); };

describe('browser crypto and canonical JSON match the Node engine (IUI-REQ-003, 011)', () => {
  it('three prepared cases exist', () => { expect(names).toHaveLength(3); });
  it('canonicalJson is byte-identical to evidence-core canonicalJson on every real case file', () => { for (const t of texts) { const c = JSON.parse(t); expect(canonicalJson(c)).toBe(nodeCanonical(c)); expect(canonicalJson(c)).toBe(t); } });
  it('Web Crypto SHA-256 equals the Node hash and the known vector', async () => { expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); expect(await sha256Hex(texts[0]!)).toBe(nodeSha(texts[0]!)); });
  it('the integrity of every prepared case is confirmed by the browser code', async () => { for (let i = 0; i < 3; i++) expect(await checkCaseIntegrity(load(i))).toEqual([]); });
  it('the index hashes match the files', () => { const idx = JSON.parse(readFileSync(join(CASES, 'index.json'), 'utf8')); expect(validateIndex(idx)).toEqual([]); for (const e of idx.cases) expect(nodeSha(readFileSync(join(CASES, e.file), 'utf8'))).toBe(e.sha256); });
});

describe('validation and rejection of invalid or manipulated cases (IUI-REQ-011, 012)', () => {
  it('valid prepared cases open and report the checks', async () => { const idx = JSON.parse(readFileSync(join(CASES, 'index.json'), 'utf8')); const l = await openCaseText(texts[0]!, 'prepared', idx.cases.find((e: { file: string }) => e.file === names[0]).sha256); expect(l.indexHashMatches).toBe(true); expect(l.checkedAt).toBe('browser'); });
  it('rejects non-JSON, empty, truncated, scalar and array input', async () => { for (const t of ['', '{', texts[0]!.slice(0, 5000), 'null', '42', '[]', '"x"']) await expect(openCaseText(t, 'import')).rejects.toBeInstanceOf(CaseLoadError); });
  it('rejects an unsupported schema, missing sections and malformed events with specific problems', async () => {
    const mut = (f: (c: Record<string, unknown>) => void): string => { const c = JSON.parse(texts[0]!); f(c); return JSON.stringify(c); };
    const cases: [string, string][] = [[mut((c) => { c['schema'] = 'pd.case/3'; }), 'schema'], [mut((c) => { delete c['ghost']; }), 'ghost'], [mut((c) => { (c['runs'] as { events: unknown }[])[0]!.events = [{}]; }), 'malformed'], [mut((c) => { (c['verification'] as { ok: boolean }).ok = false; }), 'verification'], [mut((c) => { (c['analysis'] as { status: string }).status = 'rejected'; }), 'analysis']];
    for (const [t, key] of cases) { const e = await openCaseText(t, 'import').catch((x) => x as CaseLoadError); expect(e).toBeInstanceOf(CaseLoadError); expect((e as CaseLoadError).problems.join(' ')).toContain(key); }
  });
  it('rejects any content edit that is not re-sealed (hash mismatch names the section)', async () => {
    const edits: [(c: CaseFile) => void, string][] = [[(c) => { c.hypotheses[0]!.status = 'supported'; }, 'hypotheses'], [(c) => { c.ghost.runs[0]!.final.regionSha256 = 'other-region'; }, 'ghost'], [(c) => { c.runs[0]!.events[3]!.fields.status = 429; }, 'runs'], [(c) => { c.analysis.comparisons[0]!.informationalReasonDifferences = []; }, 'analysis'], [(c) => { c.limits.notes = [c.limits.notes[0]!]; }, 'limits'], [(c) => { c.title = 'otro'; }, 'header']];
    for (const [f, sec] of edits) { const c = load(); f(c); const e = await openCaseText(JSON.stringify(c), 'import').catch((x) => x as CaseLoadError); expect(e).toBeInstanceOf(CaseLoadError); expect((e as CaseLoadError).message).toMatch(/integridad/i); expect((e as CaseLoadError).problems.join(' ')).toContain(sec); }
  });
  it('rejects a prepared case whose bytes differ from the index hash', async () => { await expect(openCaseText(texts[0]!, 'prepared', '0'.repeat(64))).rejects.toThrow(/índice/); });
  it('rejects a case file above the size limit', async () => { await expect(openCaseText(' '.repeat(5 * 1024 * 1024 + 1), 'import')).rejects.toThrow(/MiB/); });
  it('rejects a malformed index', () => { for (const j of [null, {}, { schema: 'pd.case-index/1', cases: [{ file: '../x.json', sha256: 'a', caseId: 1 }] }, { schema: 'x', cases: [] }]) expect(validateIndex(j).length).toBeGreaterThan(0); });
  it('DOCUMENTED LIMIT: a file whose every hash was recomputed by a forger passes the integrity check (hashes are not signatures)', async () => {
    const c = load(); const { integrity: _i, ...rest } = c; void _i; c.title = 'forged'; // recompute exactly like the builder would
    const sections: Record<string, string> = {}; const secs = { header: { schema: c.schema, caseId: c.caseId, title: c.title, builder: c.builder }, source: c.source, analysis: c.analysis, verification: c.verification, runs: c.runs, ghost: c.ghost, hypotheses: c.hypotheses, limits: c.limits };
    for (const [k, v] of Object.entries(secs)) sections[k] = await sha256Hex(canonicalJson(v)); const { integrity: _j, ...body } = c; void _j; void rest;
    const forged = { ...body, integrity: { ...c.integrity, sections, canonicalSha256: await sha256Hex(canonicalJson(body)) } }; const l = await openCaseText(resealed(forged as CaseFile), 'import'); expect(l.file.title).toBe('forged'); expect(l.file.integrity.note).toMatch(/not a digital signature/);
  });
});

describe('Time Rift layout is derived from the case (IUI-REQ-020..023, 007)', () => {
  it('three bands with the event counts of the runs, positioned by order and not by time', () => {
    const c = load(); const l = layoutTimeRift(c); expect(l.bands.map((b) => [b.role, b.nodes.length])).toEqual([['FAIL', 13], ['PASS', 12], ['CONTROL', 12]]);
    for (const b of l.bands) { const xs = b.nodes.map((n) => n.x); expect([...xs].sort((a, z) => a - z)).toEqual(xs); }
    const shifted = structuredClone(c); for (const r of shifted.runs) for (const e of r.events) e.noise.tsWallMs = (e.noise.tsWallMs ?? 0) * 7 + 99; expect(layoutTimeRift(shifted).bands.map((b) => b.nodes.map((n) => n.x))).toEqual(l.bands.map((b) => b.nodes.map((n) => n.x)));
  });
  it('markers come from the analysis: the first incorrect transition and the divergent decisions; removing them removes the markers', () => {
    const c = load(); const l = layoutTimeRift(c); const fail = c.runs[0]!; const t = c.analysis.firstIncorrectTransitions[fail.runId]!;
    expect(l.markers.filter((m) => m.kind === 'first-transition').map((m) => m.eventId)).toEqual([t.commitEventId]); expect(l.markers.filter((m) => m.kind === 'first-divergence')).toHaveLength(3);
    const none = structuredClone(c); for (const k of Object.keys(none.analysis.firstIncorrectTransitions)) none.analysis.firstIncorrectTransitions[k] = null; for (const x of none.analysis.comparisons) x.firstDivergentDecision = null; expect(layoutTimeRift(none).markers).toEqual([]);
  });
  it('unaligned events stay identifiable (the render of request A exists only in FAIL)', () => { const l = layoutTimeRift(load()); const u = l.unpaired.filter((x) => l.nodeById.get(x.id)?.type === 'dom.updated'); expect(u.length).toBeGreaterThan(0); expect(u.every((x) => x.reason === 'sin contraparte')).toBe(true); });
  it('aligned links join PASS with FAIL and CONTROL (adjacent bands) and chain links follow predecessors', () => { const l = layoutTimeRift(load()); expect(l.links.filter((k) => k.kind === 'aligned').length).toBe(12 + 12); expect(l.links.filter((k) => k.kind === 'chain').length).toBeGreaterThan(20); });
  it('keyboard neighbours: left/right within a run, up/down between runs, home/end at the ends', () => {
    const l = layoutTimeRift(load()); const a = l.bands[0]!.nodes; const id = a[4]!.id;
    expect(neighbour(l, id, 'ArrowRight')).toBe(a[5]!.id); expect(neighbour(l, id, 'ArrowLeft')).toBe(a[3]!.id); expect(neighbour(l, a[0]!.id, 'ArrowLeft')).toBeNull(); expect(neighbour(l, a[12]!.id, 'ArrowRight')).toBeNull();
    expect(neighbour(l, id, 'ArrowDown')).toBe(l.bands[1]!.nodes[4]!.id); expect(neighbour(l, l.bands[1]!.nodes[4]!.id, 'ArrowUp')).toBe(id); expect(neighbour(l, id, 'ArrowUp')).toBeNull(); expect(neighbour(l, id, 'Home')).toBe(a[0]!.id); expect(neighbour(l, id, 'End')).toBe(a[12]!.id);
  });
});

describe('source safety and accessibility tokens (IUI-REQ-032, 050, 053)', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const files = walk(join(ROOT, 'src'));
  it('no v-html, innerHTML, eval or dynamic code in the application sources', () => { for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/v-html|innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|document\.write/); });
  it('no external URLs or third-party requests in the sources and the only runtime dependency is Vue', () => {
    for (const f of [...files, join(ROOT, 'index.html')]) expect(readFileSync(f, 'utf8').replace(/http-equiv[^>]+>/, ''), f).not.toMatch(/https?:\/\//); const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); expect(Object.keys(pkg.dependencies)).toEqual(['vue']);
  });
  it('colour contrast of the theme tokens is at least WCAG AA (4.5:1) on every background used for text', () => {
    const css = readFileSync(join(ROOT, 'src/styles.css'), 'utf8'); const tok = (n: string): string => (new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`).exec(css) as RegExpExecArray)[1] as string;
    const lum = (h: string): number => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
    for (const fg of ['text', 'muted', 'accent', 'violet', 'ok', 'bad', 'warn']) for (const bg of ['bg', 'panel', 'panel2']) expect(ratio(tok(fg), tok(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#0b0914', '#7aa7ff')).toBeGreaterThanOrEqual(4.5); for (const f of ['#7aa7ff', '#5fd7e6', '#ffb454', '#c1a8ff', '#7ee787', '#aaa3c2']) expect(ratio('#0b0914', f), f).toBeGreaterThanOrEqual(4.5);
  });
  it('the stylesheet supports reduced motion and visible focus', () => { const css = readFileSync(join(ROOT, 'src/styles.css'), 'utf8'); expect(css).toMatch(/prefers-reduced-motion: reduce/); expect(css).toMatch(/:focus-visible/); });
});
