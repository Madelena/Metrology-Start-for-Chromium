// =============================================================================
// ALL BOOKMARKS TESTS
// =============================================================================
// Pulls past the end of the tiles, and uses the bookmarks and browser tiles.

import { expect, savedLayout, sites, test } from "./extension.js";

const FEW = sites([[["alpha", 1, 0, 0]]]);
const MANY = sites(Array.from({ length: 6 }, (_, g) => ["a", "b", "c", "d", "e", "f"].map((n, i) => [`${n}${g}`, 1, Math.floor(i / 2) * 2, (i % 2) * 2])));


// WHEEL SCROLLER
// Turns the wheel a number of notches in one gesture, all from inside the page,
// as a pause between them on a busy computer would split the gesture.
const wheel = (page, notches, amount = 100) => page.evaluate(([notches, amount]) => {
  const target = document.elementFromPoint(600, 400);
  for (let i = 0; i < notches; i++) target.dispatchEvent(new WheelEvent("wheel", { deltaY: amount, bubbles: true, cancelable: true }));
}, [notches, amount]);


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

test.describe("the button, while vertical", () => {
  // Reads how much of the button's height is inside the window, from 0 to 1.
  const shown = (page) => page.locator("#to-bookmarks").evaluate((node) => {
    const { top, height } = node.getBoundingClientRect();
    return Math.max(0, Math.min(1, (innerHeight - top) / height));
  });

  test.describe("when the tiles do not fit", () => {
    test.use({ layout: { ...MANY, scroll: "vertical", columns: 1 } });

    test("scrolls in right below the last tiles", async ({ start }) => {
      expect(await shown(start)).toBe(0);
      const scroll = (back) => start.locator("#surface").evaluate((node, back) => (node.scrollTop = node.scrollHeight - node.clientHeight - back), back);
      // Reads the space between the last tile and the button.
      const gap = async () => {
        const last = await start.locator(".tile").last().boundingBox();
        return Math.round((await start.locator("#to-bookmarks").boundingBox()).y - last.y - last.height);
      };
      await scroll(80);
      await expect.poll(() => shown(start)).toBe(0);
      for (const back of [40, 20, 0]) {
        await scroll(back);
        await expect.poll(gap).toBe(14);
      }
      expect(await shown(start)).toBe(1);
      await start.locator("#to-bookmarks").click();
      await expect.poll(() => open(start)).toBe(true);
    });

    test("comes into view when the keyboard reaches it", async ({ start }) => {
      await start.locator(".tile .hit").first().focus();
      await start.keyboard.press("Tab");
      await expect(start.locator("#to-bookmarks")).toBeFocused();
      await expect.poll(() => shown(start)).toBe(1);
    });
  });

  test.describe("when the tiles all fit", () => {
    test.use({ layout: { ...FEW, scroll: "vertical" } });

    test("always shows", async ({ start }) => {
      expect(await shown(start)).toBe(1);
    });
  });
});

test.describe("the pull, when the tiles do not fit", () => {
  test.use({ layout: MANY });

  test("one long scroll stops at the end, and the next one pulls", async ({ start }) => {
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
    await wheel(start, 1);
    expect(await start.evaluate(() => document.getElementById("pages").classList.contains("pulling"))).toBe(false);
    await wheel(start, 3);
    await expect.poll(() => open(start)).toBe(true);
  });
});

