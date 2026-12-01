<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { hypTitle, kindLabel, roleOf, statusLabel } from '../lib/model';
import { t } from '../i18n';
import RefList from './RefList.vue';
import ExperimentSummary from './ExperimentSummary.vue';
import { experiment } from '../experiment/store';
import type { Hypothesis } from '../lib/types';

const c = computed(() => store.state.current!.file);
const hyps = computed(() => c.value.hypotheses);
const selH = computed<Hypothesis | undefined>(() => hyps.value.find((h) => h.id === store.state.selectedHypothesisId) ?? hyps.value[0]);
const firstTransitions = computed(() => Object.values(c.value.analysis.firstIncorrectTransitions).filter((f): f is NonNullable<typeof f> => !!f));
const divergences = computed(() => c.value.analysis.comparisons.filter((x) => x.firstDivergentDecision));
const corroborations = computed(() => c.value.analysis.comparisons.filter((x) => x.corroboration));
const goEvent = (id: string | undefined, view: 'rift' | 'ghost') => { if (id) store.select(id); store.setView(view); };
const sel = (id: string) => store.select(id);
const favorable = computed(() => selH.value?.evidence.filter((e) => e.kind === 'favorable') ?? []);
const contradictory = computed(() => selH.value?.evidence.filter((e) => e.kind === 'contradictory') ?? []);
const neutral = computed(() => selH.value?.evidence.filter((e) => e.kind === 'neutral') ?? []);
const stale = computed(() => hyps.value.find((h) => h.id === 'H-STALE-A'));
const h429 = computed(() => hyps.value.find((h) => h.id === 'H-HTTP429'));
const expDone = computed(() => experiment.sessionComplete.value); const expImported = computed(() => experiment.importedComplete.value); const secStatus = computed(() => experiment.state.record?.scenario.secondary.status ?? 429);
const badge = (h: Hypothesis) => (h.status === 'supported' ? 'b-ok' : h.status === 'not-sufficient' || h.status === 'not-necessary' ? 'b-warn' : 'b-dash');
</script>

