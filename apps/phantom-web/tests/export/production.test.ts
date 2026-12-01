// G5-W07: hosting headers and CSP agree with the meta CSP; the public tree of the app has nothing that should not be published.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../helpers';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8'); const headers = readFileSync(join(ROOT, 'public/_headers'), 'utf8');
const metaCsp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)![1]!; const headerCsp = /Content-Security-Policy: (.+)/.exec(headers)![1]!;
const directives = (c: string) => new Map(c.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const [k, ...v] = d.split(/\s+/); return [k!, v.join(' ')] as const; }));
function walk(dir: string, out: string[] = []): string[] { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; }

describe('G5-W07 hosting headers and CSP', () => {
  it('the _headers CSP equals the meta CSP directive by directive (plus frame-ancestors, which a meta tag cannot set)', () => {
    const m = directives(metaCsp); const h = directives(headerCsp); for (const [k, v] of m) expect(h.get(k), k).toBe(v); expect([...h.keys()].filter((k) => !m.has(k))).toEqual(['frame-ancestors']);
  });
  it('no unsafe-inline, no unsafe-eval, no remote origins in the application CSP', () => { expect(headerCsp).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/); expect(metaCsp).not.toMatch(/unsafe-inline|unsafe-eval|https?:|\*/); });
  it('sets nosniff, no-referrer, frame denial', () => { expect(headers).toContain('X-Content-Type-Options: nosniff'); expect(headers).toContain('Referrer-Policy: no-referrer'); expect(headers).toContain('X-Frame-Options: DENY'); });
});
describe('G5-W07 distributed static files', () => {
  const files = walk(join(ROOT, 'public'));
  it('contain no absolute local paths, e-mail addresses, tokens or private key markers', () => {
    for (const f of files) { const t = readFileSync(f, 'utf8'); expect(t, f).not.toMatch(/\/home\/|[A-Za-z]:\\Users\\|[\w.+-]+@[\w-]+\.[\w.]+|-----BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}/); }
  });
  it('the case index lists exactly the case files shipped and nothing else is served as a case', () => {
    const idx = JSON.parse(readFileSync(join(ROOT, 'public/cases-r1/index.json'), 'utf8')); const shipped = readdirSync(join(ROOT, 'public/cases-r1')).filter((n) => n.endsWith('.case.json')).sort(); expect(idx.cases.map((c: any) => c.file).sort()).toEqual(shipped);
  });
});
