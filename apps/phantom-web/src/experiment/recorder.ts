import type { EventType, ExpEvent, Json, Source } from './contracts';
import { EVENT_SCHEMA, SOURCE_OF, STAGE } from './contracts';

export interface Clock { now(): number; perfNow(): number }
export const systemClock: Clock = { now: () => Date.now(), perfNow: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) };

/** Append-only event log of one arm. Sequence numbers are logical and contiguous; timestamps are noise. */
export class Recorder {
  readonly events: ExpEvent[] = []; private seq = 0; private frozen = false;
  constructor(readonly runId: string, private readonly clock: Clock = systemClock) {}
  /** The sequence number the next event will get (used for the render sequence, as in the G1 page). */
  nextSeq(): number { return this.seq + 1; }
  freeze(): void { this.frozen = true; }
  emit(type: EventType, corr: Record<string, string | number | null>, data: Record<string, Json>, source: Source = SOURCE_OF[type]): ExpEvent | null {
    if (this.frozen) return null; const ev: ExpEvent = { schemaVersion: EVENT_SCHEMA, source, runId: this.runId, seq: ++this.seq, type, stage: STAGE[type], ts: { tsWallMs: this.clock.now(), tsPerfMs: this.clock.perfNow() }, corr, data };
    this.events.push(ev); return ev;
  }
}
