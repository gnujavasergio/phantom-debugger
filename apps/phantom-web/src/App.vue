<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { store, type View } from './store';
import { trustView } from './lib/model';
import { trustLevel } from './lib/loader';
import TimeRift from './components/TimeRift.vue';
import GhostDom from './components/GhostDom.vue';
import EvidenceBoard from './components/EvidenceBoard.vue';
import LimitsPanel from './components/LimitsPanel.vue';
import ControlledExperiment from './components/ControlledExperiment.vue';
import CaseExport from './components/CaseExport.vue';

const s = store.state; const fileInput = ref<HTMLInputElement | null>(null);
onMounted(() => store.init());
// After a case opens, move focus to the main region so keyboard and screen reader users start at the content.
watch(() => s.current?.file.caseId, async (id) => { if (id) { await nextTick(); document.getElementById('main')?.focus(); } });
const views: { id: View; label: string; glyph: string }[] = [{ id: 'rift', label: 'Time Rift', glyph: '⌛' }, { id: 'ghost', label: 'Ghost DOM', glyph: '👻' }, { id: 'board', label: 'Evidence Board', glyph: '🕯' }, { id: 'limits', label: 'Límites e integridad', glyph: '⚖' }, { id: 'experiment', label: 'Experimento controlado', glyph: '🧪' }, { id: 'export', label: 'Case Export', glyph: '📦' }];
// the lab is reachable without opening a case; the investigation views need one
const visibleViews = computed(() => (s.current ? views : views.filter((v) => v.id === 'experiment')));
const currentId = computed(() => s.current?.file.caseId ?? '');
const trust = computed(() => (s.current ? trustView(trustLevel(s.current)) : null));
const legacy = computed(() => s.current?.file.schema === 'pd.case/1');
function openFromInput(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) store.openFile(f); (e.target as HTMLInputElement).value = ''; }
function onTabKey(e: KeyboardEvent) { const vs = visibleViews.value; const i = vs.findIndex((v) => v.id === s.view); let n = i; if (e.key === 'ArrowRight') n = (i + 1) % vs.length; else if (e.key === 'ArrowLeft') n = (i + vs.length - 1) % vs.length; else return; e.preventDefault(); store.setView(vs[n]!.id); (document.getElementById('tab-' + vs[n]!.id) as HTMLElement | null)?.focus(); }
</script>

<template>
  <a class="skip" href="#main">Saltar al contenido</a>
  <header class="top" role="banner">
    <div class="brand"><span class="logo" aria-hidden="true">👻</span><div><h1>Phantom Debugger</h1><p>Prove the First Divergence</p></div></div>
    <div class="case-controls" role="group" aria-label="Expediente">
      <label for="case-select">Caso</label>
      <select id="case-select" :value="currentId" :disabled="!s.index || s.busy" @change="(e) => { const en = s.index?.cases.find((c) => c.caseId === (e.target as HTMLSelectElement).value); if (en) store.openPrepared(en); }">
        <option value="" disabled>Elegir un caso…</option><option v-for="c in s.index?.cases" :key="c.caseId" :value="c.caseId">{{ c.title }}</option>
      </select>
      <button type="button" class="btn" @click="fileInput?.click()">Cargar expediente…</button>
      <input ref="fileInput" class="sr-only" type="file" accept="application/json,.json" aria-label="Archivo de expediente pd.case/1" data-testid="file-input" @change="openFromInput" />
    </div>
  </header>
  <p v-if="s.busy" class="status" role="status">Cargando y comprobando el expediente…</p>
  <div v-if="s.error" class="error" role="alert" data-testid="error"><h2>No se puede mostrar este expediente</h2><p>{{ s.error.message }}</p><ul v-if="s.error.problems.length"><li v-for="p in s.error.problems.slice(0, 8)" :key="p">{{ p }}</li></ul><p class="note">No se muestran datos de reemplazo: la aplicación solo presenta expedientes que superan la validación.</p></div>
  <nav v-if="s.current || s.view === 'experiment'" aria-label="Vistas de la investigación"><div class="tabs" role="tablist" aria-label="Vistas" @keydown="onTabKey">
    <button v-for="v in visibleViews" :id="'tab-' + v.id" :key="v.id" type="button" role="tab" :aria-selected="s.view === v.id" :aria-controls="'main'" :tabindex="s.view === v.id ? 0 : -1" :class="{ active: s.view === v.id }" :data-testid="'tab-' + v.id" @click="store.setView(v.id)"><span aria-hidden="true">{{ v.glyph }}</span> {{ v.label }}</button>
  </div></nav>
  <main id="main" tabindex="-1">
    <ControlledExperiment v-if="s.view === 'experiment'" />
    <template v-else-if="s.current">
      <p class="case-line" data-testid="case-title"><strong>{{ s.current.file.title }}</strong> · <span v-for="b in trust!.badges" :key="b.text" class="badge" :class="b.tone === 'ok' ? 'b-ok' : 'b-warn'" :data-testid="'trust-' + trust!.level">{{ b.text }}</span> <span v-if="legacy" class="badge b-warn" data-testid="legacy-notice">Formato pd.case/1 (anterior a R1): algunas evidencias de hipótesis no traen referencias</span></p>
      <TimeRift v-if="s.view === 'rift'" /><GhostDom v-else-if="s.view === 'ghost'" /><EvidenceBoard v-else-if="s.view === 'board'" /><CaseExport v-else-if="s.view === 'export'" /><LimitsPanel v-else />
    </template>
    <section v-else-if="!s.error && s.index" class="welcome" aria-labelledby="welcome-title" data-testid="welcome">
      <h2 id="welcome-title">Encuentre la primera divergencia y compruébela</h2>
      <p>Tres ejecuciones reales de la misma búsqueda (FAIL, PASS y CONTROL). Elija un caso preparado para ver dónde se separan, qué cambió en el estado y qué evidencia lo respalda.</p>
      <p class="actions"><button type="button" class="btn" data-testid="lab-open" @click="store.setView('experiment')">🧪 Abrir el laboratorio de verificación controlada (Guard OFF/ON)</button></p>
      <ul class="case-list"><li v-for="c in s.index.cases" :key="c.caseId" class="card"><h3>{{ c.title }}</h3><p class="note">Lote {{ c.batch }} · repetición {{ c.repetition }} · {{ Math.round(c.bytes / 1024) }} KiB</p><button type="button" class="btn primary" :data-testid="'open-' + c.caseId" @click="store.openPrepared(c)">Abrir caso</button></li></ul>
    </section>
  </main>
  <footer class="foot"><p>Los hashes SHA-256 verifican integridad; no son firmas digitales. Todas las conclusiones se limitan a las ejecuciones observadas.</p></footer>
</template>
