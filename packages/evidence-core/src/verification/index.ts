// Independent verifier (FD-REQ-050..052). It imports ONLY contracts and util, and has its own raw reader:
// it shares no code with ingestion, validation, normalization, alignment, divergence or invariants.
// It does not trust the result it verifies: the expected set of runs, invariants, comparisons and findings is derived from the
// requested run specs and recomputed from the raw files; the result is then compared against that expectation.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { validateResultShape } from '../contracts/result-shape.js';
import type { RunSpec } from '../contracts/types.js';
import { canonicalJson } from '../util/canonical.js';
import { sha256Hex } from '../util/hash.js';

export interface VerificationCheck { id: string; ok: boolean; detail: string }
export interface VerificationReport { ok: boolean; checks: VerificationCheck[]; discrepancies: string[] }
export interface VerifyOptions {
  /** Comparisons the analysis was requested to make. Default: the first run against each other run, in the order of the specs. */
  comparisons?: readonly (readonly [string, string])[];
}

type Obj = Record<string, unknown>;
interface RawEv { seq: number; type: string; stage: number | null; corr: Obj; data: Obj; line: number }
interface RawFile { sha: string; lines: string[] }
interface RawRun { runId: string; events: RawEv[]; issuedTerm: Map<string, string>; logical(e: RawEv): string; decisions: RawEv[]; commits: RawEv[] }

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const SAFE_ID = (v: unknown): v is string => typeof v === 'string' && v.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v) && !v.includes('..');
const SAFE_FILE = /^[a-z][a-z-]*\.jsonl$/;
const readBytes = (p: string): Buffer | null => { try { return existsSync(p) ? readFileSync(p) : null; } catch { return null; } };
const parse = (b: Buffer | null): unknown => { if (!b) return undefined; try { return JSON.parse(b.toString('utf8')); } catch { return undefined; } };
const same = (a: unknown, b: unknown): boolean => { try { return canonicalJson(a) === canonicalJson(b); } catch { return false; } };

