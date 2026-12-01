<script setup lang="ts">
import { computed, ref } from 'vue';
import { APP_SIGNATURE_WARNING } from '../lib/model';
import { experiment } from '../experiment/store';

const s = experiment.state; const fileInput = ref<HTMLInputElement | null>(null); const exported = ref(false);
const rec = computed(() => s.record); const v = computed(() => s.validation); const canExport = computed(() => experiment.exportText() !== null && rec.value?.status === 'complete');
function doExport() { const t = experiment.exportText(); if (!t || !rec.value) return; const url = URL.createObjectURL(new Blob([t], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `${rec.value.experimentId}.experiment.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); exported.value = true; }
function pick(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) f.text().then((t) => experiment.importText(t)); (e.target as HTMLInputElement).value = ''; }
</script>

<template>
  <section class="card" aria-labelledby="xev-title" data-testid="exp-evidence">
    <h3 id="xev-title">Evidencia del experimento</h3>
    <template v-if="rec">
      <p>
        <span class="badge b-warn" data-testid="exp-trust">{{ s.source === 'imported' ? 'Evidencia externa importada · registro importado (externo): no se ejecutó en esta sesión' : 'Evidencia local nueva · generada en esta sesión' }}</span>
        <span class="badge" :class="v?.ok ? 'b-ok' : 'b-bad'" data-testid="exp-validation">{{ v?.ok ? 'Validación semántica e integridad: correctas' : 'Validación: con problemas' }}</span>
        <span class="badge" :class="rec.status === 'complete' ? 'b-ok' : 'b-dash'" data-testid="exp-complete">{{ rec.status === 'complete' ? 'Experimento completo' : 'Experimento incompleto: sin conclusión' }}</span>
      </p>
      <ul v-if="v && !v.ok" class="plain" data-testid="exp-problems"><li v-for="p in [...v.problems, ...v.integrityProblems].slice(0, 8)" :key="p" class="note">{{ p }}</li></ul>
      <dl class="kv" data-testid="exp-provenance">
        <dt>Contrato</dt><dd><code>{{ rec.schema }}</code> · {{ rec.kind }}</dd><dt>Identificador</dt><dd><code>{{ rec.experimentId }}</code></dd>
        <dt>Procedencia</dt><dd>{{ rec.provenance.origin }} · transporte {{ rec.provenance.transport }} (simulado: no es tráfico HTTP ni captura Playwright de G1)</dd>
        <dt>Verificación G2</dt><dd>No procesado por el verificador de G2 ({{ String(rec.provenance.verifiedByG2) }}). Sin firma digital ({{ rec.provenance.signature }}).</dd>
        <dt>Navegador</dt><dd>{{ rec.browser.userAgent }} · {{ rec.browser.language }} · {{ rec.browser.platform }}</dd>
        <dt>SHA-256 del documento</dt><dd><code data-testid="exp-doc-sha">{{ rec.integrity.canonicalSha256 }}</code></dd>
        <template v-for="(h, k) in rec.integrity.sections" :key="k"><dt>{{ k }}</dt><dd><code>{{ h }}</code></dd></template>
      </dl>
      <p class="badge b-warn" data-testid="exp-not-signature">{{ APP_SIGNATURE_WARNING }}</p>
    </template>
    <p v-else class="note">Todavía no hay registro. Ejecute al menos un brazo.</p>
    <div class="actions">
      <button type="button" class="btn" data-testid="export-record" :disabled="!canExport" @click="doExport">Exportar registro (JSON)</button>
      <button type="button" class="btn" @click="fileInput?.click()">Cargar registro…</button>
      <input ref="fileInput" class="sr-only" type="file" accept="application/json,.json" aria-label="Archivo de registro pd.experiment/1" data-testid="import-record" @change="pick" />
    </div>
    <p v-if="exported" role="status" class="note" data-testid="export-status">Registro exportado. Es evidencia técnica local; no sustituye al Case Export completo (P0-J).</p>
  </section>
</template>
