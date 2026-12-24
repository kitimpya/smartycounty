// Puts files into one ZIP without squeezing them, because JPGs are already small.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export async function zip(files) {
  const parts = [], index = [], d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  let at = 0, indexSize = 0;
  const record = (sig, size, fill) => { const v = new DataView(new ArrayBuffer(size)); v.setUint32(0, sig, true); fill((o, n) => v.setUint16(o, n, true), (o, n) => v.setUint32(o, n, true)); return new Uint8Array(v.buffer); };
  for (const { name, blob } of files) {
    const data = new Uint8Array(await blob.arrayBuffer()), label = new TextEncoder().encode(name), sum = crc(data), start = at;
    const head = record(0x04034B50, 30, (s, l) => { s(4, 20); s(10, time); s(12, date); l(14, sum); l(18, data.length); l(22, data.length); s(26, label.length); });
    parts.push(head, label, data);
    at += 30 + label.length + data.length;
    index.push(record(0x02014B50, 46, (s, l) => { s(4, 20); s(6, 20); s(12, time); s(14, date); l(16, sum); l(20, data.length); l(24, data.length); s(28, label.length); l(42, start); }), label);
    indexSize += 46 + label.length;
  }
  const end = record(0x06054B50, 22, (s, l) => { s(8, files.length); s(10, files.length); l(12, indexSize); l(16, at); });
  return new Blob([...parts, ...index, end], { type: 'application/zip' });
}
