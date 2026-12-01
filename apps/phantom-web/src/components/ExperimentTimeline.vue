<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { LEFT, layoutTimeRift, NODE_H, NODE_W, neighbour, typeName, type TNode } from '../lib/layout';
import type { ExpLayout } from '../experiment/adapter';

const props = defineProps<{ input: ExpLayout; selectedId: string | null }>(); const emit = defineEmits<{ (e: 'select', id: string): void }>();
const L = computed(() => layoutTimeRift(props.input)); const svg = ref<SVGSVGElement | null>(null);
const tabId = computed(() => (props.selectedId && L.value.nodeById.has(props.selectedId) ? props.selectedId : (L.value.bands[0]?.nodes[0]?.id ?? null)));
const marks = (id: string) => L.value.markers.filter((m) => m.eventId === id); const unp = computed(() => new Set(L.value.unpaired.map((u) => u.id)));
async function key(ev: KeyboardEvent, n: TNode) {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); emit('select', n.id); return; } if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) return;
  ev.preventDefault(); const t = neighbour(L.value, n.id, ev.key as 'ArrowLeft'); if (!t) return; emit('select', t); await nextTick(); svg.value?.querySelector<SVGGElement>(`[data-id="${t}"]`)?.focus();
}
const pos = (id: string) => L.value.nodeById.get(id)!;
const path = (a: string, b: string, al: boolean) => { const p = pos(a); const q = pos(b); const x1 = p.x + (al ? NODE_W / 2 : NODE_W); const x2 = q.x + (al ? NODE_W / 2 : 0); const y1 = p.y + (al ? (q.y > p.y ? NODE_H : 0) : NODE_H / 2); const y2 = q.y + (al ? (q.y > p.y ? 0 : NODE_H) : NODE_H / 2); return `M${x1},${y1} L${x2},${y2}`; };
</script>

<template>
  <div class="rift-scroll" data-testid="exp-timeline">
    <svg ref="svg" class="rift" :viewBox="`0 0 ${L.width} ${L.height}`" role="group" aria-label="Línea temporal del experimento: un carril por solicitud y una banda por brazo">
      <g v-for="b in L.bands" :key="b.runId" :class="['band', 'role-' + b.role.toLowerCase()]" role="group" :aria-label="`Brazo ${b.title}`">
        <rect class="band-bg" x="0" :y="b.top" :width="L.width" :height="b.height" rx="8" /><text class="band-title" x="12" :y="b.top + 17">{{ b.title }}</text>
        <g v-for="ln in b.lanes" :key="ln.key"><line class="lane" :x1="LEFT - 10" :x2="L.width - 10" :y1="ln.y + NODE_H / 2" :y2="ln.y + NODE_H / 2" /><text class="lane-name" x="12" :y="ln.y + NODE_H / 2 + 4">{{ ln.name }}</text></g>
      </g>
      <g class="links" aria-hidden="true"><path v-for="(k, i) in L.links" :key="i" :d="path(k.from, k.to, k.kind === 'aligned')" :class="['link', k.kind]" /></g>
      <g v-for="b in L.bands" :key="'n' + b.runId">
        <g v-for="n in b.nodes" :key="n.id" :data-id="n.id" :data-testid="`xev-${b.role}-${n.order}`" :class="['node', 't-' + n.type.replace('.', '-'), { selected: selectedId === n.id, unpaired: unp.has(n.id), mark: marks(n.id).length > 0 }]" role="button" :tabindex="tabId === n.id ? 0 : -1"
           :aria-label="n.ariaLabel + marks(n.id).map((m) => ', ' + m.text).join('')" :aria-pressed="selectedId === n.id" @click="emit('select', n.id)" @keydown="key($event, n)" @focus="emit('select', n.id)">
          <title>{{ typeName(n.type) }}</title><rect :x="n.x" :y="n.y" :width="NODE_W" :height="NODE_H" rx="6" /><text :x="n.x + NODE_W / 2" :y="n.y + NODE_H / 2 + 4" text-anchor="middle">{{ n.short }}</text>
          <text v-for="m in marks(n.id)" :key="m.kind" :x="n.x + (m.kind === 'first-transition' ? 4 : NODE_W - 4)" :y="n.y - 3" :class="m.kind === 'first-transition' ? 'mk-t' : 'mk-d'" aria-hidden="true">{{ m.kind === 'first-transition' ? '⚠' : '◆' }}</text>
        </g>
      </g>
    </svg>
  </div>
</template>
