import { computed, reactive } from 'vue';
import { canonicalJson } from '../lib/canonical';
import type { ArmRecord, ExperimentRecord, Guard } from './contracts';
import { armRunId, buildRecord, newExperimentId, runArm } from './runner';
import { ExperimentLoadError, openExperimentText, validateExperiment, type ExperimentValidation } from './validation';

interface State { experimentId: string | null; guard: Guard; running: boolean; arms: { OFF?: ArmRecord; ON?: ArmRecord }; record: ExperimentRecord | null; validation: ExperimentValidation | null; source: 'session' | 'imported' | null; error: { message: string; problems: string[] } | null; announce: string; selected: { armId: Guard; seq: number } | null }
const state = reactive({ experimentId: null, guard: 'OFF', running: false, arms: {}, record: null, validation: null, source: null, error: null, announce: '', selected: null }) as unknown as State;

async function rebuild(): Promise<void> {
  if (!state.experimentId || (!state.arms.OFF && !state.arms.ON)) { state.record = null; state.validation = null; return; }
  const rec = await buildRecord(state.experimentId, { OFF: state.arms.OFF, ON: state.arms.ON }); state.record = rec; state.validation = await validateExperiment(rec);
}
async function run(guards: Guard[]): Promise<void> {
  if (state.running) return; state.running = true; state.error = null;
  try {
    // Provenance (G4-AUD-02): an imported record is external evidence. Running starts a NEW local experiment; imported arms are never reused or mixed.
    const fromImport = state.source === 'imported';
    if (fromImport || state.experimentId === null) { state.arms = {}; state.record = null; state.validation = null; state.experimentId = newExperimentId(); }
    state.source = 'session'; state.selected = null;
    for (const g of guards) { state.announce = `Ejecutando el escenario con Guard ${g}…`; state.arms[g] = await runArm({ guard: g, runId: armRunId(state.experimentId as string, g) }); state.selected = null; }
    await rebuild(); const c = state.record?.comparison;
    state.announce = (fromImport ? 'Se inició un experimento local nuevo; el registro importado ya no forma parte de la vista. ' : '') + (c?.complete ? `Experimento completo. ${state.record?.statements.experimentalResult[0] ?? ''}` : `Brazo ${guards.join(' y ')} ejecutado. Falta el otro brazo para comparar.`);
  } catch (e) { state.error = { message: `La ejecución falló: ${(e as Error).message}`, problems: [] }; state.announce = 'La ejecución falló.'; }
  finally { state.running = false; }
}
export const experiment = {
  state,
  sessionComplete: computed(() => state.source === 'session' && !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  importedComplete: computed(() => state.source === 'imported' && !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  record: computed(() => state.record), valid: computed(() => !!state.validation && state.validation.ok), complete: computed(() => !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  setGuard(g: Guard): void { state.guard = g; },
  runSelected: () => run([state.guard]), runBoth: () => run(['OFF', 'ON']),
  reset(): void { state.experimentId = null; state.arms = {}; state.record = null; state.validation = null; state.source = null; state.error = null; state.selected = null; state.announce = 'Laboratorio reiniciado.'; },
  select(armId: Guard, seq: number): void { state.selected = { armId, seq }; },
  exportText(): string | null { return state.record && state.validation?.ok ? canonicalJson(state.record) : null; },
  /** A record from a file is validated first; only a valid record replaces the view. A rejected file changes nothing (its data is never mixed with the current results). */
  async importText(text: string): Promise<void> {
    state.running = true; state.error = null;
    try { const rec = await openExperimentText(text); const validation = await validateExperiment(rec); state.experimentId = rec.experimentId; state.arms = {}; for (const a of rec.arms) state.arms[a.guard] = a; state.record = rec; state.validation = validation; state.source = 'imported'; state.selected = null; state.announce = `Registro ${rec.experimentId} importado y validado (evidencia externa: no se ejecutó en esta sesión).`; }
    catch (e) { const had = !!state.record; const m = e instanceof ExperimentLoadError ? { message: e.message, problems: e.problems } : { message: (e as Error).message, problems: [] as string[] }; state.error = { message: `El registro importado no se cargó (la vista queda sin cambios): ${m.message}`, problems: m.problems }; state.announce = had ? 'El registro no es válido; la vista conserva el estado anterior.' : 'El registro no es válido.'; }
    finally { state.running = false; }
  },
};
