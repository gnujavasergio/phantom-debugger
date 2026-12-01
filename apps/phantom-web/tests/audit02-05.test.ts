// G3-AUD-02 (trust wording), G3-AUD-03 (evidence references), G3-AUD-05 (derivations) — web side.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CaseLoadError, openCaseText, trustLevel, validateIndex } from '../src/lib/loader';
import { latestIssuedQuery, trustView } from '../src/lib/model';
import { LEGACY_DIR, R1_DIR, caseNames, caseText, loadCase, reseal } from './helpers';

const idx = (dir: string) => JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));

describe('G3-AUD-02 · the confidence level is communicated by origin', () => {
  it('a prepared case matched against the distributed index is "prepared"', async () => {
    const e = idx(R1_DIR).cases[0]; const l = await openCaseText(readFileSync(join(R1_DIR, e.file), 'utf8'), 'prepared', e.sha256); expect(trustLevel(l)).toBe('prepared'); const v = trustView('prepared');
    expect(v.badges.map((b) => b.text)).toEqual(['Hash coincide con el índice distribuido', 'Integridad interna comprobada ahora', 'Verificación registrada al generar']);
  });
  it('the same file imported by the user is "external": integrity only, origin declared by the file, authenticity not confirmed', async () => {
    const l = await openCaseText(caseText(R1_DIR), 'import'); expect(trustLevel(l)).toBe('external'); const v = trustView('external'); const all = [...v.badges.map((b) => b.text), ...v.statements].join(' | ');
    expect(all).toMatch(/declarad/); expect(all).toMatch(/Autenticidad no confirmada/); expect(all).toMatch(/no prueban autoría/); expect(all).not.toMatch(/Verificación registrada al generar|coincide con el índice/); expect(v.badges.every((b) => b.tone === 'ok' ? /Integridad interna/.test(b.text) : true)).toBe(true);
  });
  it('a re-sealed forged external case opens only as external, never with project-level guarantees', async () => {
    const c: any = structuredClone(loadCase(R1_DIR)); c.title = 'caso falsificado'; c.hypotheses[1].verdict = 'dictamen falsificado'; const l = await openCaseText(await reseal(c), 'import'); expect(trustLevel(l)).toBe('external'); expect(l.indexHashMatches).toBeNull();
    const asPrepared = await openCaseText(await reseal(c), 'prepared', idx(R1_DIR).cases[0].sha256).catch((x) => x); expect(asPrepared).toBeInstanceOf(CaseLoadError); // presented as prepared it fails the index hash
  });
  it('a prepared case without a matching index hash is never "prepared"', async () => { const l = await openCaseText(caseText(R1_DIR), 'prepared', null); expect(trustLevel(l)).toBe('external'); });
  it('the index of the R1 cases is valid and the three files match it', () => { expect(validateIndex(idx(R1_DIR))).toEqual([]); expect(idx(R1_DIR).cases).toHaveLength(3); });
});

describe('G3-AUD-03 · every item presented as evidence is navigable and referenced', () => {
  it.each(caseNames(R1_DIR).map((n, i) => [n, i] as const))('R1 case %s: evidence items carry events and original references; interpretations carry none', (_n, i) => {
    const c = loadCase(R1_DIR, i); expect(c.schema).toBe('pd.case/2'); const ids = new Set(c.runs.flatMap((r) => r.events.map((e) => e.id))); let evidence = 0; let interp = 0;
    for (const h of c.hypotheses) for (const e of h.evidence) {
      if (e.claim === 'evidence') { evidence++; expect(e.eventIds.length, e.id).toBeGreaterThan(0); expect(e.refs.length, e.id).toBeGreaterThan(0); for (const id of e.eventIds) expect(ids.has(id), `${e.id} -> ${id}`).toBe(true); for (const r of e.refs) { expect(r.lineSha256).toMatch(/^[0-9a-f]{64}$/); expect(r.fileSha256).toMatch(/^[0-9a-f]{64}$/); expect(r.line).toBeGreaterThan(0); expect(r.runId).toBeTruthy(); expect(r.file).toMatch(/\.jsonl$/); } }
      else { interp++; expect(e.claim).toBe('interpretation'); expect(e.eventIds).toEqual([]); expect(e.refs).toEqual([]); }
    }
    expect(evidence).toBeGreaterThanOrEqual(10); expect(interp).toBeGreaterThanOrEqual(1);
  });
  it('the original pd.case/1 cases had the reported gap: items without references or events (documented, still readable)', () => {
    let missing = 0; const names: string[] = []; for (let i = 0; i < 3; i++) for (const h of loadCase(LEGACY_DIR, i).hypotheses) for (const e of h.evidence) if (e.refs.length === 0 || e.eventIds.length === 0) { missing++; names.push(e.id.replace(/-SR-.*$/, '')); }
    expect(missing).toBe(18); expect([...new Set(names)].sort()).toEqual(['h429-cmp', 'hstale-clean', 'hstale-confound', 'hstale-corr'].sort().filter((x) => names.includes(x)));
  });
  it('a R1 case in which evidence loses its references or points to an unknown event is rejected after re-sealing', async () => {
    for (const mutate of [(c: any) => { c.hypotheses[1].evidence.find((e: any) => e.claim === 'evidence').refs = []; }, (c: any) => { c.hypotheses[1].evidence.find((e: any) => e.claim === 'evidence').eventIds = []; }, (c: any) => { c.hypotheses[0].evidence[0].eventIds = ['SR-X#app#1']; }, (c: any) => { c.hypotheses[1].evidence.find((e: any) => e.claim === 'interpretation').refs = [structuredClone(c.runs[0].events[0].prov)]; }, (c: any) => { c.hypotheses[1].evidence.find((e: any) => e.claim === 'evidence').claim = 'maybe'; }]) {
      const c: any = structuredClone(loadCase(R1_DIR)); mutate(c); const e = await openCaseText(await reseal(c), 'import').catch((x) => x); expect(e).toBeInstanceOf(CaseLoadError);
    }
  });
});

describe('G3-AUD-05 · derivations', () => {
  it('the expected query is the latest issued query of each run, from its own request.issued events', () => {
    const c = loadCase(R1_DIR); for (const r of c.runs) expect(latestIssuedQuery(c, r.runId)).toBe('kiroween');
    const d = structuredClone(c); const fail = d.runs[0]!; for (const e of fail.events) if (e.type === 'request.issued') e.issueSeq = e.logicalRequest === '1:kiro' ? 9 : 2; expect(latestIssuedQuery(d, fail.runId)).toBe('kiro'); expect(latestIssuedQuery(d, d.runs[1]!.runId)).toBe('kiroween'); // other runs unaffected
    expect(latestIssuedQuery(c, 'unknown')).toBeNull();
  });
  it('it does not depend on the commits: removing the commits of the run does not change it', () => { const c = structuredClone(loadCase(R1_DIR)); const r = c.runs[0]!; r.events = r.events.filter((e) => e.type !== 'state.commit'); expect(latestIssuedQuery(c, r.runId)).toBe('kiroween'); });
});
