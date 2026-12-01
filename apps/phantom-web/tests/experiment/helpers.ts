import { canonicalJson } from '../../src/lib/canonical';
import type { ExperimentRecord, ExpEvent } from '../../src/experiment/contracts';
import { sealRecord } from '../../src/experiment/integrity';
import type { Clock } from '../../src/experiment/recorder';
import { runExperiment } from '../../src/experiment/runner';

export const fakeClock = (): Clock => { let n = 0; return { now: () => 1_700_000_000_000 + n, perfNow: () => ++n }; };
export const ID = 'EXP-20261127T100000Z-0a1b2c3d';
let cached: ExperimentRecord | null = null;
export async function goodRecord(): Promise<ExperimentRecord> { if (!cached) cached = await runExperiment({ experimentId: ID, clock: fakeClock() }); return structuredClone(cached); }
/** Applies a mutation to a copy of the record and recomputes ALL hashes (what a forger who edits and re-seals would do). */
export async function resealed(mut: (r: any) => void): Promise<ExperimentRecord> { const r: any = await goodRecord(); const { integrity: _i, ...body } = r; void _i; mut(body); return sealRecord(body); }
/** Same, without recomputing the hashes. */
export async function edited(mut: (r: any) => void): Promise<any> { const r: any = await goodRecord(); mut(r); return r; }
/** Events without noise, for repeatability comparisons. */
export const normalized = (events: ExpEvent[]): string => canonicalJson(events.map(({ ts: _t, runId: _r, ...e }) => e));
export const armOf = (r: any, g: 'OFF' | 'ON') => r.arms.find((a: any) => a.guard === g);
export const ev = (arm: any, type: string, label?: string) => arm.events.find((e: any) => e.type === type && (label === undefined || e.corr.label === label));

import * as C from '../../src/experiment/comparison';
const { buildStatements, buildWarnings, compareArms, deriveArmResult } = C;
const limitsOf = (sc: any): string[] => ((C as any).limitationsFor ? (C as any).limitationsFor(sc) : C.LIMITATIONS);
/** What the audit did: edit the events, RECOMPUTE results, comparison and statements from the edited events, and re-seal. */
export async function resealedDerived(mut: (arms: any[], body: any) => void): Promise<ExperimentRecord> {
  const r: any = await goodRecord(); const { integrity: _i, ...body } = r; void _i; mut(body.arms, body);
  const by: any = { OFF: body.arms.find((a: any) => a.guard === 'OFF'), ON: body.arms.find((a: any) => a.guard === 'ON') };
  body.results = { OFF: by.OFF ? deriveArmResult(by.OFF) : null, ON: by.ON ? deriveArmResult(by.ON) : null }; body.comparison = compareArms(body.results, body.scenario);
  body.statements = (buildStatements as any)(body.results, body.comparison, body.scenario); body.limitations = limitsOf(body.scenario); body.warnings = buildWarnings(body.arms, body.comparison.complete && body.arms.every((a: any) => a.completed)); body.status = body.warnings.length ? 'incomplete' : 'complete';
  return sealRecord(body);
}
