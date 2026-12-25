// =============================================================================
// TILE SOURCES
// =============================================================================
// Which live keys, as src/live/scheduler.js names them, each tile reads.

import { tileKind, tileTarget } from "../model/layout.js";


// FEED KEY MAKER
// Makes the live key of a tile's added source, whose URL starts with "ics:"
// when it is a calendar.
export const feedKey = (url) => (url.startsWith("ics:") ? url : "rss:" + url);


// OWN KEY FINDER
// Finds the live key of what a tile is, apart from its added sources, or "".
export function ownKey(tile) {
  const kind = tileKind(tile), target = tileTarget(tile);
  if (kind === "rss" || kind === "bookmarks") return `${kind}:${target}`;
  if (kind === "weather") return target && `weather:${target}`;
  return kind === "topsites" || kind === "recent" ? `${kind}:` : "";
}


// LIVE KEY LISTER
// Lists every live key a tile shows, none while its live content is off.
export function liveKeys(tile) {
  if (!tile.live) return [];
  const feeds = tile.feeds.filter((feed) => feed.on).map((feed) => feedKey(feed.url));
  return [ownKey(tile), ...feeds].filter(Boolean);
}


// LAYOUT KEY COLLECTOR
// Collects the live keys of every tile in a layout.
export function layoutKeys(layout) {
  return new Set(layout.groups.flatMap((group) => group.tiles.flatMap(liveKeys)));
}
