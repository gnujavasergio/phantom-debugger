import type { ArmRecord, ArmResult, CommitSummary, Comparison, ExpEvent, Guard, Json, Scenario, StateShape, Statements, StimulusRow } from './contracts';
import { DEFAULT_SCENARIO, INITIAL_STATE } from './contracts';
import { evaluateInv1 } from './invariant';

const num = (v: unknown): number => (typeof v === 'number' ? v : -1); const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const state = (v: unknown): StateShape => { const o = (v ?? {}) as Record<string, unknown>; return { term: typeof o['term'] === 'string' ? o['term'] : null, requestId: typeof o['requestId'] === 'string' ? o['requestId'] : null, issueSeq: typeof o['issueSeq'] === 'number' ? o['issueSeq'] : null, itemIds: Array.isArray(o['itemIds']) ? (o['itemIds'] as unknown[]).filter((x): x is string => typeof x === 'string') : [], version: num(o['version']) }; };

/** Everything here is derived from the observed events of the arm. */
export function deriveArmResult(arm: ArmRecord): ArmResult {
  const evs = [...arm.events].sort((a, b) => a.seq - b.seq); const by = (t: string): ExpEvent[] => evs.filter((e) => e.type === t);
  const requests = by('request.issued').map((e) => ({ requestId: str(e.corr['requestId']), label: str(e.corr['label']), issueSeq: num(e.corr['issueSeq']), term: str(e.data['term']) }));
  const releaseOrder = by('response.released').map((e) => str(e.data['requestId']));
  const commits: CommitSummary[] = by('state.commit').map((e) => ({ requestId: str(e.corr['requestId']), label: str(e.corr['label']), issueSeq: num(e.corr['issueSeq']), term: str(e.data['term']), decision: str(e.data['kind']), reason: str(e.data['reason']), mutated: e.data['mutated'] === true, commitSeq: num(e.data['commitSeq']), stateBefore: state(e.data['stateBefore']), stateAfter: state(e.data['stateAfter']) }));
  const finalState = commits.length ? (commits[commits.length - 1] as CommitSummary).stateAfter : { ...INITIAL_STATE, itemIds: [] };
  const doms = by('dom.updated'); const lastDom = doms[doms.length - 1]; const rb = (lastDom?.data['readBack'] ?? null) as { term?: unknown; itemIds?: unknown } | null;
  const visible = { term: rb && typeof rb.term === 'string' ? rb.term : null, itemIds: rb && Array.isArray(rb.itemIds) ? (rb.itemIds as unknown[]).filter((x): x is string => typeof x === 'string') : [] };
  const sec = by('secondary.processed')[0]; const handledAll = requests.length > 0 && requests.every((r) => commits.some((c) => c.requestId === r.requestId)) && evs.some((e) => e.type === 'arm.completed');
  return { guard: arm.guard, requests, releaseOrder, commits, finalState, visible, secondaryStatus: sec ? num(sec.data['status']) : null, inv1: evaluateInv1(evs), handledAll };
}

const eq = (a: Json | undefined, b: Json | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);
export function compareArms(r: { OFF: ArmResult | null; ON: ArmResult | null }, sc: Scenario): Comparison {
  const off = r.OFF; const on = r.ON;
  if (!off || !on || !off.handledAll || !on.handledAll) return { complete: false, stimulusEquivalent: false, stimulus: [], firstDivergentDecision: null, outcome: { offVisibleTerm: off?.visible.term ?? null, onVisibleTerm: on?.visible.term ?? null, offViolated: off && off.inv1.evaluated ? off.inv1.violated : null, onViolated: on && on.inv1.evaluated ? on.inv1.violated : null, differ: false }, guardExplainsOutcome: false };
  const rows: StimulusRow[] = [];
  const add = (name: string, a: Json, b: Json) => rows.push({ name, off: a, on: b, equal: eq(a, b) });
  add('Consultas emitidas (etiqueta → consulta)', off.requests.map((x) => `${x.label}:${x.term}`), on.requests.map((x) => `${x.label}:${x.term}`));
  add('Orden de emisión (issueSeq)', off.requests.map((x) => x.issueSeq), on.requests.map((x) => x.issueSeq));
  add('Orden de liberación de respuestas', off.releaseOrder, on.releaseOrder);
  add('Contenido de las respuestas (escenario)', sc.responses as unknown as Json, sc.responses as unknown as Json);
  add('Respuesta secundaria (simulada)', off.secondaryStatus, on.secondaryStatus);
  const stimulusEquivalent = rows.every((x) => x.equal);
  rows.push({ name: 'Guard (la única variable)', off: 'OFF', on: 'ON', equal: false });
  let first: Comparison['firstDivergentDecision'] = null; let pos = 0;
  for (const c of off.commits) { pos += 1; const o = on.commits.find((x) => x.requestId === c.requestId); if (o && o.decision !== c.decision) { first = { requestId: c.requestId, label: c.label, term: c.term, off: { decision: c.decision, reason: c.reason }, on: { decision: o.decision, reason: o.reason }, processingPosition: pos }; break; } }
  const offViolated = off.inv1.evaluated ? off.inv1.violated : null; const onViolated = on.inv1.evaluated ? on.inv1.violated : null; const differ = off.visible.term !== on.visible.term || offViolated !== onViolated;
  return { complete: true, stimulusEquivalent, stimulus: rows, firstDivergentDecision: first, outcome: { offVisibleTerm: off.visible.term, onVisibleTerm: on.visible.term, offViolated, onViolated, differ },
    guardExplainsOutcome: stimulusEquivalent && offViolated === true && onViolated === false && differ && first !== null };
}

