<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { kindText, roleOf, statusText } from '../lib/model';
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
      <p class="lede">Hallazgos, hipótesis y las evidencias que las respaldan o las contradicen, con la referencia verificable de cada una. Las conclusiones valen solo para estas ejecuciones.</p></header>

    <section aria-labelledby="state-title" class="card" data-testid="investigation-state"><h3 id="state-title">Estado de la investigación</h3>
      <ul class="checks">
        <li :class="firstTransitions.length ? 'ok' : 'todo'"><span aria-hidden="true">{{ firstTransitions.length ? '✔' : '○' }}</span> Primera transición incorrecta {{ firstTransitions.length ? 'identificada' : 'no identificada' }}</li>
        <li :class="divergences.length ? 'ok' : 'todo'"><span aria-hidden="true">{{ divergences.length ? '✔' : '○' }}</span> Primera decisión divergente {{ divergences.length ? 'identificada' : 'no identificada' }}</li>
        <li v-if="h429" class="ok"><span aria-hidden="true">✔</span> Hipótesis HTTP 429: {{ statusText[h429.status] }}</li>
        <li v-if="stale" class="ok"><span aria-hidden="true">✔</span> Hipótesis respuesta obsoleta A: {{ statusText[stale.status] }}</li>
        <li v-if="expDone" class="ok" data-testid="exp-state-done"><span aria-hidden="true">✔</span> Confirmación interactiva con Guard OFF/ON: completada en esta sesión (evidencia local nueva, transporte simulado)</li>
        <li v-else-if="expImported" class="todo" data-testid="exp-state-imported"><span aria-hidden="true">○</span> Confirmación interactiva con Guard OFF/ON: pendiente (G4): hay un registro importado (evidencia externa), no una ejecución de esta sesión</li>
        <li v-else class="todo" data-testid="exp-state-pending"><span aria-hidden="true">○</span> Confirmación interactiva con Guard OFF/ON: pendiente (G4): ejecute el laboratorio</li>
      </ul></section>

    <section aria-labelledby="find-title"><h3 id="find-title">Hallazgos</h3>
      <div class="cards">
        <article v-for="f in firstTransitions" :key="f.commitEventId" class="card finding" data-testid="finding-transition"><h4>⚠ Primera transición incorrecta · {{ roleOf(c, f.runId) }}</h4>
          <p>{{ f.statement }}.</p><dl class="kv"><dt>Solicitud</dt><dd>{{ f.logicalRequest }} (issueSeq {{ f.issueSeq }}) con la más reciente emitida {{ f.latest }}</dd><dt>Estado antes</dt><dd>«{{ f.stateBefore?.term }}» v{{ f.stateBefore?.version }}</dd><dt>Estado después</dt><dd>«{{ f.stateAfter?.term }}» v{{ f.stateAfter?.version }}</dd><dt>Referencias</dt><dd><RefList :refs="f.refs" /></dd></dl>
          <div class="actions"><button class="btn small" type="button" @click="goEvent(f.commitEventId, 'rift')">Ver en Time Rift</button><button class="btn small" type="button" @click="goEvent(f.commitEventId, 'ghost')">Ver en Ghost DOM</button></div></article>
        <article v-for="d in divergences" :key="d.base + d.other" class="card finding" data-testid="finding-divergence"><h4>◆ Primera decisión divergente · {{ roleOf(c, d.base) }} frente a {{ roleOf(c, d.other) }}</h4>
          <p>Solicitud {{ d.firstDivergentDecision!.logicalRequest }}: {{ d.firstDivergentDecision!.outcome.base }} frente a {{ d.firstDivergentDecision!.outcome.other }} (motivo {{ d.firstDivergentDecision!.reason.base }} frente a {{ d.firstDivergentDecision!.reason.other }}).</p>
          <p v-if="d.informationalReasonDifferences.length" class="note">Diferencias solo de motivo (informativas): {{ d.informationalReasonDifferences.map((x) => `${x.logicalRequest}: ${x.reason.base} / ${x.reason.other}`).join('; ') }}.</p>
          <RefList :refs="d.firstDivergentDecision!.refs" />
          <div class="actions"><button class="btn small" type="button" @click="goEvent(d.firstDivergentDecision!.baseEventId, 'rift')">Ver en Time Rift</button></div></article>
        <article v-for="d in corroborations" :key="'c' + d.base + d.other" class="card finding"><h4>Corroboración · {{ roleOf(c, d.base) }} frente a {{ roleOf(c, d.other) }}</h4>
          <p>Tras el commit de {{ d.corroboration!.logicalRequest }} el estado visible difiere: «{{ d.corroboration!.stateAfter.base?.term }}» frente a «{{ d.corroboration!.stateAfter.other?.term }}».</p><RefList :refs="d.corroboration!.refs" /></article>
      </div></section>

    <section aria-labelledby="hyp-title"><h3 id="hyp-title">Hipótesis</h3>
      <div class="tabs sub" role="tablist" aria-label="Hipótesis"><button v-for="h in hyps" :key="h.id" role="tab" type="button" :aria-selected="selH?.id === h.id" :data-testid="'hyp-' + h.id" :class="{ active: selH?.id === h.id }" @click="store.setHypothesis(h.id)">{{ h.title }}</button></div>
      <article v-if="selH" class="card hypothesis" role="tabpanel" :data-testid="'hyp-panel-' + selH.id">
        <h4>{{ selH.title }}</h4><p class="badge" :class="badge(selH)" data-testid="hyp-status">{{ statusText[selH.status] }}</p>
        <p><strong>Afirmación evaluada:</strong> {{ selH.statement }}</p><p data-testid="hyp-verdict"><strong>Dictamen limitado al experimento:</strong> {{ selH.verdict }}</p><p class="note">{{ selH.scope }}</p>
        <div class="two-col">
          <div><h5>Evidencia favorable ({{ favorable.length }})</h5><ul class="plain ev"><li v-for="e in favorable" :key="e.id"><span class="badge b-ok">{{ kindText[e.kind] }}</span> {{ e.summary }}<div class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">ver evento</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li><li v-if="!favorable.length" class="note">Ninguna.</li></ul></div>
          <div><h5>Evidencia contradictoria ({{ contradictory.length }})</h5><ul class="plain ev" data-testid="contradictory"><li v-for="e in contradictory" :key="e.id"><span class="badge b-bad">{{ kindText[e.kind] }}</span> {{ e.summary }}<div class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">ver evento</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li><li v-if="!contradictory.length" class="note">Ninguna.</li></ul></div>
        </div>
        <ExperimentSummary v-if="selH.id === 'H-STALE-A'" />
        <p v-if="selH.id === 'H-HTTP429'" class="note card" data-testid="h429-g4-note"><strong>Alcance en G4:</strong> el laboratorio no repite la comprobación de HTTP 429 de G1 (que sigue como se registró); aísla el guard manteniendo constante una respuesta secundaria {{ secStatus }} <strong>simulada</strong>. No se afirma que un 429 sea inocuo en general ni que cause o no fallos fuera de estas condiciones.</p>
        <template v-if="neutral.length"><h5>Observaciones neutras y matices</h5><ul class="plain" data-testid="neutral"><li v-for="e in neutral" :key="e.id"><span class="badge b-dash">{{ e.claim === 'interpretation' ? 'Interpretación (no es evidencia)' : 'Observación neutra' }}</span> {{ e.summary }}<div v-if="e.claim !== 'interpretation'" class="note"><button v-for="id in e.eventIds" :key="id" class="link-btn" type="button" @click="goEvent(id, 'rift')">ver evento</button></div><RefList v-if="e.refs.length" :refs="e.refs" /></li></ul></template>
      </article></section>

    <p class="actions"><button type="button" class="btn" @click="store.setView('limits')">Ver límites, incertidumbres e integridad</button></p>
  </section>
</template>
