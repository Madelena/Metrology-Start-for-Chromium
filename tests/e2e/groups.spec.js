// =============================================================================
// AUTOMATIC GROUP TESTS
// =============================================================================
// Checks the groups that fill themselves from the browser's lists.

import { expect, savedLayout, test } from "./extension.js";

test.use({ layout: { groups: [
  { name: "Mine", column: 0, tiles: [{ id: "clock:", size: 1 }] },
  { column: 1, source: "bookmarks:", tiles: [] },
] } });


// BOOKMARK ADDER
// Adds bookmarks named by letter to the bookmarks bar.
const bookmark = (page, ...names) => page.evaluate(async (all) => {
  const [{ children: [bar] }] = await chrome.bookmarks.getTree();
  for (const name of all) await chrome.bookmarks.create({ parentId: bar.id, title: name, url: `https://${name}.test/` });
}, names);


// GROUP FINDER
// Finds the automatic group.
const group = (page) => page.locator(".group").nth(1);


// NAME CHECKER
// Checks the names of the automatic group's tiles, in the order of their places.
const expectNames = (page, ...expected) => expect.poll(() => group(page).locator('.tile[data-kind="url"]').evaluateAll((all) => all
  .map((tile) => ({ name: tile.querySelector(".name").textContent, row: +tile.style.getPropertyValue("--row"), col: +tile.style.getPropertyValue("--col") }))
  .sort((a, b) => a.row - b.row || a.col - b.col).map(({ name }) => name))).toEqual(expected);


test("fills up, follows the browser, and goes by its folder's name", async ({ start }) => {
  await expect(group(start)).toContainText("Nothing here yet");
  await bookmark(start, "alpha", "beta");
  await expectNames(start, "alpha", "beta");
  await expect(group(start).locator(".group-name")).toHaveText("Bookmarks bar");
  await bookmark(start, "gamma");
  await expectNames(start, "alpha", "beta", "gamma");
  await start.reload();
  await expectNames(start, "alpha", "beta", "gamma");
  // Many changes at once arrive while the first is still being read.
  await bookmark(start, "delta", "epsilon", "zeta", "eta", "theta", "iota");
  await expectNames(start, "alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta");
});

test("a removed tile stays out until it is shown again", async ({ start }) => {
  await bookmark(start, "alpha", "beta");
  await group(start).locator(".tile", { hasText: "alpha" }).click({ button: "right" });
  await start.getByRole("menuitem", { name: "Remove from this group" }).click();
  await expectNames(start, "beta");
  await start.getByRole("button", { name: "Undo" }).click();
  await expectNames(start, "alpha", "beta");
  await group(start).locator(".tile", { hasText: "alpha" }).click({ button: "right" });
  await start.getByRole("menuitem", { name: "Remove from this group" }).click();
  await start.reload();
  await expectNames(start, "beta");

  await group(start).locator(".group-name").click({ button: "right" });
  await start.getByRole("menuitem", { name: "Customize..." }).click();
  await start.getByRole("button", { name: "Show again" }).click();
  await expectNames(start, "alpha", "beta");
  await start.getByRole("combobox", { name: "Tile size" }).selectOption({ label: "Small" });
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await expect(group(start).locator('.tile[data-size="small"]')).toHaveCount(2);
});

test("a pinned tile stays when its bookmark goes", async ({ start }) => {
  await bookmark(start, "alpha", "beta");
  await group(start).locator(".tile", { hasText: "beta" }).click({ button: "right" });
  await start.getByRole("menuitem", { name: "Pin to this group" }).click();
  await expectNames(start, "beta", "alpha");
  await expect.poll(async () => (await savedLayout(start)).groups[1].tiles.map((tile) => tile.id)).toEqual(["url:https://beta.test/"]);
  await start.evaluate(async () => {
    for (const { id } of await chrome.bookmarks.search("test")) await chrome.bookmarks.remove(id);
  });
  await expectNames(start, "beta");
});

test("a group can be made automatic, and ordinary again", async ({ start }) => {
  await bookmark(start, "alpha");
  await start.locator(".group-name").first().click({ button: "right" });
  await start.getByRole("menuitem", { name: "Customize..." }).click();
  await start.getByRole("combobox", { name: "Fill with" }).selectOption({ label: "Bookmarks" });
  await expect(start.locator('.group').first().locator('.tile[data-kind="url"]')).toHaveCount(1);
  await start.getByRole("combobox", { name: "Fill with" }).selectOption({ label: "Only the tiles I pin" });
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(async () => (await savedLayout(start)).groups[0].tiles.map((tile) => tile.id)).toEqual(["clock:", "url:https://alpha.test/"]);
});

