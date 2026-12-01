import type { Scenario } from './contracts';

export interface TransportResponse { status: number; releaseId: string | null; body: unknown }
export type Responder = (url: string, requestId: string) => { status: number; body: unknown; search: boolean };
interface Slot { url: string; resolve: (r: TransportResponse) => void; released: boolean }

/**
 * Controlled transport (SIMULATED in the browser; it is not HTTP traffic). fetch() returns a Promise that is settled only when the controller
 * calls release(): the order of delivery is decided by the controller, not by timers. releaseIds are assigned in the order of release.
 */
export class ControlledTransport {
  private readonly slots = new Map<string, Slot>(); private releaseCounter = 0;
  constructor(private readonly responder: Responder) {}
  fetch(url: string, requestId: string): Promise<TransportResponse> {
    if (this.slots.has(requestId)) return Promise.reject(new Error(`duplicate request ${requestId}`));
    return new Promise<TransportResponse>((resolve) => { this.slots.set(requestId, { url, resolve, released: false }); });
  }
  pending(): string[] { return [...this.slots.entries()].filter(([, s]) => !s.released).map(([id]) => id); }
  has(requestId: string): boolean { return this.slots.has(requestId); }
  /** Settles the response of a request. Returns the release id (null for the secondary response). */
  release(requestId: string): { releaseId: string | null; status: number } {
    const s = this.slots.get(requestId); if (!s) throw new Error(`request ${requestId} was never issued`); if (s.released) throw new Error(`request ${requestId} was already released`);
    const r = this.responder(s.url, requestId); const releaseId = r.search ? `rel-${++this.releaseCounter}` : null; s.released = true; s.resolve({ status: r.status, releaseId, body: r.body }); return { releaseId, status: r.status };
  }
}
export function scenarioResponder(sc: Scenario): Responder {
  return (url, _requestId) => {
    if (url.startsWith(sc.secondary.path)) return { status: sc.secondary.status, body: null, search: false };
    const q = decodeURIComponent(url.split('?q=')[1] ?? ''); const r = sc.responses[q]; if (!r) return { status: 404, body: null, search: true };
    return { status: 200, body: { items: r.itemIds.map((id) => ({ id })) }, search: true };
  };
}
