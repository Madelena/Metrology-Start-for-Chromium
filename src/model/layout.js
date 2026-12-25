// =============================================================================
// LAYOUT
// =============================================================================
// The layout's shape: its defaults, and reading and writing layout.json, which
// shares Metrology Start's keys.

import { hexColor } from "./color.js";
import { calendarUrl, webUrl } from "./links.js";
import { isPlaced, MOST_COLUMNS } from "./arrange.js";

export const SIZE = { small: 0, medium: 1, wide: 2, large: 3 };
export const SIZE_NAMES = ["small", "medium", "wide", "large"];
export const SHADE_EFFECTS = ["darken", "gradient", "accent", "blur"];
const DEFAULT_ACCENT = "#0078d4";

const SHADE_STRENGTHS = { darken: 45, gradient: 50, accent: 45, blur: 50 };
const FEED_LOOK = { showPicture: true, showDescription: false, headlineLines: 0 };

// Each layout option's allowed values, the default first.
const CHOICES = {
  theme: ["automatic", "light", "dark"],
  tileStyle: ["metro", "fluent"],
  scroll: ["horizontal", "vertical"],
  background: ["flat", "picture", "acrylic"],
  liveTileAnimation: ["slide", "flip"],
  iconStyle: ["color", "glass"],
  searchPosition: ["right", "center", "left"],
};

// Each tile option's allowed values, the default first.
const TILE_CHOICES = {
  iconSize: ["default", "large", "fit"],
  iconFace: ["auto", "always", "never"],
  units: ["automatic", "celsius", "fahrenheit"],
};

const FLAGS = { siteColors: true, backgroundShade: true, tileBlur: false, tileBackplate: false };

// The kinds of tile, by the prefix of their id. A notice stands in for the
// tiles of an automatic group that has none, and is never saved.
const KINDS = ["url", "rss", "calendar", "weather", "clock", "notice"];

// The live keys an automatic group can be filled from.
const GROUP_SOURCE = /^(topsites:|recent:|bookmarks:\w*)$/;

export const TILE_COUNTS = [4, 6, 8, 12, 16, 20];
const DEFAULT_COUNT = 8;

// The backgrounds that src/view/wallpapers.js draws, the default first.
export const WALLPAPERS = ["ribbons", "ridges", "garden", "facets", "orbits", "willow", "cute", "cityscape", "aurora"];

let nextKey = 1;


// KEY MAKER
// Makes a key that tells one tile or group from another while the page is open.
function newKey() {
  return "k" + nextKey++;
}


// CHOICE PICKER
// Picks `value` when `choices` has it, else the first of them.
function pick(choices, value) {
  return choices.includes(value) ? value : choices[0];
}


// NUMBER CLAMPER
// Clamps `value` to a whole number from `min` to `max`, or gives `fallback`
// when it is not a number.
export function clamp(value, min, max, fallback = min) {
  const n = Math.round(Number(value));
  return value == null || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
}


// TEXT CLEANER
// Cleans a saved name: a string, trimmed and at most `max` characters.
function cleanText(value, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}


// PICTURE CLEANER
// Cleans a picture's address: "image:" and a key in src/model/store.js, or a
// web URL; "" for a file path, which a web page cannot read.
function cleanPicture(value) {
  const text = cleanText(value, 4000);
  return /^image:[\w-]+$/.test(text) ? text : webUrl(/^https?:/i.test(text) ? text : "");
}


// BACKGROUND PICTURE CLEANER
// Cleans the background picture: "wallpaper:" and a name, "bing:" for its daily
// picture, or a picture's address.
function cleanBackground(value) {
  const known = ["bing:", ...WALLPAPERS.map((name) => "wallpaper:" + name)];
  return known.includes(value) ? value : cleanPicture(value);
}


// COLOR CHOICE CLEANER
// Cleans a color setting to "auto", "accent" or "#rrggbb".
function cleanColor(value) {
  return value === "accent" ? value : hexColor(value) || "auto";
}



