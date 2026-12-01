<script setup lang="ts">
import { ref } from 'vue';
import type { Provenance } from '../lib/types';

defineProps<{ refs: readonly Provenance[]; label?: string }>();
const copied = ref<string | null>(null); const failed = ref(false);
const text = (r: Provenance) => `runId: ${r.runId}\nfile: ${r.file}\nline: ${r.line}\nlineSha256: ${r.lineSha256}\nfileSha256: ${r.fileSha256}`;
async function copy(r: Provenance, key: string) { try { await navigator.clipboard.writeText(text(r)); copied.value = key; failed.value = false; } catch { failed.value = true; copied.value = null; } }
</script>

<template>
  <ul class="plain refs" :aria-label="label ?? 'Referencias a la evidencia original'">
    <li v-for="(r, i) in refs" :key="r.runId + r.file + r.line + i">
      <details class="ref-detail" :data-testid="'ref-' + i">
        <summary><code>{{ r.file }}:{{ r.line }}</code> · línea {{ r.lineSha256.slice(0, 10) }}…</summary>
        <dl class="kv"><dt>runId</dt><dd><code>{{ r.runId }}</code></dd><dt>Archivo</dt><dd><code>{{ r.file }}</code></dd><dt>Línea</dt><dd>{{ r.line }}</dd><dt>SHA-256 de la línea</dt><dd><code data-testid="ref-line-sha">{{ r.lineSha256 }}</code></dd><dt>SHA-256 del archivo</dt><dd><code data-testid="ref-file-sha">{{ r.fileSha256 }}</code></dd></dl>
        <button type="button" class="btn small" @click="copy(r, r.runId + r.file + r.line + i)">Copiar referencia</button>
        <span v-if="copied === r.runId + r.file + r.line + i" role="status" class="note"> copiada</span>
        <span v-if="failed" role="status" class="note"> no se pudo copiar: seleccione el texto manualmente</span>
      </details>
    </li>
  </ul>
</template>
