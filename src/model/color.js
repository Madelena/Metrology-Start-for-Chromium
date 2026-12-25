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


// SITE FILL MAKER
// Makes a tile fill from the color a site gives itself, or "" from a light
// gray, which would only turn muddy; a near black is lightened until the tile
// shows against a dark page.
export function siteFill(hex) {
  if (dominantColor([...channels(hex), 255])) return readableFill(hex);
  if (contrastWithWhite(hex) < 4.5) return "";
  let rgb = channels(hex);
  while (contrastWithWhite(fromChannels(rgb)) > 12) rgb = rgb.map((c) => c + (255 - c) * 0.02);
  return fromChannels(rgb);
}


// COLOR GAP MEASURER
// Measures how different two colors look, given as red, green and blue: their
// distance in Oklab, 0 for the same to 1 for black and white.
function colorGap(one, other) {
  const [a, b] = [one, other].map((rgb) => {
    const [r, g, b] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b);
    const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
    const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  });
  return Math.hypot(...a.map((c, i) => c - b[i]));
}


// ICON SURVEYOR
// Surveys a square icon's RGBA pixels `data`: whether too few of them pass
// `seen` for it to be made out, and whether it is a `badge`, a solid shape such
// as a disc that says nothing without the mark inside it.
function surveyIcon(data, seen) {
  const side = Math.sqrt(data.length / 4);
  let solid = 0, clear = 0, left = side, right = 0, top = side, bottom = 0;
  for (let i = 0; i < side * side; i++) {
    const [r, g, b, a] = data.slice(i * 4, i * 4 + 4);
    if (a < 128) continue;
    const x = i % side, y = Math.floor(i / side);
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x + 1), Math.min(top, y), Math.max(bottom, y + 1)];
    solid++;
    if (seen([r, g, b])) clear++;
  }
  // A disc covers 0.79 of the square around it.
  return { lost: solid > 0 && clear < solid * 0.1, badge: solid / ((right - left) * (bottom - top)) > 0.75 };
}


// BLEND REMEDY CHOOSER
// Chooses how to show an icon, as pixels for surveyIcon, on `fill`:
// - "": as it is, since enough of it stands out
// - "glyph": as a plain shape, since its colors blend in
// - "outline": outlined, since as a plain shape it would only be a blob
export function blendRemedy(data, fill) {
  const behind = channels(fill);
  const { lost, badge } = surveyIcon(data, (rgb) => colorGap(rgb, behind) > 0.2);
  return lost ? badge ? "outline" : "glyph" : "";
}


// FAINT GLASS CHECKER
// Checks whether an icon all but vanishes in glass, which makes its dark parts
// see-through, or its bright ones when drawn `dark` on a light tile.
export function faintAsGlass(data, dark) {
  const shows = (least) => ([r, g, b]) => {
    const bright = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return (dark ? 1 - bright : bright) > least;
  };
  const { lost, badge } = surveyIcon(data, shows(0.3));
  // A faint badge still beats a blob, unless next to nothing is left of it.
  return lost && (!badge || surveyIcon(data, shows(0.15)).lost);
}


// EMPTY MARGIN MEASURER
// Measures the clear margins of a square of RGBA pixels, as shares of its side
// from the top clockwise, or null when it has none or is all clear.
export function emptyMargins(data) {
  const side = Math.sqrt(data.length / 4), rows = [], cols = [];
  for (let i = 0; i < side * side; i++) {
    // Fainter pixels are the edge of a shadow.
    if (data[i * 4 + 3] < 24) continue;
    rows.push(Math.floor(i / side));
    cols.push(i % side);
  }
  if (!rows.length) return null;
  const range = (list) => [Math.min(...list), side - 1 - Math.max(...list)];
  const [top, bottom] = range(rows), [left, right] = range(cols);
  return top + right + bottom + left ? [top, right, bottom, left].map((n) => n / side) : null;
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
