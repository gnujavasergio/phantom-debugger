<script setup lang="ts">
import { computed } from 'vue';
import type { ArmResult, ExpEvent, Guard } from '../experiment/contracts';
import { deriveArmResult } from '../experiment/comparison';
import { recordToLayout, eventId } from '../experiment/adapter';
import { DEFAULT_SCENARIO } from '../experiment/contracts';
import { presentStatements } from '../experiment/present';
import { experiment } from '../experiment/store';
import { store } from '../store';
import { typeName } from '../lib/layout';
import ExperimentEvidence from './ExperimentEvidence.vue';
import ExperimentTimeline from './ExperimentTimeline.vue';
import { currentLocale, errText, t, tOr } from '../i18n';

const s = experiment.state;
const results = computed<{ OFF: ArmResult | null; ON: ArmResult | null }>(() => ({ OFF: s.arms.OFF ? deriveArmResult(s.arms.OFF) : null, ON: s.arms.ON ? deriveArmResult(s.arms.ON) : null }));
const cmp = computed(() => (s.record?.comparison.complete ? s.record.comparison : null)); const rec = computed(() => s.record);
const layout = computed(() => recordToLayout({ arms: [s.arms.OFF, s.arms.ON].filter((a): a is NonNullable<typeof a> => !!a) }));
const secStatus = computed(() => rec.value?.scenario.secondary.status ?? DEFAULT_SCENARIO.secondary.status);
const hasArms = computed(() => !!s.arms.OFF || !!s.arms.ON);
const selectedId = computed(() => (s.selected ? eventId(s.arms[s.selected.armId]?.runId ?? '', { source: s.arms[s.selected.armId]?.events.find((e) => e.seq === s.selected!.seq)?.source ?? 'app', seq: s.selected.seq } as ExpEvent) : null));
const selectedEvent = computed(() => (s.selected ? (s.arms[s.selected.armId]?.events.find((e) => e.seq === s.selected!.seq) ?? null) : null));
function onSelect(id: string) { const e = layout.value.eventById.get(id); if (e) experiment.select(e.armId, e.seq); }
function summary(e: ExpEvent): string {
  const d = e.data; switch (e.type) {
    case 'request.issued': return t('exp.sum.query', { term: String(d['term']) }); case 'response.released': return t('exp.sum.release', { id: String(d['requestId']), rel: d['releaseId'] ? ` (${String(d['releaseId'])})` : '', status: String(d['status']) }); case 'decision': return t('exp.sum.decision', { decision: String(d['decision']), reason: String(d['reason']), guard: String(d['guard']), latest: String(d['latestIssuedSeq']) });
    case 'state.commit': return t('exp.sum.commit', { seq: String(d['commitSeq']), kind: String(d['kind']), mutated: String(d['mutated']), term: String((d['stateAfter'] as { term?: unknown })?.term ?? '—') }); case 'dom.updated': return t('exp.sum.dom', { term: String(d['term']), items: (d['itemIds'] as string[]).join(', ') });
    case 'secondary.processed': return t('exp.sum.secondary', { status: String(d['status']) }); case 'response.processed': return t('exp.sum.processed', { status: String(d['status']) }); default: return '';
  }
}
const stmts = computed(() => (rec.value ? presentStatements(rec.value, results.value, rec.value.comparison) : null));
const rows = computed(() => (['OFF', 'ON'] as Guard[]).flatMap((g) => (s.arms[g]?.events ?? []).map((e) => ({ g, e }))));
const inv = (a: ArmResult) => (!a.inv1.evaluated ? { cls: 'b-dash', text: t('exp.inv.notEvaluated') } : a.inv1.violated ? { cls: 'b-bad', text: t('exp.inv.violated', { list: a.inv1.violations.map((v) => `${v.label} (issueSeq ${v.issueSeq} < ${v.latest})`).join(', ') }) } : { cls: 'b-ok', text: t('exp.inv.holds', { n: a.inv1.checked }) });
const dec = (a: ArmResult) => a.commits.map((c) => t('exp.dec', { label: c.label, term: c.term, verdict: c.decision === 'accepted' ? t('exp.dec.accepted') : t('exp.dec.rejected'), reason: c.reason, b: c.stateBefore.term ?? '—', bv: c.stateBefore.version, a: c.stateAfter.term ?? '—', items: c.stateAfter.itemIds.join(', '), av: c.stateAfter.version }));
/** The stimulus row names are recorded in the experiment record (in Spanish); only their label is localized, the record is untouched. */
const ROW: Record<string, string> = { 'Consultas emitidas (etiqueta → consulta)': 'exp.row.queries', 'Orden de emisión (issueSeq)': 'exp.row.emission', 'Orden de liberación de respuestas': 'exp.row.release', 'Contenido de las respuestas (escenario)': 'exp.row.content', 'Respuesta secundaria (simulada)': 'exp.row.secondary', 'Guard (la única variable)': 'exp.row.guard' };
const rowName = (n: string): string => tOr(ROW[n] ?? '', n);
const invCell = (v: boolean | null): string => (v === null ? t('exp.cmp.notEvaluated') : v ? t('exp.cmp.violated') : t('exp.cmp.holds'));
</script>

