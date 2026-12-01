import { canonicalJson } from './canonical';
import { sha256Hex } from './hash';
import type { CaseFile } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNEStr = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isArr = (v: unknown): v is unknown[] => Array.isArray(v);
const HEX = /^[0-9a-f]{64}$/; const isHex = (v: unknown): v is string => isStr(v) && HEX.test(v); const hexOrNull = (v: unknown): boolean => v === null || isHex(v);
export const MAX_CASE_BYTES = 5 * 1024 * 1024;
export const SECTION_NAMES = ['header', 'source', 'analysis', 'verification', 'runs', 'ghost', 'hypotheses', 'limits'] as const;
export const SCHEMAS = ['pd.case/1', 'pd.case/2'] as const;
const ROLES = ['FAIL', 'PASS', 'CONTROL']; const STATUSES = ['supported', 'not-sufficient', 'not-necessary', 'inconclusive', 'not-tested']; const KINDS = ['favorable', 'contradictory', 'neutral'];
const PROV_FILES = ['app-events.jsonl', 'state-commits.jsonl']; const MAX_DEPTH = 40; const MAX_PROBLEMS = 40;
const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'];

/** Rejects keys that can alter prototypes (explicit refusal, G3-AUD-01) and bounds the depth. Works on the parsed JSON, where "__proto__" is an own property. */
export function forbiddenKeys(v: unknown, path = '$', depth = 0, out: string[] = []): string[] {
  if (out.length > 5) return out; if (depth > MAX_DEPTH) { out.push(`${path}: nesting is too deep`); return out; }
  if (isArr(v)) v.forEach((x, i) => forbiddenKeys(x, `${path}[${i}]`, depth + 1, out));
  else if (typeof v === 'object' && v !== null) for (const k of Object.getOwnPropertyNames(v)) { if (FORBIDDEN_KEYS.includes(k)) out.push(`${path}: the key "${k}" is not allowed`); else forbiddenKeys((v as Obj)[k], `${path}.${k}`, depth + 1, out); }
  return out;
}

/**
 * Structural and semantic validation of a case file (IUI-REQ-011, 012, 060..064). It checks everything the four views consume: cardinalities, uniqueness,
 * types, enumerations and the relations between runs, events, alignments, findings, references, ghost steps, hypotheses and verification.
 * Never throws; returns the problems. An empty list means the case can be rendered.
 */
