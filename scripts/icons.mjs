// Draws the app icons from code (no image editor, no dependencies) and writes them as PNG files.
// Run `node scripts/icons.mjs` after changing the art; the PNGs in icons/ are committed.
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GRID = 64;

const hex = color => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));

// One 64×64 picture: Carl and Donut running out of a glowing doorway.
function paint() {
  const pixels = new Uint8Array(GRID * GRID * 3);
  const set = (x, y, [r, g, b], alpha = 1) => {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
    const at = (y * GRID + x) * 3;
    pixels[at] = Math.round(pixels[at] + (r - pixels[at]) * alpha);
    pixels[at + 1] = Math.round(pixels[at + 1] + (g - pixels[at + 1]) * alpha);
    pixels[at + 2] = Math.round(pixels[at + 2] + (b - pixels[at + 2]) * alpha);
  };
  const rect = (x, y, w, h, color, alpha = 1) => {
    const rgb = hex(color);
    for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) set(px, py, rgb, alpha);
  };
  for (let y = 0; y < GRID; y++) {
    const t = y / (GRID - 1);
    for (let x = 0; x < GRID; x++) set(x, y, [43 - 30 * t, 24 - 10 * t, 66 - 40 * t]);
  }
  // Doorway glow, frame and light.
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const distance = Math.hypot(x - 32, y - 30) / 30;
    if (distance < 1) set(x, y, [255, 190, 90], (1 - distance) ** 2 * .55);
  }
  rect(17, 9, 30, 42, '#3a2b1c'); rect(19, 11, 26, 40, '#ffd166'); rect(21, 13, 22, 38, '#fff0b8');
  rect(19, 11, 26, 2, '#ffe9a8');
  // Floor.
  rect(0, 51, GRID, 13, '#231a2c'); rect(0, 51, GRID, 2, '#d15b91');
  // Carl (the game's runner sprite), feet on the floor line.
  const x = 24, y = 19;
  const body = [
    ['#20191a', 4, 0, 12, 5], ['#20191a', 3, 3, 4, 6],
    ['#c88762', 6, 4, 10, 8], ['#c88762', 13, 9, 5, 3],
    ['#3a2320', 13, 6, 4, 2], ['#3a2320', 15, 10, 3, 2],
    ['#5d272b', 4, 12, 13, 11],
    ['#bc8c4c', 5, 14, 3, 10], ['#bc8c4c', 8, 18, 8, 3],
    ['#c88762', 15, 13, 4, 10], ['#ddd2b6', 14, 21, 6, 3],
    ['#b62f47', 3, 23, 15, 5], ['#f0c36a', 6, 24, 2, 2], ['#f0c36a', 12, 24, 2, 2],
    ['#c88762', 6, 28, 4, 3], ['#c88762', 10, 28, 4, 3],
    ['#dfaa80', 4, 30, 8, 2], ['#dfaa80', 8, 30, 8, 2],
  ];
  for (const [color, dx, dy, w, h] of body) rect(x + dx, y + dy, w, h, color);
  // Donut, riding along.
  const cx = x - 5, cy = y + 7;
  rect(cx, cy, 10, 8, '#f3eee4'); rect(cx, cy - 3, 3, 4, '#f3eee4'); rect(cx + 7, cy - 3, 3, 4, '#f3eee4');
  rect(cx + 2, cy - 5, 6, 2, '#d7ae35'); rect(cx + 3, cy - 7, 2, 2, '#d7ae35'); rect(cx + 6, cy - 7, 2, 2, '#d7ae35');
  rect(cx + 2, cy + 3, 2, 2, '#32243c'); rect(cx + 7, cy + 3, 2, 2, '#32243c'); rect(cx + 5, cy + 6, 2, 1, '#32243c');
  return pixels;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([length, body, sum]);
}

// Scales the picture up with hard pixels. `inset` shrinks the art inside a maskable icon's safe
// zone; `round` cuts transparent corners for the ordinary icon.
function png(pixels, size, { inset = 0, round = 0 } = {}) {
  const rows = Buffer.alloc(size * (size * 4 + 1));
  const background = [pixels[0], pixels[1], pixels[2]];
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    for (let x = 0; x < size; x++) {
      const u = (x / size - inset) / (1 - inset * 2), v = (y / size - inset) / (1 - inset * 2);
      let color = background;
      if (u >= 0 && u < 1 && v >= 0 && v < 1) {
        const at = (Math.floor(v * GRID) * GRID + Math.floor(u * GRID)) * 3;
        color = [pixels[at], pixels[at + 1], pixels[at + 2]];
      }
      const dx = Math.max(round - x, x - (size - 1 - round), 0), dy = Math.max(round - y, y - (size - 1 - round), 0);
      const alpha = Math.max(0, Math.min(1, round - Math.hypot(dx, dy) + .5));
      rows.set([...color, Math.round((round ? alpha : 1) * 255)], row + 1 + x * 4);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const pixels = paint();
await mkdir(join(root, 'icons'), { recursive: true });
await writeFile(join(root, 'icons/icon-192.png'), png(pixels, 192, { round: 40 }));
await writeFile(join(root, 'icons/icon-512.png'), png(pixels, 512, { round: 108 }));
await writeFile(join(root, 'icons/icon-maskable-512.png'), png(pixels, 512, { inset: .1 }));
console.log('Wrote icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png');
