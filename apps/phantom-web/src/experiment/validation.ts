// Semantic validation of `pd.experiment/1`. It checks types AND coherence: it recomputes decisions, states, release order, INV-1, comparison and
// statements from the observed events, so a record whose hashes were recomputed over inconsistent content is rejected.
import { canonicalJson } from '../lib/canonical';
import { forbiddenKeys } from '../lib/validate';
import { buildStatements, buildWarnings, compareArms, deriveArmResult, limitationsFor } from './comparison';
import type { ArmRecord, ExperimentRecord, Guard, Scenario } from './contracts';
import { EVENT_SCHEMA, EVENT_TYPES, EXPERIMENT_SCHEMA, GUARDS, INITIAL_STATE, MAX_EVENTS_PER_ARM, MAX_RECORD_BYTES, SOURCE_OF, STAGE } from './contracts';
import { checkRecordIntegrity } from './integrity';
import { msgOf, t, type Msg, type MsgKey, type Params } from '../i18n';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string'; const isNE = (v: unknown): v is string => typeof v === 'string' && v !== '';
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v); const isArr = (v: unknown): v is unknown[] => Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => { try { return canonicalJson(a) === canonicalJson(b); } catch { return false; } };
const MAX_PROBLEMS = 40;

/** Independent re-statement of the Guard policy (kept apart from fixture.ts on purpose). */
function policy(guard: Guard, latest: number, issueSeq: number): { decision: string; reason: string } {
  if (guard === 'OFF') return { decision: 'accepted', reason: 'guard-off' };
  return issueSeq < latest ? { decision: 'rejected', reason: 'obsolete' } : { decision: 'accepted', reason: 'current' };
}

export interface ExperimentValidation { ok: boolean; complete: boolean; problems: string[]; integrityProblems: string[] }

function validateScenario(sc: unknown, need: (ok: boolean, m: string) => boolean): sc is Scenario {
  if (!need(isObj(sc), 'scenario must be an object')) return false; const s = sc as Obj; let ok = true; const n = (c: boolean, m: string) => { if (!need(c, m)) ok = false; };
  n(isNE(s['name']), 'scenario.name is required'); const q = s['queries']; n(isObj(q) && isNE(q['A']) && isNE(q['B']) && q['A'] !== q['B'], 'scenario.queries needs two different queries A and B');
  n(isArr(s['labels']) && s['labels'].length === 2 && s['labels'].every(isNE), 'scenario.labels must be two labels');
  const r = s['responses']; n(isObj(r) && Object.keys(r).length >= 1 && Object.values(r).every((x) => isObj(x) && isArr(x['itemIds']) && x['itemIds'].length > 0 && x['itemIds'].every(isNE)), 'scenario.responses must give item ids for each query');
  if (isObj(q) && isObj(r)) n(isObj(r[q['A'] as string]) && isObj(r[q['B'] as string]), 'scenario.responses must cover queries A and B');
  const sec = s['secondary']; n(isObj(sec) && isNE(sec['path']) && isInt(sec['status']) && (sec['status'] as number) >= 100 && (sec['status'] as number) <= 599 && sec['simulated'] === true, 'scenario.secondary must be simulated with a valid status');
  n(isInt(s['afterIssueSeq']) && (s['afterIssueSeq'] as number) >= 1 && (s['afterIssueSeq'] as number) <= 2, 'scenario.afterIssueSeq must be 1 or 2'); n(same(s['emissionOrder'], ['A', 'B']), 'scenario.emissionOrder must be A then B');
  n(isArr(s['releasePolicy']) && s['releasePolicy'].length === 3 && new Set(s['releasePolicy']).size === 3 && s['releasePolicy'].every((k) => k === 'S' || k === 'A' || k === 'B'), 'scenario.releasePolicy must release S, A and B once each'); return ok;
}

