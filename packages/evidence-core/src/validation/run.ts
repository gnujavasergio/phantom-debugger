import { INITIAL_STATE, INPUT_LIMITS, SEQ_FIELD } from '../contracts/catalogue.js';
import { issue, type Issue } from '../contracts/issues.js';
import type { LoadedRun } from '../contracts/types.js';
import { unknownFieldIssue, validateEnvelopeLine, type ValidEvent } from './envelope.js';
import { deepEqual, err, isInt, type Where } from './primitives.js';

export interface ValidatedRun {
  runId: string;
  app: ValidEvent[];            // app-events.jsonl, in file order
  commits: ValidEvent[];        // state-commits.jsonl, in file order
  server: ValidEvent[]; network: ValidEvent[]; harness: ValidEvent[];
  relationLogs: { server: boolean; network: boolean; harness: boolean };
  issues: Issue[];
}

const w = (e: ValidEvent, runId: string): Where => ({ runId, file: e.file, line: e.line, seq: e.seq });
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function checkSequences(events: ValidEvent[], runId: string, file: string, declaredVoids: Set<number>, out: Issue[], contiguous = true): void {
  const seen = new Set<number>(); let prev = 0; let reordered = false;
  for (const e of events) {
    if (seen.has(e.seq)) { out.push(err('sequence-duplicate', `${SEQ_FIELD[e.source]} ${e.seq} appears twice`, w(e, runId))); continue; }
    seen.add(e.seq); if (e.seq < prev) reordered = true; prev = Math.max(prev, e.seq);
  }
  if (!seen.size || !contiguous) { if (reordered && seen.size) out.push(issue('delivery-reordered', 'error', `${file}: numbers were persisted out of order`, { runId, file })); return; }
  const max = Math.max(...seen);
  if (!seen.has(1)) out.push(issue('sequence-start', 'error', `${file}: the sequence does not start at 1`, { runId, file }));
  // Walk the numbers that exist, never the whole range 1..max: the work is bounded by the number of events (FD-REQ-006).
  const sorted = [...seen].sort((a, b) => a - b); let expected = 1; let reported = 0; let omitted = 0;
  for (const n of [...sorted, max + 1]) {
    for (let m = expected; m < n; m++) {
      if (declaredVoids.has(m)) continue;
      if (reported < 20) { out.push(issue('sequence-gap', 'error', `${file}: number ${m} is missing and was not declared void`, { runId, file, seq: m })); reported += 1; } else omitted += 1;
      if (m - expected > INPUT_LIMITS.maxSeq) break;
    }
    expected = n + 1;
  }
  if (omitted > 0) out.push(issue('sequence-gap', 'error', `${file}: ${omitted} further missing numbers not listed`, { runId, file }));
  if (reordered) out.push(issue('delivery-reordered', file === 'app-events.jsonl' ? 'warning' : 'error', `${file}: numbers were persisted out of order`, { runId, file }));
}

