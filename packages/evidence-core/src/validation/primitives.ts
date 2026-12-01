import { issue, type Issue } from '../contracts/issues.js';
import type { FieldKind } from '../contracts/catalogue.js';

export const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
export const isString = (v: unknown): v is string => typeof v === 'string';

/** Strict kind check with NO coercion: "2" is not an integer (FD-REQ-002). */
export function matchesKind(v: unknown, kind: FieldKind): boolean {
  switch (kind) {
    case 'string': return typeof v === 'string';
    case 'integer': return isInt(v);
    case 'boolean': return typeof v === 'boolean';
    case 'object': return isObject(v);
    case 'array': return Array.isArray(v);
    case 'string[]': return Array.isArray(v) && v.every((x) => typeof x === 'string');
    case 'integer[]': return Array.isArray(v) && v.every((x) => isInt(x));
    case 'string|null': return v === null || typeof v === 'string';
    case 'integer|null': return v === null || isInt(v);
    case 'any': return true;
  }
}

export interface Where { runId: string; file: string; line: number; seq?: number }
export const at = (w: Where, field?: string): Partial<Issue> => ({ runId: w.runId, file: w.file, line: w.line, ...(w.seq !== undefined ? { seq: w.seq } : {}), ...(field ? { field } : {}) });
export const err = (code: Issue['code'], message: string, w: Where, field?: string): Issue => issue(code, 'error', message, at(w, field));

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a as object); const kb = Object.keys(b as object);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
