<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { experiment } from '../experiment/store';

const s = experiment.state; const done = computed(() => experiment.complete.value && !!s.record); const r = computed(() => s.record);
</script>

<template>
  <section class="card" aria-labelledby="xsum-title" data-testid="exp-summary">
    <template v-if="experiment.sessionComplete.value && r">
      <h4 id="xsum-title">Resultado experimental G4 (evidencia local nueva)</h4>
      <p class="badge b-warn" data-testid="exp-summary-origin">Evidencia local de esta sesión: no tiene el nivel de confianza de los casos preparados</p>
      <ul><li v-for="t in r.statements.experimentalResult" :key="t" data-testid="exp-summary-result">{{ t }}</li><li class="note">{{ r.statements.inference[0] }}</li></ul>
      <p class="note">Contraste experimental con el guard como única variable (respuesta secundaria {{ r.scenario.secondary.status }} simulada y constante). Transporte simulado en el navegador; no verificado por G2.</p>
    </template>
    <template v-else-if="experiment.importedComplete.value && r">
      <h4 id="xsum-title">Registro de experimento importado (evidencia externa)</h4>
      <p class="badge b-warn" data-testid="exp-summary-origin">Registro importado: no se ejecutó en esta sesión, su origen no está confirmado y no cuenta como confirmación interactiva realizada aquí</p>
      <ul><li v-for="t in r.statements.experimentalResult" :key="t" data-testid="exp-summary-imported-result">{{ t }}</li></ul>
      <p class="note">Superó la validación semántica y de integridad, pero hasta ejecutar el laboratorio en esta sesión el estado de la investigación sigue pendiente.</p>
    </template>
    <template v-else>
      <h4 id="xsum-title">Resultado experimental G4</h4>
      <p v-if="s.record" class="note" data-testid="exp-summary-partial">Hay un experimento incompleto o con problemas de validación en esta sesión: no se muestra ninguna conclusión.</p>
      <p v-else class="note" data-testid="exp-summary-none">Aún no se ha ejecutado el experimento Guard OFF/ON en esta sesión.</p>
    </template>
    <p class="actions"><button type="button" class="btn small" data-testid="goto-lab" @click="store.setView('experiment')">Abrir el laboratorio</button></p>
  </section>
</template>
