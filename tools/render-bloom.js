// =============================================================================
// BLOOM RENDERER
// =============================================================================
// Renders the flower of the Bloom wallpaper to wallpapers/bloom.webp, which
// styles/pages.css colors; run it with `npm run render:bloom` after a change.

import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

// The page the flower is placed on, and how much larger the picture is.
const WIDTH = 1920, HEIGHT = 1080, ZOOM = 4 / 3;
// Each pixel is the average of this many, squared.
const FINE = 2;
// The points across a sheet and up it.
const ACROSS = 120, UP = 44;
// How many directions light comes from, and the size of each one's shadow map.
const LIGHTS = 80, SHADOWS = 1000;

const TURN = Math.PI * 2;



// =============================================================================
// VECTORS
// =============================================================================


// DOT MULTIPLIER
// Multiplies two directions into how much they agree; `at` is where the first
// starts in a longer list.
const dot = (a, b, at = 0) => a[at] * b[0] + a[at + 1] * b[1] + a[at + 2] * b[2];


// CROSS MULTIPLIER
// Multiplies two directions into one at right angles to both.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];


// UNIT MAKER
// Makes a direction one unit long.
const unit = (v) => v.map((n) => n / (Math.hypot(...v) || 1));


// VIEW MAKER
// Makes the right, up and forward directions of a view from `from`.
function view(from) {
  const right = unit(cross([0, 1, 0], from));
  return [right, cross(from, right), from];
}



// =============================================================================
// SHEETS
// =============================================================================
// The flower stands on the origin, with y up and z toward the viewer.


// SHEET MAKER
// Makes a function that finds a point of a curved sheet, from -1 to 1 across it
// and 0 to 1 up it.
// opts:
// - `way`, `wrap`: the direction it stands in, and how far around it goes
// - `far`, `tall`, `curl`: its width, its height, and how much its rim opens
// - `seed`: where its waves start
const sheet = ({ way, wrap, far, tall, curl, seed }) => (across, up) => {
  const aside = Math.sin(across * Math.PI / 2), angle = way + aside * wrap / 2;
  // Its corners are round.
  const high = up * (1 - Math.abs(aside) ** 3.2) ** 0.5;
  const wave = 1 + (0.075 * Math.sin(aside * 4.2 + seed) + 0.03 * Math.sin(aside * 9 + seed * 2)) * high ** 2;
  const out = far * (0.06 + (0.94 - curl) * high ** 0.8 + curl * high ** 6) * wave;
  // The near side is lower, which opens the view inside.
  const y = tall * (high - 0.22 * high ** 7) * (1 - 0.22 * Math.sin(angle)) * (1 + 0.05 * Math.sin(aside * 5 + seed * 3) * high);
  return [Math.cos(angle) * out, y, Math.sin(angle) * out];
};


// RING MAKER
// Makes a ring of petals, each of several sheets, one inside the other.
const ring = ({ petals, layers, start, far, tall, wrap, curl, gap = 13 }) => Array.from({ length: petals * layers }, (_, n) => {
  const i = Math.floor(n / layers), k = n % layers;
  return sheet({
    way: start + i / petals * TURN + k * 0.025, wrap: wrap - k * 0.05, curl, seed: i * 1.9 + k * 0.1,
    far: far * (1 + 0.07 * Math.sin(i * 2.4)) - k * gap + (i % 2) * 22, tall: tall * (1 + 0.07 * Math.sin(i * 1.7 + 1)) + k * 5,
  });
});


