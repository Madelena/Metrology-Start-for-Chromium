// =============================================================================
// LAYOUT EDITS
// =============================================================================
// Every change to which tiles there are and where they sit. Each edits the
// layout it is given, which src/state.js has already copied.

import {
  arrangeTiles, emptyColumn, endRow, inReadingOrder, lineGroups, MOST_COLUMNS, reflowTiles, SPANS, stackGroups,
} from "./arrange.js";
import { isKept, newGroup, newTile, SIZE, tileKind, tileTarget } from "./layout.js";
import { webUrl } from "./links.js";


// TILE FINDER
// Finds a tile and its group by the tile's key; both undefined when it is gone.
export function findTile(layout, key) {
  const group = layout.groups.find((g) => g.tiles.some((tile) => tile.key === key));
  return { group, tile: group?.tiles.find((tile) => tile.key === key) };
}


// LAYOUT SETTLER
// Settles every group after an edit: while Vertical, gives each tile a cell and
// keeps the order the cells read in, which Horizontal goes by.
export function settle(layout) {
  for (const group of layout.groups) if (group.source) freeAutomatic(group);
  if (layout.scroll !== "vertical") return;
  for (const group of layout.groups) {
    group.tiles = inReadingOrder(arrangeTiles(group.tiles, layout.cells));
  }
}


// CELL CLEARER
// Clears a group's cells, so Vertical repacks it by the order it now has.
function clearCells(group) {
  for (const tile of group.tiles) tile.row = tile.col = -1;
}


// TILE ADDER
// Adds a tile below the others in the group with `groupKey`, or in the first
// group on screen that is not automatic.
export function addTile(layout, tile, groupKey) {
  let group = layout.groups.find((g) => g.key === groupKey) ?? lineGroups(layout.groups).find((g) => !g.source);
  if (!group) layout.groups.push(group = newGroup());
  const pinned = group.tiles.filter((other) => !other.auto);
  if (layout.scroll === "vertical") Object.assign(tile, { row: endRow(pinned), col: 0 });
  group.tiles.push(tile);
}


// TILE REMOVER
// Removes a tile, and its group when that leaves it empty.
export function removeTile(layout, key) {
  const { group, tile } = findTile(layout, key);
  if (!group) return;
  group.tiles = group.tiles.filter((t) => t !== tile);
  hideSite(group, tile);
  dropEmptyGroups(layout);
}


// SITE HIDER
// Hides the site of a tile that has left an automatic group, which would
// otherwise add it again.
function hideSite(group, tile) {
  if (group.source && tileKind(tile) === "url") group.hidden = [...new Set([...group.hidden, tileTarget(tile)])];
}


// TILE RESIZER
// Resizes a tile, which keeps its place while others make room.
export function resizeTile(layout, key, size) {
  const { group, tile } = findTile(layout, key);
  tile.size = size;
  pinTile(tile);
  if (layout.scroll !== "vertical") return;
  group.tiles = arrangeTiles(group.tiles, layout.cells, { anchor: group.tiles.indexOf(tile) });
}


// TILE MOVER
// Moves a tile to `spot` in a group, or into a new group when `groupKey` is
// null.
// opts:
// - `row`, `col`: the cell to take while Vertical
// - `index`: the place in the group's order to take while Horizontal
// - `column`: the new group's column, default the last
// - `between`: opens that column first, default false
// - `before`: the group the new one goes in front of, default none
// - `collapse`: removes empty bands, default true; false while dragging
export function moveTile(layout, key, groupKey, spot = {}) {
  const { group: from, tile } = findTile(layout, key);
  from.tiles = from.tiles.filter((t) => t !== tile);
  if (from.key !== groupKey) hideSite(from, tile);
  pinTile(tile);
  let to = layout.groups.find((g) => g.key === groupKey);
  if (!to) {
    if (spot.between) openColumn(layout, spot.column);
    const next = layout.groups.find((g) => g.key === spot.before);
    to = newGroup([], next?.column ?? spot.column ?? Math.max(...layout.groups.map((g) => g.column)));
    layout.groups.splice(next ? layout.groups.indexOf(next) : layout.groups.length, 0, to);
  }
  if (to.source) freeAutomatic(to);
  if (layout.scroll === "vertical") {
    Object.assign(tile, { row: spot.row ?? 0, col: spot.col ?? 0 });
    to.tiles.push(tile);
    to.tiles = arrangeTiles(to.tiles, layout.cells, {
      anchor: to.tiles.length - 1, collapse: spot.collapse,
    });
  } else {
    to.tiles.splice(spot.index ?? to.tiles.length, 0, tile);
    if (to.source) freeAutomatic(to);
    clearCells(to);
    if (from !== to) tile.row = tile.col = -1;
  }
  return to.key;
}


