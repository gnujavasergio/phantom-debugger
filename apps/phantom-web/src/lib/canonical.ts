/**
 * Canonical JSON identical to evidence-core `canonicalJson` for ordinary data: keys sorted, undefined dropped, 2-space indent, trailing newline.
 * Objects are rebuilt with Object.fromEntries (own data properties), so a JSON key such as "__proto__" stays in the representation instead of
 * silently changing a prototype (G3-AUD-01). A Node test proves byte equality with the G2 function on the real case files.
 */
export function canonicalize(value: unknown): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new TypeError('non-finite number'); return value; }
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === 'object') return Object.fromEntries(Object.keys(value as object).sort().filter((k) => (value as Record<string, unknown>)[k] !== undefined).map((k) => [k, canonicalize((value as Record<string, unknown>)[k])]));
  throw new TypeError(`value of type ${typeof value} is not serializable`);
}
export const canonicalJson = (value: unknown): string => JSON.stringify(canonicalize(value), null, 2) + '\n';
