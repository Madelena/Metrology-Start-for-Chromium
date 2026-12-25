// =============================================================================
// TOUCH TESTS
// =============================================================================
// Drags, scrolls and pulls with a finger.

import { expect, savedLayout, sites, test, tile } from "./extension.js";

const TWO = sites([[["alpha", 1, 0, 0], ["bravo", 1, 0, 2]], [["carol", 1, 0, 0]]]);


// FINGER MAKER
// Makes a finger that presses, moves and lifts through the browser itself, so
// its gestures are real ones.
async function finger(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const send = (type, points) => session.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  let at = null;
  return {
    down: (x, y) => send("touchStart", [(at = { x, y })]),
    move: async (x, y, steps = 8) => {
      const from = at;
      for (let i = 1; i <= steps; i++) {
        at = { x: from.x + (x - from.x) * i / steps, y: from.y + (y - from.y) * i / steps };
        await send("touchMove", [at]);
      }
    },
    up: () => send("touchEnd", []),
  };
}


// OPEN CHECKER
// Checks whether All bookmarks is open.
const open = (page) => page.evaluate(() => document.getElementById("pages").classList.contains("bookmarks"));


for (const scroll of ["horizontal", "vertical"]) {
  test.describe(scroll, () => {
    test.use({ layout: { ...TWO, scroll } });

    test("a held tile can be dragged", async ({ start }) => {
      const touch = await finger(start);
      const from = await tile(start, "alpha").boundingBox(), to = await tile(start, "carol").boundingBox();
      await touch.down(from.x + 60, from.y + 60);
      await expect(start.locator(".lifted")).toBeVisible();
      await touch.move(to.x + 80, to.y + 60);
      await touch.up();
      await expect.poll(async () => (await savedLayout(start)).groups.map((g) => g.tiles.length)).toEqual([1, 2]);
    });

    test("a swipe up past the end opens All bookmarks", async ({ start }) => {
      const touch = await finger(start);
      await touch.down(900, 600);
      await touch.move(900, 560);
      await touch.up();
      await start.waitForTimeout(300);
      expect(await open(start)).toBe(false);
      await touch.down(900, 600);
      await touch.move(900, 380);
      await touch.up();
      await expect.poll(() => open(start)).toBe(true);
    });
  });
}
