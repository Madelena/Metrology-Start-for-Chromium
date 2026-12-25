// =============================================================================
// TILE TESTS
// =============================================================================
// Adds, edits, moves and removes tiles as someone would, and checks what is
// saved.

import { expect, savedLayout, sites, test, tile } from "./extension.js";

const TWO = sites([[["alpha", 1, 0, 0], ["bravo", 1, 0, 2], ["carol", 2, 2, 0]], [["delta", 1, 0, 0], ["echo", 1, 0, 2]]]);


// NAME READER
// Reads each saved group as a list of its tiles' names.
const names = async (page) => (await savedLayout(page)).groups.map((g) => g.tiles.map((x) => x.siteName).join(" "));


// DRAGGER
// Drags a tile by its middle to a point.
async function drag(page, name, x, y) {
  await tile(page, name).hover();
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.move(x + 1, y);
}


// TILE MENU PICKER
// Picks a path of items from a tile's menu.
async function pick(page, name, ...items) {
  await tile(page, name).click({ button: "right" });
  for (const item of items) await page.getByRole("menuitem", { name: item }).or(page.getByRole("menuitemradio", { name: item })).click();
}


test("a new install shows its first tiles", async ({ start }) => {
  await expect(start.locator(".group")).toHaveCount(4);
  // The other groups show what earlier tests left in the browser's history.
  await expect(start.locator(".group").first().locator(".tile")).toHaveCount(3);
  await expect(start.locator(".group-name").first()).toHaveText("Life at a glance");
});

test("adding a website finds its name, icon, color and feed", async ({ start, site }) => {
  await start.getByRole("button", { name: "More", exact: true }).click();
  await start.getByRole("menuitem", { name: "Add website tile..." }).click();
  await start.getByRole("textbox", { name: "Link" }).fill("nonsense");
  await start.keyboard.press("Enter");
  await expect(start.getByRole("alert")).toContainText("http://");
  await start.getByRole("textbox", { name: "Link" }).fill(site.url);
  await start.keyboard.press("Enter");
  await expect(start.locator("dialog")).toHaveCount(0);
  await expect.poll(async () => (await savedLayout(start)).groups[0].tiles.at(-1)).toMatchObject({
    id: "url:" + site.url, siteName: "Fixture Site", siteColor: "#7a1fa2", feeds: [{ url: site.url + "news.xml" }],
  });
  await expect(start.locator('.tile[data-kind="url"] .headline').first()).toContainText("Harbor bridge");
});

