/** SHA-256 with Web Crypto (needs a secure context: https or localhost). Integrity only, never a signature. */
export async function sha256Hex(text: string | Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle; if (!subtle) throw new Error('Web Crypto is not available in this context (use https or localhost)');
  const data = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  const buf = await subtle.digest('SHA-256', data as BufferSource); return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
