<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { experiment } from '../experiment/store';
import { t } from '../i18n';
import { deriveArmResult } from '../experiment/comparison';
import { presentStatements } from '../experiment/present';

const s = experiment.state; const done = computed(() => experiment.complete.value && !!s.record); const r = computed(() => s.record);
const st = computed(() => (s.record ? presentStatements(s.record, { OFF: s.arms.OFF ? deriveArmResult(s.arms.OFF) : null, ON: s.arms.ON ? deriveArmResult(s.arms.ON) : null }, s.record.comparison) : null));
</script>

<template>
  <section class="card" aria-labelledby="xsum-title" data-testid="exp-summary">
    <template v-if="experiment.sessionComplete.value && r">
      <h4 id="xsum-title">{{ t('xsum.session.title') }}</h4>
      <p class="badge b-warn" data-testid="exp-summary-origin">{{ t('xsum.session.badge') }}</p>
      <ul><li v-for="line in st!.experimentalResult" :key="line" data-testid="exp-summary-result">{{ line }}</li><li class="note">{{ st!.inference[0] }}</li></ul>
      <p class="note">{{ t('xsum.session.note', { status: r.scenario.secondary.status }) }}</p>
    </template>
    <template v-else-if="experiment.importedComplete.value && r">
      <h4 id="xsum-title">{{ t('xsum.imported.title') }}</h4>
      <p class="badge b-warn" data-testid="exp-summary-origin">{{ t('xsum.imported.badge') }}</p>
      <ul><li v-for="line in st!.experimentalResult" :key="line" data-testid="exp-summary-imported-result">{{ line }}</li></ul>
      <p class="note">{{ t('xsum.imported.note') }}</p>
    </template>
    <template v-else>
      <h4 id="xsum-title">{{ t('xsum.none.title') }}</h4>
      <p v-if="s.record" class="note" data-testid="exp-summary-partial">{{ t('xsum.partial') }}</p>
      <p v-else class="note" data-testid="exp-summary-none">{{ t('xsum.empty') }}</p>
    </template>
    <p class="actions"><button type="button" class="btn small" data-testid="goto-lab" @click="store.setView('experiment')">{{ t('xsum.open') }}</button></p>
  </section>
</template>