// MESH MAKER
// Makes triangles from sheets: their points, the direction each point faces,
// how far up its sheet it is, and the triangles' corners.
function mesh(sheets) {
  const row = UP + 1, each = (ACROSS + 1) * row, count = sheets.length * each, step = 0.004;
  const points = new Float32Array(count * 3), facing = new Float32Array(count * 3), ups = new Float32Array(count);
  const corners = [];
  sheets.forEach((spot, n) => {
    for (let i = 0; i <= ACROSS; i++) for (let k = 0; k <= UP; k++) {
      const across = (i / ACROSS * 2 - 1) * 0.995, up = Math.max(0.02, (k / UP) ** 0.8), at = n * each + i * row + k;
      const before = spot(across - step, up), below = spot(across, up - step);
      points.set(spot(across, up), at * 3);
      facing.set(unit(cross(spot(across + step, up).map((x, j) => x - before[j]), spot(across, up + step).map((x, j) => x - below[j]))), at * 3);
      ups[at] = up;
      if (i < ACROSS && k < UP) corners.push(at, at + row, at + 1, at + row, at + row + 1, at + 1);
    }
  });
  return { count, points, facing, ups, corners: Uint32Array.from(corners) };
}



// =============================================================================
// LIGHT
// =============================================================================


// RASTERIZER
// Rasterizes a mesh as seen from a view, calling `paint` with each pixel that
// is nearer than the last there; returns the depths and the placed points.
// opts:
// - `size`: the width and height
// - `scale`, `origin`: pixels to a unit, and where the origin goes
function rasterize({ count, points, corners }, [right, up, forward], { size: [width, height], scale, origin }, paint) {
  const depth = new Float32Array(width * height).fill(-Infinity);
  const [xs, ys, zs] = [0, 1, 2].map(() => new Float32Array(count));
  for (let i = 0; i < count; i++) {
    xs[i] = origin[0] + dot(points, right, i * 3) * scale;
    ys[i] = origin[1] - dot(points, up, i * 3) * scale;
    zs[i] = dot(points, forward, i * 3);
  }
  for (let t = 0; t < corners.length; t += 3) {
    const a = corners[t], b = corners[t + 1], c = corners[t + 2], ax = xs[a], ay = ys[a];
    const bx = xs[b] - ax, by = ys[b] - ay, cx = xs[c] - ax, cy = ys[c] - ay, area = bx * cy - by * cx;
    if (Math.abs(area) < 1e-9) continue;
    const left = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 0.5)), last = Math.min(width - 1, Math.floor(ax + Math.max(0, bx, cx) - 0.5));
    const top = Math.max(0, Math.ceil(ay + Math.min(0, by, cy) - 0.5)), bottom = Math.min(height - 1, Math.floor(ay + Math.max(0, by, cy) - 0.5));
    for (let y = top; y <= bottom; y++) for (let x = left; x <= last; x++) {
      const px = x + 0.5 - ax, py = y + 0.5 - ay, wb = (px * cy - py * cx) / area, wc = (bx * py - by * px) / area, wa = 1 - wb - wc;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const z = wa * zs[a] + wb * zs[b] + wc * zs[c], at = y * width + x;
      if (z <= depth[at]) continue;
      depth[at] = z;
      paint?.(at, (values, j = 0, n = 1) => wa * values[a * n + j] + wb * values[b * n + j] + wc * values[c * n + j]);
    }
  }
  return { depth, xs, ys, zs };
}


// LIGHTER
// Lights both sides of a mesh from all over the sky, mostly from `key`, with
// shadows; returns the light at each point, for its front and its back.
function light(shape, key) {
  const { count, facing } = shape, front = new Float32Array(count), back = new Float32Array(count);
  let total = 0;
  for (let i = 0; i < LIGHTS; i++) {
    // A golden angle apart, the directions spread evenly.
    const y = 1 - (i + 0.5) / LIGHTS * 1.15, flat = Math.sqrt(1 - y * y), from = [Math.cos(i * 2.39996) * flat, y, Math.sin(i * 2.39996) * flat];
    const strength = 0.3 + 3.2 * Math.max(0, dot(from, key)) ** 7;
    total += strength;
    const { depth, xs, ys, zs } = rasterize(shape, view(from), { size: [SHADOWS, SHADOWS], scale: SHADOWS / 1750, origin: [SHADOWS / 2, SHADOWS / 2 + 160] });
    for (let v = 0; v < count; v++) {
      const met = dot(facing, from, v * 3), at = Math.floor(ys[v]) * SHADOWS + Math.floor(xs[v]);
      // A sheet must not shade itself, which it would where light grazes it.
      const near = zs[v] + 9 - 4 * Math.abs(met);
      const hidden = (depth[at] >= near) + (depth[at + 1] >= near) + (depth[at + SHADOWS] >= near) + (depth[at + SHADOWS + 1] >= near);
      const seen = (1 - hidden / 4) * strength;
      // Some light shines through a sheet.
      front[v] += seen * (met > 0 ? met : -0.22 * met);
      back[v] += seen * (met < 0 ? -met : 0.22 * met);
    }
  }
  return [front, back].map((side) => side.map((n) => n / total));
}