test.describe("the list", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "clock:" }] }] } });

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

  test("typing filters the list, and Escape closes the filter first", async ({ start }) => {
    await fill(start);
    await start.locator("#to-bookmarks").click();
    await expect(start.locator(".bookmark")).toHaveCount(3);
    const filter = start.getByRole("searchbox", { name: "Filter bookmarks" });
    await expect(filter).toBeHidden();
    await start.keyboard.type("app");
    await expect(filter).toHaveValue("app");
    await expect(start.locator(".bookmark")).toHaveText(["apple pie"]);
    await start.keyboard.press("ArrowDown");
    await expect(start.locator(".bookmark")).toBeFocused();
    await start.keyboard.type("x");
    await expect(start.getByText("No bookmarks match \u201cappx\u201d")).toBeVisible();
    await start.keyboard.press("Escape");
    await expect(filter).toBeHidden();
    await expect(start.locator(".bookmark")).toHaveCount(3);
    expect(await open(start)).toBe(true);
    await start.keyboard.press("Escape");
    expect(await open(start)).toBe(false);
  });

  test("Enter in the filter opens the first match", async ({ start }) => {
    await fill(start);
    await start.locator("#to-bookmarks").click();
    await expect(start.locator(".bookmark")).toHaveCount(3);
    await start.evaluate(() => (chrome.tabs.update = (_, { url }) => (document.title = url)));
    await start.keyboard.type("answers");
    await start.keyboard.press("Enter");
    await expect(start).toHaveTitle("https://42-answers.test/");
  });

  for (const searchPosition of ["left", "center", "right"]) {
    test.describe(`with the search box ${searchPosition}`, () => {
      test.use({ layout: { searchPosition, groups: [{ tiles: [{ id: "clock:" }] }] } });

      test("the title shows, and the view switch is at the right", async ({ start }) => {
        await fill(start);
        await start.getByRole("button", { name: "All bookmarks" }).click();
        await expect(start.getByRole("heading", { name: "All bookmarks" })).toBeVisible();
        const space = () => start.locator(".segmented").evaluate((node) =>
          node.closest("header").clientWidth - parseFloat(getComputedStyle(node.closest("header")).paddingRight) - node.getBoundingClientRect().right);
        await expect.poll(space).toBeLessThan(1);
      });
    });
  }

  for (const reducedMotion of ["no-preference", "reduce"]) test(`a folder's name stays at the top, and no bookmark shows behind it: motion ${reducedMotion}`, async ({ start }) => {
    await start.emulateMedia({ reducedMotion });
    await fill(start);
    await start.evaluate(async () => {
      const [{ id }] = await chrome.bookmarks.search({ title: "Reading" });
      for (let i = 0; i < 90; i++) await chrome.bookmarks.create({ parentId: id, title: `page ${i}`, url: `https://${i}.test/` });
    });
    await start.locator("#to-bookmarks").click();
    await expect(start.locator(".bookmark")).toHaveCount(93);
    const heading = start.locator("#bookmarks-list h2").first();
    await expect(start.locator(".bookmark-grid").first()).toHaveCSS("clip-path", "none");
    // The list is too short to scroll until its folders are laid out.
    await expect.poll(() => start.locator("#bookmarks-list").evaluate((list) => (list.scrollTop = 430) && list.scrollTop)).toBe(430);
    expect(await heading.evaluate((node) => node.getBoundingClientRect().top - node.closest("#bookmarks-list").getBoundingClientRect().top)).toBe(0);
    // How far the bookmarks are cut off, less how far they go past the heading,
    // where 3 pixels are left for the focus ring.
    await expect.poll(() => heading.evaluate((node) => {
      const grid = node.parentElement.querySelector(".bookmark-grid"), box = grid.getBoundingClientRect();
      const [, share] = getComputedStyle(grid).clipPath.match(/inset\(([\d.]+)%/) ?? [];
      return Math.round((box.height * share) / 100 - (node.getBoundingClientRect().bottom - box.top));
    })).toBe(-3);

    // The keyboard never leaves the focus behind the heading.
    await start.locator(".bookmark").last().focus();
    for (let i = 0; i < 20; i++) await start.keyboard.press("ArrowUp");
    const clear = await start.locator(".bookmark:focus").evaluate((node) =>
      node.getBoundingClientRect().top >= node.closest("section").querySelector("h2").getBoundingClientRect().bottom);
    expect(clear).toBe(true);
  });

  test("hides a folder, and shows it again", async ({ start }) => {
    await fill(start);
    await start.evaluate(async () => {
      const [{ children: [bar] }] = await chrome.bookmarks.getTree();
      const { id } = await chrome.bookmarks.create({ parentId: bar.id, title: "Recipes" });
      await chrome.bookmarks.create({ parentId: id, title: "Soup", url: "https://soup.test/" });
    });
    // Chooses a command from a folder's menu.
    const hide = async (name) => {
      await start.locator(".section-name", { hasText: name }).click({ button: "right" });
      await start.getByRole("menuitem", { name: "Hide" }).click();
    };
    await start.locator("#to-bookmarks").click();
    await expect(start.locator(".bookmark")).toHaveCount(4);
    await hide("Reading");
    await expect(start.locator(".bookmark")).toHaveText(["Soup"]);
    await expect(start.locator(".section-name", { hasText: "Recipes" })).toBeFocused();
    await start.locator("#toast").getByRole("button", { name: "Undo" }).click();
    await expect(start.locator(".bookmark")).toHaveCount(4);
    await expect(start.locator("#hidden-folders")).toHaveCount(0);

    await hide("Reading");
    await start.getByRole("button", { name: "A to Z" }).click();
    await expect(start.locator(".bookmark")).toHaveText(["Soup"]);
    await start.getByRole("button", { name: "By folder" }).click();
    await start.reload();
    await start.locator("#to-bookmarks").click();
    await hide("Recipes");
    await expect(start.getByText("Every folder with bookmarks is hidden")).toBeVisible();
    await start.getByRole("button", { name: "Hidden folders (2)" }).click();
    await start.getByRole("menuitem", { name: "Show Recipes" }).click();
    await expect(start.locator(".bookmark")).toHaveText(["Soup"]);
    await start.getByRole("button", { name: "Hidden folders (1)" }).click();
    await start.getByRole("menuitem", { name: "Show Reading" }).click();
    await expect(start.locator(".bookmark")).toHaveCount(4);
    await expect(start.locator("#hidden-folders")).toHaveCount(0);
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
});
