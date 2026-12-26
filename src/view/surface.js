// =============================================================================
// SURFACE
// =============================================================================
// Draws the groups of tiles, in either scroll direction, from the layout.

import { lineGroups, packColumns, rowCount, stackGroups } from "../model/arrange.js";
import { liveKeys } from "../live/sources.js";
import { tileKind } from "../model/layout.js";
import { t } from "../text.js";
import { el, length } from "./dom.js";
import { icon } from "./icons.js";
import { groupIcon, groupName } from "./tile-icon.js";
import { TileView } from "./tile.js";

const tiles = new Map();
const groups = new Map();
let surface = null;
let shownLayout = null;
let shape = "";
let current = "";


// SURFACE MOUNTER
// Mounts the surface in its element and redraws it whenever the space it has
// changes how much fits.
export function mountSurface(root) {
  surface = root;
  new ResizeObserver(() => {
    if (!shownLayout) return;
    if (shape !== shapeOf(shownLayout)) renderSurface(shownLayout);
    else measureRange(shownLayout.scroll === "vertical");
  }).observe(root);
  startMinutes();
}


// MINUTE STARTER
// Starts refreshing the tiles that tell the time, on each minute.
function startMinutes() {
  const refresh = () => {
    for (const view of tiles.values()) {
      if (["clock", "calendar", "weather"].includes(tileKind(view.tile))) view.refresh();
    }
    setTimeout(refresh, 60000 - (Date.now() % 60000) + 50);
  };
  setTimeout(refresh, 60000 - (Date.now() % 60000) + 50);
  // Timers sleep in a hidden tab, so the clock may be behind on return.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    for (const view of tiles.values()) if (tileKind(view.tile) === "clock") view.refresh();
  });
}


// ROW FITTER
// Fits rows of cells into the window's height, for Horizontal.
export function rowsShown() {
  const style = getComputedStyle(surface);
  const height = surface.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  return Math.max(4, Math.floor((height - length("--header") + length("--space-tile")) / length("--pitch")));
}


// COLUMN FITTER
// Fits group columns into the window's width, for Vertical, up to the number
// chosen in Customize Metrology Start.
export function columnsShown(layout) {
  const width = surface.clientWidth - 2 * length("--space-side");
  const group = layout.cells * length("--pitch") - length("--space-tile"), gap = length("--space-column");
  const fit = Math.floor((width + gap) / (group + gap));
  return Math.max(1, Math.min(layout.columns, fit));
}


// PAGE ALIGNER
// Aligns the page's edges with the group columns that have groups, through the
// counts that styles/pages.css works them out from.
export function alignPage(layout) {
  const shown = columnsShown(layout);
  const used = stackGroups(layout.groups, shown).findLastIndex((list) => list.length) + 1;
  document.documentElement.style.setProperty("--columns", used || shown);
  document.documentElement.style.setProperty("--cells", layout.cells);
}


// SHAPE READER
// Reads what the size of the window decides, to tell when it needs a redraw.
function shapeOf(layout) {
  return layout.scroll === "vertical" ? "columns " + columnsShown(layout) : "rows " + rowsShown();
}


// THE SURFACE RENDERER
// Renders a layout, reusing the elements of tiles and groups it already has.
// opts:
// - `hold`: a map of group keys to the least { cols, rows } they keep, so a
//   drag does not make groups slide out from under the pointer
export function renderSurface(layout, { hold } = {}) {
  shownLayout = layout;
  shape = shapeOf(layout);
  alignPage(layout);
  const vertical = layout.scroll === "vertical";
  const columns = vertical
    ? stackGroups(layout.groups, columnsShown(layout))
    : lineGroups(layout.groups).map((group) => [group]);
  const focused = document.activeElement?.closest?.(".tile, .group-name");
  const seen = new Set();
  const drawn = columns.map((list) => list.map((group) => {
    seen.add(group.key);
    return renderGroup(group, layout, hold?.get(group.key));
  }));
  for (const [key, view] of groups) {
    if (!seen.has(key)) {
      view.el.remove();
      groups.delete(key);
    }
  }
  const alive = new Set(layout.groups.flatMap((group) => group.tiles.map((tile) => tile.key)));
  for (const [key, view] of tiles) {
    if (!alive.has(key)) {
      view.dispose();
      tiles.delete(key);
    }
  }
  surface.querySelector(".empty")?.remove();
  putColumns(layout.groups.length ? drawn : []);
  if (!layout.groups.length) surface.append(emptyHint());
  // Moving an element in the page takes its focus away.
  if (focused?.isConnected && !focused.contains(document.activeElement)) {
    (focused.querySelector(".hit") ?? focused).focus({ preventScroll: true });
  }
  setCurrent(tiles.has(current) ? current : tileOrder()[0]);
  measureRange(vertical);
}


// SCROLL RANGE MEASURER
// Measures how far the tiles can scroll, for the wallpaper to move less.
function measureRange(vertical) {
  const range = vertical ? surface.scrollHeight - surface.clientHeight : surface.scrollWidth - surface.clientWidth;
  document.documentElement.style.setProperty("--pan-range", `${range}px`);
}


