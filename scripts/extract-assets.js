/**
 * Helper untuk mengekstrak gambar dari "public/Home .pdf" ke "public/assets/extracted/"
 * Jalankan: node scripts/extract-assets.js
 * Lalu rename file yang sesuai menjadi:
 *   public/assets/logo-uib.png
 *   public/assets/prof-wisnu.png
 *   public/assets/prof-rina.png
 *   public/assets/gedung-uib.png
 *   public/assets/gedung-lineart.png (opsional)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const pdfPath = path.resolve(__dirname, '../public/Home .pdf');
const outDir = path.resolve(__dirname, '../public/assets/extracted');

if (!fs.existsSync(pdfPath)) {
  console.error('File tidak ditemukan:', pdfPath);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
const buf = fs.readFileSync(pdfPath);
const latin = buf.toString('latin1');

const objects = new Map();
const objRegex = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
let m;
while ((m = objRegex.exec(latin)) !== null) {
  const objNum = m[1];
  const body = m[2];
  const streamIdx = body.indexOf('stream');
  const endStreamIdx = body.lastIndexOf('endstream');
  let raw = null;
  if (streamIdx !== -1 && endStreamIdx !== -1) {
    const objStart = m.index + m[0].indexOf(body);
    let s = objStart + streamIdx + 6;
    if (buf[s] === 0x0d && buf[s + 1] === 0x0a) s += 2;
    else if (buf[s] === 0x0a || buf[s] === 0x0d) s += 1;
    let e = objStart + endStreamIdx;
    while (e > s && (buf[e - 1] === 0x0a || buf[e - 1] === 0x0d)) e--;
    raw = buf.subarray(s, e);
  }
  objects.set(objNum, { body, raw });
}

function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) {
    c ^= b[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function makePng(w, h, colorType, pixels, channels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const stride = w * channels;
  const rawRows = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    rawRows[y * (stride + 1)] = 0;
    pixels.copy(rawRows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rawRows)), chunk('IEND', Buffer.alloc(0))]);
}

let saved = 0;
for (const [objNum, obj] of objects.entries()) {
  if (!obj.raw || !/\/Subtype\s*\/Image\b/.test(obj.body)) continue;
  const w = Number((obj.body.match(/\/Width\s+(\d+)/) || [])[1] || 0);
  const h = Number((obj.body.match(/\/Height\s+(\d+)/) || [])[1] || 0);
  const filter = (obj.body.match(/\/Filter\s*(\[[^\]]+\]|\/\w+)/) || [])[1] || '';
  const cs = (obj.body.match(/\/ColorSpace\s*(\[[^\]]+\]|\/\w+)/) || [])[1] || '';
  const smaskId = (obj.body.match(/\/SMask\s+(\d+)\s+0\s+R/) || [])[1] || null;

  if (filter.includes('DCTDecode')) {
    const file = path.join(outDir, `img_${objNum}_${w}x${h}.jpg`);
    fs.writeFileSync(file, obj.raw);
    saved++;
    console.log('Saved JPG:', path.basename(file));
  } else if (filter.includes('FlateDecode') && w > 0 && h > 0) {
    try {
      const rgb = zlib.inflateSync(obj.raw);
      const isGray = cs.includes('DeviceGray') || cs.includes('CalGray');
      const ch = isGray ? 1 : 3;
      if (rgb.length !== w * h * ch) continue;

      if (!isGray && smaskId && objects.has(smaskId)) {
        try {
          const alpha = zlib.inflateSync(objects.get(smaskId).raw);
          if (alpha.length === w * h) {
            const rgba = Buffer.alloc(w * h * 4);
            for (let i = 0; i < w * h; i++) {
              rgba[i * 4] = rgb[i * 3];
              rgba[i * 4 + 1] = rgb[i * 3 + 1];
              rgba[i * 4 + 2] = rgb[i * 3 + 2];
              rgba[i * 4 + 3] = alpha[i];
            }
            const file = path.join(outDir, `img_${objNum}_${w}x${h}_rgba.png`);
            fs.writeFileSync(file, makePng(w, h, 6, rgba, 4));
            saved++;
            console.log('Saved PNG (transparent):', path.basename(file));
            continue;
          }
        } catch {}
      }

      const file = path.join(outDir, `img_${objNum}_${w}x${h}.png`);
      fs.writeFileSync(file, makePng(w, h, isGray ? 0 : 2, rgb, ch));
      saved++;
      console.log('Saved PNG:', path.basename(file));
    } catch {}
  }
}

console.log(`\nSelesai! ${saved} gambar diekstrak ke: ${outDir}`);
