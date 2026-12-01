<script setup lang="ts">
import { computed } from 'vue';
import type { ArmResult, ExpEvent, Guard } from '../experiment/contracts';
import { deriveArmResult } from '../experiment/comparison';
import { recordToLayout, eventId } from '../experiment/adapter';
import { DEFAULT_SCENARIO } from '../experiment/contracts';
import { experiment } from '../experiment/store';
import { store } from '../store';
import { typeName } from '../lib/layout';
import ExperimentEvidence from './ExperimentEvidence.vue';
import ExperimentTimeline from './ExperimentTimeline.vue';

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
    case 'request.issued': return `consulta «${String(d['term'])}»`; case 'response.released': return `libera ${String(d['requestId'])}${d['releaseId'] ? ` (${String(d['releaseId'])})` : ''}, estado ${String(d['status'])}`; case 'decision': return `${String(d['decision'])} (${String(d['reason'])}), guard ${String(d['guard'])}, últimaEmitida ${String(d['latestIssuedSeq'])}`;
    case 'state.commit': return `commit ${String(d['commitSeq'])}: ${String(d['kind'])}, mutó ${String(d['mutated'])}, estado «${String((d['stateAfter'] as { term?: unknown })?.term ?? '—')}»`; case 'dom.updated': return `vista «${String(d['term'])}» [${(d['itemIds'] as string[]).join(', ')}]`;
    case 'secondary.processed': return `respuesta secundaria ${String(d['status'])} (simulada)`; case 'response.processed': return `procesa estado ${String(d['status'])}`; default: return '';
  }
}
const rows = computed(() => (['OFF', 'ON'] as Guard[]).flatMap((g) => (s.arms[g]?.events ?? []).map((e) => ({ g, e }))));
const inv = (a: ArmResult) => (!a.inv1.evaluated ? { cls: 'b-dash', text: 'INV-1 no evaluado: ningún commit mutante (no es evidencia de corrección)' } : a.inv1.violated ? { cls: 'b-bad', text: `INV-1 violado: el commit de ${a.inv1.violations.map((v) => `${v.label} (issueSeq ${v.issueSeq} < ${v.latest})`).join(', ')} reemplazó el estado` } : { cls: 'b-ok', text: `INV-1 se conserva (${a.inv1.checked} commit mutante evaluado)` });
const dec = (a: ArmResult) => a.commits.map((c) => `${c.label} «${c.term}»: ${c.decision === 'accepted' ? 'aceptada' : 'rechazada'} (${c.reason}) · estado antes «${c.stateBefore.term ?? '—'}» v${c.stateBefore.version} → después «${c.stateAfter.term ?? '—'}» [${c.stateAfter.itemIds.join(', ')}] v${c.stateAfter.version}`);
</script>