// FLOWER RENDERER
// Renders the flower, and returns its width, height, and the brightness and
// opacity of each pixel.
function render() {
  const shape = mesh([
    { petals: 5, layers: 5, start: -1.4, far: 610, tall: 500, wrap: 1.95, curl: 0.42 },
    { petals: 5, layers: 4, start: -0.8, far: 450, tall: 610, wrap: 1.9, curl: 0.38 },
    { petals: 4, layers: 4, start: -1.7, far: 300, tall: 670, wrap: 2.2, curl: 0.34 },
    { petals: 3, layers: 3, start: -0.9, far: 180, tall: 690, wrap: 2.7, curl: 0.3, gap: 11 },
    { petals: 2, layers: 3, start: -0.5, far: 95, tall: 680, wrap: 4, curl: 0.25, gap: 9 },
  ].flatMap(ring));
  const [front, back] = light(shape, unit([-0.62, 0.62, 0.42])), eye = unit([0, Math.sin(0.55), Math.cos(0.55)]);
  const scale = ZOOM * FINE, width = WIDTH * ZOOM, height = HEIGHT * ZOOM, wide = width * FINE;
  const bright = new Float32Array(wide * height * FINE), solid = new Uint8Array(bright.length);
  rasterize(shape, view(eye), { size: [wide, height * FINE], scale, origin: [1090 * scale, 975 * scale] }, (at, blend) => {
    const toward = [0, 1, 2].map((j) => blend(shape.facing, j, 3)), side = dot(toward, eye) > 0 ? front : back;
    // Rims catch a little more light.
    const lit = blend(side) + 0.2 * Math.max(0, blend(shape.ups) * 10 - 9) ** 4;
    bright[at] = Math.min(1, lit * 1.35) ** 1.4;
    solid[at] = 1;
  });
  const pixels = Array.from({ length: width * height }, (_, i) => {
    let sum = 0, covered = 0;
    for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) {
      const at = (Math.floor(i / width) * FINE + y) * wide + (i % width) * FINE + x;
      sum += bright[at];
      covered += solid[at];
    }
    return [covered ? Math.round(sum / covered * 255) : 0, Math.round(covered / FINE ** 2 * 255)];
  });
  return { width, height, pixels: Buffer.from(pixels.flat()) };
}


// WEBP WRITER
// Writes the picture, using a browser's own encoder.
async function save({ width, height, pixels }, file) {
  const browser = await chromium.launch({ channel: "chromium" }), page = await browser.newPage();
  const url = await page.evaluate(([width, height, text]) => {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width, height });
    const context = canvas.getContext("2d"), picture = context.createImageData(width, height), bytes = Uint8Array.fromBase64(text);
    for (let i = 0; i < width * height; i++) picture.data.set([bytes[i * 2], bytes[i * 2], bytes[i * 2], bytes[i * 2 + 1]], i * 4);
    context.putImageData(picture, 0, 0);
    return canvas.toDataURL("image/webp", 0.92);
  }, [width, height, pixels.toString("base64")]);
  await browser.close();
  writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
}

const folder = new URL("../wallpapers/", import.meta.url);
mkdirSync(folder, { recursive: true });
await save(render(), new URL("bloom.webp", folder));
