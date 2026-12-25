// =============================================================================
// LAYOUT EDIT TESTS
// =============================================================================
// Checks the edits in src/model/edit.js in both scroll directions.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as edits from "../../src/model/edit.js";
import { newGroup, newTile, readLayout, writeLayout } from "../../src/model/layout.js";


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


// AUTOMATIC GROUP MAKER
// Makes a layout with a group filled from sites named by letter, beside an
// ordinary one.
function makeAutomatic(scroll, ...names) {
  const layout = make(scroll, [[0, "z"]]);
  layout.groups.push(newGroup([], 1, "", { source: "topsites:", count: 4 }));
  fill(layout, ...names);
  return layout;
}


// TEST GROUP FILLER
// Fills the automatic group again, as when the browser's list changes.
function fill(layout, ...names) {
  const items = names.map((name) => ({ title: name, url: `https://${name}.test/` }));
  edits.fillGroup(layout.groups.find((group) => group.source), { data: { items } });
  edits.settle(layout);
}

test("an automatic group fills up, and keeps the tiles that stay", () => {
  const layout = makeAutomatic("horizontal", "a", "b", "b", "c", "d", "e");
  assert.deepEqual(letters(layout), ["z", "abcd"]);
  const kept = key(layout, "c");
  fill(layout, "c", "e");
  assert.deepEqual(letters(layout), ["z", "ce"]);
  assert.equal(key(layout, "c"), kept);
  assert.deepEqual(writeLayout(layout).groups[1].tiles, []);
});

test("a tile removed from an automatic group stays out", () => {
  const layout = makeAutomatic("horizontal", "a", "b");
  edits.removeTile(layout, key(layout, "a"));
  fill(layout, "a", "b", "c");
  assert.deepEqual(letters(layout), ["z", "bc"]);
});

test("a tile dropped between groups starts one there", () => {
  const across = make("horizontal", [[0, "a", "b"], [1, "c"]]);
  edits.moveTile(across, key(across, "a"), null, { before: across.groups[1].key });
  assert.deepEqual(letters(across), ["b", "a", "c"]);
  assert.deepEqual(across.groups.map((g) => g.column), [0, 1, 1]);
});

test("a tile dropped between group columns opens one, up to the next empty one", () => {
  const down = make("vertical", [[0, "a", "b"], [1, "c"], [3, "d"]]);
  edits.moveTile(down, key(down, "a"), null, { column: 1, between: true });
  assert.deepEqual(letters(down), ["b", "c", "d", "a"]);
  assert.deepEqual(down.groups.map((g) => g.column), [0, 2, 3, 1]);
  assert.equal(down.columns, 3);
  edits.moveTile(down, key(down, "b"), null, { column: 0, between: true });
  assert.deepEqual(down.groups.map((g) => g.column), [1, 3, 4, 2, 0]);
  assert.equal(down.columns, 4);
});

test("a tile dragged within an automatic group is pinned first in it", () => {
  for (const scroll of ["horizontal", "vertical"]) {
    const layout = makeAutomatic(scroll, "a", "b", "c");
    edits.moveTile(layout, key(layout, "c"), layout.groups[1].key, { index: 0, row: 0, col: 0 });
    fill(layout, "a", "b");
    assert.deepEqual(letters(layout), ["z", "cab"], scroll);
    assert.equal(writeLayout(layout).groups[1].tiles.length, 1);
  }
});

test("a tile dragged out of an automatic group is not added again", () => {
  const layout = makeAutomatic("horizontal", "a", "b");
  edits.moveTile(layout, key(layout, "a"), layout.groups[0].key, { index: 1 });
  fill(layout, "a", "b");
  assert.deepEqual(letters(layout), ["za", "b"]);
});

test("a new tile goes to an ordinary group, and an empty automatic one stays", () => {
  const layout = makeAutomatic("horizontal", "a");
  edits.addTile(layout, newTile("url:https://n.test/"));
  assert.deepEqual(letters(layout), ["zn", "a"]);
  fill(layout);
  edits.dropEmptyGroups(layout);
  assert.deepEqual(layout.groups[1].tiles.map((tile) => tile.id), ["notice:empty"]);
  edits.fillGroup(layout.groups[1], { reason: "permission" });
  assert.deepEqual(layout.groups[1].tiles.map((tile) => tile.id), ["notice:allow"]);
  assert.deepEqual(writeLayout(layout).groups[1].tiles, []);
});

test("a group turned from automatic keeps the tiles it shows", () => {
  const layout = makeAutomatic("vertical", "a", "b");
  edits.setSource(layout.groups[1], "");
  edits.settle(layout);
  assert.equal(writeLayout(layout).groups[1].tiles.length, 2);
});
