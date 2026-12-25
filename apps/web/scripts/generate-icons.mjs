// Generates Wasel PWA icons at build time: the "Ribbon Route W" logo
// (Logo 5) rendered analytically in pure Node stdlib, so the repo needs
// no binary PNGs. Source artwork: components/Logo.tsx / app/icon.svg.
// Full-bleed navy background = maskable-safe.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir =
  process.argv[2] ??
  join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const NAVY = [20, 20, 51]; // #141433
const LIME = [184, 230, 46]; // #B8E62E
const CORAL = [255, 107, 74]; // #FF6B4A
const WHITE = [255, 255, 255];

// Logo geometry in the 512x512 viewBox of icon.svg.
const ROUTE = [[78, 158], [156, 372], [248, 196], [330, 372], [404, 196]];
const PIN_TAIL = [[404, 196], [428, 140]];
const PIN = [434, 122];
const STROKE = 56; // ribbon width
const DASH_STROKE = 7;
const DASH_ON = 2, DASH_PERIOD = 28; // stroke-dasharray "2 26", round caps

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

/** Distance from point to segment, plus arc-length position along the
 *  polyline (for the dashed centerline). */
function polylineDist(px, py, points) {
  let best = Infinity, bestArc = 0, arc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (len * len)));
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < best) { best = d; bestArc = arc + t * len; }
    arc += len;
  }
  return { dist: best, arc: bestArc };
}

function sample(x, y) {
  // x, y in 512-space. Returns [r, g, b].
  let color = NAVY;
  const route = polylineDist(x, y, ROUTE);
  if (route.dist <= STROKE / 2) {
    const t = Math.max(0, Math.min(1, x / 512)); // lime -> coral gradient
    color = LIME.map((v, i) => Math.round(v + (CORAL[i] - v) * t));
    // Dashed navy route centerline, 55% opacity.
    const phase = route.arc % DASH_PERIOD;
    if (route.dist <= DASH_STROKE / 2 + 1 && phase <= DASH_ON + DASH_STROKE)
      color = color.map((v, i) => Math.round(NAVY[i] * 0.55 + v * 0.45));
  }
  if (polylineDist(x, y, PIN_TAIL).dist <= STROKE / 2) color = CORAL;
  const pinDist = Math.hypot(x - PIN[0], y - PIN[1]);
  if (pinDist <= 40) color = CORAL;
  if (pinDist <= 17) color = WHITE;
  return color;
}

function renderPng(size) {
  const ss = 3; // supersampling for smooth edges
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const c = sample(((x + (sx + 0.5) / ss) / size) * 512,
                           ((y + (sy + 0.5) / ss) / size) * 512);
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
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
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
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
console.log(`Wasel Ribbon Route W PWA icons written to ${outDir}`);
