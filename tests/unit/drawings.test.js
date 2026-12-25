// =============================================================================
// DRAWING TESTS
// =============================================================================
// Checks the shapes of the wallpapers in src/view/drawings.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { WALLPAPERS } from "../../src/model/layout.js";
import { DRAWINGS, randomizer } from "../../src/view/drawings.js";

test("every wallpaper is drawn, with three layers of sound shapes", () => {
  assert.deepEqual(Object.keys(DRAWINGS), WALLPAPERS);
  for (const [name, draw] of Object.entries(DRAWINGS)) {
    const layers = draw(randomizer(7919));
    assert.equal(layers.length, 3, name);
    for (const { tone, d, fade, picture } of layers.flat()) {
      if (picture) {
        assert.ok(existsSync(new URL(`../../wallpapers/${name}.webp`, import.meta.url)), `${name} has its picture`);
        continue;
      }
      assert.ok([1, 2, 3, 4, 5].includes(tone), `${name} has tone ${tone}`);
      assert.doesNotMatch(d + JSON.stringify(fade ?? {}), /NaN|undefined|null|Infinity/, name);
    }
  }
});

test("a wallpaper is the same every time", () => {
  for (const draw of Object.values(DRAWINGS)) assert.deepEqual(draw(randomizer(7919)), draw(randomizer(7919)));
});
