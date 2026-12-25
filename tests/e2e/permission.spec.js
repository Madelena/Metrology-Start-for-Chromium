// =============================================================================
// PERMISSION TESTS
// =============================================================================
// Checks the extension with the permissions a new install has, and no others.

import { expect, test } from "./extension.js";

test.use({ granted: false });


test("a new install asks nothing of the network", async ({ start, shared }) => {
  await start.locator("#to-bookmarks").click();
  await start.waitForTimeout(1500);
  expect(shared.asked).toEqual([]);
});

test("the page and the tiles say what they need", async ({ start }) => {
  await expect(start.locator('.tile[data-kind="notice"]')).toHaveText(["Select to show", "Select to show", "Select to show"]);
  await start.locator("#to-bookmarks").click();
  await expect(start.getByRole("button", { name: "Allow access" })).toBeVisible();
  await expect(start.locator("#bookmarks-page")).toContainText("They stay on this computer");
});

test.describe("a feed", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "rss:SITE/news.xml", size: 2 }] }] } });

  test("is not read until its site is allowed", async ({ start, site }) => {
    await expect(start.locator(".tile")).toContainText("Select to allow access");
    expect(site.hits).toEqual([]);
  });
});
