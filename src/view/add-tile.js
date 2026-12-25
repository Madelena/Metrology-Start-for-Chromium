// =============================================================================
// ADD TILE
// =============================================================================
// Adds new tiles, from the menus and from All bookmarks.

import { FEATURES, askForFeature, askToRead, canRead } from "../live/permissions.js";
import { refreshKind } from "../live/scheduler.js";
import { readSite, readSiteColor } from "../live/site.js";
import { addTile, findTile } from "../model/edit.js";
import { newTile, SIZE, tileKind, tileTarget } from "../model/layout.js";
import { webUrl } from "../model/links.js";
import { edit, getLayout } from "../state.js";
import { count, t } from "../text.js";
import { customizeTile } from "./customize-tile.js";
import { toast } from "./dom.js";
import { openCard, textBox } from "./settings-card.js";
import { shownPage } from "./pages.js";
import { focusTile } from "./surface.js";

const OTHER_SIZES = { calendar: SIZE.wide, weather: SIZE.wide, clock: SIZE.medium, bookmarks: SIZE.large, topsites: SIZE.large, recent: SIZE.wide };


// TILE PINNER
// Pins a tile and moves to it; returns its key.
function pin(id, options, group) {
  const tile = newTile(id, options);
  edit((layout) => addTile(layout, tile, group));
  // From All bookmarks the tiles are out of sight and can't take the focus.
  if (shownPage() === "start") focusTile(tile.key);
  return tile.key;
}


// SITE FINDER
// Finds the page that a website or RSS tile takes its details from.
export function siteOf(tile) {
  return tileKind(tile) === "rss" ? new URL("/", tileTarget(tile)).href : tileTarget(tile);
}


// SITE COLOR UPDATER
// Updates the color of each of these website and RSS tiles from its site,
// keeping what it has when the site gives none; returns how many it found.
export async function updateSiteColors(tiles, options = () => undefined) {
  const found = new Map(), waiting = [...tiles];
  // Reads one site after another; a few run side by side.
  const read = async () => {
    for (let tile; (tile = waiting.shift());) {
      const color = await readSiteColor(siteOf(tile));
      if (color) found.set(tile.key, { id: tile.id, color });
    }
  };
  await Promise.all(Array.from({ length: 6 }, read));
  edit((layout) => {
    for (const [key, { id, color }] of found) {
      const { tile } = findTile(layout, key);
      if (tile?.id === id) tile.siteColor = color;
    }
  }, options());
  return found.size;
}


// THE SITE COLOR REFRESHER
// Asks to read every website tile's site, then updates their colors.
export async function refreshSiteColors() {
  const tiles = getLayout().groups.flatMap((group) => group.tiles).filter((tile) => ["url", "rss"].includes(tileKind(tile)));
  // Asked first, as the browser only shows its prompt straight from a click.
  await askToRead(tiles.map(siteOf));
  toast(t("readingColors"));
  toast(count("colorsUpdated", await updateSiteColors(tiles)));
}


// SITE FILLER
// Fills in a website or RSS tile's name, icon and color, and a website's feed,
// once the site has been read, unless the tile has gone or changed by then.
export async function fillSite(key, options = () => undefined) {
  const { tile } = findTile(getLayout(), key);
  if (!tile) return;
  const own = tileKind(tile) === "rss";
  const { feed, ...site } = await readSite(siteOf(tile));
  const feeds = !own && feed && await canRead(feed) ? [{ url: feed }] : [];
  if (findTile(getLayout(), key).tile?.id !== tile.id) return;
  edit((layout) => {
    const { tile: found } = findTile(layout, key);
    Object.assign(found, site, { siteName: site.siteName || found.siteName });
    if (!found.feeds.length) found.feeds = newTile("clock:", { feeds }).feeds;
  }, options());
}


// URL ASKER
// Asks for a URL in a small card, then for permission to read it, and hands it
// to `add`.
function askUrl(title, label, note, add) {
  let url = "", asked = null;
  openCard({
    title,
    submit: t("add"),
    fill: (rows) => rows.row({ label, note, below: true, control: textBox({
      placeholder: "https://",
      required: true,
      commit: (text) => {
        url = webUrl(text);
        if (!url) return t("badUrl");
        // The browser only shows its prompt straight from a key press or click.
        asked = askToRead([url]);
        return "";
      },
    }) }),
    onSubmit: async () => {
      if (!url) return false;
      await asked;
      setTimeout(() => add(url));
      return true;
    },
  });
}


// WEBSITE TILE ADDER
// Asks for a website and adds its tile to a group.
export function addSiteTile(group) {
  askUrl(t("addSiteTitle"), t("link"), t("addSiteNote"), (url) => fillSite(pin("url:" + url, {}, group)));
}


// FEED TILE ADDER
// Asks for a feed and adds its tile to a group.
export function addFeedTile(group) {
  askUrl(t("addFeedTitle"), t("feedUrl"), t("addFeedNote"), (url) => fillSite(pin("rss:" + url, { size: SIZE.wide }, group)));
}


// OTHER TILE ADDER
// Adds a tile that needs no URL, asking first for the permission or place it
// goes by; `target` is a bookmark tile's folder.
export async function addOtherTile(kind, group, target = "") {
  const allowed = FEATURES[kind] && askForFeature(kind);
  const key = pin(`${kind}:${target}`, { size: OTHER_SIZES[kind] }, group);
  if (kind === "weather") customizeTile(key);
  if (await allowed) refreshKind(kind);
}


// PAGE PINNER
// Pins a page whose name is known, as from All bookmarks.
export function pinPage(url, title) {
  const tile = newTile("url:" + url, { siteName: title });
  edit((layout) => addTile(layout, tile));
  fillSite(tile.key);
}
