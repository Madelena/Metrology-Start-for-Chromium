// =============================================================================
// TILE PLACEMENT TESTS
// =============================================================================
// Pins src/model/arrange.js, with Metrology Start's own cases for the rules
// ported from it.

import { test } from "node:test";
import assert from "node:assert/strict";
import * as arrange from "../../src/model/arrange.js";

const { SPANS, arrangeTiles, reflowTiles, packColumns, dropOrder, nearestBox } = arrange;


// TILE MAKER
// Makes a tile of `size` at `row`, `col`.
const at = (size, row = -1, col = -1) => ({ size, row, col });


// CELL SHOWER
// Shows each tile as "size@row,col", to compare a whole group at once.
const show = (tiles) => tiles.map((t) => `${t.size}@${t.row},${t.col}`).join(" ");


// RANDOM NUMBER SEEDER
// Seeds a small random number generator, so a failure can be repeated.
function seeded(seed) {
  return (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
}


// RANDOM GROUP MAKER
// Makes up to 14 tiles, some unplaced, overlapping or off the right edge.
function randomGroup(random, cells) {
  return Array.from({ length: random(15) }, () =>
    random(5) ? at(random(4), random(13), random(cells + 3)) : at(random(4)));
}


// FAULT FINDER
// Finds what is wrong with an arrangement, or "" when nothing is.
function fault(tiles, cells) {
  for (const [i, t] of tiles.entries()) {
    const step = arrange.cellStep(t.size);
    if (t.row < 0 || t.col < 0) return "unplaced: " + show(tiles);
    if (t.col + SPANS[t.size].cols > cells) return "outside: " + show(tiles);
    if (t.row % step || t.col % step) return "off its block: " + show(tiles);
    if (tiles.slice(0, i).some((o) => arrange.collides(t, o))) return "overlap: " + show(tiles);
  }
  return "";
}

test("arrangeTiles pushes an overlapped tile straight down", () => {
  const tiles = [at(1, 0, 0), at(1, 0, 0), at(0, 1, 1)];
  assert.equal(show(arrangeTiles(tiles, 6)), "1@0,0 1@2,0 0@4,1");
  assert.equal(show(arrangeTiles(tiles, 6, { anchor: 1 })), "1@2,0 1@0,0 0@4,1");
  const wide = [at(1, 0, 0), at(1, 0, 2), at(1, 2, 0), at(2, 0, 0)];
  assert.equal(show(arrangeTiles(wide, 6, { anchor: 3 })), "1@2,0 1@2,2 1@4,0 2@0,0");
});

test("arrangeTiles clamps and snaps", () => {
  const tiles = [at(1, 1, 5), at(2, 3, 3), at(0, 7, 9), at(3, 5, 1)];
  assert.equal(show(arrangeTiles(tiles, 6, { collapse: false })), "1@0,4 2@2,2 0@7,5 3@4,0");
});

test("arrangeTiles collapses only whole empty bands", () => {
  const tiles = [at(1, 4, 2), at(0, 9, 0)];
  assert.equal(show(arrangeTiles(tiles, 6, { collapse: false })), "1@4,2 0@9,0");
  assert.equal(show(arrangeTiles(tiles, 6)), "1@0,2 0@3,0");
  assert.equal(show(arrangeTiles([at(1, 0, 4)], 6)), "1@0,4");
});

test("arrangeTiles flows unplaced tiles into the first free cells", () => {
  const six = [at(1), at(1), at(1), at(1), at(0), at(2)];
  assert.equal(show(arrangeTiles(six, 6)), "1@0,0 1@0,2 1@0,4 1@2,0 0@2,2 2@4,0");
  assert.equal(show(arrangeTiles([at(0), at(1, 0, 0), at(3)], 6)), "0@0,2 1@0,0 3@2,0");
  assert.deepEqual(arrangeTiles([], 6), []);
});

test("arrangeTiles keeps its invariants on random groups", () => {
  const random = seeded(20261224);
  for (let round = 0; round < 2000; round++) {
    const cells = round % 2 ? 6 : 8;
    const tiles = randomGroup(random, cells);
    const anchor = tiles.length ? random(tiles.length + 1) - 1 : -1;
    const collapse = random(2) === 1;
    const before = structuredClone(tiles);
    const out = arrangeTiles(tiles, cells, { anchor, collapse });
    assert.equal(fault(out, cells), "");
    assert.deepEqual(tiles, before, "the input was changed");
    if (!collapse && anchor >= 0 && arrange.isPlaced(tiles[anchor])) {
      const step = arrange.cellStep(tiles[anchor].size);
      assert.equal(out[anchor].row, tiles[anchor].row - (tiles[anchor].row % step));
    }
    const settled = arrangeTiles(out, cells);
    assert.equal(show(arrangeTiles(settled, cells)), show(settled));
  }
});

test("reflowTiles moves between 6 and 8 cells and back", () => {
  const six = Array.from({ length: 6 }, (_, i) => at(1, Math.floor(i / 3) * 2, (i % 3) * 2));
  const wide = reflowTiles(six, 8);
  assert.equal(show(wide), "1@0,0 1@0,2 1@0,4 1@0,6 1@2,0 1@2,2");
  assert.equal(show(reflowTiles(wide, 6)), show(six));
  const mixed = [at(2, 0, 0), at(0, 0, 4), at(0, 1, 5), at(1, 2, 0), at(0)];
  assert.equal(show(reflowTiles(mixed, 8)), "2@0,0 0@0,4 0@1,5 1@0,6 0@-1,-1");
});

test("reflowTiles leaves what arrangeTiles would not move", () => {
  const random = seeded(660066);
  for (let round = 0; round < 1000; round++) {
    const [from, to] = round % 2 ? [6, 8] : [8, 6];
    const out = reflowTiles(arrangeTiles(randomGroup(random, from), from), to);
    assert.equal(fault(out, to), "");
    assert.equal(show(arrangeTiles(out, to)), show(out));
  }
});

test("packColumns fills down, then starts the next column", () => {
  const { spots, cols } = packColumns([at(1), at(1), at(2), at(1), at(3)], 6);
  assert.equal(show(spots.map((s, i) => ({ size: [1, 1, 2, 1, 3][i], ...s }))),
    "1@0,0 1@0,2 2@2,0 1@4,0 3@0,4");
  assert.equal(cols, 8);
  assert.equal(packColumns([], 6).cols, 0);
});

test("packColumns never overlaps, overflows or goes back a column", () => {
  const random = seeded(8);
  for (let round = 0; round < 1000; round++) {
    const rows = 4 + random(4) * 2 + random(2);
    const tiles = Array.from({ length: random(20) }, () => at(random(4)));
    const { spots, cols } = packColumns(tiles, rows);
    const placed = spots.map((s, i) => ({ ...tiles[i], ...s }));
    assert.equal(fault(placed, cols), "");
    assert.ok(arrange.rowCount(placed) <= rows);
    const columns = placed.map((t) => Math.floor(t.col / 4));
    assert.deepEqual(columns, columns.toSorted((a, b) => a - b));
  }
});

test("dropOrder finds the place that packs nearest the pointer", () => {
  const tiles = [at(1), at(1), at(1), at(1)];
  assert.equal(dropOrder(tiles, 1, 6, 0, 0), 0);
  assert.equal(dropOrder(tiles, 1, 6, 2.2, 1.7), 3);
  assert.equal(dropOrder(tiles, 1, 6, 5, 9), 4);
  assert.equal(dropOrder([], 3, 6, 9, 9), 0);
});

test("groups fold into the last column shown, and line up by column", () => {
  const groups = [{ n: "a", column: 0 }, { n: "b", column: 2 }, { n: "c", column: 0 }, { n: "d", column: 1 }];
  const names = (list) => list.map((g) => g.n).join("");
  assert.deepEqual(arrange.stackGroups(groups, 2).map(names), ["ac", "bd"]);
  assert.equal(names(arrange.lineGroups(groups)), "acdb");
});

test("nearestBox moves by position", () => {
  const box = (name, left, top, w = 100, h = 100) => ({ name, left, top, right: left + w, bottom: top + h });
  const a = box("a", 0, 0), b = box("b", 104, 0), c = box("c", 0, 104, 204), d = box("d", 400, 104);
  const all = [a, b, c, d];
  assert.equal(nearestBox(a, all, "right"), b);
  assert.equal(nearestBox(b, all, "down"), c);
  assert.equal(nearestBox(c, all, "right"), d);
  assert.equal(nearestBox(b, all, "right"), d);
  assert.equal(nearestBox(a, all, "left"), null);
  assert.equal(nearestBox(c, all, "up"), a);
});
