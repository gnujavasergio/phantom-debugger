<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { store } from '../store';
import { experiment } from '../experiment/store';
import { trustLevel } from '../lib/loader';
import { trustView } from '../lib/model';
import { ExportError, buildCaseExport, type BuiltExport } from '../export/build';
import { verifyCaseExportText, type ExportVerification } from '../export/verify';

const loaded = computed(() => store.state.current!);
const trust = computed(() => trustView(trustLevel(loaded.value)));
const canAnnex = computed(() => experiment.sessionComplete.value || experiment.importedComplete.value);
const annexOrigin = computed(() => (experiment.sessionComplete.value ? 'local-session' as const : 'external-imported' as const));
const withAnnex = ref(false); const busy = ref(false); const built = ref<BuiltExport | null>(null); const err = ref<{ message: string; problems: string[] } | null>(null);
const done = ref<string[]>([]); const verified = ref<ExportVerification | null>(null); const verifyErr = ref<string | null>(null);
// a stale export is never offered: any change of case or annex choice clears it
watch([() => store.state.current?.file.caseId, withAnnex, canAnnex], () => { built.value = null; done.value = []; err.value = null; if (!canAnnex.value) withAnnex.value = false; });

async function generate() {
  busy.value = true; err.value = null; built.value = null; done.value = [];
  try {
    const rec = experiment.record.value;
    built.value = await buildCaseExport({ loaded: loaded.value, annex: withAnnex.value && canAnnex.value && rec ? { record: JSON.parse(JSON.stringify(rec)), origin: annexOrigin.value } : null });
  } catch (e) { err.value = e instanceof ExportError ? { message: e.message, problems: e.problems } : { message: `La exportación falló: ${(e as Error).message}`, problems: [] }; }
  finally { busy.value = false; }
}
function download(kind: 'json' | 'html' | 'manifest') {
  const b = built.value; if (!b) return;
  const spec = { json: { name: `${b.baseName}.json`, text: b.jsonText, type: 'application/json', sha: b.jsonSha256 }, html: { name: `${b.baseName}.html`, text: b.htmlText, type: 'text/html', sha: b.htmlSha256 }, manifest: { name: `${b.export.exportId}.sha256`, text: b.manifestText, type: 'text/plain', sha: null } }[kind];
  const blob = new Blob([spec.text], { type: `${spec.type};charset=utf-8` }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = spec.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  done.value = [...done.value, `Descargado ${spec.name} (${blob.size} bytes${spec.sha ? ', SHA-256 ' + spec.sha : ''}).`];
}
async function onVerify(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ''; verified.value = null; verifyErr.value = null; if (!f) return;
  try { if (f.size > 8 * 1024 * 1024) { verifyErr.value = 'El archivo supera 8 MiB: no se leyó.'; return; } verified.value = await verifyCaseExportText(await f.text()); } catch (x) { verifyErr.value = `No se pudo leer el archivo: ${(x as Error).message}`; }
}
</script>

<template>
  <section class="view" aria-labelledby="export-title" data-testid="case-export">
    <header class="view-head"><h2 id="export-title"><span class="glyph" aria-hidden="true">📦</span> Case Export</h2><p class="lede">Exporta la investigación completa del caso abierto: un expediente JSON versionado (<code>pd.case-export/1</code>), una página HTML sencilla y segura, y un manifiesto SHA-256.</p></header>
    <section class="card" aria-labelledby="ce1">
      <h3 id="ce1">Qué se exporta</h3>
      <p class="badge" :class="trust.level === 'prepared' ? 'b-ok' : 'b-warn'" data-testid="ce-trust">{{ trust.headline }}</p>
      <ul>
        <li>El expediente <strong>{{ loaded.file.title }}</strong> completo e inalterado ({{ loaded.file.schema }}): ejecuciones {{ loaded.file.runs.map((r) => r.role).join(', ') }}, eventos con referencias canónicas, primera divergencia, INV-1, Ghost DOM, hipótesis H-STALE-A y H-HTTP429 con evidencia a favor y en contra, límites e incertidumbres.</li>
        <li>Un resumen derivado solo de ese expediente y las limitaciones definidas por la aplicación.</li>
        <li>El nivel de confianza de origen se conserva; exportar no lo eleva. Un expediente importado sigue siendo externo.</li>
      </ul>
      <fieldset class="annex"><legend>Anexo opcional: experimento Guard OFF/ON (G4)</legend>
        <label><input v-model="withAnnex" type="checkbox" :disabled="!canAnnex" data-testid="ce-annex" /> Incluir el experimento como anexo de origen separado</label>
        <p v-if="!canAnnex" class="note" data-testid="ce-annex-none">No hay un experimento completo y válido en esta sesión: el expediente se exportará sin anexo. Ejecute ambos brazos en la pestaña «Experimento controlado» para poder adjuntarlo.</p>
        <p v-else class="note" data-testid="ce-annex-origin">Origen del anexo: {{ annexOrigin === 'local-session' ? 'ejecutado en esta sesión del navegador (evidencia local, transporte simulado)' : 'registro importado (evidencia externa; no se ejecutó en esta sesión)' }}. No verificado por G2; no es una captura Playwright de G1.</p>
      </fieldset>
      <p class="actions"><button type="button" class="btn primary" data-testid="ce-generate" :disabled="busy" @click="generate">{{ busy ? 'Generando…' : 'Generar expediente' }}</button></p>
    </section>
    <div v-if="err" class="error" role="alert" data-testid="ce-error"><h3>No se generó ningún archivo</h3><p>{{ err.message }}</p><ul v-if="err.problems.length"><li v-for="p in err.problems" :key="p">{{ p }}</li></ul></div>
    <section v-if="built" class="card" aria-labelledby="ce2" data-testid="ce-result">
      <h3 id="ce2">Expediente generado</h3>
      <dl class="meta">
        <dt>Identificador</dt><dd><code data-testid="ce-id">{{ built.export.exportId }}</code></dd>
        <dt>SHA-256 canónico del contenido (sin <code>integrity</code>)</dt><dd><code data-testid="ce-canonical">{{ built.export.integrity.canonicalSha256 }}</code></dd>
        <dt>SHA-256 del archivo JSON</dt><dd><code data-testid="ce-json-sha">{{ built.jsonSha256 }}</code></dd>
        <dt>SHA-256 del archivo HTML</dt><dd><code data-testid="ce-html-sha">{{ built.htmlSha256 }}</code></dd>
        <dt>Anexo G4</dt><dd data-testid="ce-annex-state">{{ built.export.experimentAnnex ? (built.export.experimentAnnex.origin === 'local-session' ? 'incluido (ejecutado en esta sesión)' : 'incluido (registro importado externo)') : 'no incluido' }}</dd>
      </dl>
      <p class="note">El hash canónico cubre el JSON sin su miembro <code>integrity</code>. El HTML se genera solo desde ese JSON y muestra su hash canónico; su propio SHA-256 (circular) solo figura en el manifiesto. SHA-256 verifica integridad: no es una firma digital ni prueba autoría o fecha. La fecha de exportación es la del reloj del navegador.</p>
      <p class="actions"><button type="button" class="btn" data-testid="ce-dl-json" @click="download('json')">Descargar JSON</button> <button type="button" class="btn" data-testid="ce-dl-html" @click="download('html')">Descargar HTML</button> <button type="button" class="btn" data-testid="ce-dl-manifest" @click="download('manifest')">Descargar manifiesto SHA-256</button></p>
      <ul v-if="done.length" class="plain" role="status" data-testid="ce-done"><li v-for="d in done" :key="d">{{ d }}</li></ul>
    </section>
    <section class="card" aria-labelledby="ce3">
      <h3 id="ce3">Verificar un expediente exportado</h3>
      <p class="note">Recalcula integridad y coherencia de un archivo <code>.case-export.json</code> sin cargarlo como caso. El resultado no es una firma ni prueba el origen: la confianza y la procedencia que declara el archivo son afirmaciones suyas.</p>
      <label for="ce-verify">Archivo de expediente exportado</label> <input id="ce-verify" type="file" accept="application/json,.json" data-testid="ce-verify-input" @change="onVerify" />
      <p v-if="verifyErr" class="error" role="alert" data-testid="ce-verify-error">{{ verifyErr }}</p>
      <div v-if="verified" role="status" data-testid="ce-verify-result">
        <p class="badge" :class="verified.ok ? 'b-ok' : 'b-warn'" data-testid="ce-verify-verdict">{{ verified.ok ? 'Íntegro y coherente (recalculado ahora)' : 'No se confirma: el archivo es inconsistente o fue alterado' }}</p>
        <ul v-if="!verified.ok" data-testid="ce-verify-problems"><li v-for="p in verified.problems.slice(0, 8)" :key="p">{{ p }}</li></ul>
        <dl v-else class="meta"><dt>Identificador</dt><dd><code>{{ verified.exportId }}</code></dd><dt>Caso</dt><dd><code>{{ verified.caseId }}</code></dd><dt>Confianza declarada por el archivo</dt><dd data-testid="ce-verify-trust">{{ verified.declaredTrust }}</dd><dt>Anexo G4</dt><dd>{{ verified.annex }}</dd><dt>SHA-256 del archivo</dt><dd><code>{{ verified.fileSha256 }}</code></dd></dl>
        <p class="note">{{ verified.statement }}</p>
      </div>
    </section>
  </section>
</template>
