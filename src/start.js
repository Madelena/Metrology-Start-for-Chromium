// =============================================================================
// START
// =============================================================================
// Puts the new tab page together: the layout and its look first, then the live
// data.

import { watchBrowser } from "./live/browser.js";
import { refreshKind, startScheduler, track } from "./live/scheduler.js";
import { layoutKeys } from "./live/sources.js";
import { pruneDatabase } from "./model/store.js";
import { getLayout, loadState, onLayout } from "./state.js";
import { t } from "./text.js";
import { addSiteTile } from "./view/add-tile.js";
import { mountBookmarks, refreshBookmarks } from "./view/bookmarks-page.js";
import { onContextMenu, startMenu } from "./view/commands.js";
import { refreshPreview } from "./view/customize-tile.js";
import { el } from "./view/dom.js";
import { startDrag } from "./view/drag.js";
import { renameGroup } from "./view/group-name.js";
import { icon } from "./view/icons.js";
import { startKeys } from "./view/keys.js";
import { showLook } from "./view/look.js";
import { openMenu } from "./view/menu.js";
import { onTileClick } from "./view/open.js";
import { showPage, startPages } from "./view/pages.js";
import { startPointer } from "./view/pointer.js";
import { searchBox } from "./view/search.js";
import { refreshStatuses } from "./view/settings-card.js";
import { mountSurface, refreshLive, renderSurface, setCurrent } from "./view/surface.js";


// ROUND BUTTON MAKER
// Makes one of the round buttons around the tiles.
function roundButton(name, label, onclick, id) {
  return el("button", { type: "button", class: "round", id, title: label, "aria-label": label, onclick }, icon(name));
}


// PAGE BUILDER
// Builds the parts of the start page around the tiles.
function buildPage() {
  document.title = t("newTab");
  const more = roundButton("more", t("moreMenu"), () => {
    const { right, bottom } = more.getBoundingClientRect();
    openMenu(startMenu(), { x: right - 220, y: bottom + 4, owner: more });
  });
  more.setAttribute("aria-haspopup", "menu");
  document.getElementById("top-bar").append(el("h1", { class: "page-title", text: t("start") }), searchBox(), more);
  document.getElementById("bottom-bar").append(roundButton("down", t("allBookmarks"), () => showPage("bookmarks"), "to-bookmarks"));
  mountBookmarks(document.getElementById("bookmarks-page"));
}


// SURFACE STARTER
// Starts everything that listens on the tiles.
function startSurface(surface) {
  mountSurface(surface);
  startPointer(surface);
  startDrag(surface);
  startKeys(surface);
  surface.addEventListener("click", (event) => {
    onTileClick(event);
    const name = event.target.closest(".group-name");
    if (name) renameGroup(name.closest(".group").dataset.key);
    if (event.target.closest("[data-command=add]")) addSiteTile();
  });
  // Tab comes back to the tile last used.
  surface.addEventListener("focusin", (event) => {
    if (event.target.matches(".hit")) setCurrent(event.target.closest(".tile").dataset.key);
  });
  document.getElementById("start-page").addEventListener("contextmenu", onContextMenu);
}


// THE STARTER
// Starts the page.
async function start() {
  const layout = await loadState();
  buildPage();
  startSurface(document.getElementById("surface"));
  startPages();
  onLayout((next, saved) => {
    showLook(next, saved);
    renderSurface(next);
    track(layoutKeys(next));
  });
  startScheduler((key) => {
    refreshLive(key);
    refreshPreview(key);
    refreshStatuses();
  });
  // The icons go by the color behind them, which Automatic changes with Windows.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => renderSurface(getLayout()));
  await showLook(layout);
  renderSurface(layout);
  watchBrowser((kind) => {
    refreshKind(kind);
    if (kind === "bookmarks") refreshBookmarks();
  });
  await track(layoutKeys(layout));
  pruneDatabase(layout, layoutKeys(layout));
}

start();