const KEYS = {
  corr: { start: [] as string[], ready: [], issued: ['requestId', 'label', 'issueSeq'], secIssued: ['requestId', 'label'], released: ['requestId', 'releaseId'], chain: ['requestId', 'label', 'issueSeq', 'releaseId'], secProcessed: ['requestId', 'label'], completed: [] },
  data: { start: ['guard', 'runId', 'scenario', 'transport'], ready: ['guard', 'profile', 'labels', 'afterIssueSeq', 'transport'], issued: ['term', 'url'], secIssued: ['url', 'afterIssueSeq', 'simulated'], released: ['requestId', 'releaseId', 'key', 'policyIndex', 'status'], processed: ['releaseId', 'status'], decision: ['decision', 'reason', 'guard', 'latestIssuedSeq'],
    commit: ['commitSeq', 'requestId', 'label', 'issueSeq', 'term', 'kind', 'mutated', 'reason', 'guard', 'latestIssuedSeq', 'stateBefore', 'stateAfter'], dom: ['commitSeq', 'renderSeq', 'term', 'itemIds', 'readBack'], readBack: ['term', 'requestId', 'commitSeq', 'renderSeq', 'itemIds'], secProcessed: ['status', 'versionBefore', 'versionAfter', 'simulated'], completed: ['guard', 'requests'] },
};
const keysOk = (o: unknown, ks: readonly string[]): boolean => isObj(o) && same([...Object.keys(o)].sort(), [...ks].sort());