// COLUMN OPENER
// Opens an empty group column at `at` by moving the groups from there one to
// the right, as far as the next empty column, or adding a column without one.
function openColumn(layout, at) {
  const end = emptyColumn(layout.groups, at);
  for (const group of layout.groups) {
    if (group.column >= at && group.column < end) group.column = Math.min(group.column + 1, MOST_COLUMNS - 1);
  }
  if (end >= layout.columns) layout.columns++;
}


// EMPTY GROUP DROPPER
// Drops the groups that an edit left without tiles, apart from automatic ones.
export function dropEmptyGroups(layout) {
  layout.groups = layout.groups.filter(isKept);
}


// GROUP REMOVER
// Removes a group with everything in it.
export function removeGroup(layout, key) {
  layout.groups = layout.groups.filter((g) => g.key !== key);
}


// GROUP MOVER
// Moves a group to sit before the group `beforeKey`, or at the end of `column`
// when that is null.
export function moveGroup(layout, key, beforeKey, column) {
  if (key === beforeKey) return;
  const group = layout.groups.find((g) => g.key === key);
  const others = layout.groups.filter((g) => g !== group);
  const at = others.findIndex((g) => g.key === beforeKey);
  group.column = at < 0 ? column : others[at].column;
  others.splice(at < 0 ? others.length : at, 0, group);
  layout.groups = others;
}


// GROUP WIDTH SETTER
// Sets how many cells wide groups are, reflowing the tiles already placed.
export function setCells(layout, cells) {
  if (layout.cells === cells) return;
  layout.cells = cells;
  for (const group of layout.groups) group.tiles = reflowTiles(group.tiles, cells);
}


// TILE NUDGER
// Nudges a tile one step while Vertical, for the keyboard, going on into the
// next group or group column at an edge; returns whether it could move.
export function nudgeTile(layout, key, direction, shown) {
  const { group, tile } = findTile(layout, key);
  const step = tile.size === 0 ? 1 : 2;
  const [rows, cols] = { up: [-step, 0], down: [step, 0], left: [0, -step], right: [0, step] }[direction];
  const row = tile.row + rows, col = tile.col + cols;
  const others = group.tiles.filter((t) => t !== tile);
  const columns = stackGroups(layout.groups, shown);
  const x = columns.findIndex((list) => list.includes(group));
  const y = columns[x].indexOf(group);
  let to = group, spot = { row, col };
  if (col < 0 || col + SPANS[tile.size].cols > layout.cells) {
    const next = columns[x + (cols > 0 ? 1 : -1)];
    to = next?.[Math.min(y, next.length - 1)];
    spot = { row: tile.row, col: cols > 0 ? 0 : layout.cells - SPANS[tile.size].cols };
  } else if (row < 0) {
    to = columns[x][y - 1];
    spot = { row: to && endRow(to.tiles), col };
  } else if (rows > 0 && tile.row >= endRow(others)) {
    to = columns[x][y + 1];
    spot = { row: 0, col };
  }
  if (!to) return false;
  moveTile(layout, key, to.key, spot);
  dropEmptyGroups(layout);
  return true;
}