test("a group's name is cut short only when its group has no room", async ({ start }) => {
  const cut = () => start.locator(".group-name").evaluateAll((names) => names.map((name) => name.scrollWidth > name.clientWidth));
  await expect.poll(cut).toEqual([false, false]);
  await start.locator(".group-name").first().click();
  await start.getByRole("textbox", { name: "Group name" }).fill("A name much too long for a group this narrow, whatever the size of its text");
  await start.keyboard.press("Enter");
  await expect.poll(cut).toEqual([true, false]);
  const [name, tiles] = await Promise.all([".group-name", ".group-tiles"].map((part) => start.locator(part).first().boundingBox()));
  expect(name.x + name.width).toBeLessThan(tiles.x + tiles.width);
});

test("a group's icon stays to the left of its name as both leave", async ({ start }) => {
  await start.setViewportSize({ width: 280, height: 700 });
  const title = group(start).locator(".group-title");
  await expect(title.locator(process.platform === "win32" ? ".mark .symbol" : ".mark .icon")).toHaveCount(1);
  for (const share of [0, 0.8, 1]) {
    await start.locator("#surface").evaluate((node, part) => (node.scrollLeft = part * (node.scrollWidth - node.clientWidth)), share);
    const [mark, name] = [await title.locator(".mark").boundingBox(), await title.locator(".group-name").boundingBox()];
    expect(name.x - mark.x - mark.width).toBeCloseTo(4, 0);
  }
});

test("an automatic group can be added and removed", async ({ start }) => {
  await start.locator(".group-name").first().click({ button: "right" });
  await start.getByRole("menuitem", { name: "Add automatic group" }).click();
  await start.getByRole("menuitem", { name: "Recently closed" }).click();
  const added = start.locator(".group", { has: start.locator(".group-name", { hasText: "Recently closed" }) });
  await expect(added).toHaveCount(1);
  await added.locator(".group-name").click({ button: "right" });
  await start.getByRole("menuitem", { name: "Remove group" }).click();
  await expect(added).toHaveCount(0);
});

test("a closed tab comes back from its tile", async ({ start, shared, site }) => {
  await start.locator(".group-name").first().click({ button: "right" });
  await start.getByRole("menuitem", { name: "Add automatic group" }).click();
  await start.getByRole("menuitem", { name: "Recently closed" }).click();
  const other = await shared.newPage();
  await other.goto(site.url);
  await other.close();
  const closed = start.locator(".tile", { hasText: "Welcome | Fixture Site" }).first();
  await expect(closed).toBeVisible();
  const back = shared.waitForEvent("page");
  await closed.click();
  await expect.poll(async () => (await back).url()).toBe(site.url);
});

test.describe("the icons of a group that fills itself", () => {
  test.use({ layout: { groups: [{ name: "Saved", source: "bookmarks:", size: 1, tiles: [] }] } });

  test("come from a site that may be read, and are kept", async ({ start, site }) => {
    await start.evaluate(async (url) => {
      const [{ children: [bar] }] = await chrome.bookmarks.getTree();
      await chrome.bookmarks.create({ parentId: bar.id, title: "Fixture", url: url + "story/1?from=here" });
    }, site.url);
    const picture = start.locator(".tile .tile-icon img").first();
    await expect(picture).toHaveAttribute("src", /^blob:/);
    const keys = () => start.evaluate(() => new Promise((done) => {
      indexedDB.open("metrology-start").onsuccess = ({ target: { result } }) => {
        result.transaction("live").objectStore("live").getAllKeys().onsuccess = ({ target }) => done(target.result);
      };
    }));
    await expect.poll(keys).toEqual(["icon:" + site.url]);
    site.hits.length = 0;
    await start.reload();
    await expect(picture).toHaveAttribute("src", /^blob:/);
    expect(site.hits).toEqual([]);
    await start.locator(".group-name").click({ button: "right" });
    await start.getByRole("menuitem", { name: "Customize..." }).click();
    await expect(start.getByRole("button", { name: "Allowed" })).toBeDisabled();
  });
});

test.describe("a group of pinned websites", () => {
  test.use({ layout: { groups: [{ name: "Home", tiles: [{ id: "url:SITE/", size: 1 }] }] } });

  test("can read sharper icons as well", async ({ start }) => {
    await expect(start.locator(".tile .tile-icon img").first()).toHaveAttribute("src", /^blob:/);
    await start.locator(".group-name").click({ button: "right" });
    await start.getByRole("menuitem", { name: "Customize..." }).click();
    await expect(start.locator("dialog")).toContainText("Sharper icons");
    await expect(start.locator("dialog")).not.toContainText("Tile size");
  });
});
