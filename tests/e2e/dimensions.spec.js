// =============================================================================
// DIMENSIONS TESTS
// =============================================================================
// Checks that the code that places tiles follows styles/dimensions.css.

import { expect, test } from "./extension.js";


// WEBSITE LISTER
// Lists a number of Medium website tiles.
const websites = (count) => Array.from({ length: count }, (_, i) => ({ id: `url:https://${i}.test/`, size: 1, siteName: `site ${i}` }));

test.use({ layout: { groups: [{ name: "One", tiles: websites(14) }, { name: "Two", tiles: websites(1) }] } });


// DIMENSION SETTER
// Sets values from styles/dimensions.css, then changes the window so that the
// tiles are placed again.
async function setDimensions(page, values) {
  await page.evaluate((all) => Object.entries(all).forEach((pair) => document.documentElement.style.setProperty(...pair)), values);
  await page.setViewportSize({ width: 1366, height: 700 });
}


test("wider gaps move the tiles apart and fit fewer in a column", async ({ start }) => {
  await setDimensions(start, { "--space-tile": "20px", "--space-group-name": "40px" });
  const boxes = () => start.locator(".group").first().locator(".tile").evaluateAll((all) => all.map((tile) => {
    const { left, top, right, bottom } = tile.getBoundingClientRect();
    return { left, top, right, bottom };
  }));
  // Tiles slide to their new places.
  await expect.poll(async () => { const [a, b] = await boxes(); return Math.round(b.left - a.right); }).toBe(20);
  await expect.poll(async () => {
    const surface = await start.locator("#surface").boundingBox();
    return (await boxes()).every((box) => box.bottom <= surface.y + surface.height);
  }).toBe(true);
  const name = await start.locator(".group-name").first().boundingBox();
  expect(Math.round((await boxes())[0].top - name.y - name.height)).toBe(40);
});

test("a larger tile size makes every tile larger, with its gap kept", async ({ start }) => {
  await setDimensions(start, { "--dim-tile": "80px" });
  const first = start.locator(".group").first().locator(".tile");
  await expect.poll(async () => (await first.first().boundingBox()).width).toBe(165);
  await expect.poll(async () => Math.round((await first.nth(1).boundingBox()).x - (await first.first().boundingBox()).x)).toBe(170);
});

test.describe("while vertical", () => {
  test.use({ layout: { scroll: "vertical", columns: 4, groups: [0, 1].map((column) => ({ column, tiles: websites(3) })) } });

  test("the columns are centered, and the title and buttons keep to their edges", async ({ start }) => {
    for (const width of [1366, 900]) {
      await start.setViewportSize({ width, height: 768 });
      // Reads how far each is from its side of the window.
      const edges = () => start.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const groups = [...document.querySelectorAll(".group")].map((group) => group.getBoundingClientRect());
        return [groups[0].left, box("#page-title").left, innerWidth - groups.at(-1).right, innerWidth - box("#top-bar > .round").right];
      });
      await expect.poll(async () => { const [left, ...rest] = await edges(); return left > 60 && rest.every((edge) => Math.abs(edge - left) <= 1); }).toBe(true);
    }
  });
});

test.describe("the time on a Medium tile", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "calendar:", size: 1 }, { id: "clock:", size: 1 }] }] } });

  test("starts level with the calendar's date", async ({ start }) => {
    // Works out where digits start in their line from the font's own measures.
    const tops = await start.locator(".face .big").evaluateAll((all) => all.map((node) => {
      const style = getComputedStyle(node), pen = new OffscreenCanvas(1, 1).getContext("2d");
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const { actualBoundingBoxAscent: digits, fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText("2");
      return node.getBoundingClientRect().top + (node.getBoundingClientRect().height - up - down) / 2 + up - digits;
    }));
    expect(tops).toHaveLength(2);
    expect(Math.abs(tops[0] - tops[1])).toBeLessThan(1);
  });
});

test.describe("a headline", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "rss:SITE/news.xml", size: 3, feedLook: { showDescription: true } }] }] } });

  test("keeps the space set between it and its description", async ({ start }) => {
    const gap = () => start.locator(".face h3 + p").first().evaluate((node) =>
      Math.round(node.getBoundingClientRect().top - node.previousElementSibling.getBoundingClientRect().bottom));
    await setDimensions(start, { "--space-heading": "0px" });
    expect(await gap()).toBe(0);
    await setDimensions(start, { "--space-heading": "9px" });
    expect(await gap()).toBe(9);
  });
});