/** Semantic validation of one loaded run (FD-REQ-001 to 009). A run with any error issue is not analyzable. */
export function validateRun(run: LoadedRun): ValidatedRun {
  const runId = run.runId; const issues: Issue[] = [...run.issues]; const seenFields = new Set<string>();
  const typed = (file: string): ValidEvent[] => {
    const out: ValidEvent[] = [];
    for (const raw of run.lines[file] ?? []) { const r = validateEnvelopeLine(raw, runId, seenFields); issues.push(...r.issues); if (r.event) out.push(r.event); }
    return out;
  };
  const app = typed('app-events.jsonl'); const commits = typed('state-commits.jsonl'); const server = typed('server-events.jsonl'); const network = typed('network.jsonl'); const harness = typed('harness-events.jsonl');
  for (const k of [...seenFields].sort()) issues.push(unknownFieldIssue(runId, k));
  const relationLogs = { server: file(run, 'server-events.jsonl'), network: file(run, 'network.jsonl'), harness: file(run, 'harness-events.jsonl') };
  // Do not reason over events of a file that had line-level errors: the errors already reject the run.
  if (issues.some((i) => i.severity === 'error')) return { runId, app, commits, server, network, harness, relationLogs, issues };

  const voids = new Set<number>(); for (const e of app) if (e.type === 'app.error' && Array.isArray(e.data['voided'])) for (const n of e.data['voided']) if (isInt(n) && n >= 1 && n <= INPUT_LIMITS.maxSeq) voids.add(n);
  checkSequences(app, runId, 'app-events.jsonl', voids, issues); checkSequences(commits, runId, 'state-commits.jsonl', new Set(), issues, false); /* shares the app seq numbers: a subset, so it is not contiguous by design */
  for (const [name, list] of [['server-events.jsonl', server], ['network.jsonl', network], ['harness-events.jsonl', harness]] as const) checkSequences(list, runId, name, new Set(), issues);

  // state-commits.jsonl must hold exactly the state.commit events of the application log.
  const appCommits = app.filter((e) => e.type === 'state.commit');
  if (appCommits.length !== commits.length) issues.push(issue('commit-semantics', 'error', `state-commits.jsonl has ${commits.length} commit(s), app-events.jsonl has ${appCommits.length}`, { runId, file: 'state-commits.jsonl' }));
  for (const c of commits) { const a = appCommits.find((x) => x.seq === c.seq); if (!a || !deepEqual(a.data, c.data) || !deepEqual(a.corr, c.corr)) issues.push(err('commit-semantics', 'the commit differs from the state.commit event of the application log (or has none)', w(c, runId))); }

  // State continuity (FD-REQ-005): commitSeq 1..n and stateBefore equal to the previous stateAfter.
  let prevState: unknown = INITIAL_STATE; let n = 0;
  for (const c of [...appCommits].sort((a, b) => a.seq - b.seq)) {
    n += 1; if (c.data['commitSeq'] !== n) issues.push(err('state-continuity', `commitSeq ${String(c.data['commitSeq'])} where ${n} was expected`, w(c, runId), 'data.commitSeq'));
    if (!deepEqual(c.data['stateBefore'], prevState)) issues.push(err('state-continuity', 'stateBefore differs from the state left by the previous commit', w(c, runId), 'data.stateBefore'));
    prevState = c.data['stateAfter'];
  }
  checkRequestChains(app, runId, issues);
  checkMinimumEvidence(app, commits, runId, issues);
  checkRelations(app, server, network, harness, relationLogs, runId, issues);
  return { runId, app, commits, server, network, harness, relationLogs, issues };
}
const file = (run: LoadedRun, name: string): boolean => Object.prototype.hasOwnProperty.call(run.lines, name);

