// =============================================================================
// COLOR
// =============================================================================
// Color arithmetic for tile fills: reading, darkening and finding a site's own.


// The Metro palette offered for Accent color and Tile color.
export const PALETTE = [
  "#0078d4", "#1ba1e2", "#00aba9", "#008a00", "#60a917", "#a4c400", "#e3c800",
  "#f0a30a", "#fa6800", "#e51400", "#a20025", "#d80073", "#f472d0", "#aa00ff",
  "#6a00ff", "#0050ef", "#825a2c", "#6d8764", "#647687", "#76608a",
];


// HEX COLOR READER
// Reads "#rgb" or "#rrggbb" as lower-case "#rrggbb", or "" when it is neither.
export function hexColor(text) {
  const hex = String(text ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/.test(hex)) return "#" + [...hex.slice(1)].map((c) => c + c).join("");
  return "";
}


// CHANNEL SPLITTER
// Splits "#rrggbb" into its red, green and blue, 0 to 255.
export function channels(hex) {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}


// CHANNEL JOINER
// Joins red, green and blue into "#rrggbb".
export function fromChannels(rgb) {
  return "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
}


// WHITE CONTRAST MEASURER
// Measures the WCAG contrast ratio of white text on `hex`, 1 to 21.
export function contrastWithWhite(hex) {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}


// READABLE FILL DARKENER
// Darkens `hex` just until white text on it reaches a contrast of 4.5.
export function readableFill(hex) {
  let rgb = channels(hex);
  while (contrastWithWhite(fromChannels(rgb)) < 4.5) rgb = rgb.map((c) => c * 0.95);
  return fromChannels(rgb);
}


// DOMINANT COLOR FINDER
// Finds the most common strong color in RGBA pixels `data`, as "#rrggbb", or
// "" when the picture is only black, white, gray or clear.
export function dominantColor(data) {
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (a < 128 || max < 40 || max - min < 40) continue;
    const key = (r >> 4) << 8 | (g >> 4) << 4 | b >> 4;
    const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] };
    bucket.count++;
    [r, g, b].forEach((c, n) => (bucket.sum[n] += c));
    buckets.set(key, bucket);
  }
  let best = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }
  // A few stray pixels, such as an antialiased edge, are not a site's color.
  if (!best || best.count < data.length / 4 / 50) return "";
  return fromChannels(best.sum.map((c) => c / best.count));
}
