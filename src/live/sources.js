// =============================================================================
// TILE SOURCES
// =============================================================================
// Which live keys, as src/live/scheduler.js names them, the layout reads.

import { tileKind, tileTarget } from "../model/layout.js";


// The live key of Bing's daily picture, whose target is the site it needs.
export const BING_KEY = "bing:https://www.bing.com/";


// FEED KEY MAKER
// Makes the live key of a tile's added source, whose URL starts with "ics:"
// when it is a calendar.
export const feedKey = (url) => (url.startsWith("ics:") ? url : "rss:" + url);


// OWN KEY FINDER
// Finds the live key of what a tile is, apart from its added sources, or "".
export function ownKey(tile) {
  const kind = tileKind(tile), target = tileTarget(tile);
  if (kind === "rss") return `rss:${target}`;
  return kind === "weather" && target ? `weather:${target}` : "";
}


// ICON KEY FINDER
// Finds the live key of the icon for a website tile that keeps none, or "".
export function iconKey(tile) {
  if (tileKind(tile) !== "url" || tile.image || tile.siteIcon || !/^https?:/.test(tileTarget(tile))) return "";
  // Only the site is named, so that no page visited is left in what is stored.
  return `icon:${new URL(tileTarget(tile)).origin}/`;
}


// LIVE KEY LISTER
// Lists every live key a tile shows, only its icon's while its live content is
// off.
export function liveKeys(tile) {
  const feeds = tile.feeds.filter((feed) => feed.on).map((feed) => feedKey(feed.url));
  return [iconKey(tile), ...(tile.live ? [ownKey(tile), ...feeds] : [])].filter(Boolean);
}


// LAYOUT KEY COLLECTOR
// Collects the live keys of a layout's tiles, automatic groups and background.
export function layoutKeys(layout) {
  const keys = layout.groups.flatMap((group) => [group.source, ...group.tiles.flatMap(liveKeys)]);
  if (layout.backgroundPicture === "bing:" && layout.background !== "flat") keys.push(BING_KEY);
  return new Set(keys.filter(Boolean));
}
