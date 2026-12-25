// =============================================================================
// LAUNCH TESTS
// =============================================================================
// Checks what opens a page: a tile, with its transition, and the search box.

import { expect, test } from "./extension.js";

test.use({ layout: { tileStyle: "metro", groups: [{ tiles: [
  { id: "url:SITE/story/1", size: 1, row: 0, col: 0, siteName: "Old news", siteColor: "#0b6e0b" },
  { id: "url:SITE/story/2", size: 1, row: 0, col: 2, siteName: "News of today" },
] }] } });


// TILE FINDER
// Finds a tile's link by its name.
const tile = (page, name) => page.locator(".tile", { hasText: name }).locator(".hit");


test("a tile fills the page, then opens its site here", async ({ start, site }) => {
  // The launch is over in a moment, so the page says when it began.
  await start.evaluate(() => new MutationObserver(() => document.getElementById("launch") && console.log("launched")).observe(document.body, { childList: true }));
  const launched = start.waitForEvent("console", (message) => message.text() === "launched");
  await tile(start, "Old news").click();
  await launched;
  await expect(start).toHaveURL(site.url + "story/1");
});

test("Ctrl opens a new tab without a launch", async ({ start, shared, site }) => {
  const opened = shared.waitForEvent("page");
  await tile(start, "Old news").click({ modifiers: ["Control"] });
  await expect.poll(async () => (await opened).url()).toBe(site.url + "story/1");
  await expect(start.locator("#launch")).toHaveCount(0);
});

test("Escape calls a launch off", async ({ start }) => {
  await start.evaluate(() => (chrome.tabs.update = () => {}));
  await tile(start, "Old news").click();
  await expect(start.locator("#launch")).toHaveCount(1);
  await start.keyboard.press("Escape");
  await expect(start.locator("#launch")).toHaveCount(0);
  await expect(tile(start, "Old news")).toBeVisible();
});

test("with less motion a tile opens at once", async ({ start, site }) => {
  await start.emulateMedia({ reducedMotion: "reduce" });
  await start.evaluate(() => new MutationObserver(() => document.getElementById("launch") && console.error("launched")).observe(document.body, { childList: true }));
  await tile(start, "Old news").click();
  await expect(start).toHaveURL(site.url + "story/1");
});

test("Enter opens the first result, the best match first", async ({ start, site }) => {
  await start.getByRole("combobox", { name: "Search" }).fill("news");
  // Enter may come before the results are in.
  await start.keyboard.press("Enter");
  await expect(start).toHaveURL(site.url + "story/2");
});

test.describe("Refresh", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "url:SITE/", size: 1, siteName: "alpha", siteIcon: "image:gone", image: "image:custom" }] }] } });

  test("gets the icon from the website", async ({ start }) => {
    await start.locator(".tile").click({ button: "right" });
    await start.getByRole("menuitem", { name: "Customize..." }).click();
    await start.getByRole("button", { name: "Refresh, Icon" }).click();
    await expect(start.locator("dialog")).toContainText("From the website");
    await start.getByRole("button", { name: "OK", exact: true }).click();
    await expect(start.locator(".tile .static img")).toHaveAttribute("src", /^blob:/);
    await expect.poll(() => start.evaluate(async () => (await chrome.storage.local.get("layout")).layout.groups[0].tiles[0])).toMatchObject({
      siteIcon: expect.not.stringMatching("gone"),
    });
  });
});
