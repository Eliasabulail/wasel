// Generates Wasel PWA icons at build time (navy/lime/coral). Pure Node stdlib.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir =
  process.argv[2] ??
  join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const BG = [20, 20, 51]; // navy #141433
const BLUSH = [184, 230, 46]; // lime #B8E62E
const SAGE = [255, 107, 74]; // coral #FF6B4A
const CREAM = [244, 243, 250];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function renderPng(size) {
  // 4x supersampling for smooth circle edges.
  const ss = 4;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = ((x + (sx + 0.5) / ss) / size) * 2 - 1;
          const ny = ((y + (sy + 0.5) / ss) / size) * 2 - 1;
          const head = Math.hypot(nx, ny - 0.08);
          const earL = Math.hypot(nx + 0.52, ny + 0.48);
          const earR = Math.hypot(nx - 0.52, ny + 0.48);
          const nose = Math.hypot(nx, ny - 0.22);
          let color = BG;
          if (earL < 0.3 || earR < 0.3) color = BLUSH;
          if (earL < 0.16 || earR < 0.16) color = CREAM;
          if (head < 0.68) color = BLUSH;
          if (head < 0.5) color = CREAM;
          if (nose < 0.14) color = SAGE;
          acc[0] += color[0];
          acc[1] += color[1];
          acc[2] += color[2];
        }
      }
      const i = 1 + x * 4;
      row[i] = Math.round(acc[0] / (ss * ss));
      row[i + 1] = Math.round(acc[1] / (ss * ss));
      row[i + 2] = Math.round(acc[2] / (ss * ss));
      row[i + 3] = 255;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(join(outDir, `icon-${size}.png`), renderPng(size));
}
console.log(`Wasel PWA icons written to ${outDir}`);