// TILE STEPPER
// Steps a tile to where its nearest neighbor `other` is, for the keyboard while
// Horizontal, where the order decides every place.
export function stepTile(layout, key, other) {
  const { group } = findTile(layout, other);
  const index = group.tiles.findIndex((tile) => tile.key === other);
  moveTile(layout, key, group.key, { index });
  dropEmptyGroups(layout);
}


// GROUP SHIFTER
// Shifts a group one place in a direction, in the `shown` group columns while
// Vertical, or along the row; returns whether it could move.
export function shiftGroup(layout, key, direction, shown) {
  const back = direction === "left" || direction === "up";
  const across = direction === "left" || direction === "right";
  const vertical = layout.scroll === "vertical";
  if (vertical && across) {
    const columns = stackGroups(layout.groups, shown);
    const to = columns.findIndex((list) => list.some((g) => g.key === key)) + (back ? -1 : 1);
    if (to < 0 || to >= shown) return false;
    moveGroup(layout, key, null, to);
    return true;
  }
  const row = vertical
    ? stackGroups(layout.groups, shown).find((list) => list.some((g) => g.key === key))
    : lineGroups(layout.groups);
  const at = row.findIndex((g) => g.key === key);
  const next = row[at + (back ? -1 : 1)];
  if (!next) return false;
  if (back) moveGroup(layout, key, next.key, next.column);
  else moveGroup(layout, key, row[at + 2]?.key ?? null, next.column);
  return true;
}



// =============================================================================
// AUTOMATIC GROUPS
// =============================================================================
// Groups that fill themselves from one of the browser's lists. Any change to a
// tile that came that way pins it.


// THE GROUP FILLER
// Fills an automatic group from its source's live entry, after its pinned tiles
// and without the sites removed from it; with nothing to show, a notice tile
// says why.
export function fillGroup(group, { data, reason }) {
  const pinned = group.tiles.filter((tile) => !tile.auto);
  const old = new Map(group.tiles.filter((tile) => tile.auto).map((tile) => [tile.id, tile]));
  const taken = new Set([...pinned.map((tile) => tile.id), ...group.hidden.map((url) => "url:" + url)]);
  const found = [];
  // Makes a tile, or keeps the one there was so it stays put on the page.
  const add = (id, make, options) => found.push(Object.assign(old.get(id) ?? make(), { auto: true, size: group.size, ...options }));
  for (const { title, url, color = "", session = null } of data?.items ?? []) {
    const id = "url:" + webUrl(url);
    if (id === "url:" || taken.has(id)) continue;
    if (found.length === group.count) break;
    taken.add(id);
    add(id, () => newTile(id), { siteName: title, siteColor: color, session });
  }
  const notice = reason === "permission" ? "allow" : reason ? "gone" : data && !found.length && !pinned.length ? "empty" : "";
  if (notice) add("notice:" + notice, () => ({ ...newTile("clock:"), id: "notice:" + notice }), { size: SIZE.wide });
  group.tiles = [...pinned, ...found];
}


// AUTOMATIC TILE FREER
// Frees an automatic group's own tiles to flow around the pinned ones, which
// come first.
function freeAutomatic(group) {
  const auto = group.tiles.filter((tile) => tile.auto);
  for (const tile of auto) tile.row = tile.col = -1;
  group.tiles = [...group.tiles.filter((tile) => !tile.auto), ...auto];
}


// TILE PINNER
// Pins a tile that came by itself, so that it is saved and stays.
export function pinTile(tile) {
  tile.auto = false;
  tile.session = null;
}


// GROUP SOURCE SETTER
// Sets what fills a group; "" keeps the tiles it shows now by pinning them.
export function setSource(group, source) {
  if (!source) {
    group.tiles = group.tiles.filter((tile) => tileKind(tile) !== "notice");
    group.tiles.forEach(pinTile);
  }
  if (source !== group.source) group.hidden = [];
  group.source = source;
}
