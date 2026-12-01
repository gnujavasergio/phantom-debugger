// G1 is closed: its files, the root package files and the oracle must be byte-identical to what was recorded before G2 started.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAB, REPO, sha } from './helpers.js';

const BEFORE = join(homedir(), 'kiroween-audit-backups', 'phantom-debugger', 'g2', 'integrity', 'lab-g1-hashes-BEFORE-G2.txt');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); const s = statSync(p); return s.isDirectory() ? walk(p) : [p]; });
describe('freeze protection', () => {
  it('root package.json and package-lock.json keep their recorded hashes', () => {
    expect(sha(readFileSync(join(REPO, 'package-lock.json')))).toBe('43bc5112ad133c13900caf392393578df85a6b6737780ac3a0c7a8a62cdb9730');
    expect(sha(readFileSync(join(REPO, 'package.json'))).startsWith('9f04d503')).toBe(true);
  });
  it('the oracle keeps its recorded hash', () => { expect(sha(readFileSync(join(LAB, 'manifests', 'oracle-reference.json')))).toBe('90d6c6a5f273b6915c5f736121b000487d8a520a86c5348044e111712d088867'); });
  it.skipIf(!existsSync(BEFORE))('every file of lab/g1 hashes as recorded before G2 (no file added, changed or removed)', () => {
    const rec = new Map(readFileSync(BEFORE, 'utf8').split('\n').filter(Boolean).map((l) => { const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(l)!; return [m[2]!.replace(/^\.\//, ''), m[1]!] as const; }));
    const now = walk(LAB).map((p) => relative(REPO, p)); const names = new Set(now);
    const recNames = [...rec.keys()].map((k) => (k.startsWith('lab/') ? k : `lab/g1/${k}`));
    expect(now.length).toBe(rec.size); expect(recNames.filter((n) => !names.has(n))).toEqual([]);
    const diffs: string[] = []; for (const [k, h] of rec) { const rel = k.startsWith('lab/') ? k : `lab/g1/${k}`; if (sha(readFileSync(join(REPO, rel))) !== h) diffs.push(rel); } expect(diffs).toEqual([]);
  });
});
