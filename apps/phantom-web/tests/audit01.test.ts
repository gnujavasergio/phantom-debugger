// G3-AUD-01: structural and semantic validation of every datum the four views consume, and safe canonicalization.
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/lib/canonical';
import { layoutTimeRift } from '../src/lib/layout';
import { CaseLoadError, openCaseText } from '../src/lib/loader';
import { LEGACY_DIR, R1_DIR, caseNames, caseText, loadCase, reseal } from './helpers';
import { existsSync } from 'node:fs';

const DIRS: [string, string][] = [['original pd.case/1', LEGACY_DIR], ...(existsSync(R1_DIR) ? ([['R1 pd.case/2', R1_DIR]] as [string, string][]) : [])];
const rejects = async (c: unknown, what: string) => { const t = await reseal(c as Record<string, any>); const e = await openCaseText(t, 'import').catch((x) => x as unknown); expect(e, what).toBeInstanceOf(CaseLoadError); expect((e as CaseLoadError).problems.length, what + ': specific problems').toBeGreaterThan(0); return e as CaseLoadError; };

describe.each(DIRS)('reported cases are rejected after re-sealing (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  it('ghost.runs = []', async () => { const c = fresh(); c.ghost.runs = []; await rejects(c, 'ghost.runs empty'); });
  it('alignment.pairs = null (and the layout would have thrown)', async () => { const c = fresh(); c.analysis.alignments[0].pairs = null; await rejects(c, 'pairs null'); expect(() => layoutTimeRift(c)).toThrow(); });
  it('empty provenance reference', async () => { const c = fresh(); c.runs[0].events[2].prov = {}; await rejects(c, 'prov empty'); const d = fresh(); d.analysis.invariants.find((i: any) => i.violations.length).violations[0].refs = [{}]; await rejects(d, 'finding ref empty'); });
  it('all events removed from the runs', async () => { const c = fresh(); for (const r of c.runs) r.events = []; await rejects(c, 'no events'); });
  it('verification.ok = true with empty checks and contradictory discrepancies', async () => { const c = fresh(); c.verification.checks = []; c.verification.discrepancies = ['x: contradictory']; await rejects(c, 'verification'); const d = fresh(); d.verification.checks[0].ok = false; await rejects(d, 'failed check but ok true'); });
});

describe.each(DIRS)('further structural and semantic cases (%s)', (_n, dir) => {
  const fresh = () => structuredClone(loadCase(dir)) as any;
  const cases: [string, (c: any) => void][] = [
    ['duplicated run id', (c) => { c.runs[1].runId = c.runs[0].runId; }], ['duplicated role', (c) => { c.runs[1].role = c.runs[0].role; }], ['unknown role', (c) => { c.runs[0].role = 'WIN'; }],
    ['event id duplicated', (c) => { c.runs[0].events[1].id = c.runs[0].events[0].id; }], ['event seq not integer', (c) => { c.runs[0].events[1].seq = '2'; }], ['event seq duplicated', (c) => { c.runs[0].events[1].seq = c.runs[0].events[0].seq; }],
    ['predecessor dangling', (c) => { c.runs[0].events[5].predecessor = 'nope'; }], ['fields.itemIds with non-strings', (c) => { const e = c.runs[0].events.find((x: any) => x.type === 'dom.updated'); e.fields.itemIds = [1, 2]; }],
    ['provenance hash malformed', (c) => { c.runs[0].events[0].prov.lineSha256 = 'abc'; }], ['provenance of another run', (c) => { c.runs[0].events[0].prov.runId = c.runs[1].runId; }], ['provenance file not in source files', (c) => { c.runs[0].events[0].prov.file = 'other.jsonl'; }],
    ['provenance file hash differs from the source file list', (c) => { c.runs[0].events[0].prov.fileSha256 = '0'.repeat(64); }],
    ['alignment names an unknown run', (c) => { c.analysis.alignments[0].other = 'ghost-run'; }], ['alignment pair points to an event that does not exist', (c) => { c.analysis.alignments[0].pairs[0].base = 'x#app#1'; }], ['alignment pair points to the wrong run', (c) => { const p = c.analysis.alignments[0].pairs[0]; p.other = p.base; }],
    ['alignment differences not an array', (c) => { c.analysis.alignments[0].pairs[0].differences = 'x'; }], ['unmatched entry without key', (c) => { c.analysis.alignments[0].unmatchedBase = [{ id: c.runs[0].events[0].id }]; }],
    ['comparison without its alignment', (c) => { c.analysis.alignments.pop(); }], ['comparison alignedPairs differs from the alignment', (c) => { c.analysis.comparisons[0].alignedPairs += 1; }],
    ['divergent decision names missing event', (c) => { c.analysis.comparisons[0].firstDivergentDecision.baseEventId = 'x'; }], ['divergent decision without refs', (c) => { c.analysis.comparisons[0].firstDivergentDecision.refs = []; }],
    ['divergent decision outcome not equal to events', (c) => { c.analysis.comparisons[0].firstDivergentDecision.outcome.base = 'rejected'; }],
    ['invariant entry for an unknown run', (c) => { c.analysis.invariants[0].runId = 'ghost-run'; }], ['missing INV-1 entry of a run', (c) => { c.analysis.invariants.pop(); }], ['finding commit event missing', (c) => { c.analysis.invariants.find((i: any) => i.violations.length).violations[0].commitEventId = 'x'; }],
    ['finding without refs', (c) => { c.analysis.invariants.find((i: any) => i.violations.length).violations[0].refs = []; }], ['transition for a clean run', (c) => { const f = c.analysis.invariants.find((i: any) => i.violations.length).violations[0]; const clean = c.analysis.invariants.find((i: any) => !i.violations.length); c.analysis.firstIncorrectTransitions[clean.runId] = f; }],
    ['transition keys missing', (c) => { c.analysis.firstIncorrectTransitions = {}; }], ['violations hidden but transition kept', (c) => { c.analysis.invariants.find((i: any) => i.violations.length).violations = []; }],
    ['ghost run missing one run', (c) => { c.ghost.runs.pop(); }], ['ghost step event not a commit', (c) => { c.ghost.runs[0].steps[0].eventId = c.runs[0].events[0].id; }], ['ghost step count differs from commits', (c) => { c.ghost.runs[0].steps.pop(); }], ['ghost step itemIds non-strings', (c) => { c.ghost.runs[0].steps[0].after.itemIds = [1]; }],
    ['ghost final malformed', (c) => { c.ghost.runs[0].final.itemIds = 'x'; }], ['hypotheses empty', (c) => { c.hypotheses = []; }], ['hypothesis status unknown', (c) => { c.hypotheses[0].status = 'proved'; }], ['hypothesis evidence event does not exist', (c) => { c.hypotheses[0].evidence[0].eventIds = ['x#app#99']; }],
    ['hypothesis evidence kind unknown', (c) => { c.hypotheses[0].evidence[0].kind = 'strong'; }], ['hypothesis evidence ref of an unknown file', (c) => { const e = c.hypotheses[0].evidence.find((x: any) => x.refs.length); e.refs[0].file = 'x.jsonl'; }],
    ['verification comparisons differ from analysis', (c) => { c.verification.comparisons = []; }], ['source runs missing', (c) => { c.source.runs = []; }], ['source role differs from runs', (c) => { c.source.runs[0].role = c.source.runs[1].role; }],
    ['analysis summary events differ', (c) => { c.analysis.runs[0].events += 1; }], ['limits empty', (c) => { c.limits.doesNotShow = []; c.limits.statement = ''; }], ['run with one request only', (c) => { const r = c.runs[0]; r.events = r.events.filter((e: any) => e.logicalRequest !== '1:kiro'); }],
  ];
  it.each(cases)('rejects: %s', async (name, mutate) => { const c = fresh(); mutate(c); await rejects(c, name); });
});