// COLUMN PLACER
// Puts the groups in their columns, moving only those out of place, since
// moving an element would cut short its tiles' animations.
function putColumns(drawn) {
  const columns = [...surface.querySelectorAll(".group-column")];
  const last = drawn.findLastIndex((list) => list.length);
  columns.slice(drawn.length).forEach((column) => column.remove());
  drawn.forEach((list, i) => {
    const column = columns[i] ?? surface.appendChild(el("div", { class: "group-column" }));
    column.classList.toggle("spare", i > last);
    list.forEach((node, at) => {
      if (column.children[at] !== node) column.insertBefore(node, column.children[at] ?? null);
    });
  });
}


// EMPTY HINT MAKER
// Makes the text shown when there are no tiles at all.
function emptyHint() {
  return el("div", { class: "empty" }, el("p", { text: t("noTiles") }),
    el("button", { type: "button", class: "button accent", "data-command": "add", text: t("addTile") }));
}


// GROUP RENDERER
// Renders one group and places its tiles.
function renderGroup(group, layout, least = {}) {
  let view = groups.get(group.key);
  if (!view) {
    const name = el("button", { type: "button", class: "group-name", tabindex: "-1" });
    const mark = el("span", { class: "mark" });
    const grip = el("span", { class: "grip", title: t("dragGroup") }, icon("grip"));
    const box = el("div", { class: "group-tiles" });
    view = { name, mark, box, el: el("section", { class: "group", role: "group", "data-key": group.key },
      el("header", { class: "group-header" }, el("div", { class: "group-title" }, mark, name), grip), box) };
    groups.set(group.key, view);
  }
  const name = groupName(group), sign = groupIcon(group);
  view.el.setAttribute("aria-label", name || t("unnamedGroup"));
  view.name.textContent = name || t("nameGroup");
  view.name.classList.toggle("unnamed", !name);
  view.mark.hidden = !sign;
  view.mark.title = sign ? t("automaticGroup") : "";
  view.mark.replaceChildren(...(sign ? [sign] : []));

  const packed = layout.scroll === "vertical" ? null : packColumns(group.tiles, rowsShown());
  const spots = packed?.spots ?? group.tiles;
  const cols = packed ? Math.max(packed.cols, 4) : layout.cells;
  // An automatic group keeps its place while its source is being read.
  const rows = Math.max(2, rowCount(group.tiles.map((tile, i) => ({ size: tile.size, row: spots[i].row }))));
  view.box.style.setProperty("--group-cols", Math.max(cols, least.cols ?? 0));
  view.box.style.setProperty("--group-rows", Math.max(rows, least.rows ?? 0));
  group.tiles.forEach((tile, i) => {
    let tileView = tiles.get(tile.key);
    if (!tileView) {
      tileView = new TileView(tile);
      tiles.set(tile.key, tileView);
    }
    tileView.place(spots[i].row, spots[i].col);
    tileView.update(tile, layout.liveTileAnimation);
    // Appending an element already in place would restart its images.
    if (tileView.el.parentElement !== view.box) view.box.append(tileView.el);
  });
  return view.el;
}



// =============================================================================
// FINDING TILES
// =============================================================================


// TILE VIEW FINDER
// Finds a tile's view by its key.
export const tileView = (key) => tiles.get(key);


// GROUP VIEW FINDER
// Finds a group's view by its key.
export const groupView = (key) => groups.get(key);


// TILE ORDER LISTER
// Lists the tiles' keys in the order they read across the page.
export function tileOrder() {
  if (!shownLayout) return [];
  const vertical = shownLayout.scroll === "vertical";
  const lists = vertical ? stackGroups(shownLayout.groups, columnsShown(shownLayout)).flat() : lineGroups(shownLayout.groups);
  return lists.flatMap((group) => group.tiles.map((tile) => tile.key));
}


// CURRENT TILE SETTER
// Sets the one tile that Tab stops at, which the arrow keys then move from.
export function setCurrent(key) {
  tiles.get(current)?.hit?.setAttribute("tabindex", "-1");
  current = key ?? "";
  tiles.get(current)?.hit?.setAttribute("tabindex", "0");
}


// CURRENT TILE GETTER
// Gets the key of the tile that Tab stops at.
export const currentTile = () => current;


// TILE FOCUSER
// Moves the keyboard's focus to a tile and scrolls it into view.
export function focusTile(key) {
  const view = tiles.get(key);
  if (!view) return;
  setCurrent(key);
  view.hit.focus({ preventScroll: true });
  view.el.scrollIntoView({ block: "nearest", inline: "nearest" });
}


// LIVE TILE REFRESHER
// Refreshes every tile that shows a live key.
export function refreshLive(key) {
  for (const view of tiles.values()) if (liveKeys(view.tile).includes(key)) view.refresh();
}


// GROUP SIZES READER
// Reads every group's size in cells, for a drag to hold on to.
export function groupSizes() {
  return new Map([...groups].map(([key, { box }]) => [key, {
    cols: Number(box.style.getPropertyValue("--group-cols")),
    rows: Number(box.style.getPropertyValue("--group-rows")),
  }]));
}
