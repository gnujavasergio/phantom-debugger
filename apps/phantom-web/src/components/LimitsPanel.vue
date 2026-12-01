<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { appSignatureWarning, roleOf, trustView } from '../lib/model';
import { t } from '../i18n';
import { trustLevel } from '../lib/loader';
import ExperimentSummary from './ExperimentSummary.vue';

const loaded = computed(() => store.state.current!);
const c = computed(() => loaded.value.file);
const warnings = computed(() => c.value.analysis.issues.filter((i) => i.severity !== 'info'));
const infoCount = computed(() => c.value.analysis.issues.filter((i) => i.severity === 'info').length);
const sections = computed(() => Object.entries(c.value.integrity.sections));
const trust = computed(() => trustView(trustLevel(loaded.value)));
const failedChecks = computed(() => c.value.verification.checks.filter((k) => !k.ok));
</script>

<template>
  <section class="view" aria-labelledby="limits-title">
    <header class="view-head"><h2 id="limits-title"><span class="glyph" aria-hidden="true">⚖</span> {{ t('limits.title') }}</h2><p class="lede">{{ t('limits.lede') }}</p></header>
    <section class="card" aria-labelledby="l1" data-testid="limits"><h3 id="l1">{{ t('limits.conclusions') }}</h3><p>{{ c.limits.statement }}</p>
      <h4>{{ t('limits.doesNotShow') }}</h4><ul><li v-for="d in c.limits.doesNotShow" :key="d">{{ d }}</li></ul>
      <h4>{{ t('limits.notes') }}</h4><ul><li v-for="n in c.limits.notes" :key="n">{{ n }}</li></ul></section>
    <section class="card" aria-labelledby="l2" data-testid="uncertainties"><h3 id="l2">{{ t('limits.uncertainties') }}</h3>
      <ul v-if="c.analysis.uncertainties.length || warnings.length"><li v-for="u in c.analysis.uncertainties" :key="u.message">{{ u.code }}: {{ u.message }}</li><li v-for="w in warnings" :key="w.message">{{ w.severity }} · {{ w.code }}: {{ w.message }}</li></ul>
      <p v-else>{{ t('limits.noUncertainty', { n: infoCount }) }}</p></section>
    <section class="card" aria-labelledby="l3" data-testid="integrity"><h3 id="l3">{{ t('limits.integrity') }}</h3>
      <div class="two-col">
        <div><h4 data-testid="gen-title">{{ trust.level === 'prepared' ? t('limits.gen.prepared') : t('limits.gen.external') }}</h4><p class="badge" :class="trust.level === 'prepared' ? 'b-ok' : 'b-warn'" data-testid="gen-badge">{{ t('limits.gen.line', { who: trust.level === 'prepared' ? t('limits.gen.badgePrepared') : t('limits.gen.badgeExternal'), res: c.verification.ok ? t('limits.gen.ok') : t('limits.gen.bad'), n: c.verification.checks.length }) }}</p><p class="note" data-testid="trust-note">{{ trust.statements[0] }}</p><p v-if="failedChecks.length" class="badge b-bad">{{ t('limits.failedChecks', { n: failedChecks.length }) }}</p>
          <ul class="plain"><li v-for="r in c.source.runs" :key="r.runId">{{ r.role }} · <code>{{ r.runId }}</code><br /><span class="note">{{ t('limits.runMeta', { m: r.manifestSha256?.slice(0, 16) ?? '', r: r.receiptSha256?.slice(0, 16) ?? '' }) }}</span></li></ul></div>
        <div><h4>{{ t('limits.checkedNow') }}</h4><p class="badge b-ok" data-testid="browser-check">{{ t('limits.browserCheck') }}</p><p class="note">{{ t('limits.recalc', { n: sections.length, extra: trust.level === 'prepared' ? t('limits.recalc.extra') : '' }) }}</p>
          <dl class="kv"><dt>{{ t('limits.document') }}</dt><dd><code>{{ c.integrity.canonicalSha256 }}</code></dd><dt>{{ t('limits.file', { bytes: loaded.bytes }) }}</dt><dd><code>{{ loaded.sha256 }}</code></dd><template v-for="s in sections" :key="s[0]"><dt>{{ s[0] }}</dt><dd><code>{{ s[1] }}</code></dd></template></dl></div>
      </div>
      <p class="badge b-warn" data-testid="not-signature">{{ appSignatureWarning() }}</p>
      <section aria-labelledby="trust-h" class="trust" :data-testid="'trust-' + trust.level + '-panel'"><h4 id="trust-h">{{ t('limits.trustLevel', { headline: trust.headline }) }}</h4><ul><li v-for="b in trust.badges" :key="b.text">{{ b.text }}</li></ul><p class="note" v-for="line in trust.statements" :key="line">{{ line }}</p>
        <p class="note" data-testid="resealed-limit">{{ t('limits.resealed') }}</p></section></section>
    <div data-testid="limits-experiment"><ExperimentSummary /></div>
    <section class="card" aria-labelledby="l4"><h3 id="l4">{{ t('limits.comparisons') }}</h3><ul class="plain"><li v-for="x in c.analysis.comparisons" :key="x.base + x.other">{{ t('limits.cmpLine', { a: roleOf(c, x.base), b: roleOf(c, x.other), n: x.alignedPairs, d: x.firstDivergentDecision ? t('limits.cmpDiv', { lr: x.firstDivergentDecision.logicalRequest }) : t('limits.cmpNoDiv') }) }}</li></ul></section>
  </section>
</template>