function validateArm(arm: unknown, sc: Scenario, w: string, need: (ok: boolean, m: string) => boolean): arm is ArmRecord {
  if (!need(isObj(arm) && (arm['armId'] === 'OFF' || arm['armId'] === 'ON') && arm['guard'] === arm['armId'] && isNE(arm['runId']) && typeof arm['completed'] === 'boolean' && isArr(arm['events']), `${w} is malformed (armId, guard, runId, completed, events)`)) return false;
  const a = arm as unknown as ArmRecord; const evs = a.events as unknown[]; if (!need(evs.length >= 3 && evs.length <= MAX_EVENTS_PER_ARM, `${w}: an arm needs between 3 and ${MAX_EVENTS_PER_ARM} events (found ${evs.length})`)) return false;
  let ok = true; const n = (c: boolean, m: string): boolean => { if (!need(c, `${w}: ${m}`)) ok = false; return c; };
  const ids: Record<string, string> = { rq1: 'rq-1', rq2: 'rq-2' }; const keyOfId: Record<string, string> = { 'rq-1': sc.emissionOrder[0], 'rq-2': sc.emissionOrder[1], 'rq-s': 'S' }; const expectedRelease = (sc.releasePolicy as string[]).map((k) => (k === 'S' ? 'rq-s' : k === sc.emissionOrder[0] ? ids['rq1'] : ids['rq2']) as string);
  let prevPerf = -Infinity; let state: Obj = { ...INITIAL_STATE, itemIds: [] }; let issued = 0; const reqs = new Map<string, { label: string; issueSeq: number; term: string }>(); let commitCounter = 0; let releaseCount = 0; let searchReleases = 0; let completedSeen = false;
  let expect: string | null = null; type Ctx = { id: string; releaseId?: string | null; decision?: string; reason?: string; latest?: number; accepted?: boolean; commitSeq?: number }; let ctx: Ctx = { id: '' }; const released = new Set<string>(); let secProcessed = 0;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i]; const at = `event ${i + 1}`; if (!n(isObj(e), `${at} is not an object`)) return false; const ev = e as Obj;
    if (!n(isStr(ev['type']) && (EVENT_TYPES as readonly string[]).includes(ev['type']), `${at}: unknown event type ${JSON.stringify(ev['type'])}`)) return false; const type = ev['type'] as (typeof EVENT_TYPES)[number];
    n(keysOk(ev, ['schemaVersion', 'source', 'runId', 'seq', 'type', 'stage', 'ts', 'corr', 'data']), `${at}: the envelope must have exactly schemaVersion, source, runId, seq, type, stage, ts, corr, data`);
    n(ev['schemaVersion'] === EVENT_SCHEMA, `${at}: unsupported schemaVersion`); n(ev['source'] === SOURCE_OF[type], `${at}: ${type} must come from ${SOURCE_OF[type]}`); n(ev['runId'] === a.runId, `${at}: runId differs from the arm`); n(ev['seq'] === i + 1, `${at}: sequence numbers must be contiguous (expected ${i + 1}, got ${JSON.stringify(ev['seq'])})`); n(ev['stage'] === STAGE[type], `${at}: wrong stage for ${type}`);
    const ts = ev['ts'] as Obj; if (n(isObj(ts) && keysOk(ts, ['tsWallMs', 'tsPerfMs']) && typeof ts['tsWallMs'] === 'number' && Number.isFinite(ts['tsWallMs']) && typeof ts['tsPerfMs'] === 'number' && Number.isFinite(ts['tsPerfMs']), `${at}: ts is malformed`)) { n((ts['tsPerfMs'] as number) >= prevPerf, `${at}: tsPerfMs goes backwards`); prevPerf = ts['tsPerfMs'] as number; }
    const corr = ev['corr'] as Obj; const data = ev['data'] as Obj; if (!n(isObj(corr) && Object.values(corr).every((x) => x === null || isStr(x) || (typeof x === 'number' && Number.isFinite(x))) && isObj(data), `${at}: corr or data malformed`)) return false;
    n(!completedSeen, `${at}: event after arm.completed`);
    if (expect !== null && type !== expect) { n(false, `${at}: expected ${expect} (the response handler runs to completion), found ${type}`); expect = null; }
    else if (expect !== null) expect = null;
    const shape = (cK: readonly string[], dK: readonly string[]) => n(keysOk(corr, cK) && keysOk(data, dK), `${at}: ${type} must have exactly the correlation fields [${cK.join(', ')}] and the data fields [${dK.join(', ')}]`);
    const chain = () => { const r = reqs.get(ctx.id); n(!!r && corr['requestId'] === ctx.id && corr['label'] === r?.label && corr['issueSeq'] === r?.issueSeq && corr['releaseId'] === ctx.releaseId, `${at}: the correlation fields (requestId, label, issueSeq, releaseId) differ from the request ${ctx.id} and its release`); return r; };
    switch (type) {
      case 'arm.started': shape(KEYS.corr.start, KEYS.data.start); n(i === 0 && data['guard'] === a.guard && data['runId'] === a.runId && data['scenario'] === sc.name && data['transport'] === 'simulated-in-browser', `${at}: arm.started must be first and name this arm, the scenario and the simulated transport`); break;
      case 'app.ready': shape(KEYS.corr.ready, KEYS.data.ready); n(i === 1 && data['guard'] === a.guard && data['profile'] === 'controlled-experiment' && same(data['labels'], sc.labels) && data['afterIssueSeq'] === sc.afterIssueSeq && data['transport'] === 'simulated-in-browser', `${at}: app.ready must be second and carry the arm guard, profile, labels, afterIssueSeq and the simulated transport`); break;
      case 'request.issued': { shape(KEYS.corr.issued, KEYS.data.issued); issued += 1; const id = `rq-${issued}`; const term = sc.queries[sc.emissionOrder[issued - 1] ?? 'A']; n(issued <= 2 && corr['requestId'] === id && corr['issueSeq'] === issued && corr['label'] === sc.labels[issued - 1] && data['term'] === term, `${at}: request ${issued} must be ${id}, issueSeq ${issued}, label ${String(sc.labels[issued - 1])}, term ${String(term)}`); n(data['url'] === `/api/search?q=${encodeURIComponent(String(term))}`, `${at}: url must be the search url of the query «${String(term)}»`); reqs.set(id, { label: String(corr['label']), issueSeq: issued, term: String(data['term']) }); if (issued === sc.afterIssueSeq) { const nx = evs[i + 1] as Obj | undefined; n(!!nx && nx['type'] === 'secondary.issued', `${at}: secondary.issued must follow request ${issued}`); } break; }
      case 'secondary.issued': shape(KEYS.corr.secIssued, KEYS.data.secIssued); n(corr['requestId'] === 'rq-s' && corr['label'] === 'S' && issued === sc.afterIssueSeq && data['simulated'] === true && data['afterIssueSeq'] === sc.afterIssueSeq, `${at}: secondary.issued is misplaced or not declared simulated`); n(data['url'] === sc.secondary.path, `${at}: the secondary url must be ${sc.secondary.path}`); reqs.set('rq-s', { label: 'S', issueSeq: 0, term: '' }); break;
      case 'response.released': { shape(KEYS.corr.released, KEYS.data.released); const id = String(data['requestId']); releaseCount += 1; n(reqs.has(id) && !released.has(id), `${at}: release of a request that was not issued or was released twice`); released.add(id); n(id === expectedRelease[releaseCount - 1] && data['policyIndex'] === releaseCount && corr['requestId'] === id, `${at}: release order differs from the policy (expected ${String(expectedRelease[releaseCount - 1])})`);
        const search = id !== 'rq-s'; const rid = search ? `rel-${++searchReleases}` : null; n(data['releaseId'] === rid && corr['releaseId'] === rid && data['status'] === (search ? 200 : sc.secondary.status) && data['key'] === keyOfId[id], `${at}: releaseId, status or key inconsistent`); expect = search ? 'response.processed' : 'secondary.processed'; ctx = { id, releaseId: rid }; break; }
      case 'response.processed': { shape(KEYS.corr.chain, KEYS.data.processed); chain(); n(data['status'] === 200 && data['releaseId'] === ctx.releaseId, `${at}: response.processed must carry the status and the releaseId of the release event (${String(ctx.releaseId)})`); expect = 'decision'; break; }
      case 'decision': { shape(KEYS.corr.chain, KEYS.data.decision); const r = chain(); const latest = issued; const exp = r ? policy(a.guard, latest, r.issueSeq) : { decision: '', reason: '' };
        n(data['guard'] === a.guard && data['latestIssuedSeq'] === latest && data['decision'] === exp.decision && data['reason'] === exp.reason, `${at}: the decision differs from the Guard policy recomputed (${a.guard}, latest ${latest}) — expected ${exp.decision}/${exp.reason}`); ctx = { ...ctx, decision: String(data['decision']), reason: String(data['reason']), latest, accepted: data['decision'] === 'accepted' }; expect = 'state.commit'; break; }
      case 'state.commit': { shape(KEYS.corr.chain, KEYS.data.commit); const r = chain(); commitCounter += 1; const accepted = ctx.accepted === true; const before = state;
        const after: Obj = accepted && r ? { term: r.term, requestId: ctx.id, issueSeq: r.issueSeq, itemIds: [...(sc.responses[r.term]?.itemIds ?? [])], version: (before['version'] as number) + 1 } : before;
        n(data['commitSeq'] === commitCounter && data['requestId'] === ctx.id && data['label'] === r?.label && data['issueSeq'] === r?.issueSeq && corr['issueSeq'] === data['issueSeq'] && corr['label'] === data['label'] && corr['requestId'] === data['requestId'] && data['term'] === r?.term && data['kind'] === ctx.decision && data['reason'] === ctx.reason && data['mutated'] === accepted && data['guard'] === a.guard && data['latestIssuedSeq'] === ctx.latest, `${at}: the commit does not agree with its request, its correlation and its decision`);
        n(same(data['stateBefore'], before), `${at}: stateBefore differs from the state left by the previous commit`); n(same(data['stateAfter'], after), `${at}: stateAfter is not the state the decision implies (content of the response for «${String(r?.term)}»)`); state = after; ctx = { ...ctx, commitSeq: commitCounter }; expect = accepted ? 'dom.updated' : null; break; }
      case 'dom.updated': { shape(KEYS.corr.chain, KEYS.data.dom); chain(); const sa = state; n(ctx.accepted === true && data['commitSeq'] === ctx.commitSeq && data['renderSeq'] === ev['seq'] && data['term'] === sa['term'] && same(data['itemIds'], sa['itemIds']) && keysOk(data['readBack'], KEYS.data.readBack) && same(data['readBack'], { term: sa['term'], requestId: sa['requestId'], commitSeq: ctx.commitSeq, renderSeq: ev['seq'], itemIds: sa['itemIds'] }), `${at}: the view update (or its read-back) differs from the committed state`); break; }
      case 'secondary.processed': secProcessed += 1; shape(KEYS.corr.secProcessed, KEYS.data.secProcessed); n(corr['requestId'] === 'rq-s' && corr['label'] === 'S' && ctx.id === 'rq-s' && data['status'] === sc.secondary.status && data['versionBefore'] === state['version'] && data['versionAfter'] === state['version'] && data['simulated'] === true, `${at}: the secondary response is inconsistent (correlation, status, version unchanged, simulated)`); break;
      case 'app.error': n(false, `${at}: the arm recorded an application error (${String(data['message'] ?? data['kind'])})`); break;
      case 'arm.completed': shape(KEYS.corr.completed, KEYS.data.completed); completedSeen = true; n(i === evs.length - 1 && a.completed === true && data['guard'] === a.guard && data['requests'] === issued, `${at}: arm.completed must be the last event of a completed arm and its requests (${JSON.stringify(data['requests'])}) must equal the issued requests (${issued})`); break;
    }
  }
  n(!(a.completed && !completedSeen), 'the arm is marked completed but has no arm.completed event'); n(!(completedSeen && !a.completed), 'arm.completed exists but the arm is not marked completed');
  if (a.completed) { n(issued === 2 && releaseCount === 3 && commitCounter === 2 && secProcessed === 1 && expect === null, 'a completed arm must have issued 2 requests, released 3 responses, committed 2 and processed the secondary response'); }
  return ok;
}

