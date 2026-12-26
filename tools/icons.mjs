// Original geometric camera lens + acoustic wave icon for mic-cam-check.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function blend(bg, fg, alpha) {
  const a = clamp(alpha);
  return [
    Math.round(bg[0] * (1 - a) + fg[0] * a),
    Math.round(bg[1] * (1 - a) + fg[1] * a),
    Math.round(bg[2] * (1 - a) + fg[2] * a)
  ];
}

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const mx = Math.max(qx, 0);
  const my = Math.max(qy, 0);
  return Math.hypot(mx, my) + Math.min(Math.max(qx, qy), 0) - r;
}

mkdirSync('icons', { recursive: true });

const bgTop = [27, 83, 72];      // #1b5348
const bgBot = [20, 62, 54];      // #143e36
const cream = [246, 245, 240];   // #f6f5f0
const sage = [166, 212, 198];    // #a6d4c6
const dotAmber = [232, 178, 92]; // #e8b25c

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1.4 / n;

  for (let y = 0; y < n; y++) {
    const ny = (y + 0.5) / n;
    const rowBg = [
      Math.round(bgTop[0] * (1 - ny) + bgBot[0] * ny),
      Math.round(bgTop[1] * (1 - ny) + bgBot[1] * ny),
      Math.round(bgTop[2] * (1 - ny) + bgBot[2] * ny)
    ];

    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      let col = rowBg;

      // Subtle inner precision hairline frame
      const frame = Math.abs(sdfRoundRect(nx, ny, 0.5, 0.5, 0.39, 0.39, 0.14)) - 0.011;
      const frameMask = 1 - smoothstep(-aa, aa, frame);
      col = blend(col, sage, frameMask * 0.28);

      // Camera outer lens ring (shifted slightly upward for wave bars below)
      const lensCy = 0.43;
      const dLens = Math.hypot(nx - 0.5, ny - lensCy);
      const outerRing = Math.abs(dLens - 0.19) - 0.032;
      col = blend(col, cream, 1 - smoothstep(-aa, aa, outerRing));

      // Inner aperture dot
      const innerDot = dLens - 0.072;
      col = blend(col, sage, 1 - smoothstep(-aa, aa, innerDot));

      // Tiny specular highlight inside aperture
      const spec = Math.hypot(nx - 0.472, ny - (lensCy - 0.028)) - 0.022;
      col = blend(col, cream, (1 - smoothstep(-aa, aa, spec)) * 0.9);

      // Subtle status tally dot at upper-right of lens
      const tally = Math.hypot(nx - 0.71, ny - 0.27) - 0.026;
      col = blend(col, dotAmber, 1 - smoothstep(-aa, aa, tally));

      // Minimal 5-bar acoustic waveform along the lower section
      const bars = [
        { cx: 0.32, hh: 0.028 },
        { cx: 0.41, hh: 0.056 },
        { cx: 0.50, hh: 0.074 },
        { cx: 0.59, hh: 0.048 },
        { cx: 0.68, hh: 0.026 }
      ];
      for (const bar of bars) {
        const dBar = sdfRoundRect(nx, ny, bar.cx, 0.745, 0.022, bar.hh, 0.022);
        col = blend(col, cream, 1 - smoothstep(-aa, aa, dBar));
      }

      const idx = y * (n * 3 + 1) + 1 + x * 3;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
