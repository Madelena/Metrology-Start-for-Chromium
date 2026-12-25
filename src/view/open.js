// =============================================================================
// TILE OPENER
// =============================================================================
// Does what selecting a tile does when it is not simply a link.

import { openPage } from "../live/browser.js";
import { refreshKind } from "../live/scheduler.js";
import { FEATURES, askForFeature, askToRead } from "../live/permissions.js";
import { findTile } from "../model/edit.js";
import { tileKind, tileTarget } from "../model/layout.js";
import { getLayout } from "../state.js";
import { t } from "../text.js";
import { customizeGroup } from "./customize-group.js";
import { customizeTile } from "./customize-tile.js";
import { tileView } from "./surface.js";
import { launchTile } from "./transitions.js";


// CLICK HANDLER
// Handles a click on a tile; one that opens a link elsewhere than in this tab
// is left to the browser.
export function onTileClick(event) {
  const hit = event.target.closest(".hit");
  const view = hit && tileView(hit.closest(".tile").dataset.key);
  if (!view) return;
  const { tile, shown } = view;
  const newTab = event.ctrlKey || event.metaKey;
  if (tile.session && !newTab && !event.shiftKey) {
    // A closed tab comes back with its history rather than as a new visit.
    event.preventDefault();
    chrome.sessions.restore(tile.session.id);
    return;
  }
  if (hit.tagName === "A") {
    if (newTab || event.shiftKey || event.altKey) return;
    event.preventDefault();
    launchTile(view, () => openPage(hit.href));
    return;
  }
  if (shown.ask) {
    allow(shown.ask);
    return;
  }
  const kind = tileKind(tile);
  if (kind === "weather" && tileTarget(tile)) {
    const text = t("weatherSearch", tile.place);
    if (newTab) chrome.search.query({ text, disposition: "NEW_TAB" });
    else launchTile(view, () => chrome.search.query({ text, disposition: "CURRENT_TAB" }));
  } else if (kind === "notice") {
    const { group } = findTile(getLayout(), tile.key);
    if (tileTarget(tile) === "allow") allow(group.source.split(":", 1)[0]);
    else customizeGroup(group.key);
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