export function validateExperimentSemantics(raw: unknown): string[] {
  const p: string[] = []; const need = (ok: boolean, m: string): boolean => { if (!ok && p.length < MAX_PROBLEMS) p.push(m); return ok; };
  try {
    p.push(...forbiddenKeys(raw)); if (p.length) return p;
    if (!need(isObj(raw), 'the document is not a JSON object')) return p; const d = raw as Obj;
    if (!need(d['schema'] === EXPERIMENT_SCHEMA, `unsupported schema ${JSON.stringify(d['schema'])} (expected ${EXPERIMENT_SCHEMA})`)) return p;
    need(isNE(d['experimentId']) && /^EXP-[A-Za-z0-9-]{6,60}$/.test(d['experimentId'] as string), 'experimentId is malformed'); need(d['kind'] === 'controlled-guard-contrast', 'unsupported kind'); need(d['status'] === 'complete' || d['status'] === 'incomplete', 'status must be complete or incomplete');
    need(isObj(d['generator']) && isNE(d['generator']['app']) && isNE(d['generator']['module']) && isNE(d['generator']['version']), 'generator is malformed');
    const pv = d['provenance']; need(isObj(pv) && pv['origin'] === 'local-browser-session' && pv['transport'] === 'simulated-in-browser' && pv['trust'] === 'local-unverified' && pv['verifiedByG2'] === false && pv['g1PlaywrightCapture'] === false && pv['signature'] === 'none' && isNE(pv['note']), 'provenance must declare a local browser session, simulated transport, no G2 verification, no G1 capture and no signature');
    const bi = d['browser']; need(isObj(bi) && isStr(bi['userAgent']) && isStr(bi['language']) && isStr(bi['platform']), 'browser information is malformed');
    for (const k of ['arms', 'warnings', 'limitations'] as const) need(isArr(d[k]), `${k} must be an array`); need(isObj(d['results']) && isObj(d['comparison']) && isObj(d['statements']) && isObj(d['integrity']), 'results, comparison, statements and integrity must be objects');
    if (p.length) return p; if (!validateScenario(d['scenario'], need)) return p; const sc = d['scenario'] as Scenario;
    const arms = d['arms'] as unknown[]; need(arms.length >= 1 && arms.length <= 2, 'an experiment record has one or two arms'); const valid: ArmRecord[] = []; const guards = new Set<string>();
    arms.forEach((a, i) => { if (validateArm(a, sc, `arms[${i}]`, need)) { valid.push(a); need(!guards.has(a.guard), `arms[${i}]: duplicated ${a.guard} arm`); guards.add(a.guard); } });
    if (p.length) return p; const byGuard = { OFF: valid.find((a) => a.guard === 'OFF'), ON: valid.find((a) => a.guard === 'ON') };
    need(new Set(valid.map((a) => a.runId)).size === valid.length && valid.every((a) => a.runId === `${d['experimentId'] as string}-${a.guard}`), 'arm run ids must be <experimentId>-<guard>');
    // equal stimuli: the issued requests, the release order and the secondary response must be identical in both arms
    if (byGuard.OFF && byGuard.ON && byGuard.OFF.completed && byGuard.ON.completed) { const sig = (a: ArmRecord) => canonicalJson(deriveArmResult(a).requests) + canonicalJson(deriveArmResult(a).releaseOrder) + String(deriveArmResult(a).secondaryStatus); need(sig(byGuard.OFF) === sig(byGuard.ON), 'the two arms do not have equivalent stimuli (requests, release order, secondary response)'); }
    // everything derived is recomputed from the events
    const results = { OFF: byGuard.OFF ? deriveArmResult(byGuard.OFF) : null, ON: byGuard.ON ? deriveArmResult(byGuard.ON) : null }; const rr = d['results'] as Obj;
    for (const g of GUARDS) need(same(rr[g] ?? null, results[g]), `results.${g} differs from the result recomputed from the events`);
    const cmp = compareArms(results, sc); need(same(d['comparison'], cmp), 'comparison differs from the comparison recomputed from the events'); need(same(d['statements'], buildStatements(results, cmp, sc)), 'statements differ from those the observed results support');
    const complete = valid.length === 2 && valid.every((a) => a.completed) && cmp.complete; need(d['status'] === (complete ? 'complete' : 'incomplete'), `status ${String(d['status'])} contradicts the arms (${complete ? 'complete' : 'incomplete'} expected)`);
    need(same(d['warnings'], buildWarnings(valid, complete)), 'warnings differ from those the arms imply'); need(same(d['limitations'], limitationsFor(sc)), 'limitations must be the declared limitations of the experiment for this scenario (they state its secondary status)');
    const ig = d['integrity'] as Obj; need(ig['algorithm'] === 'sha256 over canonical JSON' && isObj(ig['sections']) && isStr(ig['canonicalSha256']) && /^[0-9a-f]{64}$/.test(ig['canonicalSha256'] as string), 'integrity is malformed');
  } catch (e) { p.push(`unexpected structure (${(e as Error).message})`); }
  return p;
}