/** Limitations of the record. The sentence about the secondary response follows the scenario (its status), never a fixed 429. */
export function limitationsFor(sc: Scenario): string[] {
  const st = sc.secondary.status;
  return [
    'Local browser evidence: the execution uses a transport SIMULATED in the browser. It is not HTTP traffic and it is not a Playwright capture of the G1 fixture.',
    'The record is not signed, is not a G1 manifest-sealed run and was not processed by the G2 verifier. SHA-256 hashes verify integrity only; they do not prove authorship or time.',
    'The conclusion is limited to this SearchRace scenario and these controlled conditions: with the Guard ON an obsolete response did not overwrite the state. It does not show that the Guard solves concurrency problems in general.',
    `The secondary response (${st}) is simulated and constant in both arms; this experiment isolates the Guard and does not show that HTTP ${st} is harmless in general. ` + (st === 429 ? 'The G1 observation about 429 remains as recorded in G1.' : 'The G1 observation about HTTP 429 is unchanged and was not repeated here; this scenario uses a different simulated secondary status.'),
    'The result is one run per arm in one browser session; repeatability was checked within this environment only.',
  ];
}
/** Limitations of the official default scenario (secondary status 429). */
export const LIMITATIONS: string[] = limitationsFor(DEFAULT_SCENARIO);

export function buildStatements(r: { OFF: ArmResult | null; ON: ArmResult | null }, cmp: Comparison, sc: Scenario = DEFAULT_SCENARIO): Statements {
  const obs: string[] = []; const f = (a: ArmResult) => `Guard ${a.guard}: ${a.commits.map((c) => `la solicitud ${c.label} («${c.term}») fue ${c.decision === 'accepted' ? 'aceptada' : 'rechazada'} (${c.reason})`).join('; ')}; estado visible final «${a.visible.term ?? '—'}»; INV-1 ${a.inv1.evaluated ? (a.inv1.violated ? `violado (${a.inv1.violations.length})` : 'se conserva') : 'no evaluado (sin commits mutantes)'}.`;
  if (r.OFF) obs.push(f(r.OFF)); if (r.ON) obs.push(f(r.ON));
  const inf: string[] = []; const res: string[] = [];
  if (!cmp.complete) { inf.push('No hay comparación: falta un brazo o una ejecución está incompleta; no se infiere ninguna atribución.'); res.push('Resultado experimental no disponible hasta completar ambos brazos.'); }
  else {
    if (!cmp.stimulusEquivalent) inf.push('Los estímulos de los brazos no son equivalentes: no se atribuye la diferencia al guard.');
    else if (cmp.guardExplainsOutcome) inf.push('Con las mismas solicitudes, las mismas respuestas, el mismo orden de entrega y la misma respuesta secundaria simulada, la única variable que cambió fue el guard; dentro de este escenario la decisión del guard explica el cambio de resultado.');
    else inf.push('Los estímulos son equivalentes pero los resultados no muestran el contraste esperado (violación con OFF y conservación con ON): no se atribuye un efecto al guard.');
    res.push(`Guard OFF: INV-1 ${cmp.outcome.offViolated === null ? 'no evaluado' : cmp.outcome.offViolated ? 'violado' : 'se conserva'}, estado visible final «${cmp.outcome.offVisibleTerm ?? '—'}». Guard ON: INV-1 ${cmp.outcome.onViolated === null ? 'no evaluado' : cmp.outcome.onViolated ? 'violado' : 'se conserva'}, estado visible final «${cmp.outcome.onVisibleTerm ?? '—'}».`);
    if (cmp.firstDivergentDecision) res.push(`Primera decisión divergente: solicitud ${cmp.firstDivergentDecision.label} («${cmp.firstDivergentDecision.term}»): ${cmp.firstDivergentDecision.off.decision} (${cmp.firstDivergentDecision.off.reason}) con OFF frente a ${cmp.firstDivergentDecision.on.decision} (${cmp.firstDivergentDecision.on.reason}) con ON.`);
  }
  return { observation: obs, inference: inf, experimentalResult: res, limitation: limitationsFor(sc) };
}
export type { Guard };

export function buildWarnings(arms: readonly ArmRecord[], complete: boolean): string[] {
  const w: string[] = []; if (!complete) w.push('Incomplete experiment: a conclusion cannot be drawn.'); for (const a of arms) if (!a.completed) w.push(`The ${a.guard} arm did not complete.`); return w;
}