function checkRequestChains(app: ValidEvent[], runId: string, out: Issue[]): void {
  const bySeq = [...app].sort((a, b) => a.seq - b.seq);
  const issued = bySeq.filter((e) => e.type === 'request.issued'); const ids = new Set<string>();
  for (const e of issued) { const id = str(e.corr['requestId']); if (id === null) { out.push(err('request-chain', 'request.issued without corr.requestId', w(e, runId), 'corr.requestId')); continue; } if (ids.has(id)) out.push(err('request-chain', `request ${id} is issued twice`, w(e, runId))); ids.add(id); if (!isInt(e.corr['issueSeq']) || e.corr['issueSeq'] < 1) out.push(err('invalid-type', `corr.issueSeq must be an integer >= 1, got ${JSON.stringify(e.corr['issueSeq'])}`, w(e, runId), 'corr.issueSeq')); }
  const mapIssue = new Map<number, number>(); for (const e of issued) { const k = e.corr['issueSeq'] as number; if (mapIssue.has(k)) out.push(err('request-chain', `issueSeq ${k} is used by two requests`, w(e, runId))); mapIssue.set(k, e.seq); }
  for (const e of issued) {
    const id = str(e.corr['requestId']); if (id === null) continue; const is = e.corr['issueSeq'] as number; const mine = bySeq.filter((x) => str(x.corr['requestId']) === id && x.stage !== null && x.stage >= 4);
    const of = (t: string): ValidEvent[] => mine.filter((x) => x.type === t);
    const processed = of('response.processed'); const decision = of('decision'); const commit = of('state.commit'); const dom = of('dom.updated');
    for (const [name, list] of [['response.processed', processed], ['decision', decision], ['state.commit', commit]] as const) if (list.length !== 1) out.push(err('request-chain', `request ${id}: ${list.length} ${name} event(s), expected exactly 1`, w(e, runId)));
    const p = processed[0]; const d = decision[0]; const c = commit[0];
    for (const x of mine) if (x.corr['issueSeq'] !== undefined && x.corr['issueSeq'] !== is) out.push(err('request-chain', `request ${id}: ${x.type} carries issueSeq ${JSON.stringify(x.corr['issueSeq'])}, the request has ${is}`, w(x, runId), 'corr.issueSeq'));
    for (const x of mine) if (x.corr['label'] !== e.corr['label']) out.push(err('request-chain', `request ${id}: ${x.type} carries label ${JSON.stringify(x.corr['label'])}, the request has ${JSON.stringify(e.corr['label'])}`, w(x, runId), 'corr.label'));
    if (p && p.corr['releaseId'] !== null) for (const x of [d, c, ...dom]) if (x && x.corr['releaseId'] !== p.corr['releaseId']) out.push(err('request-chain', `request ${id}: ${x.type} carries releaseId ${JSON.stringify(x.corr['releaseId'])}, the response has ${JSON.stringify(p.corr['releaseId'])}`, w(x, runId), 'corr.releaseId'));
    if (p && !(p.seq > e.seq)) out.push(err('request-chain', `request ${id}: response.processed (seq ${p.seq}) does not follow request.issued (seq ${e.seq})`, w(p, runId)));
    if (p && d && !(d.seq > p.seq)) out.push(err('request-chain', `request ${id}: decision does not follow response.processed`, w(d, runId)));
    if (d && c && !(c.seq > d.seq)) out.push(err('request-chain', `request ${id}: state.commit does not follow decision`, w(c, runId)));
    if (p && str(p.data['releaseId']) !== str(p.corr['releaseId'])) out.push(err('request-chain', `request ${id}: data.releaseId differs from corr.releaseId`, w(p, runId)));
    if (d && c) {
      if (d.data['decision'] !== 'accepted' && d.data['decision'] !== 'rejected') out.push(err('invalid-enum', `decision ${JSON.stringify(d.data['decision'])} is not accepted or rejected`, w(d, runId), 'data.decision'));
      if (d.data['decision'] !== c.data['kind']) out.push(err('request-chain', `request ${id}: the decision (${String(d.data['decision'])}) differs from the commit kind (${String(c.data['kind'])})`, w(c, runId)));
      if (d.data['reason'] !== c.data['reason'] || d.data['guard'] !== c.data['guard'] || d.data['latestIssuedSeq'] !== c.data['latestIssuedSeq']) out.push(err('request-chain', `request ${id}: decision and commit disagree on reason, guard or latestIssuedSeq`, w(c, runId)));
    }
    if (c) {
      if (c.data['requestId'] !== id) out.push(err('request-chain', `request ${id}: the commit names request ${String(c.data['requestId'])}`, w(c, runId), 'data.requestId'));
      if (c.data['issueSeq'] !== is) out.push(err('request-chain', `request ${id}: the commit issueSeq ${JSON.stringify(c.data['issueSeq'])} differs from the issued ${is}`, w(c, runId), 'data.issueSeq'));
      if (c.data['term'] !== e.data['term']) out.push(err('request-chain', `request ${id}: the commit term differs from the issued term`, w(c, runId), 'data.term'));
      if (typeof e.corr['label'] === 'string' && c.data['label'] !== e.corr['label']) out.push(err('request-chain', `request ${id}: the commit label differs from the issued label`, w(c, runId), 'data.label'));
      // The latest issued number as seen by the commit must be the highest issued before it (FD-REQ-007); disagreement is an input error, never a verdict.
      const earlier = issued.filter((x) => x.seq < c.seq).map((x) => x.corr['issueSeq'] as number); const latest = earlier.length ? Math.max(...earlier) : 0;
      if (c.data['latestIssuedSeq'] !== latest) out.push(err('latest-issued-disagrees', `request ${id}: the commit reports latestIssuedSeq ${JSON.stringify(c.data['latestIssuedSeq'])}, the request.issued events give ${latest}`, w(c, runId), 'data.latestIssuedSeq'));
    }
    if (c && c.data['kind'] === 'accepted') {
      if (dom.length !== 1) out.push(err('request-chain', `request ${id}: ${dom.length} dom.updated event(s) for an accepted commit, expected 1`, w(c, runId)));
      else { const x = dom[0] as ValidEvent; if (!(x.seq > c.seq)) out.push(err('request-chain', `request ${id}: dom.updated does not follow the commit`, w(x, runId))); if (x.data['commitSeq'] !== c.data['commitSeq']) out.push(err('request-chain', `request ${id}: dom.updated.commitSeq differs from the commit`, w(x, runId), 'data.commitSeq')); }
      if (dom.length === 1) { const x = dom[0] as ValidEvent; const after = c.data['stateAfter'] as Record<string, unknown>; if (x.data['term'] !== c.data['term']) out.push(err('request-chain', `request ${id}: dom.updated term differs from the commit term`, w(x, runId), 'data.term')); if (!deepEqual(x.data['itemIds'], after['itemIds'])) out.push(err('request-chain', `request ${id}: dom.updated itemIds differ from the committed state`, w(x, runId), 'data.itemIds')); const rb = x.data['readBack'] as Record<string, unknown>; if (rb['requestId'] !== id) out.push(err('request-chain', `request ${id}: readBack names request ${JSON.stringify(rb['requestId'])}`, w(x, runId), 'data.readBack.requestId')); }
    } else if (c && dom.length) out.push(err('request-chain', `request ${id}: a rejected commit has a dom.updated event`, w(dom[0] as ValidEvent, runId)));
  }
  for (const x of bySeq) { const id = str(x.corr['requestId']); if (x.stage !== null && x.stage >= 4 && x.stage <= 7 && id !== null && x.corr['label'] !== 'S' && !ids.has(id)) out.push(err('request-chain', `${x.type} for request ${id} that was never issued`, w(x, runId))); }
}

