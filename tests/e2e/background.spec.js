// =============================================================================
// TITLE AND BACKGROUND TESTS
// =============================================================================
// Checks the title, the wallpapers and Bing's daily picture.

import { expect, sites, test } from "./extension.js";

const many = Array.from({ length: 9 }, (_, g) => Array.from({ length: 4 }, (_, i) => [`s${g}${i}`, 3, -1, -1]));


// DIALOG OPENER
// Opens Customize Metrology Start.
async function customize(page) {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: /Customize/ }).click();
}


test("the title can be changed, and goes back to new tab", async ({ start }) => {
  const title = start.locator("#page-title");
  await expect(title).toHaveText("new tab");
  await customize(start);
  await start.getByRole("textbox", { name: "Title" }).fill("Hello");
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await expect(title).toHaveText("Hello");
  await start.reload();
  await expect(title).toHaveText("Hello");
  await customize(start);
  await start.getByRole("textbox", { name: "Title" }).fill("");
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await expect(title).toHaveText("new tab");
});

test("the search box moves, and hides the title on the left", async ({ start }) => {
  const middle = async () => { const box = await start.locator("#search").boundingBox(); return box.x + box.width / 2; };
  expect(await middle()).toBeGreaterThan(900);
  await customize(start);
  const place = start.getByRole("combobox", { name: "Search box" });
  await place.selectOption("Center");
  await expect.poll(async () => Math.abs(await middle() - 683)).toBeLessThan(2);
  await expect(start.locator("#page-title")).toBeVisible();
  await place.selectOption("Left");
  await expect.poll(middle).toBeLessThan(400);
  await expect(start.locator("#page-title")).toBeHidden();
  await expect(start.getByRole("textbox", { name: "Title" })).toBeDisabled();
  await start.getByRole("button", { name: "OK", exact: true }).click();
  await start.reload();
  await expect(start.locator("html")).toHaveAttribute("data-search", "left");
});

for (const scroll of ["horizontal", "vertical"]) {
  test.describe(`a wallpaper while ${scroll}`, () => {
    test.use({ layout: sites(many, { scroll, columns: 3, background: "picture", backgroundPicture: "wallpaper:ridges" }) });

    test("moves less than the tiles, and nearer layers more", async ({ start }) => {
      // Finds how far each layer has moved from the page's edge.
      const moved = () => start.locator("#picture .layer").evaluateAll((all, across) =>
        all.map((layer) => layer.getBoundingClientRect()[across ? "left" : "top"]), scroll === "horizontal");
      expect(await moved()).toEqual([0, 0, 0]);
      const end = await start.locator("#surface").evaluate((el, across) => {
        el.scrollTo(across ? { left: 1e6 } : { top: 1e6 });
        return across ? el.scrollLeft : el.scrollTop;
      }, scroll === "horizontal");
      expect(end).toBeGreaterThan(200);
      await expect.poll(async () => (await moved())[2]).toBeLessThan(-20);
      const [far, middle, near] = await moved();
      expect(near).toBeLessThan(middle);
      expect(middle).toBeLessThan(far);
      expect(-near).toBeLessThan(end / 2);
      const covered = await start.locator("#picture .layer").evaluateAll((all) => all.every((layer) => {
        const box = layer.getBoundingClientRect();
        return box.right >= innerWidth - 1 && box.bottom >= innerHeight - 1;
      }));
      expect(covered).toBe(true);
    });
  });
}

test("every wallpaper can be chosen", async ({ start }) => {
  await customize(start);
  await start.getByRole("button", { name: "More options for Background" }).click();
  for (const name of ["Ridges", "Garden", "Facets", "Orbits", "Willow", "Cute", "Cityscape", "Aurora", "Ribbons"]) {
    await start.getByRole("button", { name, exact: true }).click();
    await expect(start.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(start.locator("#picture .layer")).toHaveCount(3);
  }
});

test("Bing's picture shows with its credit, and is fetched once", async ({ start, shared }) => {
  await customize(start);
  await start.getByRole("button", { name: "More options for Background" }).click();
  await start.getByRole("combobox", { name: "Background picture" }).selectOption({ label: "Bing daily wallpaper" });
  const credit = start.locator("#credit");
  await expect(credit).toHaveText("Lake at dawn (\u00a9 Fixture)");
  await expect(credit).toHaveAttribute("href", "https://www.bing.com/search?q=lake");
  await start.getByRole("button", { name: "OK", exact: true }).click();
  const asked = () => shared.asked.filter((url) => url.includes("bing.com")).length;
  expect(asked()).toBe(2);
  await start.reload();
  await expect(credit).toHaveText("Lake at dawn (\u00a9 Fixture)");
  await expect(start.locator("#picture")).toHaveAttribute("style", /blob:/);
  expect(asked()).toBe(2);
});
