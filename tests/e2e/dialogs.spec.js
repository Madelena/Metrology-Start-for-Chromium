// =============================================================================
// DIALOG TESTS
// =============================================================================
// Checks Customize tile, Customize Metrology Start and backups.

import { readFile, writeFile } from "node:fs/promises";
import { expect, savedLayout, sites, test, tile } from "./extension.js";


// START CUSTOMIZER OPENER
// Opens Customize Metrology Start.
async function customizeStart(page) {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Customize..." }).click();
}


// TILE CUSTOMIZER OPENER
// Opens Customize tile for a tile.
async function customize(page, target) {
  await target.click({ button: "right", position: { x: 20, y: 20 } });
  await page.getByRole("menuitem", { name: "Customize..." }).click();
}


test.describe("Customize tile", () => {
  test.use({ layout: sites([[["alpha", 1, 0, 0], ["bravo", 1, 0, 2]]]) });

  test("shows edits at once, and Cancel undoes them", async ({ start }) => {
    const before = await savedLayout(start);
    await customize(start, tile(start, "alpha"));
    await start.getByRole("textbox", { name: "Name" }).fill("Renamed");
    await start.getByRole("combobox", { name: "Tile size" }).selectOption("Wide");
    await expect(tile(start, "alpha")).toHaveAttribute("data-size", "wide");
    await expect(start.locator(".preview-tile .name")).toHaveText("Renamed");
    expect(await savedLayout(start)).toEqual(before);
    await start.getByRole("button", { name: "Cancel" }).click();
    await expect(tile(start, "alpha")).toHaveAttribute("data-size", "medium");
    expect(await savedLayout(start)).toEqual(before);
  });

  test("the preview holds even a Large tile", async ({ start }) => {
    await customize(start, tile(start, "alpha"));
    await start.getByRole("combobox", { name: "Tile size" }).selectOption("Large");
    const [pane, shown] = [await start.locator(".preview-pane").boundingBox(), await start.locator(".preview-tile .tile").boundingBox()];
    expect(shown.x).toBeGreaterThanOrEqual(pane.x);
    expect(shown.x + shown.width).toBeLessThanOrEqual(pane.x + pane.width);
  });

  test("OK saves, and a bad link keeps it open", async ({ start }) => {
    await customize(start, tile(start, "alpha"));
    await start.getByRole("textbox", { name: "Name" }).fill("Renamed");
    await start.getByRole("combobox", { name: "Tile color" }).selectOption("Custom");
    await start.getByRole("button", { name: "#008a00" }).click();
    await start.getByRole("textbox", { name: "Link" }).fill("ftp://nope");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    await expect(start.getByRole("alert")).toBeVisible();
    await expect(start.locator("dialog")).toBeVisible();
    await start.getByRole("textbox", { name: "Link" }).fill("https://alpha.test/");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    await expect(start.locator("dialog")).toHaveCount(0);
    expect((await savedLayout(start)).groups[0].tiles[0]).toMatchObject({ label: "Renamed", color: "#008a00" });
  });

  test("adds a feed and a calendar, naming only the calendar's host", async ({ start, site }) => {
    await customize(start, tile(start, "alpha"));
    const feed = start.getByRole("textbox", { name: "Add an RSS feed" });
    await feed.fill(site.url + "news.xml");
    await feed.press("Tab");
    await expect(start.getByText("3 items, just now")).toBeVisible();
    const calendar = start.getByRole("textbox", { name: "Add a calendar" });
    await calendar.fill(site.url + "today.ics?key=secret");
    await calendar.press("Tab");
    await expect(start.getByText("Calendar on 127.0.0.1")).toBeVisible();
    await expect(start.getByText("3 items, just now")).toHaveCount(2);
    await expect(start.locator("dialog")).not.toContainText("key=");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    expect((await savedLayout(start)).groups[0].tiles[0].feeds).toHaveLength(2);
  });

  test("a click outside cancels, and one that drags out does not", async ({ start }) => {
    await customize(start, tile(start, "alpha"));
    const box = await start.locator("dialog").boundingBox();
    await start.mouse.move(box.x + 300, box.y + 30);
    await start.mouse.down();
    await start.mouse.move(5, 5);
    await start.mouse.up();
    await expect(start.locator("dialog")).toBeVisible();
    await start.mouse.click(5, 5);
    await expect(start.locator("dialog")).toHaveCount(0);
  });
});

