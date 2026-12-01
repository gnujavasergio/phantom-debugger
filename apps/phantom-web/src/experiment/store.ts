import { computed, reactive } from 'vue';
import { canonicalJson } from '../lib/canonical';
import type { ArmRecord, ExperimentRecord, Guard } from './contracts';
import { armRunId, buildRecord, newExperimentId, runArm } from './runner';
import { msgOf, t, type ErrInfo, type Msg, type MsgKey, type Params } from '../i18n';
import { deriveArmResult } from './comparison';
import { presentStatements } from './present';
import { ExperimentLoadError, openExperimentText, validateExperiment, type ExperimentValidation } from './validation';

interface State { experimentId: string | null; guard: Guard; running: boolean; arms: { OFF?: ArmRecord; ON?: ArmRecord }; record: ExperimentRecord | null; validation: ExperimentValidation | null; source: 'session' | 'imported' | null; error: ErrInfo | null; announce: string; say: Msg | null; selected: { armId: Guard; seq: number } | null }
const state = reactive({ experimentId: null, guard: 'OFF', running: false, arms: {}, record: null, validation: null, source: null, error: null, announce: '', say: null, selected: null }) as unknown as State;

/** Sets the live status message; the key is kept so the view can re-translate it when the language changes. */
function statusText(): string {
  const m = state.say; if (!m) return state.announce; const r = state.record;
  if ((m.key === 'exp.say.complete' || m.key === 'exp.say.completeFresh') && r) return t(m.key, { result: presentStatements(r, { OFF: state.arms.OFF ? deriveArmResult(state.arms.OFF) : null, ON: state.arms.ON ? deriveArmResult(state.arms.ON) : null }, r.comparison).experimentalResult[0] ?? '' });
  return t(m.key, m.params);
}
function say(key: MsgKey, params?: Params): void { state.say = msgOf(key, params); state.announce = statusText(); }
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
    for (const g of guards) { say('exp.say.running', { g }); state.arms[g] = await runArm({ guard: g, runId: armRunId(state.experimentId as string, g) }); state.selected = null; }
    await rebuild(); const c = state.record?.comparison;
    if (c?.complete) say(fromImport ? 'exp.say.completeFresh' : 'exp.say.complete'); else say(fromImport ? 'exp.say.partialFresh' : 'exp.say.partial', { g: guards.join(' / ') });
  } catch (e) { state.error = { message: t('exp.err.runFailed', { msg: (e as Error).message }), problems: [], msg: msgOf('exp.err.runFailed', { msg: (e as Error).message }) }; say('exp.say.failed'); }
  finally { state.running = false; }
}
export const experiment = {
  state,
  sessionComplete: computed(() => state.source === 'session' && !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  importedComplete: computed(() => state.source === 'imported' && !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  record: computed(() => state.record), valid: computed(() => !!state.validation && state.validation.ok), complete: computed(() => !!state.record && state.validation?.ok === true && state.record.status === 'complete'),
  /** The live status in the current language (re-translated when the language changes). */
  statusText,
  setGuard(g: Guard): void { state.guard = g; },
  runSelected: () => run([state.guard]), runBoth: () => run(['OFF', 'ON']),
  reset(): void { state.experimentId = null; state.arms = {}; state.record = null; state.validation = null; state.source = null; state.error = null; state.selected = null; state.say = msgOf('exp.say.reset'); state.announce = t('exp.say.reset'); },
  select(armId: Guard, seq: number): void { state.selected = { armId, seq }; },
  exportText(): string | null { return state.record && state.validation?.ok ? canonicalJson(state.record) : null; },
  /** A record from a file is validated first; only a valid record replaces the view. A rejected file changes nothing (its data is never mixed with the current results). */
  async importText(text: string): Promise<void> {
    state.running = true; state.error = null;
    try { const rec = await openExperimentText(text); const validation = await validateExperiment(rec); state.experimentId = rec.experimentId; state.arms = {}; for (const a of rec.arms) state.arms[a.guard] = a; state.record = rec; state.validation = validation; state.source = 'imported'; state.selected = null; say('exp.say.imported', { id: rec.experimentId }); }
    catch (e) {
      const had = !!state.record; const inner: Msg | undefined = e instanceof ExperimentLoadError ? e.msg : undefined; const innerMsg = e instanceof ExperimentLoadError ? e.message : (e as Error).message;
      state.error = { message: t('exp.err.importFailed', { msg: innerMsg }), problems: e instanceof ExperimentLoadError ? e.problems : [], msg: msgOf('exp.err.importFailed', { msg: innerMsg }), ...(inner ? { inner } : {}) };
      say(had ? 'exp.say.invalidKept' : 'exp.say.invalid');
    }
    finally { state.running = false; }
  },
};
