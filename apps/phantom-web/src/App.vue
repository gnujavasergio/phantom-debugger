<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { store, type View } from './store';
import { caseTitle, trustView } from './lib/model';
import { currentLocale, errText, setLocale, t, type Locale, type MsgKey } from './i18n';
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
const views: { id: View; label: MsgKey; glyph: string }[] = [{ id: 'rift', label: 'view.rift', glyph: '⌛' }, { id: 'ghost', label: 'view.ghost', glyph: '👻' }, { id: 'board', label: 'view.board', glyph: '🕯' }, { id: 'limits', label: 'view.limits', glyph: '⚖' }, { id: 'experiment', label: 'view.experiment', glyph: '🧪' }, { id: 'export', label: 'view.export', glyph: '📦' }];
const announce = ref(''); const choose = (l: Locale) => { if (l === currentLocale()) return; setLocale(l, true); announce.value = t('lang.changed'); };
// the lab is reachable without opening a case; the investigation views need one
const visibleViews = computed(() => (s.current ? views : views.filter((v) => v.id === 'experiment')));
const currentId = computed(() => s.current?.file.caseId ?? '');
const trust = computed(() => (s.current ? trustView(trustLevel(s.current)) : null));
const legacy = computed(() => s.current?.file.schema === 'pd.case/1');
function openFromInput(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) store.openFile(f); (e.target as HTMLInputElement).value = ''; }
function onTabKey(e: KeyboardEvent) { const vs = visibleViews.value; const i = vs.findIndex((v) => v.id === s.view); let n = i; if (e.key === 'ArrowRight') n = (i + 1) % vs.length; else if (e.key === 'ArrowLeft') n = (i + vs.length - 1) % vs.length; else return; e.preventDefault(); store.setView(vs[n]!.id); (document.getElementById('tab-' + vs[n]!.id) as HTMLElement | null)?.focus(); }
</script>

<template>
  <a class="skip" href="#main">{{ t('app.skip') }}</a>
  <header class="top" role="banner">
    <div class="brand"><span class="logo" aria-hidden="true">👻</span><div><h1>Phantom Debugger</h1><p>Prove the First Divergence</p></div></div>
    <div class="case-controls" role="group" :aria-label="t('app.case.group')">
      <label for="case-select">{{ t('app.case.label') }}</label>
      <select id="case-select" :value="currentId" :disabled="!s.index || s.busy" @change="(e) => { const en = s.index?.cases.find((c) => c.caseId === (e.target as HTMLSelectElement).value); if (en) store.openPrepared(en); }">
        <option value="" disabled>{{ t('app.case.choose') }}</option><option v-for="c in s.index?.cases" :key="c.caseId" :value="c.caseId">{{ caseTitle(c.title) }}</option>
      </select>
      <button type="button" class="btn" @click="fileInput?.click()">{{ t('app.case.load') }}</button>
      <input ref="fileInput" class="sr-only" type="file" accept="application/json,.json" :aria-label="t('app.case.input')" data-testid="file-input" @change="openFromInput" />
    </div>
    <div class="lang-switch" role="group" :aria-label="t('lang.label')" data-testid="lang-switch">
      <span class="lang-label" aria-hidden="true">🌐</span>
      <button type="button" class="btn small" lang="en" data-testid="lang-en" :aria-pressed="currentLocale() === 'en'" :class="{ active: currentLocale() === 'en' }" :aria-label="t('lang.en.aria')" @click="choose('en')">EN</button>
      <button type="button" class="btn small" lang="es" data-testid="lang-es" :aria-pressed="currentLocale() === 'es'" :class="{ active: currentLocale() === 'es' }" :aria-label="t('lang.es.aria')" @click="choose('es')">ES</button>
    </div>
    <p class="sr-only" role="status" aria-live="polite" data-testid="lang-status">{{ announce }}</p>
  </header>
  <p v-if="s.busy" class="status" role="status">{{ t('app.busy') }}</p>
  <div v-if="s.error" class="error" role="alert" data-testid="error"><h2>{{ t('app.error.title') }}</h2><p>{{ errText(s.error) }}</p><ul v-if="s.error.problems.length"><li v-for="p in s.error.problems.slice(0, 8)" :key="p">{{ p }}</li></ul><p v-if="s.error.problems.length" class="note">{{ t('diag.note') }}</p><p class="note">{{ t('app.error.note') }}</p></div>
  <nav v-if="s.current || s.view === 'experiment'" :aria-label="t('app.views.nav')"><div class="tabs" role="tablist" :aria-label="t('app.views.tabs')" @keydown="onTabKey">
    <button v-for="v in visibleViews" :id="'tab-' + v.id" :key="v.id" type="button" role="tab" :aria-selected="s.view === v.id" :aria-controls="'main'" :tabindex="s.view === v.id ? 0 : -1" :class="{ active: s.view === v.id }" :data-testid="'tab-' + v.id" @click="store.setView(v.id)"><span aria-hidden="true">{{ v.glyph }}</span> {{ t(v.label) }}</button>
  </div></nav>
  <main id="main" tabindex="-1">
    <ControlledExperiment v-if="s.view === 'experiment'" />
    <template v-else-if="s.current">
      <p class="case-line" data-testid="case-title"><strong>{{ caseTitle(s.current.file.title) }}</strong> · <span v-for="b in trust!.badges" :key="b.text" class="badge" :class="b.tone === 'ok' ? 'b-ok' : 'b-warn'" :data-testid="'trust-' + trust!.level">{{ b.text }}</span> <span v-if="legacy" class="badge b-warn" data-testid="legacy-notice">{{ t('app.legacy') }}</span></p>
      <TimeRift v-if="s.view === 'rift'" /><GhostDom v-else-if="s.view === 'ghost'" /><EvidenceBoard v-else-if="s.view === 'board'" /><CaseExport v-else-if="s.view === 'export'" /><LimitsPanel v-else />
    </template>
    <section v-else-if="!s.error && s.index" class="welcome" aria-labelledby="welcome-title" data-testid="welcome">
      <h2 id="welcome-title">{{ t('welcome.title') }}</h2>
      <p>{{ t('welcome.text') }}</p>
      <p class="actions"><button type="button" class="btn" data-testid="lab-open" @click="store.setView('experiment')">{{ t('welcome.lab') }}</button></p>
      <ul class="case-list"><li v-for="c in s.index.cases" :key="c.caseId" class="card"><h3>{{ caseTitle(c.title) }}</h3><p class="note">{{ t('welcome.caseMeta', { batch: c.batch, rep: c.repetition, kb: Math.round(c.bytes / 1024) }) }}</p><button type="button" class="btn primary" :data-testid="'open-' + c.caseId" @click="store.openPrepared(c)">{{ t('welcome.open') }}</button></li></ul>
    </section>
  </main>
  <footer class="foot"><p>{{ t('footer') }}</p></footer>
</template>