<template>
  <section class="view" aria-labelledby="board-title">
    <header class="view-head"><h2 id="board-title"><span class="glyph" aria-hidden="true">🕯</span> Evidence Board Lite</h2>
      <p class="lede">{{ t('board.lede') }}</p></header>

    <section aria-labelledby="state-title" class="card" data-testid="investigation-state"><h3 id="state-title">{{ t('board.state') }}</h3>
      <ul class="checks">
        <li :class="firstTransitions.length ? 'ok' : 'todo'"><span aria-hidden="true">{{ firstTransitions.length ? '✔' : '○' }}</span> {{ firstTransitions.length ? t('board.firstT.yes') : t('board.firstT.no') }}</li>
        <li :class="divergences.length ? 'ok' : 'todo'"><span aria-hidden="true">{{ divergences.length ? '✔' : '○' }}</span> {{ divergences.length ? t('board.firstD.yes') : t('board.firstD.no') }}</li>
        <li v-if="h429" class="ok"><span aria-hidden="true">✔</span> {{ t('board.h429', { status: statusLabel(h429.status) }) }}</li>
        <li v-if="stale" class="ok"><span aria-hidden="true">✔</span> {{ t('board.stale', { status: statusLabel(stale.status) }) }}</li>
        <li v-if="expDone" class="ok" data-testid="exp-state-done"><span aria-hidden="true">✔</span> {{ t('board.exp.done') }}</li>
        <li v-else-if="expImported" class="todo" data-testid="exp-state-imported"><span aria-hidden="true">○</span> {{ t('board.exp.imported') }}</li>
        <li v-else class="todo" data-testid="exp-state-pending"><span aria-hidden="true">○</span> {{ t('board.exp.pending') }}</li>
      </ul></section>

    <section aria-labelledby="find-title"><h3 id="find-title">{{ t('board.findings') }}</h3>
      <div class="cards">
        <article v-for="f in firstTransitions" :key="f.commitEventId" class="card finding" data-testid="finding-transition"><h4>{{ t('board.ft.title', { role: roleOf(c, f.runId) }) }}</h4>
          <p>{{ f.statement }}.</p><dl class="kv"><dt>{{ t('board.ft.request') }}</dt><dd>{{ t('board.ft.requestText', { lr: f.logicalRequest, seq: f.issueSeq, latest: f.latest }) }}</dd><dt>{{ t('board.ft.before') }}</dt><dd>«{{ f.stateBefore?.term }}» v{{ f.stateBefore?.version }}</dd><dt>{{ t('board.ft.after') }}</dt><dd>«{{ f.stateAfter?.term }}» v{{ f.stateAfter?.version }}</dd><dt>{{ t('board.ft.refs') }}</dt><dd><RefList :refs="f.refs" /></dd></dl>
          <div class="actions"><button class="btn small" type="button" @click="goEvent(f.commitEventId, 'rift')">{{ t('board.toRift') }}</button><button class="btn small" type="button" @click="goEvent(f.commitEventId, 'ghost')">{{ t('board.toGhost') }}</button></div></article>
        <article v-for="d in divergences" :key="d.base + d.other" class="card finding" data-testid="finding-divergence"><h4>{{ t('board.fd.title', { a: roleOf(c, d.base), b: roleOf(c, d.other) }) }}</h4>
          <p>{{ t('board.fd.text', { lr: d.firstDivergentDecision!.logicalRequest, o1: d.firstDivergentDecision!.outcome.base, o2: d.firstDivergentDecision!.outcome.other, r1: d.firstDivergentDecision!.reason.base, r2: d.firstDivergentDecision!.reason.other }) }}</p>
          <p v-if="d.informationalReasonDifferences.length" class="note">{{ t('board.fd.info', { list: d.informationalReasonDifferences.map((x) => `${x.logicalRequest}: ${x.reason.base} / ${x.reason.other}`).join('; ') }) }}</p>
          <RefList :refs="d.firstDivergentDecision!.refs" />
          <div class="actions"><button class="btn small" type="button" @click="goEvent(d.firstDivergentDecision!.baseEventId, 'rift')">{{ t('board.toRift') }}</button></div></article>
        <article v-for="d in corroborations" :key="'c' + d.base + d.other" class="card finding"><h4>{{ t('board.co.title', { a: roleOf(c, d.base), b: roleOf(c, d.other) }) }}</h4>
          <p>{{ t('board.co.text', { lr: d.corroboration!.logicalRequest, x: String(d.corroboration!.stateAfter.base?.term), y: String(d.corroboration!.stateAfter.other?.term) }) }}</p><RefList :refs="d.corroboration!.refs" /></article>
      </div></section>

    <section aria-labelledby="hyp-title"><h3 id="hyp-title">{{ t('board.hyps') }}</h3>
      <div class="tabs sub" role="tablist" :aria-label="t('board.hyps')"><button v-for="h in hyps" :key="h.id" role="tab" type="button" :aria-selected="selH?.id === h.id" :data-testid="'hyp-' + h.id" :class="{ active: selH?.id === h.id }" @click="store.setHypothesis(h.id)">{{ hypTitle(h) }}</button></div>
      <article v-if="selH" class="card hypothesis" role="tabpanel" :data-testid="'hyp-panel-' + selH.id">
        <h4>{{ hypTitle(selH) }}</h4><p class="badge" :class="badge(selH)" data-testid="hyp-status">{{ statusLabel(selH.status) }}</p>
        <p><strong>{{ t('board.claim') }}</strong> {{ selH.statement }}</p><p data-testid="hyp-verdict"><strong>{{ t('board.verdict') }}</strong> {{ selH.verdict }}</p><p class="note">{{ selH.scope }}</p>
        <div class="two-col">
          <div><h5>{{ t('board.favorable', { n: favorable.length }) }}</h5><ul class="plain ev"><li v-for="e in favorable" :key="e.id"><span class="badge b-ok">{{ kindLabel(e.kind) }}</span> {{ e.summary }}<div class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">{{ t('board.viewEvent') }}</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li><li v-if="!favorable.length" class="note">{{ t('board.none') }}</li></ul></div>
          <div><h5>{{ t('board.contradictory', { n: contradictory.length }) }}</h5><ul class="plain ev" data-testid="contradictory"><li v-for="e in contradictory" :key="e.id"><span class="badge b-bad">{{ kindLabel(e.kind) }}</span> {{ e.summary }}<div class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">{{ t('board.viewEvent') }}</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li><li v-if="!contradictory.length" class="note">{{ t('board.none') }}</li></ul></div>
        </div>
        <ExperimentSummary v-if="selH.id === 'H-STALE-A'" />
        <p v-if="selH.id === 'H-HTTP429'" class="note card" data-testid="h429-g4-note"><strong>{{ t('board.g4.label') }}</strong> {{ t('board.g4.a', { status: secStatus }) }}<strong>{{ t('board.g4.sim') }}</strong>{{ t('board.g4.b') }}</p>
        <template v-if="neutral.length"><h5>{{ t('board.neutral') }}</h5><ul class="plain" data-testid="neutral"><li v-for="e in neutral" :key="e.id"><span class="badge b-dash">{{ e.claim === 'interpretation' ? t('board.interpretation') : t('board.neutralObs') }}</span> {{ e.summary }}<div v-if="e.claim !== 'interpretation'" class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">{{ t('board.viewEvent') }}</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li></ul></template>
      </article></section>

    <p class="actions"><button type="button" class="btn" @click="store.setView('limits')">{{ t('board.toLimits') }}</button></p>
  </section>
</template>
