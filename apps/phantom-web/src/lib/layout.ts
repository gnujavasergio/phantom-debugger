
/** The structural subset of a case (or of an experiment, via adapter) that the Time Rift layout needs. A CaseFile satisfies it. */
export interface LayoutEvent { id: string; seq: number; type: string; label: string | null; logicalRequest: string | null; predecessor: string | null; fields: { term: string | null } }
export interface LayoutRun { runId: string; role: string; title?: string; events: readonly LayoutEvent[] }
export interface LayoutInput {
  runs: readonly LayoutRun[];
  analysis: {
    alignments: readonly { base: string; other: string; pairs: readonly { base: string; other: string }[]; unmatchedBase: readonly { id: string }[]; unmatchedOther: readonly { id: string }[]; ambiguities: readonly { side: 'base' | 'other'; ids: readonly string[] }[] }[];
    firstIncorrectTransitions: Record<string, { commitEventId: string } | null>;
    comparisons: readonly { firstDivergentDecision: { baseEventId: string; otherEventId: string } | null }[];
  };
}

export const STEP = 60; export const LEFT = 168; export const NODE_W = 44; export const NODE_H = 24; export const LANE_H = 38; export const BAND_GAP = 30; export const TOP = 14;
const SHORT: Record<string, string> = { 'app.ready': 'RDY', 'request.issued': 'REQ', 'secondary.issued': 'SRQ', 'secondary.processed': 'SRS', 'response.processed': 'RES', decision: 'DEC', 'state.commit': 'COM', 'dom.updated': 'DOM', 'response.released': 'REL', 'arm.started': 'ARM', 'arm.completed': 'END' };
const NAME: Record<string, string> = { 'app.ready': 'aplicación lista', 'request.issued': 'solicitud emitida', 'secondary.issued': 'solicitud secundaria emitida', 'secondary.processed': 'respuesta secundaria', 'response.processed': 'respuesta procesada', decision: 'decisión', 'state.commit': 'StateCommit', 'dom.updated': 'actualización del DOM', 'response.released': 'respuesta liberada por el controlador', 'arm.started': 'inicio del brazo', 'arm.completed': 'fin del brazo' };
export const shortType = (t: string): string => SHORT[t] ?? t.slice(0, 3).toUpperCase();
export const typeName = (t: string): string => NAME[t] ?? t;

export interface TNode { id: string; runId: string; role: string; x: number; y: number; type: string; short: string; lane: string; order: number; ariaLabel: string }
export interface TLane { key: string; name: string; y: number }
export interface TBand { runId: string; role: string; title: string; top: number; height: number; lanes: TLane[]; nodes: TNode[] }
export interface TLink { kind: 'chain' | 'aligned'; from: string; to: string }
export interface TMarker { eventId: string; kind: 'first-transition' | 'first-divergence'; text: string }
export interface Unpaired { id: string; reason: 'sin contraparte' | 'ambiguo'; against: string }
export interface Layout { width: number; height: number; bands: TBand[]; links: TLink[]; markers: TMarker[]; unpaired: Unpaired[]; nodeById: Map<string, TNode> }

const laneOrder = (k: string): number => (k === 'app' ? -1 : k === 'secondary' ? 1e9 : Number.parseInt(k, 10) || 0);

