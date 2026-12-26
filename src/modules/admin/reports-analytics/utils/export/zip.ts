const table = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(data: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const enc = new TextEncoder();
/**
 * A zip archive with stored (not compressed) entries. An xlsx file is a zip of XML parts, and a stored entry is valid.
 * shortcut: no compression, files are larger than a deflated archive, add fflate if size ever matters.
 */
export function zip(files: { name: string; data: string | Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: DataView, o: number, n: number) => v.setUint16(o, n, true);
  const u32 = (v: DataView, o: number, n: number) => v.setUint32(o, n, true);
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const head = new Uint8Array(30 + name.length);
    const h = new DataView(head.buffer);
    u32(h, 0, 0x04034b50);
    u16(h, 4, 20);
    u16(h, 6, 0x0800);
    u16(h, 8, 0);
    u16(h, 10, 0);
    u16(h, 12, 0x21);
    u32(h, 14, crc);
    u32(h, 18, data.length);
    u32(h, 22, data.length);
    u16(h, 26, name.length);
    head.set(name, 30);
    const rec = new Uint8Array(46 + name.length);
    const c = new DataView(rec.buffer);
    u32(c, 0, 0x02014b50);
    u16(c, 4, 20);
    u16(c, 6, 20);
    u16(c, 8, 0x0800);
    u16(c, 12, 0);
    u16(c, 14, 0x21);
    u32(c, 16, crc);
    u32(c, 20, data.length);
    u32(c, 24, data.length);
    u16(c, 28, name.length);
    u32(c, 42, offset);
    rec.set(name, 46);
    parts.push(head, data);
    central.push(rec);
    offset += head.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  u32(e, 0, 0x06054b50);
  u16(e, 8, files.length);
  u16(e, 10, files.length);
  u32(e, 12, size);
  u32(e, 16, offset);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
/** Reads back the names and sizes of an archive written by `zip`. Used to check a file. */
export function listZip(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Not a zip file.');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out: { name: string; size: number; crc: number }[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    const n = v.getUint16(p + 28, true);
    out.push({
      name: dec.decode(bytes.subarray(p + 46, p + 46 + n)),
      size: v.getUint32(p + 24, true),
      crc: v.getUint32(p + 16, true),
    });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