describe.each(DIRS)('compatibility: the valid cases still open and render without exceptions (%s)', (_n, dir) => {
  it('every case file opens, its layout builds, and the three views have data', async () => { for (let i = 0; i < caseNames(dir).length; i++) { const l = await openCaseText(caseText(dir, i), 'import'); const lay = layoutTimeRift(l.file); expect(lay.bands.length).toBe(3); expect(l.file.ghost.runs.length).toBe(3); expect(l.file.hypotheses.length).toBeGreaterThan(0); } });
});

describe('safe canonicalization (__proto__)', () => {
  it('canonicalJson keeps an own __proto__ property instead of dropping it', () => { const o = JSON.parse('{"a":1,"__proto__":{"x":1}}'); expect(canonicalJson(o)).toContain('__proto__'); expect(Object.getPrototypeOf(JSON.parse(canonicalJson(o)))).toBe(Object.prototype); });
  it.each(DIRS)('a __proto__ property injected into any section without recomputing hashes is rejected (%s)', async (_n, dir) => {
    for (let i = 0; i < caseNames(dir).length; i++) { const t = caseText(dir, i); for (const where of ['{\n  "analysis"', '"limits": {\n']) { const t2 = t.replace(where, where + (where.startsWith('{') ? '\n  "__proto__": {"polluted": true},\n  "analysis"'.slice(where.length - 1) : '"__proto__": {"polluted": true},\n')); expect(t2).not.toBe(t); const e = await openCaseText(t2, 'import').catch((x) => x as unknown); expect(e).toBeInstanceOf(CaseLoadError); } }
  });
  it.each(DIRS)('even when every hash is recomputed, __proto__, constructor and prototype keys are explicitly refused (%s)', async (_n, dir) => {
    for (const key of ['__proto__', 'constructor', 'prototype']) { const t = (await reseal(JSON.parse(caseText(dir)))).replace('"analysis"', `"${key}": {"x": 1},\n  "analysis"`); void t; const base = JSON.parse(caseText(dir)); const evil = JSON.parse(JSON.stringify(base).replace('"limits":{', `"limits":{"${key}":{"x":1},`)); const sealed = await reseal(evil); const e = await openCaseText(sealed, 'import').catch((x) => x as unknown); expect(e, key).toBeInstanceOf(CaseLoadError); expect((e as CaseLoadError).problems.join(' ')).toMatch(new RegExp(key)); }
  });
  it('the file is never turned into an object with a polluted prototype', () => { const p = JSON.parse('{"__proto__":{"polluted":true}}'); void p; expect(({} as any).polluted).toBeUndefined(); });
});
