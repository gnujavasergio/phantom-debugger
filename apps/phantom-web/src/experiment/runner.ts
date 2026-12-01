import type { ArmRecord, BrowserInfo, ExperimentRecord, Guard, ReleaseKey, Scenario } from './contracts';
import { DEFAULT_SCENARIO, GENERATOR } from './contracts';
import { buildStatements, buildWarnings, compareArms, deriveArmResult, limitationsFor } from './comparison';
import { createApp, MemoryView, type DecideFn } from './fixture';
import { sealRecord } from './integrity';
import { Recorder, systemClock, type Clock } from './recorder';
import { ControlledTransport, scenarioResponder } from './scheduler';

export interface RunOptions { guard: Guard; runId: string; scenario?: Scenario; clock?: Clock; decide?: DecideFn; onChange?: () => void; /** test hook: stop after this many releases (incomplete run) */ stopAfterReleases?: number }

/**
 * One arm: issue A then B, then release the responses in the policy order, waiting for each handler to finish (barrier) before the next release.
 * What is recorded is what the application code produced.
 */
export async function runArm(o: RunOptions): Promise<ArmRecord> {
  const sc = o.scenario ?? DEFAULT_SCENARIO; const rec = new Recorder(o.runId, o.clock ?? systemClock); const view = new MemoryView(); const transport = new ControlledTransport(scenarioResponder(sc));
  rec.emit('arm.started', {}, { guard: o.guard, runId: o.runId, scenario: sc.name, transport: 'simulated-in-browser' });
  const app = createApp({ runId: o.runId, guard: o.guard, scenario: sc, transport, recorder: rec, view, ...(o.decide ? { decide: o.decide } : {}), ...(o.onChange ? { onChange: o.onChange } : {}) });
  const ids: Record<string, string> = {};
  for (const key of sc.emissionOrder) { const r = app.submit(sc.queries[key]); ids[key] = r.requestId; } ids['S'] = 'rq-s';
  let released = 0; let completed = true;
  for (const key of sc.releasePolicy as ReleaseKey[]) {
    if (o.stopAfterReleases !== undefined && released >= o.stopAfterReleases) { completed = false; break; }
    const id = ids[key]; if (!id || !transport.has(id)) throw new Error(`release policy names ${key}, which was never issued`);
    const r = transport.release(id); released += 1; rec.emit('response.released', { requestId: id, releaseId: r.releaseId }, { requestId: id, releaseId: r.releaseId, key, policyIndex: released, status: r.status });
    await app.whenHandled(id); // barrier: the handler (decide → commit → render) has finished
  }
  if (transport.pending().length > 0) completed = false;
  if (completed) rec.emit('arm.completed', {}, { guard: o.guard, requests: app.requests().length });
  rec.freeze(); return { armId: o.guard, guard: o.guard, runId: o.runId, completed, events: rec.events };
}

/** JSON clone: the data is plain JSON, and structuredClone throws on Vue reactive proxies (found by the browser E2E). */
const jsonClone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export function browserInfo(): BrowserInfo { const n = (globalThis as { navigator?: { userAgent?: string; language?: string; platform?: string } }).navigator; return { userAgent: n?.userAgent ?? 'unknown', language: n?.language ?? 'unknown', platform: n?.platform ?? 'unknown' }; }
export function newExperimentId(): string { const b = new Uint8Array(4); globalThis.crypto.getRandomValues(b); return `EXP-${new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15)}Z-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`; }
export const armRunId = (experimentId: string, g: Guard): string => `${experimentId}-${g}`;

/** Builds the sealed record from the arms that exist. With a missing or incomplete arm the record is marked incomplete and has no conclusion. */
export async function buildRecord(experimentId: string, arms: { OFF?: ArmRecord | undefined; ON?: ArmRecord | undefined }, scenario: Scenario = DEFAULT_SCENARIO): Promise<ExperimentRecord> {
  const list = ([arms.OFF, arms.ON].filter(Boolean)) as ArmRecord[]; const results = { OFF: arms.OFF ? deriveArmResult(arms.OFF) : null, ON: arms.ON ? deriveArmResult(arms.ON) : null };
  const comparison = compareArms(results, scenario); const statements = buildStatements(results, comparison, scenario); const complete = comparison.complete && list.every((a) => a.completed);
  const warnings = buildWarnings(list, complete);
  return sealRecord({
    schema: 'pd.experiment/1', experimentId, kind: 'controlled-guard-contrast', status: complete ? 'complete' : 'incomplete', generator: { ...GENERATOR }, scenario: jsonClone(scenario),
    provenance: { origin: 'local-browser-session', transport: 'simulated-in-browser', trust: 'local-unverified', verifiedByG2: false, g1PlaywrightCapture: false, signature: 'none', note: 'Evidencia local nueva generada en esta sesión del navegador; no tiene el nivel de confianza de los casos preparados de G3.' },
    browser: browserInfo(), arms: jsonClone(list), results, comparison, statements, limitations: limitationsFor(scenario), warnings,
  });
}

/** Both arms with the same scenario, OFF first. */
export async function runExperiment(o: { experimentId?: string; scenario?: Scenario; clock?: Clock; decideOn?: DecideFn; decideOff?: DecideFn } = {}): Promise<ExperimentRecord> {
  const id = o.experimentId ?? newExperimentId(); const sc = o.scenario ?? DEFAULT_SCENARIO;
  const OFF = await runArm({ guard: 'OFF', runId: armRunId(id, 'OFF'), scenario: sc, ...(o.clock ? { clock: o.clock } : {}), ...(o.decideOff ? { decide: o.decideOff } : {}) });
  const ON = await runArm({ guard: 'ON', runId: armRunId(id, 'ON'), scenario: sc, ...(o.clock ? { clock: o.clock } : {}), ...(o.decideOn ? { decide: o.decideOn } : {}) });
  return buildRecord(id, { OFF, ON }, sc);
}
