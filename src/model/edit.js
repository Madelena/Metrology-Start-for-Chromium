// =============================================================================
// LAYOUT EDITS
// =============================================================================
// Every change to which tiles there are and where they sit. Each edits the
// layout it is given, which src/state.js has already copied.

import {
  arrangeTiles, endRow, inReadingOrder, lineGroups, reflowTiles, SPANS, stackGroups,
} from "./arrange.js";
import { newGroup } from "./layout.js";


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
// group on screen.
export function addTile(layout, tile, groupKey) {
  if (!layout.groups.length) layout.groups.push(newGroup());
  const group = layout.groups.find((g) => g.key === groupKey) ?? lineGroups(layout.groups)[0];
  if (layout.scroll === "vertical") Object.assign(tile, { row: endRow(group.tiles), col: 0 });
  group.tiles.push(tile);
}


// TILE REMOVER
// Removes a tile, and its group when that leaves it empty.
export function removeTile(layout, key) {
  for (const group of layout.groups) group.tiles = group.tiles.filter((t) => t.key !== key);
  layout.groups = layout.groups.filter((g) => g.tiles.length);
}


// TILE RESIZER
// Resizes a tile, which keeps its place while others make room.
export function resizeTile(layout, key, size) {
  const { group, tile } = findTile(layout, key);
  tile.size = size;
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
// - `collapse`: removes empty bands, default true; false while dragging
export function moveTile(layout, key, groupKey, spot = {}) {
  const { group: from, tile } = findTile(layout, key);
  from.tiles = from.tiles.filter((t) => t !== tile);
  let to = layout.groups.find((g) => g.key === groupKey);
  if (!to) {
    to = newGroup([], spot.column ?? Math.max(...layout.groups.map((g) => g.column)));
    layout.groups.push(to);
  }
  if (layout.scroll === "vertical") {
    Object.assign(tile, { row: spot.row ?? 0, col: spot.col ?? 0 });
    to.tiles.push(tile);
    to.tiles = arrangeTiles(to.tiles, layout.cells, {
      anchor: to.tiles.length - 1, collapse: spot.collapse,
    });
  } else {
    to.tiles.splice(spot.index ?? to.tiles.length, 0, tile);
    clearCells(to);
    if (from !== to) tile.row = tile.col = -1;
  }
  return to.key;
}


// EMPTY GROUP DROPPER
// Drops the groups that an edit left without tiles.
export function dropEmptyGroups(layout) {
  layout.groups = layout.groups.filter((g) => g.tiles.length);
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
