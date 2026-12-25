// =============================================================================
// ALL BOOKMARKS TESTS
// =============================================================================
// Pulls past the end of the tiles, and uses the bookmarks and browser tiles.

import { expect, savedLayout, sites, test } from "./extension.js";

const FEW = sites([[["alpha", 1, 0, 0]]]);
const MANY = sites(Array.from({ length: 6 }, (_, g) => ["a", "b", "c", "d", "e", "f"].map((n, i) => [`${n}${g}`, 1, Math.floor(i / 2) * 2, (i % 2) * 2])));


// WHEEL SCROLLER
// Turns the wheel a number of notches in one gesture.
async function wheel(page, notches, amount = 100) {
  for (let i = 0; i < notches; i++) await page.mouse.wheel(0, amount);
}


// OPEN CHECKER
// Checks whether All bookmarks is open.
const open = (page) => page.evaluate(() => document.getElementById("pages").classList.contains("bookmarks"));


// BOOKMARK MAKER
// Makes a folder with three bookmarks on the bookmarks bar.
const fill = (page) => page.evaluate(async () => {
  const [{ children: [bar] }] = await chrome.bookmarks.getTree();
  const folder = await chrome.bookmarks.create({ parentId: bar.id, title: "Reading" });
  for (const name of ["Zebra facts", "apple pie", "42 answers"]) {
    await chrome.bookmarks.create({ parentId: folder.id, title: name, url: `https://${name.replace(" ", "-")}.test/` });
  }
});


test.describe("the pull, when the tiles all fit", () => {
  test.use({ layout: FEW });

  test("goes on past the threshold and comes back", async ({ start }) => {
    await start.mouse.move(600, 400);
    await wheel(start, 1);
    await start.waitForTimeout(500);
    expect(await open(start)).toBe(false);
    expect(await start.evaluate(() => getComputedStyle(document.getElementById("pages")).transform)).toMatch(/none|, 0\)$/);
    await wheel(start, 4);
    await expect.poll(() => open(start)).toBe(true);
    await expect(start.locator("#to-start")).toBeFocused();
    await start.waitForTimeout(500);
    await wheel(start, 4, -100);
    await expect.poll(() => open(start)).toBe(false);
  });

  test("the button and Escape work too", async ({ start }) => {
    await start.locator("#to-bookmarks").click();
    await expect.poll(() => open(start)).toBe(true);
    await start.keyboard.press("Escape");
    expect(await open(start)).toBe(false);
  });
});

test.describe("the pull, when the tiles do not fit", () => {
  test.use({ layout: MANY });

  test("one long scroll stops at the end, and the next one pulls", async ({ start }) => {
    await start.mouse.move(600, 400);
    await wheel(start, 40);
    await expect.poll(() => start.evaluate(() => {
      const node = document.getElementById("surface");
      return node.scrollLeft >= node.scrollWidth - node.clientWidth - 1;
    })).toBe(true);
    expect(await open(start)).toBe(false);
    await start.waitForTimeout(500);
    await wheel(start, 4);
    await expect.poll(() => open(start)).toBe(true);
  });
});

test.describe("with less motion", () => {
  test.use({ layout: FEW });

  test("nothing moves until the page changes", async ({ start }) => {
    await start.emulateMedia({ reducedMotion: "reduce" });
    await start.mouse.move(600, 400);
    await wheel(start, 1);
    expect(await start.evaluate(() => document.getElementById("pages").classList.contains("pulling"))).toBe(false);
    await wheel(start, 3);
    await expect.poll(() => open(start)).toBe(true);
  });
});

test.describe("the list", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "bookmarks:", size: 3 }, { id: "topsites:", size: 0 }] }] } });

  test("lists by folder and by letter, and jumps", async ({ start }) => {
    await fill(start);
    await start.locator("#to-bookmarks").click();
    await expect(start.locator(".section-name")).toContainText(["Reading"]);
    await expect(start.locator(".bookmark")).toHaveText(["Zebra facts", "apple pie", "42 answers"]);
    await start.getByRole("button", { name: "A to Z" }).click();
    await expect(start.locator(".section-name")).toHaveText(["#", "A", "Z"]);
    await expect(start.locator(".bookmark")).toHaveText(["42 answers", "apple pie", "Zebra facts"]);
    await start.locator(".section-name").first().click();
    await expect(start.locator("#jump-grid button:enabled")).toHaveCount(3);
    await start.locator("#jump-grid").getByRole("button", { name: "Z" }).click();
    await expect(start.locator('[data-letter="Z"]')).toBeFocused();
    await start.keyboard.press("ArrowDown");
    await expect(start.locator(".bookmark").last()).toBeFocused();
  });

  test("pins, edits and deletes a bookmark", async ({ start }) => {
    await fill(start);
    await start.locator("#to-bookmarks").click();
    const apple = start.locator(".bookmark", { hasText: "apple" });
    await apple.click({ button: "right" });
    await start.getByRole("menuitem", { name: "Pin to Start" }).click();
    await expect.poll(async () => (await savedLayout(start)).groups?.[0].tiles.at(-1).id).toBe("url:https://apple-pie.test/");
    await apple.click({ button: "right" });
    await start.getByRole("menuitem", { name: "Edit..." }).click();
    await start.getByRole("textbox", { name: "Name" }).fill("Apple tart");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    const tart = start.locator(".bookmark", { hasText: "Apple tart" });
    await tart.click({ button: "right" });
    await start.getByRole("menuitem", { name: "Delete..." }).click();
    await expect(start.locator("dialog")).toContainText("Apple tart");
    await start.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(start.locator(".bookmark")).toHaveCount(2);
  });

  test("a folder tile lists its bookmarks and follows changes", async ({ start }) => {
    await start.evaluate(async () => {
      const [{ children: [bar] }] = await chrome.bookmarks.getTree();
      await chrome.bookmarks.create({ parentId: bar.id, title: "On the bar", url: "https://bar.test/" });
    });
    await expect(start.locator('.tile[data-kind="bookmarks"] .item')).toHaveText(["On the bar"]);
    await start.locator('.tile[data-kind="bookmarks"] .hit').focus();
    await start.keyboard.press("Shift+Tab");
    await start.keyboard.press("Tab");
    await start.keyboard.press("Enter");
    await expect(start.locator(".item").first()).toBeFocused();
    await start.keyboard.press("Escape");
    await expect(start.locator('.tile[data-kind="bookmarks"] .hit')).toBeFocused();
  });
});