// =============================================================================
// TILES
// =============================================================================
// A tile's id says what it is; the rest is how it looks.


// TILE KIND READER
// Reads what a tile is from its id, or "" for a kind this extension lacks.
export function tileKind(tile) {
  const prefix = String(tile.id).split(":", 1)[0];
  return String(tile.id).includes(":") && KINDS.includes(prefix) ? prefix : "";
}


// TILE TARGET READER
// Reads what follows the prefix in a tile's id: a URL, folder, place or zone.
export function tileTarget(tile) {
  return tile.id.slice(tile.id.indexOf(":") + 1);
}


// TILE MAKER
// Makes a new tile, not yet placed, with every option it leaves out at its
// default.
export function newTile(id, options = {}) {
  return readTile({ id, size: SIZE.medium, ...options });
}


// FEED LOOK READER
// Reads how a feed's headlines show, filling in the defaults.
function readFeedLook(raw = {}) {
  return {
    showPicture: raw?.showPicture ?? FEED_LOOK.showPicture,
    showDescription: raw?.showDescription ?? FEED_LOOK.showDescription,
    headlineLines: clamp(raw?.headlineLines, 0, 6),
  };
}


// FEED READER
// Reads one added source, or null when its URL is neither a feed's nor, after
// "ics:", a calendar's.
function readFeed(raw) {
  const text = String(raw?.url ?? "");
  const url = text.startsWith("ics:")
    ? calendarUrl(text.slice(4)) && "ics:" + calendarUrl(text.slice(4))
    : webUrl(text);
  return url ? { url, on: raw.on !== false, ...readFeedLook(raw) } : null;
}


// SHADE READER
// Reads a tile's Custom shade, or null for Auto.
function readShade(raw) {
  if (!raw || typeof raw !== "object") return null;
  const shade = { on: SHADE_EFFECTS.filter((e) => raw.on?.includes?.(e)) };
  for (const e of SHADE_EFFECTS) shade[e] = clamp(raw[e], 0, 100, SHADE_STRENGTHS[e]);
  return shade;
}


// CUSTOM SHADE MAKER
// Makes the shade a tile starts with on turning Custom.
export function newShade() {
  return readShade({ on: ["darken"] });
}


// TILE ID READER
// Reads a tile's id with its target checked, "" when nothing can show it.
function readTileId(raw) {
  const id = String(raw.id ?? "");
  const kind = tileKind({ id });
  const target = id.slice(id.indexOf(":") + 1);
  if (kind === "url" || kind === "rss") return webUrl(target) && `${kind}:${webUrl(target)}`;
  if (kind === "weather") {
    const place = target.split(",").map(Number);
    const valid = place.length === 2 && Math.abs(place[0]) <= 90 && Math.abs(place[1]) <= 180;
    return valid ? `weather:${place.join(",")}` : "weather:";
  }
  if (kind === "clock") return `clock:${isZone(target) ? target : ""}`;
  return kind && kind !== "notice" ? `${kind}:` : "";
}


// TIME ZONE CHECKER
// Checks whether the browser knows a time zone by this name.
export function isZone(name) {
  try {
    return Boolean(name && new Intl.DateTimeFormat("en", { timeZone: name }));
  } catch {
    return false;
  }
}


