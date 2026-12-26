// =============================================================================
// START
// =============================================================================
// Puts the new tab page together: the layout and its look first, then the live
// data.

import { watchBrowser } from "./live/browser.js";
import { liveEntry, refreshKind, startScheduler, track } from "./live/scheduler.js";
import { BING_KEY, layoutKeys } from "./live/sources.js";
import { pruneDatabase } from "./model/store.js";
import { getLayout, loadState, onLayout, refillGroups } from "./state.js";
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
import { alignPage, mountSurface, refreshLive, renderSurface, setCurrent } from "./view/surface.js";
import { enterTiles, watchLaunches } from "./view/transitions.js";

const LIST_WAIT = 250;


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
  document.getElementById("top-bar").append(el("h1", { class: "page-title", id: "page-title" }), searchBox(), more);
  const down = roundButton("down", t("allBookmarks"), () => showPage("bookmarks"), "to-bookmarks");
  down.append(el("span", { text: t("allBookmarks") }));
  document.getElementById("bottom-bar").append(down, el("a", { id: "credit", rel: "noreferrer" }));
  mountBookmarks(document.getElementById("bookmarks-page"));
}


// LAYOUT SHOWER
// Shows a layout: its title, look and tiles; `saved` is false for a preview.
function show(layout, saved) {
  document.getElementById("page-title").textContent = layout.title || t("defaultTitle");
  showLook(layout, saved);
  renderSurface(layout);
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
  await loadState();
  buildPage();
  startSurface(document.getElementById("surface"));
  // The title and search box may be painted before the tiles are.
  alignPage(getLayout());
  startPages();
  startScheduler((key) => {
    if (getLayout().groups.some((group) => group.source === key)) refillGroups();
    if (key === BING_KEY) showLook(getLayout(), false);
    refreshLive(key);
    refreshPreview(key);
    refreshStatuses();
  });
  // The browser answers at once, so its lists are ready before the first paint
  // and the groups after them do not jump aside.
  const lists = getLayout().groups.map((group) => group.source).filter(Boolean);
  await Promise.race([track(lists), new Promise((done) => setTimeout(done, LIST_WAIT))]);
  onLayout((next, saved) => {
    show(next, saved);
    track(layoutKeys(next));
  });
  show(getLayout(), true);
  enterTiles(document.getElementById("surface"));
  watchLaunches();
  // The icons go by the color behind them, which Automatic changes with Windows.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => renderSurface(getLayout()));
  watchBrowser((kind) => {
    refreshKind(kind);
    if (kind === "bookmarks") refreshBookmarks();
  });
  const keys = layoutKeys(getLayout());
  await track(keys);
  pruneDatabase(getLayout(), keys, liveEntry(BING_KEY).data?.image);
}

start();