<template>
  <section class="view" aria-labelledby="exp-title">
    <p v-if="!store.state.current" class="actions"><button type="button" class="btn small" data-testid="back-home" @click="store.setView('rift')">{{ t('exp.back') }}</button></p>
    <header class="view-head">
      <h2 id="exp-title"><span class="glyph" aria-hidden="true">🧪</span> {{ t('exp.title') }}</h2>
      <p class="lede">{{ t('exp.lede') }}</p>
    </header>
    <p class="card note-banner" data-testid="exp-banner"><strong>{{ t('exp.banner.a') }}</strong>{{ t('exp.banner.b') }}<strong>{{ t('exp.banner.c') }}</strong>{{ t('exp.banner.d', { status: secStatus }) }}<strong>{{ t('exp.banner.e') }}</strong>{{ t('exp.banner.f') }}</p>

    <p v-if="hasArms" class="badge" :class="s.source === 'imported' ? 'b-warn' : 'b-ok'" data-testid="exp-origin">{{ s.source === 'imported' ? t('exp.origin.imported') : t('exp.origin.session') }}</p>
    <form class="card controls-card" aria-labelledby="exp-ctl" @submit.prevent="experiment.runSelected()">
      <h3 id="exp-ctl">{{ t('exp.controls') }}</h3>
      <fieldset class="guard-set"><legend>{{ t('exp.guard.legend') }}</legend>
        <label class="radio"><input type="radio" name="guard" value="OFF" data-testid="guard-OFF" :checked="s.guard === 'OFF'" :disabled="s.running" @change="experiment.setGuard('OFF')" />{{ t('exp.guard.off') }}</label>
        <label class="radio"><input type="radio" name="guard" value="ON" data-testid="guard-ON" :checked="s.guard === 'ON'" :disabled="s.running" @change="experiment.setGuard('ON')" />{{ t('exp.guard.on') }}</label>
      </fieldset>
      <div class="actions">
        <button type="submit" class="btn primary" data-testid="run-arm" :disabled="s.running">{{ t('exp.run', { g: s.guard }) }}</button>
        <button type="button" class="btn" data-testid="run-both" :disabled="s.running" @click="experiment.runBoth()">{{ t('exp.runBoth') }}</button>
        <button type="button" class="btn" data-testid="reset-lab" :disabled="s.running" @click="experiment.reset()">{{ t('exp.reset') }}</button>
      </div>
      <p role="status" aria-live="polite" class="note" data-testid="exp-status">{{ experiment.statusText() }}</p>
    </form>
    <div v-if="s.error" class="error" role="alert" data-testid="exp-error"><h3>{{ t('exp.err.title') }}</h3><p>{{ errText(s.error) }}</p><ul v-if="s.error.problems.length"><li v-for="p in s.error.problems.slice(0, 8)" :key="p">{{ p }}</li></ul><p v-if="s.error.problems.length" class="note">{{ t('diag.note') }}</p><p class="note">{{ t('exp.err.note') }}</p></div>

    <div class="ghost-grid arms" data-testid="exp-arms">
      <article v-for="g in (['OFF', 'ON'] as Guard[])" :key="g" class="card arm" :class="{ bad: results[g]?.inv1.violated }" :data-testid="'arm-' + g" :aria-label="t('exp.arm.aria', { g })">
        <h3>{{ t('exp.arm.title', { g }) }}</h3>
        <template v-if="results[g]">
          <p class="badge" :class="inv(results[g]!).cls" :data-testid="'inv1-' + g">{{ inv(results[g]!).text }}</p>
          <p :data-testid="'visible-' + g"><strong>{{ t('exp.visible') }}</strong> «<span data-testid="visible-term">{{ results[g]!.visible.term ?? '—' }}</span>» · [{{ results[g]!.visible.itemIds.join(', ') }}]</p>
          <ul class="plain" :data-testid="'decisions-' + g"><li v-for="line in dec(results[g]!)" :key="line">{{ line }}</li></ul>
          <p class="note">{{ t('exp.arm.meta', { state: s.arms[g]?.completed ? t('exp.arm.complete') : t('exp.arm.incomplete'), n: s.arms[g]?.events.length ?? 0, order: results[g]!.releaseOrder.join(' → ') }) }}</p>
        </template>
        <p v-else class="note" :data-testid="'pending-' + g">{{ t('exp.arm.pending') }}</p>
      </article>
    </div>

    <section v-if="cmp && rec" class="card" aria-labelledby="exp-cmp" data-testid="exp-comparison">
      <h3 id="exp-cmp">{{ t('exp.cmp.title') }}</h3>
      <table class="cmp-table"><caption class="sr-only">{{ t('exp.cmp.caption') }}</caption><thead><tr><th scope="col">{{ t('exp.cmp.item') }}</th><th scope="col">Guard OFF</th><th scope="col">Guard ON</th><th scope="col">{{ t('exp.cmp.same') }}</th></tr></thead>
        <tbody><tr v-for="r in cmp.stimulus" :key="r.name" data-testid="stimulus-row"><th scope="row">{{ rowName(r.name) }}</th><td><code>{{ typeof r.off === 'object' ? (r.name.startsWith('Contenido') ? t('exp.cmp.seeScenario') : JSON.stringify(r.off)) : r.off }}</code></td><td><code>{{ typeof r.on === 'object' ? (r.name.startsWith('Contenido') ? t('exp.cmp.seeScenario') : JSON.stringify(r.on)) : r.on }}</code></td><td>{{ r.equal ? t('exp.cmp.yes') : (r.name.startsWith('Guard') ? t('exp.cmp.noVar') : t('exp.cmp.no')) }}</td></tr>
          <tr data-testid="outcome-row"><th scope="row">{{ t('exp.cmp.finalState') }}</th><td>«{{ cmp.outcome.offVisibleTerm }}»</td><td>«{{ cmp.outcome.onVisibleTerm }}»</td><td>{{ cmp.outcome.differ ? t('exp.cmp.differ') : t('exp.cmp.equal') }}</td></tr>
          <tr><th scope="row">INV-1</th><td>{{ invCell(cmp.outcome.offViolated) }}</td><td>{{ invCell(cmp.outcome.onViolated) }}</td><td></td></tr></tbody></table>
      <p v-if="cmp.firstDivergentDecision" data-testid="first-divergent"><strong>{{ t('exp.cmp.first') }}</strong>{{ t('exp.cmp.firstText', { label: cmp.firstDivergentDecision.label, term: cmp.firstDivergentDecision.term, off: cmp.firstDivergentDecision.off.decision, offReason: cmp.firstDivergentDecision.off.reason, on: cmp.firstDivergentDecision.on.decision, onReason: cmp.firstDivergentDecision.on.reason }) }}</p>
      <p class="badge" :class="cmp.guardExplainsOutcome ? 'b-ok' : 'b-dash'" data-testid="guard-explains">{{ cmp.guardExplainsOutcome ? t('exp.cmp.explains') : t('exp.cmp.notExplains') }}</p>
    </section>
    <p v-else-if="hasArms" class="note" data-testid="exp-incomplete">{{ t('exp.cmp.incomplete') }}</p>

    <section v-if="hasArms" class="card" aria-labelledby="exp-tl"><h3 id="exp-tl">{{ t('exp.tl.title') }}</h3><p class="hint">{{ t('exp.tl.hint') }}</p>
      <ExperimentTimeline :input="layout" :selected-id="selectedId" @select="onSelect" />
      <div class="detail" aria-live="polite" data-testid="exp-event-detail"><h4>{{ t('exp.sel.title') }}</h4>
        <template v-if="selectedEvent && s.selected"><p><strong>{{ typeName(selectedEvent.type) }}</strong>{{ t('exp.sel.line', { g: s.selected.armId, seq: selectedEvent.seq, src: selectedEvent.source }) }}</p><p class="note">{{ summary(selectedEvent) }}</p><pre class="json" data-testid="exp-event-json">{{ JSON.stringify({ corr: selectedEvent.corr, data: selectedEvent.data }, null, 2) }}</pre></template>
        <p v-else class="note">{{ t('exp.sel.pick') }}</p></div>
    </section>

    <section v-if="hasArms" class="card" aria-labelledby="exp-ev"><h3 id="exp-ev">{{ t('exp.ev.title') }}</h3>
      <div class="table-scroll"><table class="cmp-table" data-testid="exp-events"><caption class="sr-only">{{ t('exp.ev.caption') }}</caption><thead><tr><th scope="col">{{ t('exp.ev.arm') }}</th><th scope="col">Seq</th><th scope="col">{{ t('exp.ev.source') }}</th><th scope="col">{{ t('exp.ev.type') }}</th><th scope="col">{{ t('exp.ev.request') }}</th><th scope="col">{{ t('exp.ev.detail') }}</th></tr></thead>
        <tbody><tr v-for="r in rows" :key="r.g + r.e.seq" :class="{ sel: s.selected?.armId === r.g && s.selected?.seq === r.e.seq }"><td>{{ r.g }}</td><td>{{ r.e.seq }}</td><td>{{ r.e.source }}</td><td><button type="button" class="link-btn" :data-testid="`evrow-${r.g}-${r.e.seq}`" :aria-pressed="s.selected?.armId === r.g && s.selected?.seq === r.e.seq" @click="experiment.select(r.g, r.e.seq)">{{ r.e.type }}</button></td><td>{{ r.e.corr['label'] ?? '' }}</td><td>{{ summary(r.e) }}</td></tr></tbody></table></div>
    </section>

    <section v-if="rec" class="card" aria-labelledby="exp-st" data-testid="exp-statements"><h3 id="exp-st">{{ t('exp.st.title') }}</h3><p v-if="currentLocale() === 'en'" class="note" data-testid="stmt-note">{{ t('exp.st.dataNote') }}</p>
      <div class="two-col"><div><h4>{{ t('exp.st.observation') }}</h4><ul data-testid="stmt-observation"><li v-for="line in stmts!.observation" :key="line">{{ line }}</li></ul><h4>{{ t('exp.st.inference') }}</h4><ul data-testid="stmt-inference"><li v-for="line in stmts!.inference" :key="line">{{ line }}</li></ul></div>
        <div><h4>{{ t('exp.st.result') }}</h4><ul data-testid="stmt-result"><li v-for="line in stmts!.experimentalResult" :key="line">{{ line }}</li></ul><h4>{{ t('exp.st.limitation') }}</h4><ul data-testid="stmt-limitation"><li v-for="line in stmts!.limitation" :key="line">{{ line }}</li></ul></div></div>
    </section>

    <ExperimentEvidence />
  </section>
</template>
