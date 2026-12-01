import { readFile, access } from 'node:fs/promises';
import type { FileSource } from '../contracts/types.js';

/** Read-only file source over the local file system. It exposes no write operation (FD-REQ-010). */
export class NodeFileSource implements FileSource {
  async read(path: string): Promise<Uint8Array> { return new Uint8Array(await readFile(path)); }
  async exists(path: string): Promise<boolean> { try { await access(path); return true; } catch { return false; } }
}