test("the weather tile finds a place", async ({ start }) => {
  await start.locator('.tile[data-kind="weather"]').click();
  await start.getByRole("textbox", { name: "Place" }).fill("Springfield");
  await start.keyboard.press("Enter");
  await start.getByRole("button", { name: /Missouri/ }).click();
  await start.getByRole("combobox", { name: "Units" }).selectOption("celsius");
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await expect(start.locator('.tile[data-kind="weather"] .now .big').first()).toHaveText("12\u00b0");
  await expect(start.locator('.tile[data-kind="weather"] .name').first()).toHaveText("Springfield");
});

test("tile style, theme and scroll direction switch live and stay", async ({ start }) => {
  const root = start.locator("html");
  await customizeStart(start);
  await start.getByRole("combobox", { name: "Tile style" }).selectOption("fluent");
  await expect(root).toHaveAttribute("data-tile-style", "fluent");
  await start.getByRole("combobox", { name: "Theme" }).selectOption("light");
  await expect(root).toHaveAttribute("data-theme", "light");
  await start.getByRole("combobox", { name: "Scroll direction" }).selectOption("vertical");
  await expect(root).toHaveAttribute("data-scroll", "vertical");
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await start.reload();
  await start.waitForSelector(".tile");
  await expect(root).toHaveAttribute("data-tile-style", "fluent");
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("options sit in groups, which open when their row changes", async ({ start }) => {
  await customizeStart(start);
  const option = (role, name) => start.getByRole(role, { name, exact: true });
  await expect(option("switch", "Website colors")).toBeHidden();
  await expect(option("switch", "Tile backplate")).toBeHidden();
  await option("combobox", "Tile style").selectOption("fluent");
  await expect(option("switch", "Website colors")).toBeVisible();
  await expect(option("switch", "Tile backplate")).toBeVisible();

  await expect(option("combobox", "Background picture")).toBeHidden();
  await option("combobox", "Background").selectOption("picture");
  await expect(option("combobox", "Background picture")).toBeVisible();
  await expect(option("switch", "Tile blur")).toBeVisible();

  await expect(option("combobox", "Group columns")).toHaveCount(0);
  await option("combobox", "Scroll direction").focus();
  await option("combobox", "Scroll direction").selectOption("vertical");
  await expect(option("combobox", "Scroll direction")).toBeFocused();
  await expect(option("combobox", "Group columns")).toBeVisible();
  await expect(option("combobox", "Tiles per group")).toBeVisible();
  await option("combobox", "Scroll direction").selectOption("horizontal");
  await expect(option("combobox", "Group columns")).toHaveCount(0);
});

test("Escape in Customize Metrology Start puts the look back", async ({ start }) => {
  await customizeStart(start);
  await start.getByRole("combobox", { name: "Tile style" }).selectOption("fluent");
  await start.keyboard.press("Escape");
  await expect(start.locator("html")).toHaveAttribute("data-tile-style", "metro");
});

test.describe("backup", () => {
  test.use({ layout: { groups: [{ name: "Kept", tiles: [
    { id: "url:https://alpha.test/", siteName: "alpha", size: 1 }, { id: "calendar:", size: 2, feeds: [{ url: "ics:SITE/today.ics?key=secret" }] },
  ] }] } });

  test("exports without calendar links, resets, and imports again", async ({ start }, info) => {
    await customizeStart(start);
    const saved = start.waitForEvent("download");
    await start.getByRole("button", { name: "Export..." }).click();
    const file = info.outputPath("backup.json");
    await (await saved).saveAs(file);
    const text = await readFile(file, "utf8");
    expect(text).toContain("alpha.test");
    expect(text).not.toContain("secret");

    await start.getByRole("button", { name: "Reset..." }).click();
    await start.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(start.locator(".group-name").first()).toHaveText("Life at a glance");

    await customizeStart(start);
    const chooser = start.waitForEvent("filechooser");
    await start.getByRole("button", { name: "Import..." }).click();
    await (await chooser).setFiles(file);
    await expect(start.getByText("2 tiles")).toBeVisible();
    await start.getByRole("button", { name: "Import", exact: true }).click();
    await expect(start.locator(".group-name").first()).toHaveText("Kept");
  });

  test("refuses a file that is not a backup", async ({ start }, info) => {
    const file = info.outputPath("other.json");
    await writeFile(file, "{}");
    await customizeStart(start);
    const chooser = start.waitForEvent("filechooser");
    await start.getByRole("button", { name: "Import..." }).click();
    await (await chooser).setFiles(file);
    await expect(start.locator("#toast")).toContainText("Choose a backup file");
  });
});
