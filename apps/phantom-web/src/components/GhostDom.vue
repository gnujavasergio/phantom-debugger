<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { latestIssuedQuery, roleOf, shortList, stepForEvent } from '../lib/model';
import type { GhostRun, GhostStep } from '../lib/types';

const c = computed(() => store.state.current!.file);
const runs = computed(() => c.value.ghost.runs);
const baseRun = computed<GhostRun>(() => runs.value.find((r) => r.role === 'FAIL') ?? runs.value[0]!);
const otherOptions = computed(() => runs.value.filter((r) => r.runId !== baseRun.value.runId));
const other = computed<GhostRun | undefined>(() => runs.value.find((r) => r.runId === store.state.compareRunId && r.runId !== baseRun.value.runId) ?? otherOptions.value[0]);
const focus = computed(() => stepForEvent(c.value, store.selected.value));
const expectedOf = (r: GhostRun): string => latestIssuedQuery(c.value, r.runId) ?? '—';
const stepOf = (r: GhostRun | undefined, lr: string | null): GhostStep | undefined => r?.steps.find((s) => s.logicalRequest === lr);
const order = computed(() => [...new Set(baseRun.value.steps.map((s) => s.logicalRequest))]);
const sameResults = (a?: GhostStep, b?: GhostStep) => !!a && !!b && a.after.term === b.after.term && a.after.itemIds.join('|') === b.after.itemIds.join('|');
const diffText = (a?: GhostStep, b?: GhostStep): string[] => { if (!a || !b) return ['sin paso comparable']; const d: string[] = []; if (a.applied !== b.applied) d.push(`respuesta ${a.applied ? 'aplicada' : 'descartada'} frente a ${b.applied ? 'aplicada' : 'descartada'}`); if (a.after.term !== b.after.term) d.push(`consulta visible «${a.after.term}» frente a «${b.after.term}»`); if (a.after.itemIds.join('|') !== b.after.itemIds.join('|')) d.push(`resultados [${a.after.itemIds.join(', ')}] frente a [${b.after.itemIds.join(', ')}]`); if (a.guard !== b.guard) d.push(`guard ${a.guard ?? '—'} frente a ${b.guard ?? '—'}`); return d; };
const select = (s: GhostStep) => { store.select(s.eventId); store.setView('rift'); };
const finalCorrect = (r: GhostRun) => r.final.term === expectedOf(r);
</script>

<template>
  <section class="view" aria-labelledby="ghost-title">
    <header class="view-head">
      <h2 id="ghost-title"><span class="glyph" aria-hidden="true">👻</span> Ghost DOM Diff</h2>
      <p class="lede">El estado visible de SearchRace antes y después de cada StateCommit. Muestra qué consulta estaba activa, qué respuesta se aplicó o se descartó y en qué se separan las ejecuciones. Es una comparación del estado de este escenario (consulta e identificadores de resultados), no un comparador universal de DOM.</p>
    </header>
    <div class="controls"><label for="cmp">Comparar {{ baseRun.role }} con</label>
      <select id="cmp" :value="other?.runId" @change="store.setCompare(($event.target as HTMLSelectElement).value)"><option v-for="r in otherOptions" :key="r.runId" :value="r.runId">{{ r.role }}</option></select>
      <p class="note">Consulta más reciente emitida en {{ baseRun.role }}: <strong data-testid="expected-query">«{{ expectedOf(baseRun) }}»</strong><template v-if="other"> · en {{ other.role }}: <strong data-testid="expected-query-other">«{{ expectedOf(other) }}»</strong></template> (resultado esperado según INV-1, derivado de los eventos <code>request.issued</code> de cada ejecución).</p></div>
    <div class="ghost-grid" v-if="other">
      <template v-for="lr in order" :key="lr ?? 'x'">
        <div v-for="r in [baseRun, other]" :key="r.runId + lr" class="card step" :class="{ focused: focus && focus.step.eventId === stepOf(r, lr)?.eventId, bad: stepOf(r, lr)?.overwrite }" :data-testid="`step-${r.role}-${lr}`">
          <template v-if="stepOf(r, lr)">
            <h3>{{ r.role }} · respuesta {{ stepOf(r, lr)!.label }} «{{ stepOf(r, lr)!.committedQuery }}»</h3>
            <p class="badge" :class="stepOf(r, lr)!.applied ? 'b-ok' : 'b-dash'">{{ stepOf(r, lr)!.applied ? 'Respuesta aplicada' : 'Respuesta descartada' }} · {{ stepOf(r, lr)!.reason }} · guard {{ stepOf(r, lr)!.guard ?? '—' }}</p>
            <p v-if="stepOf(r, lr)!.overwrite" class="badge b-bad" role="status">⚠ Sobrescritura incorrecta: una consulta anterior reemplazó a la más reciente</p>
            <p v-else class="badge b-ok">Estado correcto tras este commit</p>
            <dl class="kv"><dt>Consulta activa</dt><dd>«{{ stepOf(r, lr)!.activeQuery }}»</dd>
              <dt>Antes</dt><dd>«{{ stepOf(r, lr)!.before.term ?? '—' }}» · [{{ shortList(stepOf(r, lr)!.before.itemIds) }}] · v{{ stepOf(r, lr)!.before.version }}</dd>
              <dt>Después</dt><dd :class="{ changed: !sameResults(stepOf(r, lr), stepOf(r === baseRun ? other : baseRun, lr)) }">«{{ stepOf(r, lr)!.after.term ?? '—' }}» · [{{ shortList(stepOf(r, lr)!.after.itemIds) }}] · v{{ stepOf(r, lr)!.after.version }}</dd></dl>
            <button type="button" class="btn small" @click="select(stepOf(r, lr)!)">Ver en Time Rift</button>
          </template><p v-else class="note">Sin paso para esta solicitud.</p>
        </div>
        <p class="diff" :data-testid="`diff-${lr}`"><strong>Diferencias en {{ stepOf(baseRun, lr)?.label }} «{{ stepOf(baseRun, lr)?.committedQuery }}»:</strong> {{ diffText(stepOf(baseRun, lr), stepOf(other, lr)).join('; ') || 'ninguna' }}</p>
      </template>
    </div>
    <section aria-labelledby="final-title" class="finals"><h3 id="final-title">Estado final del DOM (registrado por la evidencia)</h3>
      <div class="finals-row"><article v-for="r in [baseRun, other]" :key="r?.runId" class="card" v-show="r"><template v-if="r"><h4>{{ r.role }}</h4>
        <p class="badge" :class="finalCorrect(r) ? 'b-ok' : 'b-bad'" :data-testid="`final-${r.role}`">{{ finalCorrect(r) ? 'Coincide con la consulta más reciente' : '⚠ No coincide con la consulta más reciente («' + expectedOf(r) + '»)' }}</p>
        <dl class="kv"><dt>Consulta</dt><dd>«{{ r.final.term }}»</dd><dt>Resultados</dt><dd>[{{ shortList(r.final.itemIds) }}]</dd><dt>commitSeq / renderSeq</dt><dd>{{ r.final.commitSeq }} / {{ r.final.renderSeq }}</dd><dt>Respuesta secundaria mostrada</dt><dd>{{ r.final.secondaryShown }}</dd></dl></template></article></div></section>
    <p class="note">Ejecución de referencia de la selección: {{ focus ? roleOf(c, focus.run.runId) : 'ninguna' }}.</p>
  </section>
</template>
