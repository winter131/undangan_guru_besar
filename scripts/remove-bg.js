/**
 * Menghapus background putih pada PNG di public/img/ menggunakan
 * BFS flood-fill dari tepi gambar + soft anti-alias edge feathering.
 * File asli otomatis di-backup ke public/img/backup/.
 *
 * Jalankan: node scripts/remove-bg.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const IMG_DIR = path.resolve(__dirname, '../public/img');
const BACKUP_DIR = path.join(IMG_DIR, 'backup');

/* ---------- Pure-Node PNG Decoder (8-bit RGB / RGBA / Grayscale) ---------- */
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Bukan file PNG valid');
  }

  let offset = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idatChunks = [];
  let palette = null;
  let trns = null;

  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Format PNG tidak didukung (bitDepth=${bitDepth}, interlace=${interlace})`);
  }

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = channelsMap[colorType];
  if (!bpp) throw new Error(`ColorType PNG tidak didukung: ${colorType}`);

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[inPos++];
      const a = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const b = y > 0 ? recon[rowStart - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[rowStart - stride + x - bpp] : 0;

      let val = byte;
      if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(a, b, c)) & 0xff;
      recon[rowStart + x] = val;
    }
  }

  // Convert to RGBA
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (colorType === 6) {
      rgba[i * 4] = recon[i * 4];
      rgba[i * 4 + 1] = recon[i * 4 + 1];
      rgba[i * 4 + 2] = recon[i * 4 + 2];
      rgba[i * 4 + 3] = recon[i * 4 + 3];
    } else if (colorType === 2) {
      rgba[i * 4] = recon[i * 3];
      rgba[i * 4 + 1] = recon[i * 3 + 1];
      rgba[i * 4 + 2] = recon[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    } else if (colorType === 3 && palette) {
      const idx = recon[i];
      rgba[i * 4] = palette[idx * 3];
      rgba[i * 4 + 1] = palette[idx * 3 + 1];
      rgba[i * 4 + 2] = palette[idx * 3 + 2];
      rgba[i * 4 + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (colorType === 4) {
      const g = recon[i * 2];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = recon[i * 2 + 1];
    } else if (colorType === 0) {
      const g = recon[i];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
  }

  return { width, height, rgba };
}

/* ---------- Pure-Node PNG Encoder (RGBA) ---------- */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

/* ---------- Edge Flood-Fill White Background Removal ---------- */
function isNearWhite(r, g, b, a, threshold) {
  if (a < 20) return true;
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  return min >= threshold && (max - min) <= 28;
}

function removeWhiteBg(width, height, rgba, threshold = 232) {
  const total = width * height;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0, tail = 0;

  function tryPush(idx) {
    if (visited[idx]) return;
    const p = idx * 4;
    if (isNearWhite(rgba[p], rgba[p + 1], rgba[p + 2], rgba[p + 3], threshold)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  }

  // Seed from all 4 borders
  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  // BFS flood-fill connected white background
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) tryPush(idx - 1);
    if (x < width - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - width);
    if (y < height - 1) tryPush(idx + width);
  }

  let removed = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      rgba[i * 4 + 3] = 0;
      removed++;
    }
  }

  // 2-pass soft feathering for anti-aliased whitish edge pixels touching background
  for (let pass = 0; pass < 2; pass++) {
    const edgeAlpha = new Map();
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        const p = idx * 4;
        const a = rgba[p + 3];
        if (a === 0) continue;

        const touchesTransparent =
          rgba[(idx - 1) * 4 + 3] === 0 ||
          rgba[(idx + 1) * 4 + 3] === 0 ||
          rgba[(idx - width) * 4 + 3] === 0 ||
          rgba[(idx + width) * 4 + 3] === 0;

        if (!touchesTransparent) continue;

        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);

        if (lum > 205 && sat < 45) {
          const factor = Math.max(0, Math.min(1, (242 - lum) / 42));
          edgeAlpha.set(idx, Math.round(a * factor));
        }
      }
    }
    for (const [idx, newA] of edgeAlpha.entries()) {
      rgba[idx * 4 + 3] = newA;
    }
  }

  return removed;
}

/* ---------- Run on all PNGs in public/img/ ---------- */
fs.mkdirSync(BACKUP_DIR, { recursive: true });
const files = fs.readdirSync(IMG_DIR).filter((f) => f.toLowerCase().endsWith('.png'));

if (!files.length) {
  console.log('Tidak ada file PNG di', IMG_DIR);
  process.exit(0);
}

for (const file of files) {
  const fullPath = path.join(IMG_DIR, file);
  const backupPath = path.join(BACKUP_DIR, file);

  // Backup original once (never overwrite existing backup)
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(fullPath, backupPath);
  }

  try {
    const buf = fs.readFileSync(backupPath);
    const { width, height, rgba } = decodePng(buf);

    // Check if corners already transparent
    const corners = [0, width - 1, (height - 1) * width, width * height - 1];
    const alreadyTransparent = corners.every((idx) => rgba[idx * 4 + 3] < 20);
    if (alreadyTransparent) {
      console.log(`[SKIP] ${file} (${width}x${height}) — sudah transparan`);
      continue;
    }

    const removed = removeWhiteBg(width, height, rgba, 232);
    const pct = ((removed / (width * height)) * 100).toFixed(1);
    const outBuf = encodePng(width, height, rgba);
    fs.writeFileSync(fullPath, outBuf);
    console.log(`[OK]   ${file} (${width}x${height}) — ${pct}% background putih dihapus`);
  } catch (err) {
    console.error(`[ERR]  ${file}: ${err.message}`);
  }
}

console.log('\nSelesai! Refresh browser (Ctrl+F5) untuk melihat hasilnya.');
console.log('File asli tersimpan aman di:', BACKUP_DIR);