export function verifyAnalysis(result: unknown, specs: readonly RunSpec[], options: VerifyOptions = {}): VerificationReport {
  const checks: VerificationCheck[] = []; const bad: string[] = [];
  const add = (id: string, ok: boolean, detail: string): void => { checks.push({ id, ok, detail }); if (!ok) bad.push(`${id}: ${detail}`); };
  const done = (): VerificationReport => ({ ok: bad.length === 0, checks, discrepancies: bad });
  try { run(); } catch (e) { add('verifier-error', false, `the result could not be verified (${(e as Error).message.slice(0, 80)})`); }
  return done();

  function run(): void {
    // 0. Structure of the document and of the request.
    const shape = validateResultShape(result); add('structure', shape.length === 0, shape.length === 0 ? 'the document has the pd.analysis/1 shape' : shape.slice(0, 5).join('; '));
    if (shape.length) return;
    const r = result as Obj; const status = r['status'] as string;
    const ids = specs.map((s) => s?.runId); add('specs', ids.length > 0 && ids.every(SAFE_ID) && new Set(ids).size === ids.length, ids.length === 0 ? 'no run specs were given' : 'run specs must have unique, safe identifiers');
    if (!(ids.length > 0 && ids.every(SAFE_ID) && new Set(ids).size === ids.length)) return;
    const spec = new Map(specs.map((s) => [s.runId, s] as const));

    // 1. The seal of the result.
    const { integrity: _i, ...rest } = r; void _i; const recomputed = sha256Hex(canonicalJson(rest)); const rec = (r['integrity'] as Obj)['canonicalSha256'];
    add('result-hash', recomputed === rec, `recomputed ${recomputed} vs recorded ${String(rec)}`);

    // 2. Completeness against the REQUESTED runs: no omission, duplicate or extra run (checked on every list the result enumerates).
    const sortedIds = [...ids].sort(); const idsOf = (list: unknown): string[] => (list as Obj[]).map((x) => String(x['runId'])).sort();
    add('complete-inputs', same(idsOf(r['inputs']), sortedIds), `requested [${sortedIds.join(', ')}], inputs [${idsOf(r['inputs']).join(', ')}]`);
    if (status === 'analyzed') add('complete-runs', same(idsOf(r['runs']), sortedIds), `requested [${sortedIds.join(', ')}], runs [${idsOf(r['runs']).join(', ')}]`);

    // 3. Inputs against the raw files and the receipt -> manifest chain.
    const fileCache = new Map<string, RawFile | null>();
    const rawFile = (runId: string, file: string): RawFile | null => {
      if (!spec.has(runId) || !SAFE_FILE.test(file)) return null; const k = `${runId}/${file}`; if (fileCache.has(k)) return fileCache.get(k) ?? null;
      const b = readBytes(join((spec.get(runId) as RunSpec).evidenceRoot, runId, file)); const v = b ? { sha: sha256Hex(b), lines: b.toString('utf8').split('\n') } : null; fileCache.set(k, v); return v;
    };
    for (const inp of r['inputs'] as Obj[]) {
      const runId = String(inp['runId']); const s = spec.get(runId); if (!s) { add(`input:${runId}`, false, 'a run that was not requested'); continue; }
      const dir = join(s.evidenceRoot, runId); const why: string[] = []; const files = inp['files'] as Obj[];
      for (const need of ['app-events.jsonl', 'state-commits.jsonl']) if (!files.some((f) => f['path'] === need)) why.push(`${need} is not among the inputs`);
      for (const f of files) { const p = String(f['path']); if (!SAFE_FILE.test(p) && !/^[A-Za-z0-9._-]+\.json$/.test(p)) { why.push(`unsafe input path ${p}`); continue; } const b = readBytes(join(dir, p)); if (!b) why.push(`${p} unreadable`); else if (sha256Hex(b) !== f['sha256'] || b.length !== f['size']) why.push(`${p} hash differs`); }
      if (inp['sealed'] === true) {
        const rb = readBytes(join(s.manifestsDir, `${runId}.seal.json`)); const rc = parse(rb);
        if (!rb || !isObj(rc) || sha256Hex(rb) !== inp['receiptSha256'] || typeof rc['manifestPath'] !== 'string') why.push('receipt does not match');
        else {
          const mb = readBytes(join(s.manifestsDir, basename(rc['manifestPath']))); const m = parse(mb);
          if (!mb || sha256Hex(mb) !== rc['manifestSha256'] || sha256Hex(mb) !== inp['manifestSha256']) why.push('manifest does not match the receipt');
          else if (isObj(m) && Array.isArray(m['files'])) for (const f of files) { const e = (m['files'] as unknown[]).find((x) => isObj(x) && x['path'] === f['path']); if (!isObj(e) || e['sha256'] !== f['sha256']) why.push(`${String(f['path'])} not in the manifest with this hash`); }
          else why.push('manifest has no file list');
        }
      }
      add(`input:${runId}`, why.length === 0, why.length === 0 ? 'files, receipt and manifest agree' : why.join('; '));
    }

    // 4. Rejected results carry an error and no verdict.
    const issues = r['issues'] as Obj[]; const hasErr = issues.some((i) => i['severity'] === 'error');
    if (status === 'rejected') {
      const verdicts = (r['invariants'] as unknown[]).length + (r['comparisons'] as unknown[]).length + (r['alignments'] as unknown[]).length + Object.keys(r['firstIncorrectTransitions'] as Obj).length + (r['runs'] as unknown[]).length;
      add('rejected-consistent', hasErr && verdicts === 0, hasErr ? `verdict entries: ${verdicts}` : 'rejected without an error issue'); return;
    }
    add('analyzed-consistent', !hasErr, hasErr ? 'an analyzed result carries error issues' : 'no error issues');

    // 5. Raw runs.
    const raw = new Map<string, RawRun>();
    for (const id of ids) {
      const rr = readRun(id); if (!rr) { add(`raw:${id}`, false, 'the raw application events cannot be read or are malformed'); continue; }
      // An analyzed result is only vouched for when the raw evidence is sufficient and well formed: zero violations over no evidence prove nothing.
      const why = sufficiency(rr); add(`sufficient:${id}`, why.length === 0, why.length === 0 ? 'the raw evidence meets the SearchRace minimum' : why.slice(0, 4).join('; ')); if (why.length === 0) raw.set(id, rr);
    }

    // 6. Expected comparisons and invariants, derived from the REQUEST.
    const pairs: (readonly [string, string])[] = options.comparisons ? [...options.comparisons] : ids.slice(1).map((o) => [ids[0] as string, o] as const);
    const pairsOk = pairs.every(([a, b]) => spec.has(a) && spec.has(b) && a !== b);
    add('expected-comparisons', pairsOk, pairsOk ? `${pairs.length} comparison(s) expected` : 'a requested comparison names an unknown run or the same run twice');
    const cmps = r['comparisons'] as Obj[]; const als = r['alignments'] as Obj[];
    add('complete-comparisons', same(cmps.map((c) => [c['base'], c['other']]), pairs) && same(als.map((c) => [c['base'], c['other']]), pairs), `expected ${JSON.stringify(pairs)}, result ${JSON.stringify(cmps.map((c) => [c['base'], c['other']]))}`);
    const invs = r['invariants'] as Obj[];
    for (const i of invs) if (i['invariantId'] !== 'INV-1' || !spec.has(String(i['runId']))) add(`unverifiable-invariant:${String(i['invariantId'])}`, false, 'only INV-1 over the requested runs can be verified independently');
    const fit = r['firstIncorrectTransitions'] as Obj;
    add('complete-transitions', same(Object.keys(fit).sort(), sortedIds), `expected keys [${sortedIds.join(', ')}], result [${Object.keys(fit).sort().join(', ')}]`);

    // 7. Per run: recompute INV-1, its findings, their references, the transition and the run summary.
    for (const [runId, rr] of raw) {
      const mine = invs.filter((x) => x['runId'] === runId && x['invariantId'] === 'INV-1');
      if (mine.length !== 1) { add(`inv1:${runId}`, false, `${mine.length} INV-1 entries for this run, exactly 1 is required`); continue; }
      const entry = mine[0] as Obj; const exp = inv1(rr); const got = entry['violations'] as Obj[];
      const probs: string[] = [];
      if (entry['checked'] !== exp.checked) probs.push(`checked ${String(entry['checked'])} vs recomputed ${exp.checked}`);
      if (!same(got.map((g) => g['seq']), exp.findings.map((f) => f['seq']))) probs.push(`violations at seq [${got.map((g) => String(g['seq'])).join(',')}] vs recomputed [${exp.findings.map((f) => String(f['seq'])).join(',')}]`);
      else for (let k = 0; k < got.length; k++) {
        const g = got[k] as Obj; const e = exp.findings[k] as Obj;
        for (const f of Object.keys(e)) if (f !== 'refSpec' && !same(g[f], e[f])) probs.push(`finding seq ${String(e['seq'])}: field ${f} differs from the raw events`);
        if (g['invariantId'] !== 'INV-1' || g['runId'] !== runId) probs.push(`finding seq ${String(e['seq'])}: wrong invariantId or runId`);
        probs.push(...checkRefs(g['refs'] as Obj[], e['refSpec'] as RefSpec[], `finding seq ${String(e['seq'])}`));
      }
      add(`inv1:${runId}`, probs.length === 0, probs.length === 0 ? `${exp.findings.length} violation(s) of ${exp.checked} mutating commit(s), fields and references match the raw events` : probs.slice(0, 4).join('; '));
      const first = fit[runId] ?? null; const expFirst = exp.findings[0] ?? null;
      add(`first-incorrect:${runId}`, expFirst === null ? first === null : isObj(first) && first['seq'] === expFirst['seq'] && same(first, got[0]), `recomputed ${String(expFirst ? expFirst['seq'] : null)}, result ${String(isObj(first) ? first['seq'] : first)}`);
      if (exp.checked === 0) { const u = (r['uncertainties'] as Obj[]).some((x) => x['code'] === 'no-evidence-evaluated' && Array.isArray(x['runIds']) && (x['runIds'] as unknown[]).includes(runId)); add(`no-evidence:${runId}`, u, u ? 'zero mutating commits evaluated and declared as an uncertainty' : 'no mutating commit was evaluated and the result does not declare it'); }
      const sum = (r['runs'] as Obj[]).find((x) => x['runId'] === runId); const srcs = isObj(sum?.['sources']) ? sum['sources'] : {};
      add(`run-summary:${runId}`, !!sum && sum['events'] === rr.events.length && same(srcs, { app: rr.events.length }), `raw application events ${rr.events.length}, result ${String(sum?.['events'])}`);
    }

    // 8. Per comparison: recompute alignment size, first divergent decision, informational differences and corroboration.
    for (const c of cmps) {
      const b = raw.get(String(c['base'])); const o = raw.get(String(c['other'])); const id = `divergence:${String(c['base'])}~${String(c['other'])}`;
      if (!b || !o) { add(id, false, 'raw events unavailable'); continue; }
      const exp = compare(b, o); const probs: string[] = [];
      if (c['alignedPairs'] !== exp.alignedPairs) probs.push(`alignedPairs ${String(c['alignedPairs'])} vs recomputed ${exp.alignedPairs}`);
      const f = c['firstDivergentDecision'];
      if (exp.first === null) { if (f !== null) probs.push('the result reports a divergent decision that the raw events do not contain'); }
      else if (!isObj(f)) probs.push(`the result omits the divergent decision of ${String(exp.first['logicalRequest'])}`);
      else { for (const k of ['logicalRequest', 'processingPosition', 'outcome', 'reason', 'baseEventId', 'otherEventId']) if (!same(f[k], exp.first[k])) probs.push(`firstDivergentDecision.${k} differs from the raw events`); if (f['base'] !== c['base'] || f['other'] !== c['other']) probs.push('firstDivergentDecision names other runs'); probs.push(...checkRefs(f['refs'] as Obj[], exp.first['refSpec'] as RefSpec[], 'firstDivergentDecision')); }
      const inf = c['informationalReasonDifferences'] as Obj[];
      if (!same(inf.map((x) => [x['logicalRequest'], x['outcome'], x['reason']]), exp.info.map((x) => [x['logicalRequest'], x['outcome'], x['reason']]))) probs.push('informationalReasonDifferences differ from the raw events');
      else inf.forEach((x, k) => probs.push(...checkRefs(x['refs'] as Obj[], (exp.info[k] as Obj)['refSpec'] as RefSpec[], 'informational difference')));
      const co = c['corroboration'];
      if (exp.corroboration === null) { if (co !== null) probs.push('the result reports a corroboration that the raw events do not contain'); }
      else if (!isObj(co)) probs.push('the result omits the corroboration');
      else { if (co['logicalRequest'] !== exp.corroboration['logicalRequest'] || !same(co['stateAfter'], exp.corroboration['stateAfter'])) probs.push('corroboration differs from the raw events'); probs.push(...checkRefs(co['refs'] as Obj[], exp.corroboration['refSpec'] as RefSpec[], 'corroboration')); }
      add(id, probs.length === 0, probs.length === 0 ? (exp.first ? `recomputed ${String(exp.first['logicalRequest'])} ${String((exp.first['outcome'] as Obj)['base'])} vs ${String((exp.first['outcome'] as Obj)['other'])}` : 'recomputed: no divergent decision') : probs.slice(0, 4).join('; '));
    }

    // 9. Every reference anywhere in the result resolves (file hash, line, line hash).
    const provs: Obj[] = []; collectProv(result, provs); const pb: string[] = [];
    for (const p of provs) { const x = resolve(p); if (!x.ok) pb.push(x.problem); }
    add('provenance', pb.length === 0, pb.length === 0 ? `${provs.length} references resolved` : pb.slice(0, 5).join('; '));

    // ---- helpers (raw reader and recomputation; they use nothing from the engine)
    function readRun(runId: string): RawRun | null {
      const f = rawFile(runId, 'app-events.jsonl'); if (!f) return null; const events: RawEv[] = [];
      for (let i = 0; i < f.lines.length; i++) {
        const text = f.lines[i] as string; if (text.trim() === '') continue; let j: unknown; try { j = JSON.parse(text); } catch { return null; }
        if (!isObj(j) || typeof j['seq'] !== 'number' || typeof j['type'] !== 'string' || !isObj(j['corr']) || !isObj(j['data'])) return null;
        events.push({ seq: j['seq'], type: j['type'], stage: typeof j['stage'] === 'number' ? j['stage'] : null, corr: j['corr'], data: j['data'], line: i + 1 });
      }
      events.sort((a, b) => a.seq - b.seq); const issuedTerm = new Map<string, string>();
      for (const e of events) if (e.type === 'request.issued') issuedTerm.set(String(e.corr['requestId']), `${String(e.corr['issueSeq'])}:${String(e.data['term'])}`);
      const logical = (e: RawEv): string => { const k = typeof e.corr['requestId'] === 'string' ? issuedTerm.get(e.corr['requestId']) : undefined; if (k) return k; return e.corr['label'] === 'S' || e.type.startsWith('secondary.') ? 'secondary' : '-'; };
      return { runId, events, issuedTerm, logical, decisions: events.filter((e) => e.type === 'decision'), commits: events.filter((e) => e.type === 'state.commit') };
    }
    function sufficiency(rr: RawRun): string[] {
      const out: string[] = []; const issued = rr.events.filter((e) => e.type === 'request.issued'); const sc = rawFile(rr.runId, 'state-commits.jsonl');
      const scLines = sc ? sc.lines.filter((l) => l.trim() !== '').length : 0;
      if (issued.length < 2) out.push(`${issued.length} request.issued event(s), at least 2 required`);
      if (rr.decisions.length < 1) out.push('no decision event');
      if (rr.commits.length < 1) out.push('no state.commit event'); if (scLines < 1) out.push('state-commits.jsonl has no lines'); else if (scLines !== rr.commits.length) out.push(`state-commits.jsonl has ${scLines} line(s), app-events.jsonl has ${rr.commits.length} commit(s)`);
      const str = (v: unknown): boolean => typeof v === 'string' && v !== ''; const int1 = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 1;
      const seen = new Set<number>(); for (const e of rr.events) { if (seen.has(e.seq)) { out.push(`duplicated seq ${e.seq}`); break; } seen.add(e.seq); }
      for (const e of rr.events) {
        if (e.type === 'request.issued' && !(str(e.corr['requestId']) && str(e.corr['label']) && int1(e.corr['issueSeq']) && str(e.data['term']))) out.push(`request.issued seq ${e.seq}: requestId, label, issueSeq or term are missing or ill-typed`);
        if (e.type === 'decision' && !(str(e.corr['requestId']) && (e.data['decision'] === 'accepted' || e.data['decision'] === 'rejected') && typeof e.data['reason'] === 'string')) out.push(`decision seq ${e.seq}: requestId, decision or reason are missing or ill-typed`);
        if (e.type === 'state.commit' && !(str(e.corr['requestId']) && int1(e.corr['issueSeq']) && typeof e.data['mutated'] === 'boolean' && int1(e.data['commitSeq']) && isObj(e.data['stateBefore']) && isObj(e.data['stateAfter']))) out.push(`state.commit seq ${e.seq}: identity, mutated, commitSeq or states are missing or ill-typed`);
        if (e.type === 'dom.updated' && !(Array.isArray(e.data['itemIds']) && (e.data['itemIds'] as unknown[]).every((x) => typeof x === 'string'))) out.push(`dom.updated seq ${e.seq}: itemIds must be an array of strings`);
      }
      const ids = new Set(issued.map((e) => e.corr['requestId'])); for (const c of rr.commits) if (!ids.has(c.corr['requestId'])) { out.push(`state.commit seq ${c.seq} names a request that was never issued`); break; }
      return out;
    }
    interface RefSpec { runId: string; type: string; seq: number; requestId?: string; issueSeq?: number; files: string[] }
    function checkRefs(refs: Obj[], spec2: RefSpec[], what: string): string[] {
      // Positional: the contract fixes the role of each reference by its position, so a swapped, missing, extra or substituted line is a discrepancy.
      const out: string[] = []; if (refs.length !== spec2.length) out.push(`${what}: ${refs.length} reference(s), ${spec2.length} expected`);
      spec2.forEach((need, k) => { const x = refs[k]; if (!x || x['runId'] !== need.runId || !need.files.includes(String(x['file'])) || !matchesLine(x, need)) out.push(`${what}: reference ${k} does not point to the ${need.type} (seq ${need.seq}) of ${need.runId}`); });
      return out;
    }
    function matchesLine(ref: Obj, need: RefSpec): boolean {
      const x = resolve(ref); if (!x.ok || !x.json) return false; const j = x.json;
      if (j['type'] !== need.type || j['seq'] !== need.seq) return false; const c = isObj(j['corr']) ? j['corr'] : {};
      if (need.requestId !== undefined && c['requestId'] !== need.requestId) return false; if (need.issueSeq !== undefined && c['issueSeq'] !== need.issueSeq) return false; return true;
    }
    function resolve(p: Obj): { ok: true; json: Obj | null } | { ok: false; problem: string; json?: undefined } {
      const runId = String(p['runId']); const file = String(p['file']); const f = rawFile(runId, file); if (!f) return { ok: false, problem: `${runId}/${file}: the file is not readable or not among the requested runs` };
      if (f.sha !== p['fileSha256']) return { ok: false, problem: `${file}: file hash differs` };
      const line = typeof p['line'] === 'number' && Number.isInteger(p['line']) ? f.lines[p['line'] - 1] : undefined;
      if (line === undefined || sha256Hex(line) !== p['lineSha256']) return { ok: false, problem: `${file}:${String(p['line'])}: line hash differs or the line does not exist` };
      const j = parse(Buffer.from(line)); return { ok: true, json: isObj(j) ? j : null };
    }
    function inv1(rr: RawRun): { checked: number; findings: Obj[] } {
      const findings: Obj[] = []; let checked = 0; const issued = rr.events.filter((e) => e.type === 'request.issued');
      for (const c of rr.commits) {
        if (c.data['mutated'] !== true) continue; checked += 1; const before = issued.filter((i) => i.seq < c.seq); let latest = 0; for (const i of before) if (typeof i.corr['issueSeq'] === 'number') latest = Math.max(latest, i.corr['issueSeq']);
        const mineSeq = c.corr['issueSeq']; if (typeof mineSeq === 'number' && mineSeq >= latest) continue;
        const dec = rr.decisions.filter((d) => d.corr['requestId'] === c.corr['requestId'] && d.seq < c.seq).pop(); const latestIssued = before.find((i) => i.corr['issueSeq'] === latest);
        const refSpec: RefSpec[] = [{ runId: rr.runId, type: 'state.commit', seq: c.seq, requestId: String(c.corr['requestId']), files: ['state-commits.jsonl', 'app-events.jsonl'] }];
        if (dec) refSpec.push({ runId: rr.runId, type: 'decision', seq: dec.seq, requestId: String(c.corr['requestId']), files: ['app-events.jsonl'] });
        if (latestIssued) refSpec.push({ runId: rr.runId, type: 'request.issued', seq: latestIssued.seq, issueSeq: latest, files: ['app-events.jsonl'] });
        findings.push({
          seq: c.seq, requestId: c.corr['requestId'] ?? null, label: c.corr['label'] ?? null, issueSeq: mineSeq ?? null, latest, commitSeq: c.data['commitSeq'] ?? null,
          stateBefore: c.data['stateBefore'] ?? null, stateAfter: c.data['stateAfter'] ?? null, logicalRequest: rr.logical(c), commitEventId: `${rr.runId}#app#${c.seq}`, decisionEventId: dec ? `${rr.runId}#app#${dec.seq}` : null,
          requestSequence: before.map((i) => ({ eventId: `${rr.runId}#app#${i.seq}`, seq: i.seq, issueSeq: i.corr['issueSeq'] ?? null, logicalRequest: rr.logical(i) })), refSpec,
        });
      }
      return { checked, findings };
    }
    function keyed(rr: RawRun): { unique: Map<string, RawEv>; ambiguous: Set<string> } {
      const g = new Map<string, RawEv[]>(); for (const e of rr.events) { const k = `${rr.logical(e)}|${e.stage ?? '-'}|${e.type}`; g.set(k, [...(g.get(k) ?? []), e]); }
      const unique = new Map<string, RawEv>(); const ambiguous = new Set<string>(); for (const [k, l] of g) if (l.length === 1) unique.set(k, l[0] as RawEv); else ambiguous.add(k); return { unique, ambiguous };
    }
    function compare(b: RawRun, o: RawRun): { alignedPairs: number; first: Obj | null; info: Obj[]; corroboration: Obj | null } {
      const kb = keyed(b); const ko = keyed(o); let alignedPairs = 0; for (const k of kb.unique.keys()) if (ko.unique.has(k)) alignedPairs += 1;
      const counterpart = (e: RawEv, rb: RawRun, other: { unique: Map<string, RawEv> }, own: { unique: Map<string, RawEv> }): RawEv | null => { const k = `${rb.logical(e)}|${e.stage ?? '-'}|${e.type}`; return own.unique.get(k) === e ? (other.unique.get(k) ?? null) : null; };
      let first: Obj | null = null; const info: Obj[] = []; let pos = 0;
      const refFor = (rr: RawRun, e: RawEv, type: string, files: string[]): RefSpec => ({ runId: rr.runId, type, seq: e.seq, requestId: String(e.corr['requestId']), files });
      for (const d of b.decisions) {
        pos += 1; const od = counterpart(d, b, ko, kb); if (!od) continue; const spec2 = [refFor(b, d, 'decision', ['app-events.jsonl']), refFor(o, od, 'decision', ['app-events.jsonl'])];
        if (d.data['decision'] !== od.data['decision']) { if (!first) first = { logicalRequest: b.logical(d), processingPosition: pos, outcome: { base: d.data['decision'] ?? null, other: od.data['decision'] ?? null }, reason: { base: d.data['reason'] ?? null, other: od.data['reason'] ?? null }, baseEventId: `${b.runId}#app#${d.seq}`, otherEventId: `${o.runId}#app#${od.seq}`, refSpec: spec2 }; }
        else if (d.data['reason'] !== od.data['reason']) info.push({ logicalRequest: b.logical(d), outcome: d.data['decision'] ?? null, reason: { base: d.data['reason'] ?? null, other: od.data['reason'] ?? null }, refSpec: spec2 });
      }
      let corroboration: Obj | null = null;
      for (const c of b.commits) { const oc = counterpart(c, b, ko, kb); if (!oc) continue; if (!same(c.data['stateAfter'], oc.data['stateAfter'])) { corroboration = { logicalRequest: b.logical(c), stateAfter: { base: c.data['stateAfter'] ?? null, other: oc.data['stateAfter'] ?? null }, refSpec: [{ ...refFor(b, c, 'state.commit', ['state-commits.jsonl', 'app-events.jsonl']) }, { ...refFor(o, oc, 'state.commit', ['state-commits.jsonl', 'app-events.jsonl']) }] }; break; } }
      return { alignedPairs, first, info, corroboration };
    }
  }
}

function collectProv(v: unknown, out: Obj[]): void {
  if (Array.isArray(v)) { for (const x of v) collectProv(x, out); return; }
  if (!isObj(v)) return;
  if (typeof v['lineSha256'] === 'string' && typeof v['fileSha256'] === 'string' && typeof v['file'] === 'string' && typeof v['runId'] === 'string') out.push(v);
  for (const x of Object.values(v)) collectProv(x, out);
}
