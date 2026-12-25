// =============================================================================
// LAYOUT EDIT TESTS
// =============================================================================
// Checks the edits in src/model/edit.js in both scroll directions.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as edits from "../../src/model/edit.js";
import { newTile, readLayout } from "../../src/model/layout.js";


// TEST LAYOUT MAKER
// Makes a settled layout from group columns and tiles named by letter.
function make(scroll, groups) {
  const { layout } = readLayout({ scroll, groups: groups.map(([column, ...ids]) => ({
    column, tiles: ids.map((id) => ({ id: `url:https://${id}.test/`, size: 1 })),
  })) });
  edits.settle(layout);
  return layout;
}


// LETTER READER
// Reads each group back as a string of its tiles' letters.
const letters = (layout) => layout.groups.map((g) => g.tiles.map((t) => t.id[12]).join(""));


// KEY FINDER
// Finds the key of the tile with a letter.
const key = (layout, letter) =>
  layout.groups.flatMap((g) => g.tiles).find((t) => t.id[12] === letter).key;


test("a new tile goes below the others, or into the first group on screen", () => {
  const layout = make("vertical", [[1, "a"], [0, "b"]]);
  edits.addTile(layout, newTile("url:https://c.test/"));
  assert.deepEqual(letters(layout), ["a", "bc"]);
  const { tile } = edits.findTile(layout, key(layout, "c"));
  assert.deepEqual([tile.row, tile.col], [2, 0]);
});

test("a tile can be added when there are no groups", () => {
  const layout = make("horizontal", []);
  edits.addTile(layout, newTile("clock:"));
  assert.equal(layout.groups.length, 1);
});

test("removing the last tile of a group removes the group", () => {
  const layout = make("horizontal", [[0, "a"], [1, "b"]]);
  edits.removeTile(layout, key(layout, "a"));
  assert.deepEqual(letters(layout), ["b"]);
});

test("a resized tile keeps its place while the next one moves", () => {
  const layout = make("vertical", [[0, "a", "b", "c"]]);
  edits.resizeTile(layout, key(layout, "a"), 2);
  edits.settle(layout);
  const a = edits.findTile(layout, key(layout, "a")).tile;
  assert.deepEqual([a.row, a.col], [0, 0]);
  const cells = layout.groups[0].tiles.map((t) => `${t.row},${t.col}`);
  assert.equal(new Set(cells).size, 3);
});

test("moving a tile by order repacks only the group it lands in", () => {
  const layout = make("horizontal", [[0, "a", "b"], [1, "c", "d"]]);
  edits.moveTile(layout, key(layout, "a"), layout.groups[1].key, { index: 1 });
  assert.deepEqual(letters(layout), ["b", "cad"]);
});

test("moving a tile to no group starts a new one", () => {
  const layout = make("horizontal", [[0, "a", "b"]]);
  edits.moveTile(layout, key(layout, "a"), null);
  assert.deepEqual(letters(layout), ["b", "a"]);
});

test("a nudged tile goes on into the next group column", () => {
  const layout = make("vertical", [[0, "a"], [1, "b"]]);
  const a = key(layout, "a");
  assert.ok(edits.nudgeTile(layout, a, "right", 2));
  assert.ok(edits.nudgeTile(layout, a, "right", 2));
  assert.deepEqual(letters(layout), ["a", "b"]);
  assert.ok(edits.nudgeTile(layout, a, "right", 2));
  assert.deepEqual(letters(layout).map((g) => [...g].sort().join("")), ["ab"]);
});

test("a tile at the outer edge can't be nudged further", () => {
  const layout = make("vertical", [[0, "a"]]);
  assert.equal(edits.nudgeTile(layout, key(layout, "a"), "left", 1), false);
  assert.equal(edits.nudgeTile(layout, key(layout, "a"), "up", 1), false);
});

test("a stepped tile takes its neighbor's place, forward and back", () => {
  const layout = make("horizontal", [[0, "a", "b", "c"]]);
  edits.stepTile(layout, key(layout, "a"), key(layout, "b"));
  assert.deepEqual(letters(layout), ["bac"]);
  edits.stepTile(layout, key(layout, "a"), key(layout, "b"));
  assert.deepEqual(letters(layout), ["abc"]);
});

test("groups shift along the row, and between and within group columns", () => {
  const row = make("horizontal", [[0, "a"], [0, "b"], [1, "c"]]);
  assert.ok(edits.shiftGroup(row, row.groups[0].key, "right"));
  assert.deepEqual(letters(row), ["b", "a", "c"]);
  assert.equal(edits.shiftGroup(row, row.groups[0].key, "left"), false);

  const stack = make("vertical", [[0, "a"], [0, "b"], [1, "c"]]);
  const a = stack.groups[0].key;
  assert.ok(edits.shiftGroup(stack, a, "down", 2));
  assert.deepEqual(letters(stack).filter((g) => g !== "c"), ["b", "a"]);
  assert.ok(edits.shiftGroup(stack, a, "right", 2));
  assert.equal(stack.groups.find((g) => g.key === a).column, 1);
  assert.equal(edits.shiftGroup(stack, a, "right", 2), false);
});

test("going from 3 to 4 Medium tiles a group keeps every tile", () => {
  const layout = make("vertical", [[0, "a", "b", "c", "d"]]);
  edits.setCells(layout, 8);
  edits.settle(layout);
  assert.equal(layout.cells, 8);
  assert.equal(letters(layout)[0].length, 4);
});