// TILE READER
// Reads a tile from layout.json, clamping every value, or null when this
// extension has no such kind of tile.
function readTile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const feeds = Array.isArray(raw.feeds) ? raw.feeds.map(readFeed).filter(Boolean) : [];
  let source = raw;
  // Metrology Start keeps a calendar tile's link in its id, but here a calendar
  // tile holds any number of them.
  if (String(raw.id).startsWith("rss:ics:")) {
    const feed = readFeed({ url: raw.id.slice(4) });
    if (!feed) return null;
    if (!feeds.some((f) => f.url === feed.url)) feeds.unshift(feed);
    source = { ...raw, id: "calendar:" };
  }
  const id = readTileId(source);
  if (!id) return null;
  const tile = {
    key: newKey(),
    id,
    // Set by fillGroup in src/model/edit.js, and never saved.
    auto: false,
    session: null,
    size: clamp(raw.size, 0, 3, SIZE.medium),
    row: clamp(raw.row, -1, 9999, -1),
    col: clamp(raw.col, -1, 7, -1),
    live: raw.live !== false,
    label: cleanText(raw.label),
    showName: raw.showName !== false,
    image: cleanPicture(raw.image),
    siteName: cleanText(raw.siteName),
    siteIcon: cleanPicture(raw.siteIcon),
    siteColor: hexColor(raw.siteColor),
    color: raw.color === "site" ? "site" : cleanColor(raw.color),
    shade: readShade(raw.shade),
    opensSite: raw.opensSite === true,
    feedLook: readFeedLook(raw.feedLook),
    feeds,
    place: cleanText(raw.place),
    link: webUrl(raw.link),
  };
  for (const [key, choices] of Object.entries(TILE_CHOICES)) tile[key] = pick(choices, raw[key]);
  // One coordinate alone places nothing.
  if (!isPlaced(tile)) tile.row = tile.col = -1;
  return tile;
}


// DIFFERENCE KEEPER
// Keeps the keys of `value` that differ from `defaults`.
function differing(value, defaults) {
  return Object.fromEntries(
    Object.keys(defaults).filter((k) => value[k] !== defaults[k]).map((k) => [k, value[k]]));
}


// TILE WRITER
// Writes a tile for layout.json, leaving out options at their defaults.
function writeTile(tile) {
  const json = { id: tile.id, size: tile.size, live: tile.live };
  if (isPlaced(tile)) Object.assign(json, { row: tile.row, col: tile.col });
  for (const key of ["label", "image", "siteName", "siteIcon", "siteColor", "place", "link"]) {
    if (tile[key]) json[key] = tile[key];
  }
  if (!tile.showName) json.showName = false;
  if (tile.opensSite) json.opensSite = true;
  if (tile.color !== "auto") json.color = tile.color;
  for (const [key, choices] of Object.entries(TILE_CHOICES)) {
    if (tile[key] !== choices[0]) json[key] = tile[key];
  }
  if (tile.shade) json.shade = tile.shade;
  const look = differing(tile.feedLook, FEED_LOOK);
  if (Object.keys(look).length) json.feedLook = look;
  if (tile.feeds.length) {
    json.feeds = tile.feeds.map((f) => ({ url: f.url, on: f.on, ...differing(f, FEED_LOOK) }));
  }
  return json;
}



// =============================================================================
// THE WHOLE LAYOUT
// =============================================================================


// GROUP MAKER
// Makes a group.
// opts:
// - `source`: the live key that fills it with tiles, default "" for none
// - `count`, `size`: how many tiles that adds at most, and their size
// - `hidden`: the URLs of those someone has removed
export function newGroup(tiles = [], column = 0, name = "", opts = {}) {
  return { key: newKey(), name, column, tiles, source: "", count: DEFAULT_COUNT, size: SIZE.medium, hidden: [], ...opts };
}


