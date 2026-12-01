import { issue, type Issue } from '../contracts/issues.js';
import type { RawLine } from '../contracts/types.js';
import { sha256Hex } from '../util/hash.js';

/** Splits a JSONL file into numbered lines. Lines that do not parse become issues and are NOT returned as values. */
export function readJsonl(file: string, bytes: Uint8Array, runId: string): { lines: RawLine[]; issues: Issue[] } {
  const text = Buffer.from(bytes).toString('utf8'); const issues: Issue[] = []; const lines: RawLine[] = [];
  const parts = text.split('\n'); const endsWithNewline = text.length === 0 || text.endsWith('\n'); if (parts.length && parts[parts.length - 1] === '') parts.pop();
  if (!endsWithNewline) issues.push(issue('json-parse', 'error', `${file}: the last line has no terminating newline (truncated file)`, { runId, file }));
  parts.forEach((raw, i) => {
    const line = i + 1;
    if (raw.trim() === '') { issues.push(issue('json-parse', 'error', `${file}:${line}: empty line`, { runId, file, line })); return; }
    try { lines.push({ file, line, text: raw, lineSha256: sha256Hex(raw), value: JSON.parse(raw) }); } catch (e) { issues.push(issue('json-parse', 'error', `${file}:${line}: not valid JSON (${(e as Error).message.slice(0, 60)})`, { runId, file, line })); }
  });
  return { lines, issues };
}
