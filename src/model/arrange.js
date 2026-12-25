// =============================================================================
// TILE PLACEMENT
// =============================================================================
// Every rule for where tiles go, as pure functions that src/view draws from.


// Cells across and down for Small, Medium, Wide and Large.
export const SPANS = [
  { cols: 1, rows: 1 },
  { cols: 2, rows: 2 },
  { cols: 4, rows: 2 },
  { cols: 4, rows: 4 },
];

// Cells across one column of a group while Scroll direction is Horizontal.
const PACK_COLS = 4;

// The most group columns there can be while Scroll direction is Vertical.
export const MOST_COLUMNS = 6;


// CELL STEPPER
// Steps a tile size to its alignment: Small tiles sit on any cell, larger ones
// on every other cell, so they stay in 2x2 blocks.
export function cellStep(size) {
  return size === 0 ? 1 : 2;
}


// COLLISION CHECKER
// Checks whether two placed tiles cover a common cell.
export function collides(a, b) {
  const s = SPANS[a.size], t = SPANS[b.size];
  return a.col < b.col + t.cols && b.col < a.col + s.cols &&
         a.row < b.row + t.rows && b.row < a.row + s.rows;
}


// PLACEMENT CHECKER
// Checks whether a tile has a cell of its own yet.
export function isPlaced(tile) {
  return tile.row >= 0 && tile.col >= 0;
}


// READING ORDER SORTER
// Sorts tiles top to bottom, then left to right, with unplaced ones last in the
// order they came.
export function inReadingOrder(tiles) {
  return tiles.slice().sort((a, b) => {
    if (isPlaced(a) !== isPlaced(b)) return isPlaced(a) ? -1 : 1;
    return isPlaced(a) ? a.row - b.row || a.col - b.col : 0;
  });
}


// ROW COUNTER
// Counts the rows of cells that tiles reach down to.
export function rowCount(tiles) {
  return tiles.reduce((rows, t) => Math.max(rows, t.row + SPANS[t.size].rows), 0);
}


// END ROW FINDER
// Finds the row a new tile takes below all the others, on a 2x2 block.
export function endRow(tiles) {
  const rows = rowCount(tiles);
  return rows + (rows % 2);
}



// =============================================================================
// VERTICAL
// =============================================================================
// Groups a set number of cells wide, whose tiles keep the cells they are given.


// THE TILE ARRANGER
// Arranges a group `cells` wide, returning copies in the same order that no
// longer overlap; ported from Metrology Start's ArrangeTiles.
// opts:
// - `anchor`: the index of the tile that never gets pushed, default -1 for none
// - `collapse`: removes empty two-row bands, default true; a drop preview
//   passes false so its cells match the pointer
//
// Example: a Medium tile dropped on another takes its cells, and the other
// moves straight down by two rows.
export function arrangeTiles(tiles, cells, { anchor = -1, collapse = true } = {}) {
  const out = tiles.map((t) => ({ ...t }));
  const order = inReadingOrder(out.filter((_, i) => i !== anchor || !isPlaced(out[i])));
  if (out[anchor] && isPlaced(out[anchor])) order.unshift(out[anchor]);

  const done = [];
  const fits = (t) =>
    t.col + SPANS[t.size].cols <= cells && !done.some((d) => collides(t, d));
  for (const tile of order) {
    const step = cellStep(tile.size);
    if (isPlaced(tile)) {
      tile.col = Math.min(tile.col, cells - SPANS[tile.size].cols);
      tile.col -= tile.col % step;
      tile.row -= tile.row % step;
      while (!fits(tile)) tile.row += step;
    } else {
      placeFirstFree(tile, cells, step, fits);
    }
    done.push(tile);
  }
  if (collapse) collapseBands(out);
  return out;
}


// FIRST FREE CELL PLACER
// Places `tile` in the first cell, row by row, that `fits` accepts.
function placeFirstFree(tile, cells, step, fits) {
  // Always ends, since the rows below every tile are empty.
  for (tile.row = 0; ; tile.row += step) {
    for (tile.col = 0; tile.col + SPANS[tile.size].cols <= cells; tile.col += step) {
      if (fits(tile)) return;
    }
  }
}


// EMPTY BAND COLLAPSER
// Collapses each two-row band that is empty across the group, in place.
function collapseBands(tiles) {
  // Whole bands, not single rows, keep larger tiles on their 2x2 blocks.
  for (let band = 0; band < rowCount(tiles);) {
    if (tiles.some((t) => t.row < band + 2 && t.row + SPANS[t.size].rows > band)) {
      band += 2;
    } else {
      for (const t of tiles) if (t.row >= band + 2) t.row -= 2;
    }
  }
}