/** Positions: x is the processing order inside the run (never a timestamp); y is the lane of the logical request. */
export function layoutTimeRift(c: LayoutInput): Layout {
  const bands: TBand[] = []; const nodeById = new Map<string, TNode>(); let top = TOP; let maxN = 0;
  for (const run of c.runs) {
    const evs: LayoutEvent[] = [...run.events].sort((a, b) => a.seq - b.seq); const keys = new Map<string, string>();
    for (const e of evs) { const k = e.logicalRequest ?? 'app'; if (!keys.has(k)) keys.set(k, laneName(k, e, evs)); }
    const ordered = [...keys.keys()].sort((a, b) => laneOrder(a) - laneOrder(b)); const lanes: TLane[] = ordered.map((k, i) => ({ key: k, name: keys.get(k) as string, y: top + 26 + i * LANE_H }));
    const nodes: TNode[] = evs.map((e, i) => {
      const lane = e.logicalRequest ?? 'app'; const y = (lanes.find((l) => l.key === lane) as TLane).y;
      const n: TNode = { id: e.id, runId: run.runId, role: run.role, x: LEFT + i * STEP, y, type: e.type, short: shortType(e.type), lane, order: i + 1, ariaLabel: `${run.title ?? run.role}, evento ${i + 1} de ${evs.length}: ${typeName(e.type)}${e.label ? `, solicitud ${e.label}` : ''}, secuencia ${e.seq}` };
      nodeById.set(e.id, n); return n;
    });
    const height = 26 + lanes.length * LANE_H + 8; bands.push({ runId: run.runId, role: run.role, title: run.title ?? run.role, top, height, lanes, nodes }); top += height + BAND_GAP; maxN = Math.max(maxN, evs.length);
  }
  const links: TLink[] = [];
  for (const run of c.runs) for (const e of run.events) if (e.predecessor && nodeById.has(e.predecessor) && nodeById.has(e.id)) links.push({ kind: 'chain', from: e.predecessor, to: e.id });
  const bandIndex = new Map(bands.map((b, i) => [b.runId, i] as const)); const unpaired: Unpaired[] = [];
  for (const al of c.analysis.alignments) {
    const a = bandIndex.get(al.base); const b = bandIndex.get(al.other); if (a === undefined || b === undefined) continue;
    if (Math.abs(a - b) === 1) for (const p of al.pairs) if (nodeById.has(p.base) && nodeById.has(p.other)) links.push({ kind: 'aligned', from: p.base, to: p.other });
    for (const u of al.unmatchedBase) unpaired.push({ id: u.id, reason: 'sin contraparte', against: al.other });
    for (const u of al.unmatchedOther) unpaired.push({ id: u.id, reason: 'sin contraparte', against: al.base });
    for (const am of al.ambiguities) for (const id of am.ids) unpaired.push({ id, reason: 'ambiguo', against: am.side === 'base' ? al.other : al.base });
  }
  const markers: TMarker[] = [];
  for (const f of Object.values(c.analysis.firstIncorrectTransitions)) if (f) markers.push({ eventId: f.commitEventId, kind: 'first-transition', text: 'primera transición incorrecta' });
  for (const cmp of c.analysis.comparisons) if (cmp.firstDivergentDecision) for (const id of [cmp.firstDivergentDecision.baseEventId, cmp.firstDivergentDecision.otherEventId]) if (!markers.some((m) => m.eventId === id && m.kind === 'first-divergence')) markers.push({ eventId: id, kind: 'first-divergence', text: 'primera decisión divergente' });
  return { width: LEFT + Math.max(maxN, 1) * STEP + 20, height: top - BAND_GAP + 14, bands, links, markers, unpaired, nodeById };
}
function laneName(key: string, e: LayoutEvent, evs: readonly LayoutEvent[]): string {
  if (key === 'app') return 'aplicación'; if (key === 'secondary') return 'solicitud secundaria';
  const issued = evs.find((x) => x.logicalRequest === key && x.type === 'request.issued'); return `${e.label ?? '?'} · «${issued?.fields.term ?? key.split(':')[1] ?? ''}»`;
}

/** Keyboard navigation inside the Time Rift: left/right along the run, up/down to the same position of the adjacent run. */
export function neighbour(l: Layout, id: string, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'): string | null {
  const n = l.nodeById.get(id); if (!n) return null; const bi = l.bands.findIndex((b) => b.runId === n.runId); const band = l.bands[bi] as TBand;
  switch (key) {
    case 'ArrowLeft': return band.nodes[n.order - 2]?.id ?? null; case 'ArrowRight': return band.nodes[n.order]?.id ?? null;
    case 'Home': return band.nodes[0]?.id ?? null; case 'End': return band.nodes[band.nodes.length - 1]?.id ?? null;
    case 'ArrowUp': case 'ArrowDown': { const t = l.bands[bi + (key === 'ArrowUp' ? -1 : 1)]; if (!t) return null; return (t.nodes[Math.min(n.order, t.nodes.length) - 1] ?? t.nodes[t.nodes.length - 1])?.id ?? null; }
  }
}
