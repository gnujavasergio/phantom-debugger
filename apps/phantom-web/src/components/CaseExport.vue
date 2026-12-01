<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { store } from '../store';
import { experiment } from '../experiment/store';
import { trustLevel } from '../lib/loader';
import { errText, msgOf, t, type ErrInfo } from '../i18n';
import { caseTitle, trustView } from '../lib/model';
import { ExportError, buildCaseExport, type BuiltExport } from '../export/build';
import { verifyCaseExportText, type ExportVerification } from '../export/verify';

const loaded = computed(() => store.state.current!);
const trust = computed(() => trustView(trustLevel(loaded.value)));
const canAnnex = computed(() => experiment.sessionComplete.value || experiment.importedComplete.value);
const annexOrigin = computed(() => (experiment.sessionComplete.value ? 'local-session' as const : 'external-imported' as const));
const withAnnex = ref(false); const busy = ref(false); const built = ref<BuiltExport | null>(null); const err = ref<ErrInfo | null>(null);
const done = ref<{ name: string; bytes: number; sha: string | null }[]>([]); const verified = ref<ExportVerification | null>(null); const verifyErr = ref<{ msg: ReturnType<typeof msgOf> } | null>(null);
// a stale export is never offered: any change of case or annex choice clears it
watch([() => store.state.current?.file.caseId, withAnnex, canAnnex], () => { built.value = null; done.value = []; err.value = null; if (!canAnnex.value) withAnnex.value = false; });