/** Semantics first, then the hashes (a matching hash never makes an inconsistent record acceptable). */
export async function validateExperiment(raw: unknown): Promise<ExperimentValidation> {
  const problems = validateExperimentSemantics(raw); let integrityProblems: string[] = [];
  if (problems.length === 0) { try { integrityProblems = await checkRecordIntegrity(raw as ExperimentRecord); } catch (e) { integrityProblems = [`the integrity could not be checked (${(e as Error).message})`]; } }
  const d = isObj(raw) ? raw : {}; return { ok: problems.length === 0 && integrityProblems.length === 0, complete: d['status'] === 'complete', problems, integrityProblems };
}
export class ExperimentLoadError extends Error { constructor(message: string, readonly problems: string[] = [], readonly msg?: Msg) { super(message); this.name = 'ExperimentLoadError'; } }
const loadErr = (key: MsgKey, params?: Params, problems: string[] = []): ExperimentLoadError => new ExperimentLoadError(t(key, params), problems, msgOf(key, params));
/** Parses and validates the text of a record. Throws with specific problems; there is no fallback data. */
export async function openExperimentText(text: string): Promise<ExperimentRecord> {
  if (new TextEncoder().encode(text).length > MAX_RECORD_BYTES) throw loadErr('err.tooBig', { mib: MAX_RECORD_BYTES / 1024 / 1024 });
  let j: unknown; try { j = JSON.parse(text); } catch { throw loadErr('err.notJson'); }
  const v = await validateExperiment(j); if (v.problems.length) throw loadErr('err.expShape', undefined, v.problems);
  if (v.integrityProblems.length) throw loadErr('err.expIntegrity', undefined, v.integrityProblems);
  return j as ExperimentRecord;
}
