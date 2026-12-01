<script setup lang="ts">
import { computed, ref } from 'vue';
import { appSignatureWarning } from '../lib/model';
import { t } from '../i18n';
import { experiment } from '../experiment/store';

const s = experiment.state; const fileInput = ref<HTMLInputElement | null>(null); const exported = ref(false);
const rec = computed(() => s.record); const v = computed(() => s.validation); const canExport = computed(() => experiment.exportText() !== null && rec.value?.status === 'complete');
function doExport() { const t = experiment.exportText(); if (!t || !rec.value) return; const url = URL.createObjectURL(new Blob([t], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `${rec.value.experimentId}.experiment.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); exported.value = true; }
function pick(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) f.text().then((t) => experiment.importText(t)); (e.target as HTMLInputElement).value = ''; }
</script>

<template>
  <section class="card" aria-labelledby="xev-title" data-testid="exp-evidence">
    <h3 id="xev-title">{{ t('xev.title') }}</h3>
    <template v-if="rec">
      <p>
        <span class="badge b-warn" data-testid="exp-trust">{{ s.source === 'imported' ? t('xev.trust.imported') : t('xev.trust.local') }}</span>
        <span class="badge" :class="v?.ok ? 'b-ok' : 'b-bad'" data-testid="exp-validation">{{ v?.ok ? t('xev.valid.ok') : t('xev.valid.bad') }}</span>
        <span class="badge" :class="rec.status === 'complete' ? 'b-ok' : 'b-dash'" data-testid="exp-complete">{{ rec.status === 'complete' ? t('xev.complete') : t('xev.incomplete') }}</span>
      </p>
      <p v-if="v && !v.ok" class="note">{{ t('diag.note') }}</p>
      <ul v-if="v && !v.ok" class="plain" data-testid="exp-problems"><li v-for="p in [...v.problems, ...v.integrityProblems].slice(0, 8)" :key="p" class="note">{{ p }}</li></ul>
      <dl class="kv" data-testid="exp-provenance">
        <dt>{{ t('xev.contract') }}</dt><dd><code>{{ rec.schema }}</code> · {{ rec.kind }}</dd><dt>{{ t('xev.id') }}</dt><dd><code>{{ rec.experimentId }}</code></dd>
        <dt>{{ t('xev.prov') }}</dt><dd>{{ t('xev.provText', { origin: rec.provenance.origin, transport: rec.provenance.transport }) }}</dd>
        <dt>{{ t('xev.g2') }}</dt><dd>{{ t('xev.g2Text', { v: String(rec.provenance.verifiedByG2), sig: rec.provenance.signature }) }}</dd>
        <dt>{{ t('xev.browser') }}</dt><dd>{{ rec.browser.userAgent }} · {{ rec.browser.language }} · {{ rec.browser.platform }}</dd>
        <dt>{{ t('xev.docSha') }}</dt><dd><code data-testid="exp-doc-sha">{{ rec.integrity.canonicalSha256 }}</code></dd>
        <template v-for="(h, k) in rec.integrity.sections" :key="k"><dt>{{ k }}</dt><dd><code>{{ h }}</code></dd></template>
      </dl>
      <p class="badge b-warn" data-testid="exp-not-signature">{{ appSignatureWarning() }}</p>
    </template>
    <p v-else class="note">{{ t('xev.none') }}</p>
    <div class="actions">
      <button type="button" class="btn" data-testid="export-record" :disabled="!canExport" @click="doExport">{{ t('xev.export') }}</button>
      <button type="button" class="btn" @click="fileInput?.click()">{{ t('xev.import') }}</button>
      <input ref="fileInput" class="sr-only" type="file" accept="application/json,.json" :aria-label="t('xev.importAria')" data-testid="import-record" @change="pick" />
    </div>
    <p v-if="exported" role="status" class="note" data-testid="export-status">{{ t('xev.exported') }}</p>
  </section>
</template>
