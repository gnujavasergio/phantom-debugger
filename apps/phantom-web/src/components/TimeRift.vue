<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { store } from '../store';
import { layoutTimeRift, neighbour, NODE_H, NODE_W, LEFT, typeName, type TNode } from '../lib/layout';
import { roleOf, stepForEvent } from '../lib/model';
import RefList from './RefList.vue';
import { t } from '../i18n';

const c = computed(() => store.state.current!.file);
const L = computed(() => layoutTimeRift(c.value));
const svgEl = ref<SVGSVGElement | null>(null);
const selId = computed(() => store.state.selectedEventId);
const tabId = computed(() => (selId.value && L.value.nodeById.has(selId.value) ? selId.value : (L.value.bands[0]?.nodes[0]?.id ?? null)));
const markerOf = (id: string) => L.value.markers.filter((m) => m.eventId === id);
const unpairedIds = computed(() => new Map(L.value.unpaired.map((u) => [u.id, u] as const)));
const ctx = computed(() => store.selected.value);
const fieldRows = computed(() => { const f = ctx.value?.event.fields; if (!f) return []; return Object.entries(f).filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0)).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)] as const); });
const counterparts = computed(() => {
  const id = selId.value; if (!id) return []; const out: { role: string; key: string; otherId: string; differences: string[] }[] = [];
  for (const al of c.value.analysis.alignments) for (const p of al.pairs) { if (p.base === id || p.other === id) { const oid = p.base === id ? p.other : p.base; out.push({ role: roleOf(c.value, oid.split('#')[0] as string), key: p.key, otherId: oid, differences: p.differences.map((d) => `${d.field}: ${JSON.stringify(d.base)} → ${JSON.stringify(d.other)}`) }); } }
  return out;
});
const selMarkers = computed(() => (selId.value ? markerOf(selId.value) : []));
const selUnpaired = computed(() => (selId.value ? L.value.unpaired.filter((u) => u.id === selId.value) : []));
const hasGhost = computed(() => !!stepForEvent(c.value, ctx.value));
const relatedHyp = computed(() => c.value.hypotheses.filter((h) => h.evidence.some((e) => selId.value && e.eventIds.includes(selId.value))));

function pick(id: string) { store.select(id); }
async function onKey(ev: KeyboardEvent, n: TNode) {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(n.id); return; }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) return;
  ev.preventDefault(); const t = neighbour(L.value, n.id, ev.key as 'ArrowLeft'); if (!t) return; pick(t); await nextTick(); svgEl.value?.querySelector<SVGGElement>(`[data-id="${t}"]`)?.focus();
}
const reasonText = (r: string): string => (r === 'sin contraparte' ? t('rift.reason.unmatched') : r === 'ambiguo' ? t('rift.reason.ambiguous') : r);
const pos = (id: string) => L.value.nodeById.get(id)!;
const linkPath = (a: string, b: string, aligned: boolean) => { const p = pos(a); const q = pos(b); const x1 = p.x + (aligned ? NODE_W / 2 : NODE_W); const x2 = q.x + (aligned ? NODE_W / 2 : 0); const y1 = p.y + (aligned ? (q.y > p.y ? NODE_H : 0) : NODE_H / 2); const y2 = q.y + (aligned ? (q.y > p.y ? 0 : NODE_H) : NODE_H / 2); return `M${x1},${y1} L${x2},${y2}`; };
</script>

