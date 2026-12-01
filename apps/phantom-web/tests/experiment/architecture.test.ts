import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src'); const EXP = join(SRC, 'experiment');
const files = readdirSync(EXP).filter((f) => f.endsWith('.ts')).map((f) => join(EXP, f)); const imports = (t: string) => [...t.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]!);
describe('architecture of the experiment module (CV-REQ-040, 042)', () => {
  it('imports only itself, Vue (store) and the canonical/hash/layout/validate helpers of lib and the presentation-only i18n module (G5); never G1, G2 or the builder', () => { for (const f of files) for (const i of imports(readFileSync(f, 'utf8'))) expect(i.startsWith('./') || i === 'vue' || /^\.\.\/lib\/(canonical|hash|layout|validate)$/.test(i) || i === '../i18n', `${f}: ${i}`).toBe(true); });
  it('the pure core (everything but store.ts) does not import Vue and runs in Node', () => { for (const f of files.filter((x) => !x.endsWith('store.ts'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/from 'vue'/); });
  it('no network, storage, HTML injection, dynamic code or file writes', () => { for (const f of [...files, ...readdirSync(join(SRC, 'components')).filter((n) => /Experiment/.test(n)).map((n) => join(SRC, 'components', n))]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/(window|globalThis|self)\.fetch|(await|return|=>|=) fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|document\.cookie|innerHTML|v-html|\beval\(|new Function|writeFile|createWriteStream/); });
  it('timers never decide the order of the experiment (no setTimeout/setInterval in the execution core)', () => { for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/setTimeout\(|setInterval\(/); });
  it('does not read the G1 results or the prepared cases (no reference to lab/g1 outputs, normalized data or case files)', () => { for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/first-transition|normalized|cases-r1|\.case\.json|lab\/g1\/evidence/); });
});
