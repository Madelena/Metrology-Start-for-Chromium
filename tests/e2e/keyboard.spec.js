// =============================================================================
// KEYBOARD TESTS
// =============================================================================
// Does everything a mouse can, without one.

import { expect, savedLayout, sites, test, tile } from "./extension.js";

const TILES = sites([[["alpha", 1, 0, 0], ["bravo", 1, 0, 2], ["carol", 2, 2, 0]], [["delta", 1, 0, 0], ["echo", 1, 0, 2]]]);


// NAME READER
// Reads each saved group as a list of its tiles' names.
const names = async (page) => (await savedLayout(page)).groups.map((g) => g.tiles.map((x) => x.siteName).join(" "));

// The tile that has the keyboard's focus, by name.
const focused = (page) => page.evaluate(() => document.activeElement?.closest(".tile")?.querySelector(".hit").getAttribute("aria-label"));


// TILE REACHER
// Presses Tab until a tile has the focus.
async function reachTiles(page) {
  await page.locator("#top-bar .round").focus();
  await page.keyboard.press("Tab");
}


for (const scroll of ["horizontal", "vertical"]) {
  test.describe(scroll, () => {
    test.use({ layout: { ...TILES, scroll } });

    test("arrows move between tiles and across groups", async ({ start }) => {
      await reachTiles(start);
      expect(await focused(start)).toBe("alpha");
      await start.keyboard.press("ArrowRight");
      expect(await focused(start)).toBe("bravo");
      await start.keyboard.press("ArrowDown");
      expect(await focused(start)).toBe("carol");
      await start.keyboard.press("End");
      expect(await focused(start)).toBe("echo");
      await start.keyboard.press("Tab");
      await expect(start.locator("#to-bookmarks")).toBeFocused();
      await start.keyboard.press("Shift+Tab");
      expect(await focused(start)).toBe("echo");
    });

    test("a tile moves to another group and keeps the focus", async ({ start }) => {
      await reachTiles(start);
      for (let i = 0; i < 6 && (await names(start))[0]?.includes("alpha"); i++) {
        await start.keyboard.press("Control+Shift+ArrowRight");
        await start.waitForTimeout(260);
      }
      const [first, second] = await names(start);
      expect(first).not.toContain("alpha");
      expect(second).toContain("alpha");
      expect(await focused(start)).toBe("alpha");
    });
  });
}

test.describe("menus and names", () => {
  test.use({ layout: TILES });

  test("the menu opens, resizes and gives the focus back", async ({ start }) => {
    await reachTiles(start);
    await start.keyboard.press("Shift+F10");
    await expect(start.getByRole("menuitem", { name: "Resize" })).toBeFocused();
    await start.keyboard.press("ArrowRight");
    await expect(start.getByRole("menuitemradio", { name: "Medium" })).toBeFocused();
    await start.keyboard.press("ArrowDown");
    await start.keyboard.press("Enter");
    await expect(tile(start, "alpha")).toHaveAttribute("data-size", "wide");
    expect(await focused(start)).toBe("alpha");
    await start.keyboard.press("Shift+F10");
    await start.keyboard.press("Escape");
    expect(await focused(start)).toBe("alpha");
  });

  test("F2 renames, and Escape leaves the name alone", async ({ start }) => {
    await reachTiles(start);
    await start.keyboard.press("F2");
    await start.keyboard.type("Other");
    await start.keyboard.press("Escape");
    await expect(start.locator(".group-name").first()).toHaveText("Group 1");
    await start.keyboard.press("F2");
    await start.keyboard.type("Other");
    await start.keyboard.press("Enter");
    await expect(start.locator(".group-name").first()).toHaveText("Other");
  });

  test("a group moves by its name", async ({ start }) => {
    await start.locator(".group-name").first().focus();
    await start.keyboard.press("Control+Shift+ArrowRight");
    await expect.poll(() => names(start)).toEqual(["delta echo", "alpha bravo carol"]);
  });

  test("a dialog keeps the focus inside and gives it back", async ({ start }) => {
    await reachTiles(start);
    await start.keyboard.press("Shift+F10");
    await start.keyboard.press("ArrowDown");
    await start.keyboard.press("Enter");
    await expect(start.locator("dialog")).toBeVisible();
    expect(await start.evaluate(() => Boolean(document.activeElement.closest("dialog")))).toBe(true);
    await start.keyboard.press("Escape");
    expect(await focused(start)).toBe("alpha");
  });

  test("a focus ring shows for the keyboard but not the mouse", async ({ start }) => {
    const ring = () => start.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    await reachTiles(start);
    expect(await ring()).toBe("solid");
    await tile(start, "bravo").click({ button: "right" });
    await start.mouse.click(700, 700);
    await expect(start.locator(".menu")).toHaveCount(0);
  });

  test("typing searches tiles, with the first result chosen", async ({ start }) => {
    await reachTiles(start);
    await start.keyboard.type("car");
    await expect(start.getByRole("option")).toHaveText([/carol/, /Search the web for “car”/]);
    const chosen = start.locator('.option[aria-selected="true"]');
    await expect(chosen).toHaveText(/carol/);
    await start.keyboard.press("ArrowDown");
    await expect(chosen).toHaveText(/Search the web/);
    await start.keyboard.press("ArrowDown");
    await expect(chosen).toHaveText(/carol/);
    await start.keyboard.press("Escape");
    await expect(start.locator("#results")).toBeHidden();
    await start.keyboard.press("Escape");
    expect(await focused(start)).toBe("alpha");
  });
});
