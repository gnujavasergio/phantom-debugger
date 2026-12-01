#!/usr/bin/env node
// Usage: node dist/cli.js --out <new-dir> [--evidence <dir>] [--manifests <dir>]. Paths default from the script location, never from the cwd.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPreparedCases } from './build.js';

const here = dirname(fileURLToPath(import.meta.url)); const repo = resolve(here, '..', '..', '..');
const arg = (n: string): string | undefined => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const out = arg('out'); if (!out) { console.error('--out <new directory> is required'); process.exit(2); }
const batches = [{ batchId: 'B-20261126T021609Z-fd4b15', repetition: 1 }, { batchId: 'B-20261126T021859Z-cc8dfd', repetition: 1 }, { batchId: 'B-20261126T022006Z-5fbf17', repetition: 1 }];
try {
  const index = await buildPreparedCases({ evidenceRoot: resolve(arg('evidence') ?? join(repo, 'lab', 'g1', 'evidence')), manifestsDir: resolve(arg('manifests') ?? join(repo, 'lab', 'g1', 'manifests')), batches, outDir: resolve(out) });
  for (const c of index.cases) console.log(`${c.sha256}  ${c.file}  (${c.bytes} bytes)`);
} catch (e) { console.error(`${(e as Error).message}${(e as { detail?: string[] }).detail?.length ? '\n  ' + (e as { detail: string[] }).detail.join('\n  ') : ''}`); process.exit(1); }