// GROUP READER
// Reads a saved group; the tiles that once listed most visited sites, bookmarks
// or closed tabs each become an automatic group after it.
function readGroup(raw) {
  const saved = Array.isArray(raw?.tiles) ? raw.tiles : [];
  const lists = saved.filter((tile) => GROUP_SOURCE.test(tile?.id));
  const tiles = saved.filter((tile) => !lists.includes(tile)).map(readTile).filter(Boolean);
  const column = clamp(raw?.column, 0, MOST_COLUMNS - 1), name = cleanText(raw?.name);
  const group = newGroup(tiles, column, name, {
    source: GROUP_SOURCE.test(raw?.source) ? raw.source : "",
    count: TILE_COUNTS.includes(raw?.count) ? raw.count : DEFAULT_COUNT,
    size: clamp(raw?.size, 0, 3, SIZE.medium),
    hidden: (Array.isArray(raw?.hidden) ? raw.hidden : []).map(webUrl).filter(Boolean),
  });
  const alone = saved.length === 1 ? name : "";
  const groups = lists.map((tile) => newGroup([], column, cleanText(tile.label) || alone, { source: tile.id }));
  return { groups: [group, ...groups].filter(isKept), skipped: saved.length - lists.length - tiles.length };
}


// GROUP KEEPER
// Tells whether a group stays: one with tiles, or that fills itself.
export const isKept = (group) => Boolean(group.source || group.tiles.length);


// GROUP WRITER
// Writes a group for layout.json, without the tiles that fill it by themselves.
function writeGroup(group) {
  const json = { name: group.name, column: group.column };
  if (group.source) {
    Object.assign(json, { source: group.source, count: group.count, size: group.size });
    if (group.hidden.length) json.hidden = group.hidden;
  }
  return { ...json, tiles: group.tiles.filter((tile) => !tile.auto).map(writeTile) };
}


// LAYOUT READER
// Reads layout.json, from here or from Metrology Start, clamping every value;
// returns the layout and how many tiles it had to skip.
export function readLayout(raw) {
  const json = raw && typeof raw === "object" ? raw : {};
  const read = (Array.isArray(json.groups) ? json.groups : []).map(readGroup);
  const layout = {
    version: 1,
    columns: clamp(json.columns, 1, MOST_COLUMNS, 3),
    cells: json.cells === 8 ? 8 : 6,
    accent: hexColor(json.accent) || DEFAULT_ACCENT,
    backgroundColor: cleanColor(json.backgroundColor),
    backgroundPicture: cleanBackground(json.backgroundPicture),
    title: cleanText(json.title, 60),
    groups: read.flatMap((found) => found.groups),
  };
  for (const [key, choices] of Object.entries(CHOICES)) layout[key] = pick(choices, json[key]);
  for (const [key, value] of Object.entries(FLAGS)) {
    layout[key] = typeof json[key] === "boolean" ? json[key] : value;
  }
  return { layout, skipped: read.reduce((sum, found) => sum + found.skipped, 0) };
}


// LAYOUT WRITER
// Writes a layout as layout.json holds it, without keys or empty groups.
export function writeLayout(layout) {
  const json = { version: 1, columns: layout.columns, cells: layout.cells };
  for (const key of Object.keys(CHOICES)) json[key] = layout[key];
  json.accent = layout.accent;
  if (layout.backgroundColor !== "auto") json.backgroundColor = layout.backgroundColor;
  if (layout.title) json.title = layout.title;
  if (layout.backgroundPicture) json.backgroundPicture = layout.backgroundPicture;
  Object.assign(json, differing(layout, FLAGS));
  json.groups = layout.groups.filter(isKept).map(writeGroup);
  return json;
}


// FIRST LAYOUT MAKER
// Makes the layout a new install starts with, which needs no network until a
// place or feed is chosen; `name` is its first group's.
export function firstLayout(name = "") {
  return readLayout({
    background: "picture",
    backgroundPicture: "wallpaper:" + WALLPAPERS[0],
    groups: [
      { name, column: 0, tiles: [
        { id: "calendar:", size: SIZE.wide, row: 0, col: 0 },
        { id: "weather:", size: SIZE.wide, row: 2, col: 0 },
        { id: "clock:", size: SIZE.medium, row: 0, col: 4 },
      ] },
      { column: 1, source: "topsites:" },
      { column: 1, source: "bookmarks:" },
      { column: 2, source: "recent:", count: 4, size: SIZE.wide },
    ],
  }).layout;
}
