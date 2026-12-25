// =============================================================================
// TILE OPENER
// =============================================================================
// Does what selecting a tile does when it is not simply a link.

import { liveEntry, refreshKind } from "../live/scheduler.js";
import { FEATURES, askForFeature, askToRead } from "../live/permissions.js";
import { openPage } from "../live/browser.js";
import { ownKey } from "../live/sources.js";
import { SIZE, tileKind, tileTarget } from "../model/layout.js";
import { t } from "../text.js";
import { customizeTile } from "./customize-tile.js";
import { openMenu } from "./menu.js";
import { showPage } from "./pages.js";
import { tileView } from "./surface.js";


// CLICK HANDLER
// Handles a click on a tile; one on a link is left to the browser.
export function onTileClick(event) {
  const hit = event.target.closest(".hit");
  const view = hit && tileView(hit.closest(".tile").dataset.key);
  if (!view || hit.tagName === "A") return;
  const { tile, shown } = view;
  if (shown.ask) {
    allow(shown.ask);
    return;
  }
  const kind = tileKind(tile);
  const newTab = event.ctrlKey || event.metaKey;
  if (kind === "weather" && tileTarget(tile)) {
    chrome.search.query({ text: t("weatherSearch", tile.place), disposition: newTab ? "NEW_TAB" : "CURRENT_TAB" });
  } else if (FEATURES[kind]) {
    openList(view, newTab);
  } else {
    customizeTile(tile.key);
  }
}


// PERMISSION ASKER
// Asks for what a face needs: a browser feature, or a site.
async function allow(ask) {
  if (!FEATURES[ask]) await askToRead([ask]);
  else if (await askForFeature(ask)) refreshKind(ask);
}


// LIST OPENER
// Opens a browser tile: into its list from the keyboard, or as a menu when it
// is too small to show one; a folder's empty space goes to All bookmarks.
function openList(view, newTab) {
  const { tile, el, hit } = view;
  const items = liveEntry(ownKey(tile)).data?.items ?? [];
  if (tile.size === SIZE.small && items.length) {
    const { left, bottom } = el.getBoundingClientRect();
    openMenu(items.slice(0, 12).map((item) => ({
      label: item.title,
      run: () => (item.session ? chrome.sessions.restore(item.session) : openPage(item.url, newTab)),
    })), { x: left, y: bottom + 4, owner: hit });
  } else if (hit.matches(":focus-visible") && items.length) {
    el.querySelector(".item").focus();
  } else if (tileKind(tile) === "bookmarks") {
    showPage("bookmarks");
  }
}
