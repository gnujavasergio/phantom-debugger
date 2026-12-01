<script setup lang="ts">
import { computed } from 'vue';
import { store } from '../store';
import { latestIssuedQuery, roleOf, shortList, stepForEvent } from '../lib/model';
import type { GhostRun, GhostStep } from '../lib/types';
import { t } from '../i18n';

const c = computed(() => store.state.current!.file);
const runs = computed(() => c.value.ghost.runs);
const baseRun = computed<GhostRun>(() => runs.value.find((r) => r.role === 'FAIL') ?? runs.value[0]!);
const otherOptions = computed(() => runs.value.filter((r) => r.runId !== baseRun.value.runId));
const other = computed<GhostRun | undefined>(() => runs.value.find((r) => r.runId === store.state.compareRunId && r.runId !== baseRun.value.runId) ?? otherOptions.value[0]);
const focus = computed(() => stepForEvent(c.value, store.selected.value));
const expectedOf = (r: GhostRun): string => latestIssuedQuery(c.value, r.runId) ?? '—';
const stepOf = (r: GhostRun | undefined, lr: string | null): GhostStep | undefined => r?.steps.find((s) => s.logicalRequest === lr);
const order = computed(() => [...new Set(baseRun.value.steps.map((s) => s.logicalRequest))]);
const sameResults = (a?: GhostStep, b?: GhostStep) => !!a && !!b && a.after.term === b.after.term && a.after.itemIds.join('|') === b.after.itemIds.join('|');
const appliedWord = (x: boolean): string => (x ? t('ghost.diff.appliedWord') : t('ghost.diff.discardedWord'));
const diffText = (a?: GhostStep, b?: GhostStep): string[] => { if (!a || !b) return [t('ghost.diff.noStep')]; const d: string[] = []; if (a.applied !== b.applied) d.push(t('ghost.diff.applied', { a: appliedWord(a.applied), b: appliedWord(b.applied) })); if (a.after.term !== b.after.term) d.push(t('ghost.diff.term', { a: String(a.after.term), b: String(b.after.term) })); if (a.after.itemIds.join('|') !== b.after.itemIds.join('|')) d.push(t('ghost.diff.items', { a: a.after.itemIds.join(', '), b: b.after.itemIds.join(', ') })); if (a.guard !== b.guard) d.push(t('ghost.diff.guard', { a: a.guard ?? '—', b: b.guard ?? '—' })); return d; };
const select = (s: GhostStep) => { store.select(s.eventId); store.setView('rift'); };
const finalCorrect = (r: GhostRun) => r.final.term === expectedOf(r);
</script>

<template>
  <section class="view" aria-labelledby="ghost-title">
    <header class="view-head">
      <h2 id="ghost-title"><span class="glyph" aria-hidden="true">👻</span> Ghost DOM Diff</h2>
      <p class="lede">{{ t('ghost.lede') }}</p>
    </header>
    <div class="controls"><label for="cmp">{{ t('ghost.compare', { role: baseRun.role }) }}</label>
      <select id="cmp" :value="other?.runId" @change="store.setCompare(($event.target as HTMLSelectElement).value)"><option v-for="r in otherOptions" :key="r.runId" :value="r.runId">{{ r.role }}</option></select>
      <p class="note">{{ t('ghost.latest', { role: baseRun.role }) }}<strong data-testid="expected-query">«{{ expectedOf(baseRun) }}»</strong><template v-if="other">{{ t('ghost.latestOther', { role: other.role }) }}<strong data-testid="expected-query-other">«{{ expectedOf(other) }}»</strong></template>{{ t('ghost.latestNote', { ev: 'request.issued' }) }}</p></div>
    <div class="ghost-grid" v-if="other">
      <template v-for="lr in order" :key="lr ?? 'x'">
        <div v-for="r in [baseRun, other]" :key="r.runId + lr" class="card step" :class="{ focused: focus && focus.step.eventId === stepOf(r, lr)?.eventId, bad: stepOf(r, lr)?.overwrite }" :data-testid="`step-${r.role}-${lr}`">
          <template v-if="stepOf(r, lr)">
            <h3>{{ t('ghost.stepTitle', { role: r.role, label: stepOf(r, lr)!.label ?? '', q: stepOf(r, lr)!.committedQuery ?? '' }) }}</h3>
            <p class="badge" :class="stepOf(r, lr)!.applied ? 'b-ok' : 'b-dash'">{{ t('ghost.badge', { state: stepOf(r, lr)!.applied ? t('ghost.applied') : t('ghost.discarded'), reason: stepOf(r, lr)!.reason ?? '', guard: stepOf(r, lr)!.guard ?? '—' }) }}</p>
            <p v-if="stepOf(r, lr)!.overwrite" class="badge b-bad" role="status">{{ t('ghost.overwrite') }}</p>
            <p v-else class="badge b-ok">{{ t('ghost.correct') }}</p>
            <dl class="kv"><dt>{{ t('ghost.active') }}</dt><dd>«{{ stepOf(r, lr)!.activeQuery }}»</dd>
              <dt>{{ t('ghost.before') }}</dt><dd>«{{ stepOf(r, lr)!.before.term ?? '—' }}» · [{{ shortList(stepOf(r, lr)!.before.itemIds) }}] · v{{ stepOf(r, lr)!.before.version }}</dd>
              <dt>{{ t('ghost.after') }}</dt><dd :class="{ changed: !sameResults(stepOf(r, lr), stepOf(r === baseRun ? other : baseRun, lr)) }">«{{ stepOf(r, lr)!.after.term ?? '—' }}» · [{{ shortList(stepOf(r, lr)!.after.itemIds) }}] · v{{ stepOf(r, lr)!.after.version }}</dd></dl>
            <button type="button" class="btn small" @click="select(stepOf(r, lr)!)">{{ t('ghost.toRift') }}</button>
          </template><p v-else class="note">{{ t('ghost.noStep') }}</p>
        </div>
        <p class="diff" :data-testid="`diff-${lr}`"><strong>{{ t('ghost.diffTitle', { label: stepOf(baseRun, lr)?.label ?? '', q: stepOf(baseRun, lr)?.committedQuery ?? '' }) }}</strong> {{ diffText(stepOf(baseRun, lr), stepOf(other, lr)).join('; ') || t('ghost.diffNone') }}</p>
      </template>
    </div>
    <section aria-labelledby="final-title" class="finals"><h3 id="final-title">{{ t('ghost.final.title') }}</h3>
      <div class="finals-row"><article v-for="r in [baseRun, other]" :key="r?.runId" class="card" v-show="r"><template v-if="r"><h4>{{ r.role }}</h4>
        <p class="badge" :class="finalCorrect(r) ? 'b-ok' : 'b-bad'" :data-testid="`final-${r.role}`">{{ finalCorrect(r) ? t('ghost.final.ok') : t('ghost.final.bad', { q: expectedOf(r) }) }}</p>
        <dl class="kv"><dt>{{ t('ghost.final.query') }}</dt><dd>«{{ r.final.term }}»</dd><dt>{{ t('ghost.final.results') }}</dt><dd>[{{ shortList(r.final.itemIds) }}]</dd><dt>commitSeq / renderSeq</dt><dd>{{ r.final.commitSeq }} / {{ r.final.renderSeq }}</dd><dt>{{ t('ghost.final.secondary') }}</dt><dd>{{ r.final.secondaryShown }}</dd></dl></template></article></div></section>
    <p class="note">{{ t('ghost.reference', { role: focus ? roleOf(c, focus.run.runId) : t('ghost.reference.none') }) }}</p>
  </section>
</template>
