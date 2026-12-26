/**
 * Lossless text packing for browser storage. The notification store holds many repeated words, so a
 * small LZW coder shrinks it a lot. Each stored character carries one 15-bit code, kept clear of the
 * surrogate range, so the result is plain text that storage keeps as it is.
 * shortcut: a simple LZW. Replace it with a real compressor when a backend takes over the storage.
 */
const OFFSET = 4096;
const MAX = 32767;
const CHUNK = 8192;

export function pack(text: string): string {
  const bytes = new TextEncoder().encode(text);
  if (!bytes.length) return '';
  const dict = new Map<number, number>();
  const codes: number[] = [];
  let next = 256;
  let w = bytes[0];
  for (let i = 1; i < bytes.length; i++) {
    const c = bytes[i];
    const key = w * 256 + c;
    const hit = dict.get(key);
    if (hit !== undefined) {
      w = hit;
      continue;
    }
    codes.push(w);
    if (next <= MAX) dict.set(key, next++);
    else {
      dict.clear();
      next = 256;
    }
    w = c;
  }
  codes.push(w);
  let out = '';
  for (let i = 0; i < codes.length; i += CHUNK)
    out += String.fromCharCode(...codes.slice(i, i + CHUNK).map((c) => c + OFFSET));
  return out;
}
export function unpack(text: string): string {
  if (!text) return '';
  const table: Uint8Array[] = [];
  let next = 256;
  const part = (code: number) => (code < 256 ? Uint8Array.of(code) : table[code - 256]);
  const pieces: Uint8Array[] = [];
  let prev = part(text.charCodeAt(0) - OFFSET);
  pieces.push(prev);
  for (let i = 1; i < text.length; i++) {
    const code = text.charCodeAt(i) - OFFSET;
    let entry: Uint8Array;
    if (code < 256 || code - 256 < table.length) entry = part(code);
    else {
      // The code that was just being added: previous text plus its own first byte.
      entry = new Uint8Array(prev.length + 1);
      entry.set(prev);
      entry[prev.length] = prev[0];
    }
    if (next <= MAX) {
      const added = new Uint8Array(prev.length + 1);
      added.set(prev);
      added[prev.length] = entry[0];
      table.push(added);
      next++;
    } else {
      table.length = 0;
      next = 256;
    }
    pieces.push(entry);
    prev = entry;
  }
  const size = pieces.reduce((n, p) => n + p.length, 0);
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of pieces) {
    all.set(p, at);
    at += p.length;
  }
  return new TextDecoder().decode(all);
}
