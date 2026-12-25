// =============================================================================
// ADD TILE
// =============================================================================
// Adds new tiles and automatic groups, from the menus and from All bookmarks.

import { askForFeature, askToRead, canRead } from "../live/permissions.js";
import { refreshKind } from "../live/scheduler.js";
import { readSite, readSiteColor } from "../live/site.js";
import { addTile, findTile } from "../model/edit.js";
import { newGroup, newTile, SIZE, tileKind, tileTarget } from "../model/layout.js";
import { webUrl } from "../model/links.js";
import { edit, getLayout } from "../state.js";
import { count, t } from "../text.js";
import { customizeTile } from "./customize-tile.js";
import { toast } from "./dom.js";
import { openCard, textBox } from "./settings-card.js";
import { shownPage } from "./pages.js";
import { focusTile, groupView } from "./surface.js";

const OTHER_SIZES = { calendar: SIZE.wide, weather: SIZE.wide, clock: SIZE.medium };

// Closed tabs go by their titles, which need the width.
const GROUP_LOOKS = { recent: { count: 4, size: SIZE.wide } };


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
  const tiles = getLayout().groups.flatMap((group) => group.tiles).filter((tile) => !tile.auto && ["url", "rss"].includes(tileKind(tile)));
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
// Adds a tile that needs no URL, asking for the place it goes by.
export function addOtherTile(kind, group) {
  const key = pin(`${kind}:`, { size: OTHER_SIZES[kind] }, group);
  if (kind === "weather") customizeTile(key);
}


// AUTOMATIC GROUP ADDER
// Adds a group that fills itself, after the group `beside`, asking first for
// the permission it needs; `target` is a bookmarks group's folder.
export async function addAutoGroup(kind, beside, target = "") {
  const allowed = askForFeature(kind);
  const group = newGroup([], 0, "", { ...GROUP_LOOKS[kind], source: `${kind}:${target}` });
  edit((layout) => {
    const at = layout.groups.findIndex((other) => other.key === beside);
    group.column = layout.groups[at]?.column ?? Math.max(0, ...layout.groups.map((other) => other.column));
    layout.groups.splice(at < 0 ? layout.groups.length : at + 1, 0, group);
  });
  groupView(group.key)?.el.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (await allowed) refreshKind(kind);
}


// PAGE PINNER
// Pins a page whose name is known, as from All bookmarks.
export function pinPage(url, title) {
  const tile = newTile("url:" + url, { siteName: title });
  edit((layout) => addTile(layout, tile));
  fillSite(tile.key);
}
