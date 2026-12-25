// =============================================================================
// TILE ICON
// =============================================================================
// Finds the picture or drawing that stands for a tile, and the tile's name.

import { faviconUrl } from "../live/browser.js";
import { zoneCity } from "../live/clock.js";
import { liveEntry } from "../live/scheduler.js";
import { browserIcon, siteFallbackName } from "../live/site.js";
import { ownKey } from "../live/sources.js";
import { tileKind, tileTarget } from "../model/layout.js";
import { pictureUrl } from "../model/store.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";

const DRAWN = {
  calendar: "calendar", weather: "partlyDay", clock: "clock", bookmarks: "folder",
  topsites: "star", recent: "history",
};

const browserIcons = new Map();


// OWN NAME FINDER
// Finds the name a tile has when its Name is left blank.
export function ownName(tile) {
  const kind = tileKind(tile), target = tileTarget(tile);
  const found = liveEntry(ownKey(tile)).data?.title;
  if (kind === "url") return tile.siteName || siteFallbackName(target);
  if (kind === "rss") return found || tile.siteName || siteFallbackName(target);
  if (kind === "weather") return tile.place || t("kind_weather");
  if (kind === "clock") return target ? zoneCity(target) : t("localTime");
  if (kind === "bookmarks") return found || t("bookmarks");
  return t("kind_" + kind);
}


// TILE NAMER
// Names a tile as it shows on screen.
export const tileName = (tile) => tile.label || ownName(tile);


// THE TILE ICON MAKER
// Makes a tile's icon: its custom one, its site's, the browser's, or its first
// letter, which fills in when the picture has been read.
export function tileIcon(tile) {
  const kind = tileKind(tile);
  const box = el("span", { class: "tile-icon", "aria-hidden": "true" });
  const address = tile.image || tile.siteIcon;
  if (DRAWN[kind] && !tile.image) {
    box.append(icon(DRAWN[kind]));
  } else {
    iconSource(address, tileTarget(tile)).then((src) => {
      const letter = () => el("span", { class: "letter", text: [...tileName(tile)][0]?.toUpperCase() ?? "" });
      box.replaceChildren(src
        ? el("img", { src, alt: "", draggable: false, onerror: () => box.replaceChildren(letter()) })
        : letter());
    });
  }
  return box;
}


// ICON SOURCE FINDER
// Finds a URL for a tile's picture, falling back to the browser's icon for the
// site and then to "".
async function iconSource(address, page) {
  const kept = address && await pictureUrl(address);
  if (kept || !/^https?:/.test(page)) return kept;
  if (!browserIcons.has(page)) {
    browserIcons.set(page, browserIcon(page).then((found) => (found ? faviconUrl(page, 64) : "")));
  }
  return browserIcons.get(page);
}