<template>
  <section class="view" aria-labelledby="rift-title">
    <header class="view-head">
      <h2 id="rift-title"><span class="glyph" aria-hidden="true">⌛</span> Time Rift</h2>
      <p class="lede">{{ t('rift.lede') }}</p>
    </header>
    <ul class="legend" :aria-label="t('rift.legend')">
      <li><span class="swatch t-req" aria-hidden="true"></span>{{ t('rift.legend.req') }}</li><li><span class="swatch t-res" aria-hidden="true"></span>{{ t('rift.legend.res') }}</li><li><span class="swatch t-dec" aria-hidden="true"></span>{{ t('rift.legend.dec') }}</li>
      <li><span class="swatch t-com" aria-hidden="true"></span>{{ t('rift.legend.com') }}</li><li><span class="swatch t-dom" aria-hidden="true"></span>{{ t('rift.legend.dom') }}</li><li><span class="swatch t-app" aria-hidden="true"></span>{{ t('rift.legend.app') }}</li>
      <li><span class="mk mk-t" aria-hidden="true">⚠</span>{{ t('marker.firstTransition') }}</li><li><span class="mk mk-d" aria-hidden="true">◆</span>{{ t('marker.firstDivergence') }}</li><li><span class="swatch unpaired" aria-hidden="true"></span>{{ t('rift.legend.unpaired') }}</li>
    </ul>
    <p class="hint">{{ t('rift.hint') }}</p>
    <div class="rift-layout">
      <div class="rift-scroll" tabindex="-1">
        <svg ref="svgEl" class="rift" :viewBox="`0 0 ${L.width} ${L.height}`" role="group" :aria-label="t('rift.svg')">
          <g v-for="b in L.bands" :key="b.runId" :class="['band', 'role-' + b.role.toLowerCase()]" role="group" :aria-label="t('run.band', { title: b.title })">
            <rect class="band-bg" x="0" :y="b.top" :width="L.width" :height="b.height" rx="8" />
            <text class="band-title" x="12" :y="b.top + 17">{{ b.title }}</text>
            <g v-for="ln in b.lanes" :key="ln.key"><line class="lane" :x1="LEFT - 10" :x2="L.width - 10" :y1="ln.y + NODE_H / 2" :y2="ln.y + NODE_H / 2" /><text class="lane-name" x="12" :y="ln.y + NODE_H / 2 + 4">{{ ln.name }}</text></g>
          </g>
          <g class="links" aria-hidden="true"><path v-for="(k, i) in L.links" :key="i" :d="linkPath(k.from, k.to, k.kind === 'aligned')" :class="['link', k.kind]" /></g>
          <g v-for="b in L.bands" :key="'n' + b.runId">
            <g v-for="n in b.nodes" :key="n.id" :data-id="n.id" :data-testid="'ev-' + n.runId + '-' + n.order" :class="['node', 't-' + n.type.replace('.', '-'), { selected: selId === n.id, unpaired: unpairedIds.has(n.id), mark: markerOf(n.id).length > 0 }]" role="button" :tabindex="tabId === n.id ? 0 : -1" :aria-label="n.ariaLabel + (markerOf(n.id).map((m) => ', ' + m.text).join('')) + (unpairedIds.has(n.id) ? t('rift.unpairedAria') : '')" :aria-pressed="selId === n.id" @click="pick(n.id)" @keydown="onKey($event, n)" @focus="pick(n.id)">
              <title>{{ typeName(n.type) }}</title>
              <rect :x="n.x" :y="n.y" :width="NODE_W" :height="NODE_H" rx="6" />
              <text :x="n.x + NODE_W / 2" :y="n.y + NODE_H / 2 + 4" text-anchor="middle">{{ n.short }}</text>
              <text v-for="m in markerOf(n.id)" :key="m.kind" :x="n.x + (m.kind === 'first-transition' ? 4 : NODE_W - 4)" :y="n.y - 3" :class="m.kind === 'first-transition' ? 'mk-t' : 'mk-d'" aria-hidden="true">{{ m.kind === 'first-transition' ? '⚠' : '◆' }}</text>
            </g>
          </g>
        </svg>
      </div>
      <aside class="detail" aria-labelledby="detail-title" aria-live="polite">
        <h3 id="detail-title">{{ t('rift.selected') }}</h3>
        <template v-if="ctx">
          <p class="big"><strong>{{ typeName(ctx.event.type) }}</strong> · {{ ctx.role }}<span v-if="ctx.event.label">{{ t('rift.request', { label: ctx.event.label }) }}</span></p>
          <p v-for="m in selMarkers" :key="m.kind" :class="['badge', m.kind === 'first-transition' ? 'b-bad' : 'b-warn']">{{ m.kind === 'first-transition' ? '⚠' : '◆' }} {{ m.text }}</p>
          <p v-for="u in selUnpaired" :key="u.against" class="badge b-dash">{{ t('rift.noCounterpart', { reason: reasonText(u.reason), role: roleOf(c, u.against) }) }}</p>
          <dl class="kv"><dt>Id</dt><dd>{{ ctx.event.id }}</dd><dt>{{ t('rift.dt.logical') }}</dt><dd>{{ ctx.event.logicalRequest ?? '—' }}</dd><dt>{{ t('rift.dt.seq') }}</dt><dd>{{ ctx.event.seq }} / {{ ctx.event.stage ?? '—' }}</dd><template v-for="r in fieldRows" :key="r[0]"><dt>{{ r[0] }}</dt><dd>{{ r[1] }}</dd></template></dl>
          <p class="note">{{ t('rift.times', { ms: ctx.event.noise.tsWallMs ?? '—' }) }}</p>
          <h4>{{ t('rift.align') }}</h4>
          <ul v-if="counterparts.length" class="plain"><li v-for="p in counterparts" :key="p.otherId"><button class="link-btn" type="button" @click="pick(p.otherId)">{{ p.role }}</button> · <code>{{ p.key }}</code><span v-if="p.differences.length">{{ t('rift.differences', { list: p.differences.join('; ') }) }}</span><span v-else>{{ t('rift.noDifferences') }}</span></li></ul>
          <p v-else class="note">{{ t('rift.noAligned') }}</p>
          <h4>{{ t('rift.refs') }}</h4>
          <RefList :refs="[ctx.event.prov]" />
          <div class="actions"><button type="button" class="btn" :disabled="!hasGhost" @click="store.setView('ghost')">{{ t('rift.toGhost') }}</button><button type="button" class="btn" @click="store.setView('board')">{{ t('rift.toBoard') }}<span v-if="relatedHyp.length"> ({{ relatedHyp.length }})</span></button></div>
        </template>
        <p v-else class="note">{{ t('rift.pick') }}</p>
      </aside>
    </div>
    <section class="unpaired-list" aria-labelledby="unp-title"><h3 id="unp-title">{{ t('rift.unpaired.title') }}</h3>
      <ul v-if="L.unpaired.length" class="plain"><li v-for="u in L.unpaired" :key="u.id + u.against"><button class="link-btn" type="button" @click="pick(u.id)">{{ L.nodeById.get(u.id)?.role }} · {{ typeName(L.nodeById.get(u.id)?.type ?? '') }} ({{ L.nodeById.get(u.id)?.lane }})</button>{{ t('rift.unpaired.item', { reason: reasonText(u.reason), role: roleOf(c, u.against) }) }}</li></ul>
      <p v-else class="note">{{ t('rift.unpaired.none') }}</p></section>
  </section>
</template>
