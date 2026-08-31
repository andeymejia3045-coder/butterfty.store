/**
 * Generates the PWA icons with zero dependencies.
 *
 * The mark is the app's own Life Score ring: a 300° accent arc with a solid
 * centre dot on a near-black rounded square. Drawing it per-pixel with 3×
 * supersampling keeps the edges clean without needing a raster library.
 *
 * Usage: node tools/generate-icons.mjs
 */

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'icons');

const BG = [0x0a, 0x0b, 0x0d];
const ACCENT = [0xff, 0x7a, 0x2f];
const TRACK = [0x25, 0x29, 0x32];

/* ---------------------------------------------------------------- */
/* PNG encoding                                                     */
/* ---------------------------------------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/** RGBA pixel buffer → PNG file buffer. */
function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------------------------------------------------------------- */
/* Drawing                                                          */
/* ---------------------------------------------------------------- */

/** Signed distance to a rounded rectangle centred on the canvas. */
function roundedRectInside(x, y, size, inset, radius) {
  const min = inset;
  const max = size - inset;
  const cx = Math.min(Math.max(x, min + radius), max - radius);
  const cy = Math.min(Math.max(y, min + radius), max - radius);
  if (x >= min + radius && x <= max - radius) return y >= min && y <= max;
  if (y >= min + radius && y <= max - radius) return x >= min && x <= max;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * @param {number} size
 * @param {{ maskable?: boolean }} options
 */
function drawIcon(size, options = {}) {
  const maskable = options.maskable === true;
  const samples = 3;
  const rgba = Buffer.alloc(size * size * 4);

  const center = size / 2;
  // Maskable icons need their content inside a safe circle, so the ring is
  // smaller and the plate covers the whole square.
  const inset = maskable ? 0 : size * 0.045;
  const corner = maskable ? 0 : size * 0.22;
  const ringRadius = size * (maskable ? 0.26 : 0.315);
  const ringThickness = size * (maskable ? 0.075 : 0.09);
  const dotRadius = size * (maskable ? 0.055 : 0.065);

  const startAngle = -90;
  const sweep = 300;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;

          if (!roundedRectInside(px, py, size, inset, corner)) continue;

          let color = BG;
          const dx = px - center;
          const dy = py - center;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist <= dotRadius) {
            color = ACCENT;
          } else if (Math.abs(dist - ringRadius) <= ringThickness / 2) {
            // Angle measured clockwise from 12 o'clock.
            let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
            let rel = angle - startAngle;
            while (rel < 0) rel += 360;
            color = rel <= sweep ? ACCENT : TRACK;
          }

          r += color[0];
          g += color[1];
          b += color[2];
          a += 255;
        }
      }

      const total = samples * samples;
      const index = (y * size + x) * 4;
      if (a === 0) {
        rgba[index] = 0;
        rgba[index + 1] = 0;
        rgba[index + 2] = 0;
        rgba[index + 3] = 0;
      } else {
        // Average over covered samples, then scale alpha by coverage.
        const covered = a / 255;
        rgba[index] = Math.round(r / covered);
        rgba[index + 1] = Math.round(g / covered);
        rgba[index + 2] = Math.round(b / covered);
        rgba[index + 3] = Math.round((a / total) | 0);
      }
    }
  }

  return encodePng(size, size, rgba);
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#0A0B0D"/>
  <circle cx="32" cy="32" r="20" fill="none" stroke="#252932" stroke-width="6"/>
  <circle cx="32" cy="32" r="20" fill="none" stroke="#FF7A2F" stroke-width="6"
    stroke-linecap="round" stroke-dasharray="104.7 125.7" transform="rotate(-90 32 32)"/>
  <circle cx="32" cy="32" r="4.5" fill="#FF7A2F"/>
</svg>
`;

mkdirSync(OUT, { recursive: true });

const targets = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['maskable-512.png', 512, { maskable: true }],
  ['apple-touch-icon.png', 180, { maskable: true }],
];

for (const [name, size, options] of targets) {
  const buffer = drawIcon(size, options);
  writeFileSync(join(OUT, name), buffer);
  console.log(`wrote icons/${name} (${size}×${size}, ${buffer.length} bytes)`);
}

writeFileSync(join(OUT, 'favicon.svg'), FAVICON, 'utf8');
console.log('wrote icons/favicon.svg');