// TILE REFLOWER
// Reflows a group's placed tiles into a new width, packing them first-fit in
// reading order, with Small tiles that share a 2x2 block staying together;
// ported from Metrology Start's ReflowTiles.
//
// Example: six Medium tiles, three across in 6 cells, become four across and
// two below in 8 cells.
export function reflowTiles(tiles, cells) {
  const out = tiles.map((t) => ({ ...t }));
  const blocks = new Map();
  for (const tile of out.filter(isPlaced)) {
    const row = tile.row >> 1, col = tile.col >> 1;
    const span = SPANS[tile.size];
    const key = tile.size === 0 ? `${row},${col}` : tile;
    if (!blocks.has(key)) {
      const wide = Math.ceil(span.cols / 2), tall = Math.ceil(span.rows / 2);
      blocks.set(key, { row, col, wide, tall, tiles: [] });
    }
    blocks.get(key).tiles.push(tile);
  }
  const taken = new Set();
  const across = cells / 2;
  // Lists the blocks an item would cover at `row`, `col`.
  const covered = (item, row, col) => {
    const list = [];
    for (let r = 0; r < item.tall; r++) {
      for (let c = 0; c < item.wide; c++) list.push(`${row + r},${col + c}`);
    }
    return list;
  };
  const sorted = [...blocks.values()].sort((a, b) => a.row - b.row || a.col - b.col);
  for (const item of sorted) {
    let spot = null;
    for (let row = 0; !spot; row++) {
      for (let col = 0; !spot && col + item.wide <= across; col++) {
        const list = covered(item, row, col);
        if (!list.some((key) => taken.has(key))) {
          spot = { row, col };
          list.forEach((key) => taken.add(key));
        }
      }
    }
    for (const tile of item.tiles) {
      tile.row = spot.row * 2 + (tile.row % 2);
      tile.col = spot.col * 2 + (tile.col % 2);
    }
  }
  return out;
}



// =============================================================================
// HORIZONTAL
// =============================================================================
// Groups as tall as the window, whose tiles go by their order alone, as in
// Windows 8.


// THE COLUMN PACKER
// Packs tiles in order into columns PACK_COLS wide and `rows` tall, returning
// each one's cell and the group's width; a later tile may fill a gap in the
// current column, but never goes back to an earlier one.
export function packColumns(tiles, rows) {
  const tall = Math.max(4, rows - (rows % 2));
  const placed = [];
  let column = 0;
  for (const { size } of tiles) {
    const spot = { size, row: -1, col: -1 };
    const step = cellStep(size);
    const span = SPANS[size];
    while (!isPlaced(spot)) {
      for (let row = 0; !isPlaced(spot) && row + span.rows <= tall; row += step) {
        for (let col = 0; col + span.cols <= PACK_COLS; col += step) {
          const at = { size, row, col: column * PACK_COLS + col };
          if (placed.some((p) => collides(p, at))) continue;
          Object.assign(spot, at);
          break;
        }
      }
      if (!isPlaced(spot)) column++;
    }
    placed.push(spot);
  }
  const cols = placed.reduce((most, p) => Math.max(most, p.col + SPANS[p.size].cols), 0);
  return { spots: placed.map(({ row, col }) => ({ row, col })), cols };
}


// DROP ORDER FINDER
// Finds where in `tiles` a tile of `size` goes so that it packs closest to
// `row`, `col`, both of which may be fractions, or last when they are past the
// group's right edge.
export function dropOrder(tiles, size, rows, row, col) {
  if (col >= packColumns(tiles, rows).cols) return tiles.length;
  let best = 0, least = Infinity;
  for (let i = 0; i <= tiles.length; i++) {
    const list = tiles.toSpliced(i, 0, { size });
    const at = packColumns(list, rows).spots[i];
    const distance = Math.hypot(at.row - row, at.col - col);
    if (distance < least) [best, least] = [i, distance];
  }
  return best;
}



// =============================================================================
// GROUPS
// =============================================================================
// Which group column each group shows in, and the order across the page.


// GROUP STACKER
// Stacks groups into `shown` group columns, folding those saved further right
// into the last one, and returns a list of groups for each.
export function stackGroups(groups, shown) {
  const columns = Array.from({ length: Math.max(1, shown) }, () => []);
  for (const g of groups) columns[Math.min(Math.max(0, g.column), columns.length - 1)].push(g);
  return columns;
}


// EMPTY COLUMN FINDER
// Finds the first group column from `at` on that has no groups.
export function emptyColumn(groups, at) {
  while (groups.some((g) => g.column === at)) at++;
  return at;
}


// GROUP LINER
// Lines groups up in one row, by group column and then by order within it.
export function lineGroups(groups) {
  return groups.map((g, i) => [g, i])
    .sort(([a, i], [b, j]) => a.column - b.column || i - j)
    .map(([g]) => g);
}



// =============================================================================
// MOVING BY POSITION
// =============================================================================
// Arrow keys go to what is nearest on screen, whichever group it is in.


// NEAREST BOX FINDER
// Finds the box nearest to `from` in `direction` ("left", "right", "up" or
// "down"), or null when nothing lies that way.
export function nearestBox(from, boxes, direction) {
  const across = direction === "left" || direction === "right";
  const forward = direction === "right" || direction === "down";
  const [start, end] = across ? ["left", "right"] : ["top", "bottom"];
  const [low, high] = across ? ["top", "bottom"] : ["left", "right"];
  let best = null, least = Infinity;
  for (const box of boxes) {
    if (box === from) continue;
    const ahead = forward ? box[start] - from[end] : from[start] - box[end];
    // Half a pixel forgives boxes that share a rounded edge.
    if (ahead < -0.5) continue;
    const gap = Math.max(0, box[low] - from[high], from[low] - box[high]);
    const offset = Math.abs(box[low] - from[low]);
    const score = ahead + gap * 3 + offset * 0.1;
    if (score < least) [best, least] = [box, score];
  }
  return best;
}