test.describe("with website tiles", () => {
  test.use({ layout: TWO });

  test("resizing and unpinning from the menu, with undo", async ({ start }) => {
    await pick(start, "alpha", "Resize", "Large");
    await expect(tile(start, "alpha")).toHaveAttribute("data-size", "large");
    await pick(start, "bravo", "Unpin from Start");
    await expect(tile(start, "bravo")).toHaveCount(0);
    await expect.poll(() => names(start)).toEqual(["alpha carol", "delta echo"]);
    await start.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => names(start)).toEqual(["alpha bravo carol", "delta echo"]);
  });

  test("dragging a tile into another group", async ({ start }) => {
    const to = await tile(start, "echo").boundingBox();
    await drag(start, "alpha", to.x + 60, to.y + 60);
    await expect(start.locator(".lifted")).toBeVisible();
    await start.mouse.up();
    await expect(start.locator(".lifted")).toHaveCount(0);
    await expect.poll(() => names(start)).toEqual(["bravo carol", "delta alpha echo"]);
  });

  test("Escape puts a dragged tile back", async ({ start }) => {
    const to = await tile(start, "echo").boundingBox();
    await drag(start, "alpha", to.x + 60, to.y + 60);
    await start.keyboard.press("Escape");
    await start.mouse.up();
    await expect(start.locator(".lifted")).toHaveCount(0);
    await expect.poll(() => names(start)).toEqual(["alpha bravo carol", "delta echo"]);
    await expect(tile(start, "alpha")).toBeVisible();
  });

  test("dropping past the last group starts a new one", async ({ start }) => {
    const { x, y } = await tile(start, "echo").boundingBox();
    await drag(start, "alpha", x + 60, y + 60);
    const zone = await start.locator(".new-group").boundingBox();
    await start.mouse.move(zone.x + 100, zone.y + 100, { steps: 5 });
    await expect(start.locator(".new-group")).toHaveClass(/over/);
    await start.mouse.up();
    await expect.poll(() => names(start)).toEqual(["bravo carol", "delta echo", "alpha"]);
  });

  test("dragging a group by its grip", async ({ start }) => {
    const first = start.locator(".group").first();
    await first.locator(".group-header").hover();
    await first.locator(".grip").hover();
    await start.mouse.down();
    await start.mouse.move(1200, 200, { steps: 8 });
    await expect(start.locator(".insert-bar")).toBeVisible();
    await start.mouse.up();
    await expect.poll(() => names(start)).toEqual(["delta echo", "alpha bravo carol"]);
  });

  test("renaming a group in place", async ({ start }) => {
    await start.getByRole("button", { name: "Group 1" }).click();
    await start.getByRole("textbox", { name: "Group name" }).fill("Work");
    await start.keyboard.press("Enter");
    await expect(start.getByRole("button", { name: "Work" })).toBeFocused();
    expect((await savedLayout(start)).groups[0].name).toBe("Work");
  });

  test("a change in one tab shows in another", async ({ start, shared }) => {
    const other = await shared.newPage();
    await other.goto("chrome://newtab/");
    await pick(start, "alpha", "Resize", "Wide");
    await expect(tile(other, "alpha")).toHaveAttribute("data-size", "wide");
  });

  test("a tile is a link to its site", async ({ start }) => {
    await expect(tile(start, "alpha").locator(".hit")).toHaveAttribute("href", "https://alpha.test/");
    await expect(tile(start, "alpha").getByRole("link", { name: "alpha" })).toBeVisible();
  });
});

test.describe("while vertical", () => {
  test.use({ layout: { ...TWO, scroll: "vertical" } });

  test("a dropped tile keeps its cell", async ({ start }) => {
    const box = await tile(start, "carol").boundingBox();
    await drag(start, "alpha", box.x + box.width + 5 + 62, box.y + 62);
    await start.mouse.up();
    const { groups } = await savedLayout(start);
    expect(groups[0].tiles.find((x) => x.siteName === "alpha")).toMatchObject({ row: 2, col: 4 });
  });

  test("a tile dropped under a group column starts a group there", async ({ start }) => {
    const { x, y } = await tile(start, "echo").boundingBox();
    await drag(start, "alpha", x + 60, y + 60);
    const zone = await start.locator(".new-group").nth(1).boundingBox();
    await start.mouse.move(zone.x + 100, zone.y + 20, { steps: 5 });
    await start.mouse.up();
    await expect.poll(() => names(start)).toEqual(["bravo carol", "delta echo", "alpha"]);
    expect((await savedLayout(start)).groups[2].column).toBe(1);
  });

  test("a group dropped under another joins its column", async ({ start }) => {
    const first = start.locator(".group").first();
    await first.locator(".group-header").hover();
    await first.locator(".grip").hover();
    await start.mouse.down();
    const { x, y, height } = await start.locator(".group").nth(1).boundingBox();
    await start.mouse.move(x + 80, y + height + 30, { steps: 8 });
    await start.mouse.up();
    await expect.poll(async () => (await savedLayout(start)).groups.map((g) => `${g.column}${g.name}`)).toEqual(["1Group 2", "1Group 1"]);
  });

  test("going to horizontal and back leaves every cell as it was", async ({ start }) => {
    const cells = async () => (await savedLayout(start)).groups.map((g) => g.tiles.map((x) => [x.siteName, x.row, x.col]));
    const before = await cells();
    for (const way of ["horizontal", "vertical"]) {
      await start.getByRole("button", { name: "More", exact: true }).click();
      await start.getByRole("menuitem", { name: "Customize..." }).click();
      await start.getByRole("combobox", { name: "Scroll direction" }).selectOption(way);
      await start.getByRole("button", { name: "OK", exact: true }).click();
      await expect.poll(async () => (await savedLayout(start)).scroll).toBe(way);
    }
    expect(await cells()).toEqual(before);
  });
});
