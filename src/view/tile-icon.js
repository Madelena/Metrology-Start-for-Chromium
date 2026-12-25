// =============================================================================
// TILE ICON
// =============================================================================
// Finds the picture or drawing that stands for a tile, and the names of tiles
// and groups.

import { zoneCity } from "../live/clock.js";
import { liveEntry } from "../live/scheduler.js";
import { browserIconUrl, drawPicture, siteFallbackName } from "../live/site.js";
import { iconKey, ownKey } from "../live/sources.js";
import { blendRemedy, contrastWithWhite, emptyMargins, faintAsGlass } from "../model/color.js";
import { tileKind, tileTarget } from "../model/layout.js";
import { pictureUrl, readLive } from "../model/store.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { glyph } from "./glyphs.js";
import { icon } from "./icons.js";
import { iconLook } from "./look.js";

const DRAWN = { calendar: "calendar", weather: "partlyDay", clock: "clock" };
const GROUP_ICONS = { topsites: "star", bookmarks: "folder", recent: "history" };

const browserIcons = new Map();
const sharpIcons = new WeakMap();
const iconPixels = new Map();


// OWN NAME FINDER
// Finds the name a tile has when its Name is left blank.
export function ownName(tile) {
  const kind = tileKind(tile), target = tileTarget(tile);
  const found = kind === "rss" && liveEntry(ownKey(tile)).data?.title;
  if (kind === "url") {
    const name = tile.siteName || siteFallbackName(target);
    return tile.session?.tabs > 1 ? t("windowOfTabs", name, tile.session.tabs - 1) : name;
  }
  if (kind === "rss") return found || tile.siteName || siteFallbackName(target);
  if (kind === "weather") return tile.place || t("kind_weather");
  if (kind === "clock") return target ? zoneCity(target) : t("localTime");
  // A notice's only name is the text on its face.
  return kind === "notice" ? "" : t("kind_" + kind);
}


// TILE NAMER
// Names a tile as it shows on screen.
export const tileName = (tile) => tile.label || ownName(tile);


// GROUP NAMER
// Names a group as it shows on screen: by its name, or by what fills it.
export function groupName({ name, source }) {
  const kind = source.split(":", 1)[0];
  return name || (kind === "bookmarks" && liveEntry(source).data?.title) || (kind ? t("kind_" + kind) : "");
}


// GROUP ICON FINDER
// Finds the icon for what fills a group, a drawn one where there are no glyphs,
// or null when nothing fills it.
export function groupIcon({ source }) {
  const kind = source.split(":", 1)[0];
  return GROUP_ICONS[kind] ? glyph(kind) ?? icon(GROUP_ICONS[kind]) : null;
}


// THE TILE ICON MAKER
// Makes a tile's icon: its custom one, its site's, the browser's, or its first
// letter, which fills in when the picture has been read; `look` is from
// iconLook.
export function tileIcon(tile, look = iconLook(tile)) {
  const kind = tileKind(tile);
  const box = el("span", { class: "tile-icon", "aria-hidden": "true" });
  if (DRAWN[kind] && !tile.image) {
    box.append(icon(DRAWN[kind]));
  } else {
    iconSource(tile).then(async (src) => {
      const pixels = src && await readPixels(src), shown = src && iconClass(pixels, look);
      const margins = pixels && emptyMargins(pixels), trim = margins && `inset(${margins.map((share) => `${(share * 100).toFixed(2)}%`).join(" ")})`;
      const letter = () => el("span", { class: "letter", text: [...tileName(tile)][0]?.toUpperCase() ?? "" });
      box.replaceChildren(src
        ? el("img", { src, alt: "", draggable: false, class: shown, style: trim ? { "--trim": trim } : {}, onerror: () => box.replaceChildren(letter()) })
        : letter());
    });
  }
  return box;
}


// ICON SOURCE FINDER
// Finds a URL for a tile's picture, falling back to the icon read from its
// site, the browser's small one, and then "".
async function iconSource(tile) {
  const address = tile.image || tile.siteIcon, page = tileTarget(tile);
  const kept = address && await pictureUrl(address);
  if (kept || !/^https?:/.test(page)) return kept;
  const key = iconKey(tile);
  // Read here too, as the small icon would show first until it is tracked.
  const sharp = key && (liveEntry(key).data ?? (await readLive(key))?.data)?.icon;
  if (sharp) {
    if (!sharpIcons.has(sharp)) sharpIcons.set(sharp, URL.createObjectURL(sharp));
    return sharpIcons.get(sharp);
  }
  if (!browserIcons.has(page)) browserIcons.set(page, browserIconUrl(page));
  return browserIcons.get(page);
}


// PIXEL READER
// Reads a picture's pixels, or nothing for one on another site, whose pixels
// are off limits.
function readPixels(src) {
  if (!/^https?:/.test(src) && !iconPixels.has(src)) {
    iconPixels.set(src, fetch(src).then((found) => found.blob()).then(drawPicture));
  }
  return iconPixels.get(src);
}


// ICON CLASS FINDER
// Finds the classes that draw an icon in glass, or that make it stand out from
// `fill`, or "" for one that shows in its own colors.
function iconClass(pixels, { glass, fill }) {
  const shade = contrastWithWhite(fill) > 3 ? "light" : "dark";
  if (glass) return `${pixels && faintAsGlass(pixels, shade === "dark") ? "glyph" : "glass"} ${shade}`;
  const remedy = pixels && blendRemedy(pixels, fill);
  return remedy ? `${remedy} ${shade}` : "";
}