async function generate() {
  busy.value = true; err.value = null; built.value = null; done.value = [];
  try {
    const rec = experiment.record.value;
    built.value = await buildCaseExport({ loaded: loaded.value, annex: withAnnex.value && canAnnex.value && rec ? { record: JSON.parse(JSON.stringify(rec)), origin: annexOrigin.value } : null });
  } catch (e) { err.value = e instanceof ExportError ? { message: e.message, problems: e.problems, ...(e.msg ? { msg: e.msg } : {}) } : { message: t('ce.err.failed', { msg: (e as Error).message }), problems: [], msg: msgOf('ce.err.failed', { msg: (e as Error).message }) }; }
  finally { busy.value = false; }
}
function download(kind: 'json' | 'html' | 'manifest') {
  const b = built.value; if (!b) return;
  const spec = { json: { name: `${b.baseName}.json`, text: b.jsonText, type: 'application/json', sha: b.jsonSha256 }, html: { name: `${b.baseName}.html`, text: b.htmlText, type: 'text/html', sha: b.htmlSha256 }, manifest: { name: `${b.export.exportId}.sha256`, text: b.manifestText, type: 'text/plain', sha: null } }[kind];
  const blob = new Blob([spec.text], { type: `${spec.type};charset=utf-8` }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = spec.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  done.value = [...done.value, { name: spec.name, bytes: blob.size, sha: spec.sha }];
}
async function onVerify(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ''; verified.value = null; verifyErr.value = null; if (!f) return;
  try { if (f.size > 8 * 1024 * 1024) { verifyErr.value = { msg: msgOf('ce.verify.tooBig') }; return; } verified.value = await verifyCaseExportText(await f.text()); } catch (x) { verifyErr.value = { msg: msgOf('ce.verify.readFail', { msg: (x as Error).message }) }; }
}
</script>

<template>
  <section class="view" aria-labelledby="export-title" data-testid="case-export">
    <header class="view-head"><h2 id="export-title"><span class="glyph" aria-hidden="true">📦</span> Case Export</h2><p class="lede">{{ t('ce.lede') }}</p></header>
    <section class="card" aria-labelledby="ce1">
      <h3 id="ce1">{{ t('ce.what') }}</h3>
      <p class="badge" :class="trust.level === 'prepared' ? 'b-ok' : 'b-warn'" data-testid="ce-trust">{{ trust.headline }}</p>
      <ul>
        <li>{{ t('ce.inc1', { title: caseTitle(loaded.file.title), schema: loaded.file.schema, roles: loaded.file.runs.map((r) => r.role).join(', ') }) }}</li>
        <li>{{ t('ce.inc2') }}</li>
        <li>{{ t('ce.inc3') }}</li>
      </ul>
      <fieldset class="annex"><legend>{{ t('ce.annex.legend') }}</legend>
        <label><input v-model="withAnnex" type="checkbox" :disabled="!canAnnex" data-testid="ce-annex" />{{ t('ce.annex.check') }}</label>
        <p v-if="!canAnnex" class="note" data-testid="ce-annex-none">{{ t('ce.annex.none') }}</p>
        <p v-else class="note" data-testid="ce-annex-origin">{{ t('ce.annex.origin', { origin: annexOrigin === 'local-session' ? t('ce.annex.originLocal') : t('ce.annex.originImported') }) }}</p>
      </fieldset>
      <p class="actions"><button type="button" class="btn primary" data-testid="ce-generate" :disabled="busy" @click="generate">{{ busy ? t('ce.generating') : t('ce.generate') }}</button></p>
    </section>
    <div v-if="err" class="error" role="alert" data-testid="ce-error"><h3>{{ t('ce.err.title') }}</h3><p>{{ errText(err) }}</p><template v-if="err.problems.length"><p class="note">{{ t('diag.note') }}</p><ul><li v-for="p in err.problems" :key="p">{{ p }}</li></ul></template></div>
    <section v-if="built" class="card" aria-labelledby="ce2" data-testid="ce-result">
      <h3 id="ce2">{{ t('ce.result.title') }}</h3>
      <dl class="meta">
        <dt>{{ t('ce.result.id') }}</dt><dd><code data-testid="ce-id">{{ built.export.exportId }}</code></dd>
        <dt>{{ t('ce.result.canonical') }}</dt><dd><code data-testid="ce-canonical">{{ built.export.integrity.canonicalSha256 }}</code></dd>
        <dt>{{ t('ce.result.jsonSha') }}</dt><dd><code data-testid="ce-json-sha">{{ built.jsonSha256 }}</code></dd>
        <dt>{{ t('ce.result.htmlSha') }}</dt><dd><code data-testid="ce-html-sha">{{ built.htmlSha256 }}</code></dd>
        <dt>{{ t('ce.result.annex') }}</dt><dd data-testid="ce-annex-state">{{ built.export.experimentAnnex ? (built.export.experimentAnnex.origin === 'local-session' ? t('ce.result.annexLocal') : t('ce.result.annexImported')) : t('ce.result.annexNone') }}</dd>
      </dl>
      <p class="note">{{ t('ce.result.note') }}</p>
      <p class="actions"><button type="button" class="btn" data-testid="ce-dl-json" @click="download('json')">{{ t('ce.dl.json') }}</button> <button type="button" class="btn" data-testid="ce-dl-html" @click="download('html')">{{ t('ce.dl.html') }}</button> <button type="button" class="btn" data-testid="ce-dl-manifest" @click="download('manifest')">{{ t('ce.dl.manifest') }}</button></p>
      <ul v-if="done.length" class="plain" role="status" data-testid="ce-done"><li v-for="(d, i) in done" :key="i">{{ t('ce.dl.done', { name: d.name, bytes: d.bytes, sha: d.sha ? t('ce.dl.sha', { sha: d.sha }) : '' }) }}</li></ul>
    </section>
    <section class="card" aria-labelledby="ce3">
      <h3 id="ce3">{{ t('ce.verify.title') }}</h3>
      <p class="note">{{ t('ce.verify.note') }}</p>
      <label for="ce-verify">{{ t('ce.verify.label') }}</label> <input id="ce-verify" type="file" accept="application/json,.json" data-testid="ce-verify-input" @change="onVerify" />
      <p v-if="verifyErr" class="error" role="alert" data-testid="ce-verify-error">{{ t(verifyErr.msg.key, verifyErr.msg.params) }}</p>
      <div v-if="verified" role="status" data-testid="ce-verify-result">
        <p class="badge" :class="verified.ok ? 'b-ok' : 'b-warn'" data-testid="ce-verify-verdict">{{ verified.ok ? t('ce.verify.ok') : t('ce.verify.bad') }}</p>
        <template v-if="!verified.ok"><p class="note">{{ t('diag.note') }}</p><ul data-testid="ce-verify-problems"><li v-for="p in verified.problems.slice(0, 8)" :key="p">{{ p }}</li></ul></template>
        <dl v-else class="meta"><dt>{{ t('ce.result.id') }}</dt><dd><code>{{ verified.exportId }}</code></dd><dt>{{ t('app.case.label') }}</dt><dd><code>{{ verified.caseId }}</code></dd><dt>{{ t('ce.verify.trust') }}</dt><dd data-testid="ce-verify-trust">{{ verified.declaredTrust }}</dd><dt>{{ t('ce.result.annex') }}</dt><dd>{{ verified.annex }}</dd><dt>{{ t('ce.verify.fileSha') }}</dt><dd><code>{{ verified.fileSha256 }}</code></dd></dl>
        <p class="note">{{ t('ce.verify.statement') }}</p>
      </div>
    </section>
  </section>
</template>