function checkRelations(app: ValidEvent[], server: ValidEvent[], network: ValidEvent[], harness: ValidEvent[], logs: ValidatedRun['relationLogs'], runId: string, out: Issue[]): void {
  for (const p of app.filter((e) => e.type === 'response.processed')) {
    const id = str(p.corr['requestId']); const rel = str(p.data['releaseId']); const status = p.data['status'];
    if (id === null || rel === null) { if (id !== null && rel === null) out.push(err('relation-mismatch', `request ${id}: processed without a releaseId`, w(p, runId))); continue; }
    const check = (name: string, present: boolean, list: ValidEvent[], pred: (e: ValidEvent) => boolean, hasStatus: boolean): void => {
      if (!present) { out.push(issue('unverifiable-relation', 'warning', `request ${id}: the ${name} log is not available, the relation to it is unverifiable`, { runId, seq: p.seq })); return; }
      const hit = list.filter(pred);
      if (hit.length !== 1) { out.push(err('relation-mismatch', `request ${id} release ${rel}: ${hit.length} matching ${name} record(s), expected 1`, w(p, runId))); return; }
      if (hasStatus && (hit[0] as ValidEvent).data['status'] !== status) out.push(err('relation-mismatch', `request ${id}: ${name} status ${JSON.stringify((hit[0] as ValidEvent).data['status'])} differs from the processed status ${JSON.stringify(status)}`, w(p, runId)));
    };
    check('server', logs.server, server, (e) => e.type === 'response.sent' && e.data['requestId'] === id && e.data['releaseId'] === rel, true);
    check('network', logs.network, network, (e) => e.type === 'net.response' && e.data['requestId'] === id && e.data['releaseId'] === rel, true);
    check('harness', logs.harness, harness, (e) => e.type === 'response.released' && e.data['requestId'] === id && e.data['releaseId'] === rel, false);
  }
}

/** SearchRace needs at least two issued searches, each with its commit: otherwise there is not enough evidence and 'no violation' would mean nothing (FD-REQ-009). */
function checkMinimumEvidence(app: ValidEvent[], commits: ValidEvent[], runId: string, out: Issue[]): void {
  const issued = app.filter((e) => e.type === 'request.issued').length; const decisions = app.filter((e) => e.type === 'decision').length;
  if (issued < 2) out.push(issue('insufficient-evidence', 'error', `the run has ${issued} request.issued event(s); at least 2 are required to compare searches`, { runId, file: 'app-events.jsonl' }));
  if (commits.length < 1 || decisions < 1) out.push(issue('insufficient-evidence', 'error', `the run has ${commits.length} commit(s) and ${decisions} decision(s); at least 1 of each is required`, { runId, file: 'state-commits.jsonl' }));
}
