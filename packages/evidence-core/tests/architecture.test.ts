import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PKG } from './helpers.js';

const SRC = join(PKG, 'src');
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
const all = files(SRC); const mod = (p: string): string => relative(SRC, p).split('/')[0]!.replace(/\.ts$/, '');
const imports = (p: string): string[] => [...readFileSync(p, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!);
const deps = new Map<string, Set<string>>();
for (const f of all) for (const i of imports(f)) if (i.startsWith('.')) { const t = mod(join(f, '..', i)); const s = deps.get(mod(f)) ?? new Set(); if (t !== mod(f)) s.add(t); deps.set(mod(f), s); }

describe('architecture', () => {
  it('no circular dependency between modules', () => {
    const visiting = new Set<string>(), done = new Set<string>(); const visit = (m: string, path: string[]): void => { if (done.has(m)) return; if (visiting.has(m)) throw new Error(`cycle: ${[...path, m].join(' -> ')}`); visiting.add(m); for (const d of deps.get(m) ?? []) visit(d, [...path, m]); visiting.delete(m); done.add(m); };
    for (const m of deps.keys()) visit(m, []);
  });
  it('the verifier imports only contracts and util (it shares no logic with the engine)', () => { expect([...(deps.get('verification') ?? [])].sort()).toEqual(['contracts', 'util']); });
  it('contracts and util depend on nothing but util/contracts', () => { expect([...(deps.get('contracts') ?? [])]).toEqual([]); expect([...(deps.get('util') ?? [])].every((d) => d === 'contracts')).toBe(true); });
  it('only the file adapter and the verifier use node:fs; only the hash helper and the verifier use node:crypto; node:path is the only other Node import (load-run, provenance)', () => {
    const using = (m: string): string[] => all.filter((f) => imports(f).some((i) => i === m)).map((f) => relative(SRC, f)).sort();
    expect(using('node:fs')).toEqual(['verification/index.ts']); expect(using('node:fs/promises')).toEqual(['ingestion/node-source.ts']);
    expect(using('node:crypto')).toEqual(['util/hash.ts']); expect(using('node:path')).toEqual(['ingestion/load-run.ts', 'provenance/index.ts', 'verification/index.ts']);
  });
  it('no source file can write: no write, append, rm, rename, mkdir, unlink or stream-write API is imported or called', () => {
    for (const f of all) expect(readFileSync(f, 'utf8'), relative(SRC, f)).not.toMatch(/writeFile|appendFile|\brm\(|rmSync|rename|mkdir|unlink|createWriteStream|copyFile|\bchmod/);
  });
  it('no source file reads environment variables, the clock or randomness (determinism)', () => {
    for (const f of all) expect(readFileSync(f, 'utf8'), relative(SRC, f)).not.toMatch(/process\.env|Date\.now|new Date\(|Math\.random|performance\.now|process\.cwd/);
  });
  it('the engine modules do not read the G1 results (no reference to lab/g1 analysis outputs)', () => { for (const f of all) expect(readFileSync(f, 'utf8'), relative(SRC, f)).not.toMatch(/first-transition|normalized-|lab\/g1/); });
  it('no source file names profile labels (PASS/FAIL/CONTROL) as an input of a verdict', () => {
    for (const f of all) { const t = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, ''); expect(t, relative(SRC, f)).not.toMatch(/['"](PASS|FAIL|CONTROL)['"]/); }
  });
});
