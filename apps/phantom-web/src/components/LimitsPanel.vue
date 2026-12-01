<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { APP_SIGNATURE_WARNING, roleOf, trustView } from '../lib/model';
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
    <header class="view-head"><h2 id="limits-title"><span class="glyph" aria-hidden="true">⚖</span> Límites e integridad</h2><p class="lede">Qué afirma este expediente, qué no muestra y cómo se comprobó.</p></header>
    <section class="card" aria-labelledby="l1" data-testid="limits"><h3 id="l1">Límites de las conclusiones</h3><p>{{ c.limits.statement }}</p>
      <h4>Lo que la evidencia no muestra</h4><ul><li v-for="d in c.limits.doesNotShow" :key="d">{{ d }}</li></ul>
      <h4>Notas declaradas por el expediente (no son advertencias de la aplicación)</h4><ul><li v-for="n in c.limits.notes" :key="n">{{ n }}</li></ul></section>
    <section class="card" aria-labelledby="l2" data-testid="uncertainties"><h3 id="l2">Incertidumbres y avisos del análisis</h3>
      <ul v-if="c.analysis.uncertainties.length || warnings.length"><li v-for="u in c.analysis.uncertainties" :key="u.message">{{ u.code }}: {{ u.message }}</li><li v-for="w in warnings" :key="w.message">{{ w.severity }} · {{ w.code }}: {{ w.message }}</li></ul>
      <p v-else>El análisis no registró incertidumbres ni advertencias. Se registraron {{ infoCount }} avisos informativos de campos adicionales en los eventos (no son errores).</p></section>
    <section class="card" aria-labelledby="l3" data-testid="integrity"><h3 id="l3">Integridad</h3>
      <div class="two-col">
        <div><h4 data-testid="gen-title">{{ trust.level === 'prepared' ? 'Verificado al generar el caso (registrado por el proyecto)' : 'Verificación declarada por el propio archivo' }}</h4><p class="badge" :class="trust.level === 'prepared' ? 'b-ok' : 'b-warn'" data-testid="gen-badge">{{ trust.level === 'prepared' ? 'Verificador independiente de G2' : 'El archivo afirma: verificador de G2' }}: {{ c.verification.ok ? 'sin discrepancias' : 'con discrepancias' }} · {{ c.verification.checks.length }} comprobaciones</p><p class="note" data-testid="trust-note">{{ trust.statements[0] }}</p><p v-if="failedChecks.length" class="badge b-bad">{{ failedChecks.length }} comprobaciones fallidas</p>
          <ul class="plain"><li v-for="r in c.source.runs" :key="r.runId">{{ r.role }} · <code>{{ r.runId }}</code><br /><span class="note">manifiesto {{ r.manifestSha256?.slice(0, 16) }}… · recibo {{ r.receiptSha256?.slice(0, 16) }}…</span></li></ul></div>
        <div><h4>Comprobado ahora en este navegador</h4><p class="badge b-ok" data-testid="browser-check">Hashes del expediente recalculados con Web Crypto: coinciden</p><p class="note">Se recalculan el SHA-256 de {{ sections.length }} secciones y del documento completo{{ trust.level === 'prepared' ? ', y el del archivo contra el índice de casos' : '' }}.</p>
          <dl class="kv"><dt>Documento</dt><dd><code>{{ c.integrity.canonicalSha256 }}</code></dd><dt>Archivo ({{ loaded.bytes }} bytes)</dt><dd><code>{{ loaded.sha256 }}</code></dd><template v-for="s in sections" :key="s[0]"><dt>{{ s[0] }}</dt><dd><code>{{ s[1] }}</code></dd></template></dl></div>
      </div>
      <p class="badge b-warn" data-testid="not-signature">{{ APP_SIGNATURE_WARNING }}</p>
      <section aria-labelledby="trust-h" class="trust" :data-testid="'trust-' + trust.level + '-panel'"><h4 id="trust-h">Nivel de confianza: {{ trust.headline }}</h4><ul><li v-for="b in trust.badges" :key="b.text">{{ b.text }}</li></ul><p class="note" v-for="t in trust.statements" :key="t">{{ t }}</p>
        <p class="note" data-testid="resealed-limit">Limitación conservada: un expediente estructuralmente válido con todos los hashes recalculados supera la comprobación de integridad interna. Los hashes no son firmas digitales y no prueban autoría.</p></section></section>
    <div data-testid="limits-experiment"><ExperimentSummary /></div>
    <section class="card" aria-labelledby="l4"><h3 id="l4">Comparaciones del análisis</h3><ul class="plain"><li v-for="x in c.analysis.comparisons" :key="x.base + x.other">{{ roleOf(c, x.base) }} frente a {{ roleOf(c, x.other) }}: {{ x.alignedPairs }} pares alineados · {{ x.firstDivergentDecision ? 'primera decisión divergente en ' + x.firstDivergentDecision.logicalRequest : 'sin decisión divergente' }}</li></ul></section>
  </section>
</template>
