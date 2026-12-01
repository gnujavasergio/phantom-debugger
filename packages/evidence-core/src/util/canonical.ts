import type { Json } from '../contracts/types.js';

/** Canonical JSON: object keys sorted, 2-space indent, trailing newline. Deterministic for equal values. */
export function canonicalize(value: unknown): Json {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new TypeError('non-finite number in a result'); return value; }
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === 'object') {
    const out: { [k: string]: Json } = {};
    for (const k of Object.keys(value as object).sort()) { const v = (value as Record<string, unknown>)[k]; if (v !== undefined) out[k] = canonicalize(v); }
    return out;
  }
  throw new TypeError(`value of type ${typeof value} is not serializable`);
}
export const canonicalJson = (value: unknown): string => JSON.stringify(canonicalize(value), null, 2) + '\n';
