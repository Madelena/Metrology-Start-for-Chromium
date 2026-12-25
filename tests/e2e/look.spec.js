// =============================================================================
// ICON AND COLOR TESTS
// =============================================================================
// Checks website colors, Icon style and icons that would blend into their tile.

import { expect, savedLayout, test } from "./extension.js";

const BLUE = "rgb(0, 90, 159)", PURPLE = "rgb(122, 31, 162)";


// START CUSTOMIZER OPENER
// Opens Customize Metrology Start.
async function customizeStart(page) {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Customize..." }).click();
}


// FILL READER
// Reads the color a tile is filled with, without its transparency.
const fill = (page) => page.locator(".tile").first().evaluate((tile) => {
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  context.fillStyle = getComputedStyle(tile).getPropertyValue("--tile-color") || getComputedStyle(tile).getPropertyValue("--accent-dark1");
  context.fillRect(0, 0, 1, 1);
  return `rgb(${[...context.getImageData(0, 0, 1, 1).data].slice(0, 3).join(", ")})`;
});


test.describe("a website tile", () => {
  test.use({ layout: { accent: "#0078d4", groups: [{ tiles: [{ id: "url:SITE/", size: 1, siteName: "alpha", siteColor: "#0b6e0b" }] }] } });

  test("takes its site's color when updated, unless Website colors is off", async ({ start }) => {
    await customizeStart(start);
    await start.getByRole("button", { name: "More options for Tile style" }).click();
    await start.getByRole("button", { name: "Update website colors" }).click();
    await expect(start.locator("#toast")).toContainText("1 website color found");
    await expect.poll(() => fill(start)).toBe(PURPLE);
    expect((await savedLayout(start)).groups[0].tiles[0].siteColor).toBe("#7a1fa2");
    await customizeStart(start);
    await start.getByRole("button", { name: "More options for Tile style" }).click();
    await start.getByRole("switch", { name: "Website colors" }).click();
    await expect.poll(() => fill(start)).toBe(BLUE);
  });

  test("can follow its site by itself", async ({ start }) => {
    await start.locator(".tile").click({ button: "right" });
    await start.getByRole("menuitem", { name: "Customize..." }).click();
    await start.getByRole("combobox", { name: "Tile color" }).selectOption("Website color");
    await expect.poll(() => fill(start)).toBe(PURPLE);
    await start.getByRole("button", { name: "OK", exact: true }).click();
    await expect.poll(async () => (await savedLayout(start)).groups[0].tiles[0]).toMatchObject({ color: "site", siteColor: "#7a1fa2" });
  });
});


test("the tab's icon follows light and dark mode", async ({ start }) => {
  const icons = await start.locator('link[rel="icon"]').evaluateAll((links) => links.map((link) => ({ url: link.href, used: matchMedia(link.media).matches })));
  expect(icons.map(({ used }) => used)).toEqual([true, false]);
  const color = () => start.locator("path").evaluate((path) => getComputedStyle(path).stroke);
  for (const { url } of icons) {
    await start.goto(url);
    await start.emulateMedia({ colorScheme: "light" });
    expect(await color()).toBe("rgb(31, 31, 31)");
    await start.emulateMedia({ colorScheme: "dark" });
    expect(await color()).toBe("rgb(255, 255, 255)");
  }
});

test("only typed text can be selected", async ({ start }) => {
  const selected = () => start.evaluate(() => String(getSelection()));
  const title = await start.locator("#page-title").boundingBox();
  const search = start.getByRole("combobox", { name: "Search" });
  const box = await search.boundingBox();
  await start.mouse.move(title.x + 2, title.y + title.height / 2);
  await start.mouse.down();
  await start.mouse.move(box.x + box.width - 5, box.y + box.height / 2, { steps: 6 });
  await start.mouse.up();
  expect(await selected()).toBe("");
  await start.keyboard.press("Control+a");
  expect(await selected()).toBe("");
  await search.fill("harbor");
  await search.dblclick();
  expect(await selected()).toBe("harbor");
});

test.describe("an icon", () => {
  const icons = { purple: "#7a1fa2", white: "#ffffff", black: "#000000" };
  test.use({ layout: { tileStyle: "metro", groups: [{ tiles: Object.keys(icons).map((name) => ({
    id: `url:https://${name}.test/`, size: 1, siteName: name, siteIcon: `image:${name}`, siteColor: "#7a1fa2",
  })) }] } });

  test("stays visible in every look, and follows the theme", async ({ start }) => {
    await start.evaluate(async (icons) => {
      const { keepPicture } = await import("/src/model/store.js");
      for (const [name, color] of Object.entries(icons)) {
        const cross = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><path d="M20 0h8v20h20v8H28v20h-8V28H0v-8h20z" fill="${color}"/></svg>`;
        await keepPicture(new Blob([cross], { type: "image/svg+xml" }), name);
      }
    }, icons);
    await start.reload();
    // The class of each icon, in the order of `icons`.
    const classes = () => start.locator(".tile .static img").evaluateAll((all) => all.map((img) => img.className));
    await expect.poll(classes).toEqual(["glyph light", "", ""]);

    await customizeStart(start);
    await start.getByRole("combobox", { name: "Icon style" }).selectOption("Glass");
    await expect.poll(classes).toEqual(["glyph light", "glass light", "glyph light"]);
    await start.getByRole("button", { name: "More options for Tile style" }).click();
    await start.getByRole("switch", { name: "Website colors" }).click();
    await start.getByRole("combobox", { name: "Tile style" }).selectOption("Fluent");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    await start.emulateMedia({ colorScheme: "light" });
    await expect.poll(classes).toEqual(["glass dark", "glyph dark", "glass dark"]);
    await start.emulateMedia({ colorScheme: "dark" });
    await expect.poll(classes).toEqual(["glyph light", "glass light", "glyph light"]);
  });

  test("fills its space without its empty margins, unless it fills the tile", async ({ start }) => {
    await start.evaluate(async () => {
      const { keepPicture } = await import("/src/model/store.js");
      // A tall bar in the middle of an empty square.
      const bar = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><path d="M36 24h24v48H36z" fill="#fff"/></svg>';
      await keepPicture(new Blob([bar], { type: "image/svg+xml" }), "purple");
    });
    await start.reload();
    const picture = start.locator(".tile .static img").first();
    await expect(picture).toHaveCSS("object-view-box", "inset(25% 37.5%)");
    expect(await picture.evaluate((node) => [node.clientWidth, node.clientHeight, node.parentElement.clientHeight])).toEqual([40, 40, 40]);
    await start.locator(".tile").first().click({ button: "right" });
    await start.getByRole("menuitem", { name: "Customize..." }).click();
    await start.getByRole("combobox", { name: "Icon size" }).selectOption({ index: 2 });
    await expect(picture).toHaveCSS("object-view-box", "none");
  });
});
