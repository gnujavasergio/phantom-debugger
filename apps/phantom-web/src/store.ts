import { computed, reactive, readonly } from 'vue';
import { indexEvents, type EventContext } from './lib/model';
import { CaseLoadError, loadFromFile, loadIndex, loadPrepared, type LoadedCase } from './lib/loader';
import type { CaseIndex, CaseIndexEntry } from './lib/types';
import { msgOf, t, type ErrInfo } from './i18n';

export type View = 'rift' | 'ghost' | 'board' | 'limits' | 'experiment' | 'export';
interface State { view: View; index: CaseIndex | null; current: LoadedCase | null; selectedEventId: string | null; compareRunId: string | null; selectedHypothesisId: string | null; busy: boolean; error: ErrInfo | null }
const state = reactive<State>({ view: 'rift', index: null, current: null, selectedEventId: null, compareRunId: null, selectedHypothesisId: null, busy: false, error: null });
let events = new Map<string, EventContext>();

function fail(e: unknown): void { state.error = e instanceof CaseLoadError ? { message: e.message, problems: e.problems, ...(e.msg ? { msg: e.msg } : {}) } : { message: e instanceof Error ? e.message : t('err.unknown'), problems: [], ...(e instanceof Error ? {} : { msg: msgOf('err.unknown') }) }; state.current = null; state.selectedEventId = null; events = new Map(); }
function adopt(c: LoadedCase): void {
  state.current = c; state.error = null; events = indexEvents(c.file); const first = c.file.analysis.firstIncorrectTransitions; const f = Object.values(first).find((x) => x);
  state.selectedEventId = f ? f.commitEventId : (c.file.runs[0]?.events[0]?.id ?? null); state.compareRunId = c.file.runs.find((r) => r.role === 'PASS')?.runId ?? c.file.runs[1]?.runId ?? null; state.selectedHypothesisId = c.file.hypotheses[0]?.id ?? null; state.view = 'rift';
}
export const store = {
  state: readonly(state) as unknown as State,
  eventContext: (id: string | null): EventContext | undefined => (id ? events.get(id) : undefined),
  selected: computed(() => (state.selectedEventId ? events.get(state.selectedEventId) : undefined)),
  setView(v: View): void { state.view = v; },
  select(id: string | null): void { state.selectedEventId = id; },
  setCompare(runId: string): void { state.compareRunId = runId; },
  setHypothesis(id: string): void { state.selectedHypothesisId = id; },
  async init(): Promise<void> { state.busy = true; try { state.index = await loadIndex(); } catch (e) { fail(e); } finally { state.busy = false; } },
  async openPrepared(entry: CaseIndexEntry): Promise<void> { state.busy = true; try { adopt(await loadPrepared(entry)); } catch (e) { fail(e); } finally { state.busy = false; } },
  async openFile(f: File): Promise<void> { state.busy = true; try { adopt(await loadFromFile(f)); } catch (e) { fail(e); } finally { state.busy = false; } },
};