export function validateCaseShape(c: unknown): string[] {
  const p: string[] = []; const need = (ok: boolean, m: string): boolean => { if (!ok && p.length < MAX_PROBLEMS) p.push(m); return ok; };
  try {
    p.push(...forbiddenKeys(c)); if (p.length) return p;
    if (!need(isObj(c), 'the document is not a JSON object')) return p; const d = c as Obj;
    if (!need((SCHEMAS as readonly unknown[]).includes(d['schema']), `unsupported schema ${JSON.stringify(d['schema'])} (expected pd.case/1 or pd.case/2)`)) return p; const v2 = d['schema'] === 'pd.case/2';
    need(isNEStr(d['caseId']) && isNEStr(d['title']), 'caseId and title are required'); need(isObj(d['builder']) && isNEStr((d['builder'] as Obj)['name']) && isNEStr((d['builder'] as Obj)['version']), 'builder must have name and version');
    for (const k of ['source', 'analysis', 'verification', 'ghost', 'limits', 'integrity'] as const) need(isObj(d[k]), `${k} must be an object`);
    for (const k of ['runs', 'hypotheses'] as const) need(isArr(d[k]), `${k} must be an array`);
    if (p.length) return p;
    const integ = d['integrity'] as Obj; need(isObj(integ['sections']) && isHex(integ['canonicalSha256']), 'integrity must have sections and a 64-hex canonicalSha256');
    if (isObj(integ['sections'])) for (const n of SECTION_NAMES) need(isHex((integ['sections'] as Obj)[n]), `integrity.sections.${n} is missing or malformed`);

    // ---- runs and events
    const runsA = d['runs'] as unknown[]; if (!need(runsA.length >= 1 && runsA.length <= 6, 'a case needs between 1 and 6 runs')) return p;
    const runIds: string[] = []; const roles: string[] = []; const eventsOf = new Map<string, Map<string, Obj>>(); const allEvents = new Map<string, string>(); const commitsOf = new Map<string, Set<string>>();
    runsA.forEach((r, i) => {
      if (!need(isObj(r) && isNEStr(r['runId']) && ROLES.includes(r['role'] as string) && isArr(r['events']) && (r['profile'] === null || isStr(r['profile'])), `runs[${i}] needs runId, role, profile and events`)) return;
      const run = r as Obj; const rid = run['runId'] as string; need(!runIds.includes(rid), `runs[${i}]: duplicated run id`); need(!roles.includes(run['role'] as string), `runs[${i}]: duplicated role ${String(run['role'])}`); runIds.push(rid); roles.push(run['role'] as string);
      const evs = run['events'] as unknown[]; need(evs.length >= 4 && evs.length <= 5000, `runs[${i}]: a run needs between 4 and 5000 events (it has ${evs.length})`);
      const byId = new Map<string, Obj>(); const seqs = new Set<number>(); const commits = new Set<string>();
      evs.forEach((e, j) => {
        const w = `runs[${i}].events[${j}]`; if (!need(isObj(e) && isNEStr(e['id']) && (e['id'] as string).startsWith(rid + '#') && isNEStr(e['type']) && isInt(e['seq']) && (e['seq'] as number) >= 1 && (e['stage'] === null || isInt(e['stage'])) && isStr(e['runId']) && e['runId'] === rid && isNEStr(e['source']), `${w} is malformed`)) return; const ev = e as Obj;
        need(!byId.has(ev['id'] as string) && !allEvents.has(ev['id'] as string), `${w}: duplicated event id`); need(!seqs.has(ev['seq'] as number), `${w}: duplicated seq`); seqs.add(ev['seq'] as number); byId.set(ev['id'] as string, ev); allEvents.set(ev['id'] as string, rid); if (ev['type'] === 'state.commit') commits.add(ev['id'] as string);
        for (const k of ['requestId', 'label', 'logicalRequest', 'releaseId', 'predecessor'] as const) need(ev[k] === null || isNEStr(ev[k]), `${w}.${k} must be a string or null`); need(ev['issueSeq'] === null || (isInt(ev['issueSeq']) && (ev['issueSeq'] as number) >= 1), `${w}.issueSeq must be an integer >= 1 or null`);
        const f = ev['fields']; if (need(isObj(f), `${w}.fields must be an object`)) { const fo = f as Obj;
          for (const k of ['decision', 'reason', 'kind', 'term'] as const) need(fo[k] === null || isStr(fo[k]), `${w}.fields.${k} must be a string or null`); for (const k of ['commitSeq', 'versionBefore', 'versionAfter', 'status', 'latestIssuedSeq'] as const) need(fo[k] === null || isInt(fo[k]), `${w}.fields.${k} must be an integer or null`);
          need(fo['mutated'] === null || typeof fo['mutated'] === 'boolean', `${w}.fields.mutated must be a boolean or null`); need(fo['itemIds'] === null || (isArr(fo['itemIds']) && (fo['itemIds'] as unknown[]).every(isStr)), `${w}.fields.itemIds must be an array of strings or null`);
          for (const k of ['stateBefore', 'stateAfter'] as const) need(fo[k] === null || isState(fo[k]), `${w}.fields.${k} must be a state or null`);
          if (ev['type'] === 'decision') need(fo['decision'] === 'accepted' || fo['decision'] === 'rejected', `${w}: a decision event needs decision accepted or rejected`);
          if (ev['type'] === 'state.commit') need(typeof fo['mutated'] === 'boolean' && isInt(fo['commitSeq']) && isState(fo['stateBefore']) && isState(fo['stateAfter']), `${w}: a state.commit event needs mutated, commitSeq and both states`); }
        const n = ev['noise']; need(isObj(n) && ((n as Obj)['tsWallMs'] === null || isInt((n as Obj)['tsWallMs'])) && ((n as Obj)['tsPerfMs'] === null || typeof (n as Obj)['tsPerfMs'] === 'number') && ((n as Obj)['releaseId'] === null || isStr((n as Obj)['releaseId'])), `${w}.noise is malformed`);
        const pr = ev['prov']; need(isProv(pr) && (pr as Obj)['runId'] === rid && PROV_FILES.includes((pr as Obj)['file'] as string), `${w}.prov is not a valid provenance of this run`);
      });
      for (const [id, e] of byId) if (e['predecessor'] !== null) need(byId.has(e['predecessor'] as string) && e['predecessor'] !== id, `${id}: predecessor does not exist in the run`);
      const issued = [...byId.values()].filter((e) => e['type'] === 'request.issued').length; need(issued >= 2, `runs[${i}]: at least 2 request.issued events are required (found ${issued})`); need(commits.size >= 1 && [...byId.values()].some((e) => e['type'] === 'decision'), `runs[${i}]: at least one decision and one state.commit are required`);
      eventsOf.set(rid, byId); commitsOf.set(rid, commits);
    });
    if (p.length) return p; need(runIds.length === new Set(runIds).size, 'run ids must be unique');

    // ---- source
    const src = d['source'] as Obj; need(isNEStr(src['batch']) && isInt(src['repetition']) && isArr(src['runs']), 'source needs batch, repetition and runs'); const filesOf = new Map<string, Map<string, string>>();
    if (isArr(src['runs'])) { need((src['runs'] as unknown[]).length === runIds.length, 'source.runs must list every run');
      (src['runs'] as unknown[]).forEach((r, i) => { if (!need(isObj(r) && runIds.includes(r['runId'] as string) && ROLES.includes(r['role'] as string) && hexOrNull(r['receiptSha256']) && hexOrNull(r['manifestSha256']) && isArr(r['files']) && isObj(r['finalState']), `source.runs[${i}] is malformed`)) return; const sr = r as Obj;
        need(roles[runIds.indexOf(sr['runId'] as string)] === sr['role'], `source.runs[${i}]: the role differs from the run`); const m = new Map<string, string>();
        (sr['files'] as unknown[]).forEach((f, j) => { need(isObj(f) && isNEStr(f['path']) && isHex(f['sha256']) && isInt(f['size']), `source.runs[${i}].files[${j}] is malformed`); if (isObj(f) && isStr(f['path']) && isStr(f['sha256'])) m.set(f['path'], f['sha256']); });
        need(PROV_FILES.every((x) => m.has(x)), `source.runs[${i}]: the sealed file list must include ${PROV_FILES.join(' and ')}`); filesOf.set(sr['runId'] as string, m); const fs = sr['finalState'] as Obj; need(isNEStr(fs['path']) && isHex(fs['sha256']), `source.runs[${i}].finalState is malformed`); }); need(filesOf.size === runIds.length, 'source.runs must cover every run exactly once'); }

    // provenance must correspond to the sealed file list
    for (const [rid, byId] of eventsOf) for (const e of byId.values()) { const pr = e['prov'] as Obj; const want = filesOf.get(rid)?.get(pr['file'] as string); if (want !== undefined) need(want === pr['fileSha256'], `${String(e['id'])}: provenance file hash differs from the sealed file list`); else need(false, `${String(e['id'])}: provenance names a file that is not in the sealed list`); }
    const refOk = (r: unknown, w: string): boolean => { if (!need(isProv(r) && runIds.includes((r as Obj)['runId'] as string), `${w}: not a valid reference to a run of the case`)) return false; const o = r as Obj; const want = filesOf.get(o['runId'] as string)?.get(o['file'] as string); return need(want !== undefined && want === o['fileSha256'], `${w}: the reference names a file or hash that is not in the sealed list`); };
    const refsOk = (rs: unknown, w: string, min = 1): void => { if (need(isArr(rs) && (rs as unknown[]).length >= min, `${w}: at least ${min} reference(s) required`)) (rs as unknown[]).forEach((r, k) => refOk(r, `${w}[${k}]`)); };
    const eventIn = (id: unknown, rid: unknown): boolean => isStr(id) && isStr(rid) && !!eventsOf.get(rid)?.has(id);

    // ---- analysis
    const an = d['analysis'] as Obj; need(an['schema'] === 'pd.analysis/1' && an['status'] === 'analyzed', 'analysis must be a pd.analysis/1 with status analyzed');
    for (const k of ['comparisons', 'alignments', 'invariants', 'uncertainties', 'issues', 'runs', 'inputs'] as const) need(isArr(an[k]), `analysis.${k} must be an array`); need(isObj(an['firstIncorrectTransitions']), 'analysis.firstIncorrectTransitions must be an object');
    if (p.length) return p;
    (an['issues'] as unknown[]).forEach((x, i) => need(isObj(x) && isNEStr(x['code']) && ['error', 'warning', 'info'].includes(x['severity'] as string) && isStr(x['message']) && x['severity'] !== 'error', `analysis.issues[${i}] is malformed or is an error`));
    (an['uncertainties'] as unknown[]).forEach((x, i) => need(isObj(x) && isNEStr(x['code']) && isStr(x['message']) && isArr(x['runIds']) && isArr(x['eventIds']), `analysis.uncertainties[${i}] is malformed`));
    need((an['inputs'] as unknown[]).length === runIds.length && (an['inputs'] as unknown[]).every((x) => isObj(x) && runIds.includes(x['runId'] as string)), 'analysis.inputs must cover every run');
    need((an['runs'] as unknown[]).length === runIds.length && (an['runs'] as unknown[]).every((x) => isObj(x) && runIds.includes(x['runId'] as string) && x['events'] === eventsOf.get(x['runId'] as string)?.size), 'analysis.runs must match the events of every run');
    const al = an['alignments'] as unknown[]; const alKeys: string[] = [];
    al.forEach((a, i) => {
      if (!need(isObj(a) && runIds.includes(a['base'] as string) && runIds.includes(a['other'] as string) && a['base'] !== a['other'] && isArr(a['pairs']) && isArr(a['unmatchedBase']) && isArr(a['unmatchedOther']) && isArr(a['ambiguities']) && (a['orderDifferences'] === null || isObj(a['orderDifferences'])) && isArr(a['unverifiable']), `analysis.alignments[${i}] is malformed or names an unknown run`)) return; const x = a as Obj; alKeys.push(`${x['base'] as string}|${x['other'] as string}`);
      (x['pairs'] as unknown[]).forEach((q, j) => need(isObj(q) && isNEStr(q['key']) && eventIn(q['base'], x['base']) && eventIn(q['other'], x['other']) && isArr(q['differences']) && (q['differences'] as unknown[]).every((df) => isObj(df) && isNEStr(df['field'])) && isObj(q['temporal']), `analysis.alignments[${i}].pairs[${j}] is malformed or points to an event that is not in its run`));
      for (const [side, other] of [['unmatchedBase', 'base'], ['unmatchedOther', 'other']] as const) (x[side] as unknown[]).forEach((q, j) => need(isObj(q) && isNEStr(q['key']) && eventIn(q['id'], x[other]), `analysis.alignments[${i}].${side}[${j}] is malformed or points to an event that is not in its run`));
      (x['ambiguities'] as unknown[]).forEach((q, j) => need(isObj(q) && isNEStr(q['key']) && (q['side'] === 'base' || q['side'] === 'other') && isArr(q['ids']) && (q['ids'] as unknown[]).every((id) => eventIn(id, x[q['side'] as string])), `analysis.alignments[${i}].ambiguities[${j}] is malformed`));
    });
    need(new Set(alKeys).size === alKeys.length, 'analysis.alignments: duplicated pair of runs');
    const cmps = an['comparisons'] as unknown[]; const cKeys: string[] = [];
    cmps.forEach((c2, i) => {
      if (!need(isObj(c2) && runIds.includes(c2['base'] as string) && runIds.includes(c2['other'] as string) && c2['base'] !== c2['other'] && isInt(c2['alignedPairs']) && isArr(c2['informationalReasonDifferences']) && 'firstDivergentDecision' in c2 && 'corroboration' in c2, `analysis.comparisons[${i}] is malformed or names an unknown run`)) return; const x = c2 as Obj; cKeys.push(`${x['base'] as string}|${x['other'] as string}`);
      const a = al.find((y) => isObj(y) && y['base'] === x['base'] && y['other'] === x['other']) as Obj | undefined; need(!!a, `analysis.comparisons[${i}] has no alignment`); if (a && isArr(a['pairs'])) need(a['pairs'].length === x['alignedPairs'], `analysis.comparisons[${i}].alignedPairs differs from its alignment`);
      const dd = x['firstDivergentDecision'] as Obj | null; if (dd !== null) { if (need(isNEStr(dd['logicalRequest']) && isInt(dd['processingPosition']) && isObj(dd['outcome']) && isObj(dd['reason']) && eventIn(dd['baseEventId'], x['base']) && eventIn(dd['otherEventId'], x['other']), `analysis.comparisons[${i}].firstDivergentDecision is malformed or points to events that are not in its runs`)) { const o = dd['outcome'] as Obj; const b = eventsOf.get(x['base'] as string)?.get(dd['baseEventId'] as string); const t = eventsOf.get(x['other'] as string)?.get(dd['otherEventId'] as string);
        need(b?.['type'] === 'decision' && t?.['type'] === 'decision' && o['base'] !== o['other'] && o['base'] === (b?.['fields'] as Obj | undefined)?.['decision'] && o['other'] === (t?.['fields'] as Obj | undefined)?.['decision'], `analysis.comparisons[${i}].firstDivergentDecision does not match the decision events it names`); refsOk(dd['refs'], `analysis.comparisons[${i}].firstDivergentDecision.refs`, 2); } }
      (x['informationalReasonDifferences'] as unknown[]).forEach((q, j) => { if (need(isObj(q) && isNEStr(q['logicalRequest']) && isObj(q['reason']), `analysis.comparisons[${i}].informationalReasonDifferences[${j}] is malformed`)) refsOk((q as Obj)['refs'], `analysis.comparisons[${i}].informationalReasonDifferences[${j}].refs`, 2); });
      const co = x['corroboration'] as Obj | null; if (co !== null) { if (need(isObj(co) && isNEStr(co['logicalRequest']) && isObj(co['stateAfter']), `analysis.comparisons[${i}].corroboration is malformed`)) refsOk(co['refs'], `analysis.comparisons[${i}].corroboration.refs`, 2); }
    });
    need(new Set(cKeys).size === cKeys.length && cKeys.length === alKeys.length && cKeys.every((k) => alKeys.includes(k)), 'analysis.comparisons and analysis.alignments must describe the same pairs of runs, without duplicates');
    // every run takes part in the comparisons, and the comparisons connect all runs (a case cannot drop its comparisons)
    if (runIds.length >= 2) { need(cKeys.length >= runIds.length - 1, `at least ${runIds.length - 1} comparisons are required for ${runIds.length} runs`); const parent = new Map(runIds.map((r) => [r, r] as const)); const find = (r: string): string => { let x = r; while (parent.get(x) !== x) x = parent.get(x) as string; return x; }; for (const k of cKeys) { const [a, b] = k.split('|') as [string, string]; parent.set(find(a), find(b)); } need(new Set(runIds.map(find)).size === 1, 'the comparisons must connect every run of the case'); }
    // the first divergent decision is recomputed from the events: it can neither be hidden nor invented (SearchRace: one decision per logical request)
    const decisionsOf = (rid: string): Obj[] => [...(eventsOf.get(rid)?.values() ?? [])].filter((e) => e['type'] === 'decision').sort((a, b) => (a['seq'] as number) - (b['seq'] as number));
    cmps.forEach((c2, i) => { if (!isObj(c2) || !runIds.includes(c2['base'] as string) || !runIds.includes(c2['other'] as string)) return; const bd = decisionsOf(c2['base'] as string); const od = decisionsOf(c2['other'] as string); let pos = 0; let first: Obj | null = null;
      for (const dc of bd) { pos += 1; const lr = dc['logicalRequest']; const m = od.filter((y) => y['logicalRequest'] === lr); if (lr === null || m.length !== 1 || bd.filter((y) => y['logicalRequest'] === lr).length !== 1) continue; const o = m[0] as Obj; if ((dc['fields'] as Obj)['decision'] !== (o['fields'] as Obj)['decision']) { first = { logicalRequest: lr, processingPosition: pos, baseEventId: dc['id'], otherEventId: o['id'], base: (dc['fields'] as Obj)['decision'], other: (o['fields'] as Obj)['decision'] }; break; } }
      const claimed = c2['firstDivergentDecision'] as Obj | null; if (first === null) need(claimed === null, `analysis.comparisons[${i}] reports a divergent decision that the events do not contain`);
      else if (!need(claimed !== null && isObj(claimed), `analysis.comparisons[${i}] omits the first divergent decision found in the events (${String(first['logicalRequest'])})`)) return; else { const co2 = claimed as Obj; const oc = co2['outcome'] as Obj; need(co2['logicalRequest'] === first['logicalRequest'] && co2['processingPosition'] === first['processingPosition'] && co2['baseEventId'] === first['baseEventId'] && co2['otherEventId'] === first['otherEventId'] && oc['base'] === first['base'] && oc['other'] === first['other'], `analysis.comparisons[${i}].firstDivergentDecision differs from the first divergent decision recomputed from the events`); } });
    // invariants and first incorrect transitions
    const inv = an['invariants'] as unknown[]; const seen = new Set<string>(); const findings = new Map<string, Obj[]>();
    inv.forEach((q, i) => {
      if (!need(isObj(q) && q['invariantId'] === 'INV-1' && runIds.includes(q['runId'] as string) && isInt(q['checked']) && (q['checked'] as number) >= 0 && isArr(q['violations']), `analysis.invariants[${i}] is malformed (only INV-1 over the runs of the case is accepted)`)) return; const x = q as Obj; need(!seen.has(x['runId'] as string), `analysis.invariants[${i}]: duplicated INV-1 entry`); seen.add(x['runId'] as string);
      need((x['checked'] as number) === [...(eventsOf.get(x['runId'] as string)?.values() ?? [])].filter((e) => e['type'] === 'state.commit' && (e['fields'] as Obj)['mutated'] === true).length, `analysis.invariants[${i}].checked differs from the mutating commits of the run`);
      (x['violations'] as unknown[]).forEach((fd, j) => { const w = `analysis.invariants[${i}].violations[${j}]`; if (!need(isFinding(fd) && (fd as Obj)['runId'] === x['runId'] && (fd as Obj)['invariantId'] === 'INV-1' && eventIn((fd as Obj)['commitEventId'], x['runId']) && commitsOf.get(x['runId'] as string)?.has((fd as Obj)['commitEventId'] as string) === true, `${w} is malformed or does not point to a commit of its run`)) return; refsOk((fd as Obj)['refs'], `${w}.refs`, 1); const dec = (fd as Obj)['decisionEventId']; need(dec === null || eventIn(dec, x['runId']), `${w}.decisionEventId does not exist in the run`); });
      findings.set(x['runId'] as string, (x['violations'] as unknown[]).filter(isObj) as Obj[]);
    });
    for (const [rid, fs2] of findings) { const evl = [...(eventsOf.get(rid)?.values() ?? [])]; const issued = evl.filter((e) => e['type'] === 'request.issued' && isInt(e['issueSeq'])); const expected = new Map<string, number>();
      for (const c3 of evl.filter((e) => e['type'] === 'state.commit' && (e['fields'] as Obj)['mutated'] === true)) { const lt = issued.filter((e) => (e['seq'] as number) < (c3['seq'] as number)).reduce((m, e) => Math.max(m, e['issueSeq'] as number), 0); if (isInt(c3['issueSeq']) && (c3['issueSeq'] as number) < lt) expected.set(c3['id'] as string, lt); }
      need(sameList([...expected.keys()].sort(), fs2.map((x) => x['commitEventId'] as string).sort()), `analysis.invariants (${rid}): the INV-1 findings differ from the violations recomputed from the events (${expected.size} expected, ${fs2.length} reported)`);
      for (const fd of fs2) { const ce = eventsOf.get(rid)?.get(fd['commitEventId'] as string); if (ce) need(fd['seq'] === ce['seq'] && fd['issueSeq'] === ce['issueSeq'] && fd['commitSeq'] === (ce['fields'] as Obj)['commitSeq'] && fd['latest'] === expected.get(fd['commitEventId'] as string), `analysis.invariants (${rid}): a finding differs from its commit event (seq, issueSeq, commitSeq or latest)`); } }
    need(runIds.every((r) => seen.has(r)) && seen.size === runIds.length, 'every run needs exactly one INV-1 entry');
    const fit = an['firstIncorrectTransitions'] as Obj; need(Object.keys(fit).length === runIds.length && runIds.every((r) => r in fit), 'firstIncorrectTransitions needs exactly one key per run');
    for (const r of runIds) { const t = fit[r]; const vs = findings.get(r) ?? []; if (vs.length === 0) need(t === null, `firstIncorrectTransitions[${r}] must be null when the run has no violation`); else { const first = [...vs].sort((x, y) => (x['seq'] as number) - (y['seq'] as number))[0]!; need(isFinding(t) && (t as Obj)['commitEventId'] === first['commitEventId'], `firstIncorrectTransitions[${r}] must be the earliest violation of the run`); } }

    // ---- verification
    const ver = d['verification'] as Obj; need(ver['ok'] === true && ver['moment'] === 'generation' && isNEStr(ver['performedBy']) && isArr(ver['checks']) && (ver['checks'] as unknown[]).length >= runIds.length && isArr(ver['discrepancies']) && (ver['discrepancies'] as unknown[]).length === 0 && isArr(ver['comparisons']), 'verification must record a successful verification at generation: checks present and all passing, no discrepancies');
    if (isArr(ver['checks'])) (ver['checks'] as unknown[]).forEach((k, i) => need(isObj(k) && isNEStr(k['id']) && k['ok'] === true && isStr(k['detail']), `verification.checks[${i}] is malformed or not passing`));
    if (isArr(ver['comparisons'])) need((ver['comparisons'] as unknown[]).length === cKeys.length && (ver['comparisons'] as unknown[]).every((q) => isArr(q) && q.length === 2 && cKeys.includes(`${String(q[0])}|${String(q[1])}`)), 'verification.comparisons must be the comparisons of the analysis');

    // ---- ghost
    const gh = (d['ghost'] as Obj)['runs']; if (need(isArr(gh) && (gh as unknown[]).length === runIds.length, 'ghost.runs must have one entry per run')) { const gseen = new Set<string>();
      (gh as unknown[]).forEach((g, i) => {
        if (!need(isObj(g) && runIds.includes(g['runId'] as string) && ROLES.includes(g['role'] as string) && isArr(g['steps']) && isObj(g['final']), `ghost.runs[${i}] is malformed or names an unknown run`)) return; const x = g as Obj; const rid = x['runId'] as string; need(!gseen.has(rid), `ghost.runs[${i}]: duplicated run`); gseen.add(rid); need(roles[runIds.indexOf(rid)] === x['role'], `ghost.runs[${i}]: role differs from the run`);
        const f = x['final'] as Obj; const fok = need(isNEStr(f['term']) && isArr(f['itemIds']) && (f['itemIds'] as unknown[]).every(isStr) && (f['itemIds'] as unknown[]).length > 0 && isInt(f['commitSeq']) && isInt(f['renderSeq']) && isNEStr(f['requestId']) && isNEStr(f['secondaryShown']) && isStr(f['regionSha256']), `ghost.runs[${i}].final is malformed`);
        const cm = commitsOf.get(rid) ?? new Set<string>(); const steps = x['steps'] as unknown[]; need(steps.length === cm.size, `ghost.runs[${i}]: ${steps.length} steps for ${cm.size} commits`); const used = new Set<string>(); const byId = eventsOf.get(rid) as Map<string, Obj>; const evl = [...byId.values()]; const issued = evl.filter((e) => e['type'] === 'request.issued' && isInt(e['issueSeq']));
        let prevAfter: Obj | null = null; let prevSeq = 0; let lastAfter: Obj | null = null;
        steps.forEach((s, k) => { const w = `ghost.runs[${i}].steps[${k}]`; if (!need(isObj(s) && isNEStr(s['eventId']) && cm.has(s['eventId'] as string) && !used.has(s['eventId'] as string) && isInt(s['seq']) && typeof s['applied'] === 'boolean' && typeof s['overwrite'] === 'boolean' && typeof s['correct'] === 'boolean' && isStateLike(s['before']) && isStateLike(s['after']), `${w} is malformed or does not correspond to a distinct commit of the run`)) { prevAfter = null; return; } const so = s as Obj; used.add(so['eventId'] as string);
          for (const kk of ['logicalRequest', 'label', 'requestId', 'committedQuery', 'activeQuery', 'decision', 'reason', 'guard'] as const) need(so[kk] === null || isStr(so[kk]), `${w}.${kk} must be a string or null`); need(so['commitSeq'] === null || isInt(so['commitSeq']), `${w}.commitSeq must be an integer or null`); need(isInt(so['latestIssuedSeq']), `${w}.latestIssuedSeq must be an integer`); need(so['guard'] === null || so['guard'] === 'ON' || so['guard'] === 'OFF', `${w}.guard must be ON, OFF or null`);
          for (const kk of ['domUpdateEventId', 'decisionEventId'] as const) need(so[kk] === undefined || so[kk] === null || isStr(so[kk]), `${w}.${kk} must be a string or null`);
          const ce = byId.get(so['eventId'] as string) as Obj; const cf = ce['fields'] as Obj; need(ce['seq'] === so['seq'] && cf['mutated'] === so['applied'], `${w} differs from its commit event`); need((so['seq'] as number) > prevSeq, `${w}: steps must be in processing order`); prevSeq = so['seq'] as number;
          // the derived values must agree with the canonical events (the case cannot invent states, queries or decisions)
          need(sameState(so['before'], cf['stateBefore']), `${w}.before differs from the stateBefore of its commit`); need(sameState(so['after'], cf['stateAfter']), `${w}.after differs from the stateAfter of its commit`);
          need(so['logicalRequest'] === ce['logicalRequest'] && so['label'] === ce['label'] && so['requestId'] === ce['requestId'] && so['commitSeq'] === cf['commitSeq'] && so['committedQuery'] === cf['term'] && so['decision'] === cf['kind'] && so['reason'] === cf['reason'], `${w}: logicalRequest, label, requestId, commitSeq, committedQuery, decision or reason differ from its commit event`);
          const before = issued.filter((e) => (e['seq'] as number) < (ce['seq'] as number)); const latest = before.reduce<Obj | null>((m, e) => (!m || (e['issueSeq'] as number) > (m['issueSeq'] as number) ? e : m), null);
          need((latest ? (latest['fields'] as Obj)['term'] : null) === so['activeQuery'] && (latest ? latest['issueSeq'] : 0) === so['latestIssuedSeq'], `${w}: activeQuery or latestIssuedSeq differ from the latest request.issued before the commit`);
          need(so['correct'] === !so['overwrite'], `${w}: correct and overwrite are contradictory`);
          const dec = so['decisionEventId'] as string | null | undefined; if (v2) need(isStr(dec), `${w}.decisionEventId is required`); if (isStr(dec)) { const de = byId.get(dec); need(!!de && de['type'] === 'decision' && de['requestId'] === ce['requestId'] && (de['seq'] as number) < (ce['seq'] as number) && (de['fields'] as Obj)['decision'] === so['decision'], `${w}.decisionEventId must be the decision of the same request`); }
          const dom = so['domUpdateEventId'] as string | null | undefined; if (isStr(dom)) { const de = byId.get(dom); need(!!de && de['type'] === 'dom.updated' && de['requestId'] === ce['requestId'] && (de['seq'] as number) > (ce['seq'] as number), `${w}.domUpdateEventId must be the dom.updated of the same request`); } else need(!so['applied'], `${w}: an applied commit needs its dom.updated event`);
          const refs = so['refs'] as unknown[]; if (isArr(refs)) { need(provSame(refs[0], ce['prov']), `${w}.refs[0] is not the provenance of the commit`); if (isStr(dec) && byId.get(dec)) need(provSame(refs[1], (byId.get(dec) as Obj)['prov']), `${w}.refs[1] is not the provenance of the decision`); }
          if (prevAfter) need(sameState(so['before'], prevAfter), `${w}.before is not the state left by the previous step`); else need((so['before'] as Obj)['term'] === null && ((so['before'] as Obj)['itemIds'] as unknown[]).length === 0 && (so['before'] as Obj)['version'] === 0, `${w}: the first step must start from the initial state`);
          prevAfter = so['after'] as Obj; lastAfter = so['after'] as Obj; refsOk(so['refs'], `${w}.refs`, 1); });
        if (fok && lastAfter) { const la = lastAfter as Obj; need(f['term'] === la['term'] && sameList(f['itemIds'], la['itemIds']), `ghost.runs[${i}].final differs from the state after the last commit`);
          const doms = evl.filter((e) => e['type'] === 'dom.updated').sort((a, b) => (a['seq'] as number) - (b['seq'] as number)); const lastDom = doms[doms.length - 1]; if (lastDom) { const lf = lastDom['fields'] as Obj; need(f['term'] === lf['term'] && sameList(f['itemIds'], lf['itemIds']) && f['commitSeq'] === lf['commitSeq'] && f['renderSeq'] === lastDom['seq'] && f['requestId'] === lastDom['requestId'], `ghost.runs[${i}].final differs from the last dom.updated event of the run`); } }
      }); need(gseen.size === runIds.length, 'ghost.runs must cover every run once'); }

    // ---- hypotheses
    const hy = d['hypotheses'] as unknown[]; need(hy.length >= 1, 'at least one hypothesis is required'); const hids = new Set<string>(); const eids = new Set<string>();
    hy.forEach((h, i) => {
      if (!need(isObj(h) && isNEStr(h['id']) && !hids.has(h['id'] as string) && isNEStr(h['title']) && isNEStr(h['statement']) && STATUSES.includes(h['status'] as string) && isNEStr(h['verdict']) && isStr(h['scope']) && isArr(h['evidence']), `hypotheses[${i}] is malformed or duplicated`)) return; const x = h as Obj; hids.add(x['id'] as string);
      (x['evidence'] as unknown[]).forEach((e, j) => { const w = `hypotheses[${i}].evidence[${j}]`; if (!need(isObj(e) && isNEStr(e['id']) && !eids.has(`${x['id'] as string}/${String(e['id'])}`) && KINDS.includes(e['kind'] as string) && isNEStr(e['summary']) && (e['runId'] === null || runIds.includes(e['runId'] as string)) && isArr(e['eventIds']) && isArr(e['refs']), `${w} is malformed`)) return; const ev = e as Obj; eids.add(`${x['id'] as string}/${ev['id'] as string}`);
        for (const id of ev['eventIds'] as unknown[]) need(isStr(id) && allEvents.has(id), `${w}: event ${String(id)} does not exist in the case`);
        const mustHave = v2 ? ev['claim'] === 'evidence' : false; if (v2) need(ev['claim'] === 'evidence' || ev['claim'] === 'interpretation', `${w}.claim must be evidence or interpretation`);
        if (mustHave) { need((ev['eventIds'] as unknown[]).length >= 1, `${w}: evidence needs at least one navigable event`); refsOk(ev['refs'], `${w}.refs`, 1); } else for (const [k, r] of (ev['refs'] as unknown[]).entries()) refOk(r, `${w}.refs[${k}]`);
        if (v2 && ev['claim'] === 'interpretation') need((ev['eventIds'] as unknown[]).length === 0 && (ev['refs'] as unknown[]).length === 0, `${w}: an interpretation must not present references as evidence`);
        // the references must be the provenance of the events that support the item (plus the legitimate companions: causal predecessors and the issued requests of the same run)
        const eIds = (ev['eventIds'] as unknown[]).filter((id): id is string => isStr(id) && allEvents.has(id)); const refs = (ev['refs'] as unknown[]);
        if (eIds.length > 0 && refs.length > 0 && eIds.length === (ev['eventIds'] as unknown[]).length) { const allowed = new Set<string>(); const need2 = new Set<string>();
          for (const id of eIds) { const rid = allEvents.get(id) as string; const byId = eventsOf.get(rid) as Map<string, Obj>; let e: Obj | undefined = byId.get(id); need2.add(provKey((e as Obj)['prov'])); const hops = new Set<string>(); while (e && !hops.has(e['id'] as string)) { allowed.add(provKey(e['prov'])); hops.add(e['id'] as string); e = e['predecessor'] ? byId.get(e['predecessor'] as string) : undefined; } for (const q of byId.values()) if (q['type'] === 'request.issued') allowed.add(provKey(q['prov'])); }
          refs.forEach((r, k) => need(allowed.has(provKey(r)), `${w}.refs[${k}] is not the provenance of an event that supports this item`)); for (const k of need2) need(refs.some((r) => provKey(r) === k), `${w}: the references do not include the provenance of every event of the item`); } });
      // the verdict must be backed by the items of the hypothesis (an inconclusive or untested hypothesis needs no positive evidence)
      const real = (x['evidence'] as unknown[]).filter((e) => isObj(e) && (e['claim'] === 'evidence' || (e['claim'] === undefined && isArr(e['refs']) && (e['refs'] as unknown[]).length > 0))) as Obj[]; const nFav = real.filter((e) => e['kind'] === 'favorable').length; const nCon = real.filter((e) => e['kind'] === 'contradictory').length;
      if (x['status'] === 'supported') need(nFav >= 1, `hypotheses[${i}]: a supported hypothesis needs at least one favorable evidence item`); if (x['status'] === 'not-sufficient' || x['status'] === 'not-necessary') need(nCon >= 1, `hypotheses[${i}]: a hypothesis refuted as insufficient or unnecessary needs at least one contradictory evidence item`); if (x['status'] === 'not-tested') need(nFav === 0 && nCon === 0, `hypotheses[${i}]: a hypothesis that was not tested cannot carry favorable or contradictory evidence`);
    });

    // ---- limits
    const lim = d['limits'] as Obj; need(isNEStr(lim['statement']) && isArr(lim['doesNotShow']) && (lim['doesNotShow'] as unknown[]).length > 0 && (lim['doesNotShow'] as unknown[]).every(isNEStr) && isArr(lim['notes']) && (lim['notes'] as unknown[]).length > 0 && (lim['notes'] as unknown[]).every(isNEStr), 'limits must have a statement, doesNotShow and notes (non-empty)');
  } catch (e) { p.push(`unexpected structure (${(e as Error).message})`); }
  return p;
}
function sameList(a: unknown, b: unknown): boolean { return isArr(a) && isArr(b) && a.length === b.length && a.every((x, i) => x === b[i]); }
function sameState(a: unknown, b: unknown): boolean { return isObj(a) && isObj(b) && a['term'] === b['term'] && sameList(a['itemIds'], b['itemIds']) && a['version'] === b['version']; }
function provKey(p: unknown): string { return isObj(p) ? `${String(p['runId'])}|${String(p['file'])}|${String(p['line'])}|${String(p['lineSha256'])}|${String(p['fileSha256'])}` : ''; }
function provSame(a: unknown, b: unknown): boolean { return provKey(a) !== '' && provKey(a) === provKey(b); }
function isState(s: unknown): boolean { return isObj(s) && (s['term'] === null || isStr(s['term'])) && (s['requestId'] === null || isStr(s['requestId'])) && (s['issueSeq'] === null || isInt(s['issueSeq'])) && isArr(s['itemIds']) && (s['itemIds'] as unknown[]).every(isStr) && isInt(s['version']); }
function isStateLike(s: unknown): boolean { return isObj(s) && (s['term'] === null || isStr(s['term'])) && isArr(s['itemIds']) && (s['itemIds'] as unknown[]).every(isStr) && isInt(s['version']); }
function isProv(r: unknown): boolean { return isObj(r) && isNEStr(r['runId']) && isNEStr(r['source']) && isNEStr(r['file']) && isInt(r['line']) && (r['line'] as number) >= 1 && isHex(r['lineSha256']) && isHex(r['fileSha256']) && hexOrNull(r['manifestSha256']) && hexOrNull(r['receiptSha256']); }
function isFinding(f: unknown): boolean { return isObj(f) && isNEStr(f['invariantId']) && isNEStr(f['runId']) && isInt(f['seq']) && isInt(f['issueSeq']) && isInt(f['latest']) && (f['issueSeq'] as number) < (f['latest'] as number) && isInt(f['commitSeq']) && isNEStr(f['commitEventId']) && isArr(f['requestSequence']) && isArr(f['refs']) && isStr(f['statement']) && (f['stateBefore'] === null || isState(f['stateBefore'])) && (f['stateAfter'] === null || isState(f['stateAfter'])); }

/** Recomputes the section hashes and the document hash with Web Crypto (IUI-REQ-011). Returns the mismatches. */
export async function checkCaseIntegrity(c: CaseFile): Promise<string[]> {
  const { integrity, ...rest } = c; const out: string[] = []; const sec = (n: (typeof SECTION_NAMES)[number]): unknown => (n === 'header' ? { schema: rest.schema, caseId: rest.caseId, title: rest.title, builder: rest.builder } : (rest as unknown as Record<string, unknown>)[n]);
  for (const n of SECTION_NAMES) if (integrity.sections[n] !== (await sha256Hex(canonicalJson(sec(n))))) out.push(`la sección «${n}» no coincide con su hash`);
  if (integrity.canonicalSha256 !== (await sha256Hex(canonicalJson(rest)))) out.push('el hash del documento no coincide');
  return out;
}