<template>
  <section class="view" aria-labelledby="exp-title">
    <p v-if="!store.state.current" class="actions"><button type="button" class="btn small" data-testid="back-home" @click="store.setView('rift')">← Volver a los casos preparados</button></p>
    <header class="view-head">
      <h2 id="exp-title"><span class="glyph" aria-hidden="true">🧪</span> Experimento controlado: Guard OFF / ON</h2>
      <p class="lede">Ejecuta de verdad, en este navegador, la lógica asíncrona de SearchRace: se emiten A («kiro») y B («kiroween»), se entrega primero la respuesta de B y después la de A. Los dos brazos usan exactamente los mismos estímulos; solo cambia el guard. Lo que se muestra es lo que el código produjo al ejecutarse.</p>
    </header>
    <p class="card note-banner" data-testid="exp-banner"><strong>Evidencia local nueva.</strong> Transporte <strong>simulado en el navegador</strong> (no es tráfico HTTP ni una captura Playwright de G1). La respuesta secundaria ({{ secStatus }}) es <strong>simulada</strong> y constante en ambos brazos. Sin firma digital; no procesado por el verificador de G2.</p>

    <p v-if="hasArms" class="badge" :class="s.source === 'imported' ? 'b-warn' : 'b-ok'" data-testid="exp-origin">{{ s.source === 'imported' ? 'Origen de los resultados: registro importado (evidencia externa; no se ejecutó en esta sesión)' : 'Origen de los resultados: ejecutado en esta sesión del navegador' }}</p>
    <form class="card controls-card" aria-labelledby="exp-ctl" @submit.prevent="experiment.runSelected()">
      <h3 id="exp-ctl">Controles</h3>
      <fieldset class="guard-set"><legend>Guard</legend>
        <label class="radio"><input type="radio" name="guard" value="OFF" data-testid="guard-OFF" :checked="s.guard === 'OFF'" :disabled="s.running" @change="experiment.setGuard('OFF')" /> Guard OFF (aplica toda respuesta)</label>
        <label class="radio"><input type="radio" name="guard" value="ON" data-testid="guard-ON" :checked="s.guard === 'ON'" :disabled="s.running" @change="experiment.setGuard('ON')" /> Guard ON (descarta respuestas obsoletas)</label>
      </fieldset>
      <div class="actions">
        <button type="submit" class="btn primary" data-testid="run-arm" :disabled="s.running">Ejecutar escenario con Guard {{ s.guard }}</button>
        <button type="button" class="btn" data-testid="run-both" :disabled="s.running" @click="experiment.runBoth()">Ejecutar ambos brazos</button>
        <button type="button" class="btn" data-testid="reset-lab" :disabled="s.running" @click="experiment.reset()">Reiniciar</button>
      </div>
      <p role="status" aria-live="polite" class="note" data-testid="exp-status">{{ s.announce }}</p>
    </form>
    <div v-if="s.error" class="error" role="alert" data-testid="exp-error"><h3>No se puede usar este registro o completar la ejecución</h3><p>{{ s.error.message }}</p><ul v-if="s.error.problems.length"><li v-for="p in s.error.problems.slice(0, 8)" :key="p">{{ p }}</li></ul><p class="note">No se muestran datos de reemplazo.</p></div>

    <div class="ghost-grid arms" data-testid="exp-arms">
      <article v-for="g in (['OFF', 'ON'] as Guard[])" :key="g" class="card arm" :class="{ bad: results[g]?.inv1.violated }" :data-testid="'arm-' + g" :aria-label="`Resultado con Guard ${g}`">
        <h3>Guard {{ g }}</h3>
        <template v-if="results[g]">
          <p class="badge" :class="inv(results[g]!).cls" :data-testid="'inv1-' + g">{{ inv(results[g]!).text }}</p>
          <p :data-testid="'visible-' + g"><strong>Estado visible final:</strong> «<span data-testid="visible-term">{{ results[g]!.visible.term ?? '—' }}</span>» · [{{ results[g]!.visible.itemIds.join(', ') }}]</p>
          <ul class="plain" :data-testid="'decisions-' + g"><li v-for="t in dec(results[g]!)" :key="t">{{ t }}</li></ul>
          <p class="note">{{ s.arms[g]?.completed ? 'Brazo completo' : 'Brazo incompleto' }} · {{ s.arms[g]?.events.length }} eventos · liberación: {{ results[g]!.releaseOrder.join(' → ') }}</p>
        </template>
        <p v-else class="note" :data-testid="'pending-' + g">Aún no ejecutado.</p>
      </article>
    </div>

    <section v-if="cmp && rec" class="card" aria-labelledby="exp-cmp" data-testid="exp-comparison">
      <h3 id="exp-cmp">Comparación OFF frente a ON</h3>
      <table class="cmp-table"><caption class="sr-only">Estímulos y resultados de los dos brazos</caption><thead><tr><th scope="col">Elemento</th><th scope="col">Guard OFF</th><th scope="col">Guard ON</th><th scope="col">¿Igual?</th></tr></thead>
        <tbody><tr v-for="r in cmp.stimulus" :key="r.name" data-testid="stimulus-row"><th scope="row">{{ r.name }}</th><td><code>{{ typeof r.off === 'object' ? (r.name.startsWith('Contenido') ? 'ver escenario' : JSON.stringify(r.off)) : r.off }}</code></td><td><code>{{ typeof r.on === 'object' ? (r.name.startsWith('Contenido') ? 'ver escenario' : JSON.stringify(r.on)) : r.on }}</code></td><td>{{ r.equal ? 'sí' : (r.name.startsWith('Guard') ? 'no (variable)' : 'NO') }}</td></tr>
          <tr data-testid="outcome-row"><th scope="row">Estado visible final</th><td>«{{ cmp.outcome.offVisibleTerm }}»</td><td>«{{ cmp.outcome.onVisibleTerm }}»</td><td>{{ cmp.outcome.differ ? 'difieren' : 'iguales' }}</td></tr>
          <tr><th scope="row">INV-1</th><td>{{ cmp.outcome.offViolated === null ? 'no evaluado' : cmp.outcome.offViolated ? 'violado' : 'se conserva' }}</td><td>{{ cmp.outcome.onViolated === null ? 'no evaluado' : cmp.outcome.onViolated ? 'violado' : 'se conserva' }}</td><td></td></tr></tbody></table>
      <p v-if="cmp.firstDivergentDecision" data-testid="first-divergent"><strong>Primera decisión divergente:</strong> solicitud {{ cmp.firstDivergentDecision.label }} («{{ cmp.firstDivergentDecision.term }}»): {{ cmp.firstDivergentDecision.off.decision }} ({{ cmp.firstDivergentDecision.off.reason }}) con OFF frente a {{ cmp.firstDivergentDecision.on.decision }} ({{ cmp.firstDivergentDecision.on.reason }}) con ON.</p>
      <p class="badge" :class="cmp.guardExplainsOutcome ? 'b-ok' : 'b-dash'" data-testid="guard-explains">{{ cmp.guardExplainsOutcome ? 'Dentro de este escenario, el guard explica el cambio de resultado (estímulos equivalentes)' : 'No se atribuye el resultado al guard' }}</p>
    </section>
    <p v-else-if="hasArms" class="note" data-testid="exp-incomplete">Falta ejecutar el otro brazo (o una ejecución está incompleta): sin comparación ni conclusión.</p>

    <section v-if="hasArms" class="card" aria-labelledby="exp-tl"><h3 id="exp-tl">Línea temporal de los brazos</h3><p class="hint">Mismo lenguaje que Time Rift: ← → recorren un brazo, ↑ ↓ pasan al otro. ⚠ marca el commit que viola INV-1; ◆ la primera decisión divergente.</p>
      <ExperimentTimeline :input="layout" :selected-id="selectedId" @select="onSelect" />
      <div class="detail" aria-live="polite" data-testid="exp-event-detail"><h4>Evento seleccionado</h4>
        <template v-if="selectedEvent && s.selected"><p><strong>{{ typeName(selectedEvent.type) }}</strong> · Guard {{ s.selected.armId }} · seq {{ selectedEvent.seq }} · origen {{ selectedEvent.source }}</p><p class="note">{{ summary(selectedEvent) }}</p><pre class="json" data-testid="exp-event-json">{{ JSON.stringify({ corr: selectedEvent.corr, data: selectedEvent.data }, null, 2) }}</pre></template>
        <p v-else class="note">Seleccione un evento de la línea temporal o de la tabla.</p></div>
    </section>

    <section v-if="hasArms" class="card" aria-labelledby="exp-ev"><h3 id="exp-ev">Eventos observados</h3>
      <div class="table-scroll"><table class="cmp-table" data-testid="exp-events"><caption class="sr-only">Eventos registrados durante la ejecución, por brazo y secuencia</caption><thead><tr><th scope="col">Brazo</th><th scope="col">Seq</th><th scope="col">Origen</th><th scope="col">Tipo</th><th scope="col">Solicitud</th><th scope="col">Detalle</th></tr></thead>
        <tbody><tr v-for="r in rows" :key="r.g + r.e.seq" :class="{ sel: s.selected?.armId === r.g && s.selected?.seq === r.e.seq }"><td>{{ r.g }}</td><td>{{ r.e.seq }}</td><td>{{ r.e.source }}</td><td><button type="button" class="link-btn" :data-testid="`evrow-${r.g}-${r.e.seq}`" :aria-pressed="s.selected?.armId === r.g && s.selected?.seq === r.e.seq" @click="experiment.select(r.g, r.e.seq)">{{ r.e.type }}</button></td><td>{{ r.e.corr['label'] ?? '' }}</td><td>{{ summary(r.e) }}</td></tr></tbody></table></div>
    </section>

    <section v-if="rec" class="card" aria-labelledby="exp-st" data-testid="exp-statements"><h3 id="exp-st">Conclusiones y límites</h3>
      <div class="two-col"><div><h4>Observación</h4><ul data-testid="stmt-observation"><li v-for="t in rec.statements.observation" :key="t">{{ t }}</li></ul><h4>Inferencia</h4><ul data-testid="stmt-inference"><li v-for="t in rec.statements.inference" :key="t">{{ t }}</li></ul></div>
        <div><h4>Resultado experimental</h4><ul data-testid="stmt-result"><li v-for="t in rec.statements.experimentalResult" :key="t">{{ t }}</li></ul><h4>Limitaciones</h4><ul data-testid="stmt-limitation"><li v-for="t in rec.statements.limitation" :key="t">{{ t }}</li></ul></div></div>
    </section>

    <ExperimentEvidence />
  </section>
</template>
