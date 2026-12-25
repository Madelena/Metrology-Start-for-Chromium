// =============================================================================
// EXTENSION FIXTURE
// =============================================================================
// Opens a browser with the extension loaded, for every test in this folder.

import { test as base, chromium, expect } from "@playwright/test";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { daily, forecast, PICTURE, places, startSite } from "./site.js";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PARTS = ["manifest.json", "start.html", "src", "styles", "icons", "wallpapers", "_locales"];


// EXTENSION COPIER
// Copies the extension to a folder of its own. With `granted`, its optional
// permissions become required ones, as a test can't press the browser's prompt.
async function copyExtension(granted) {
  const folder = await mkdtemp(join(tmpdir(), "metrology-start-"));
  await Promise.all(PARTS.map((part) => cp(join(ROOT, part), join(folder, part), { recursive: true })));
  if (granted) {
    const file = join(folder, "manifest.json");
    const manifest = JSON.parse(await readFile(file, "utf8"));
    manifest.permissions.push(...manifest.optional_permissions);
    manifest.host_permissions = ["http://127.0.0.1/*", "https://www.bing.com/*"];
    delete manifest.optional_permissions;
    await writeFile(file, JSON.stringify(manifest));
  }
  return folder;
}


// BROWSER CLEANER
// Clears everything the last test left in a browser, which is much faster than
// starting another, and returns a page of the extension's.
async function cleanBrowser(browser) {
  const page = await browser.newPage();
  for (const old of browser.pages()) if (old !== page) await old.close();
  await page.goto("chrome://newtab/");
  await page.evaluate(async () => {
    localStorage.clear();
    await chrome.storage.local.clear();
    const [root] = await chrome.bookmarks?.getTree() ?? [{ children: [] }];
    for (const { id } of root.children.flatMap((folder) => folder.children)) await chrome.bookmarks.removeTree(id);
  });
  // The database can only be deleted once the page that holds it open has gone.
  await page.goto(new URL("/icons/icon.svg", page.url()).href);
  await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase("metrology-start").onsuccess = done)));
  browser.asked = [];
  return page;
}

export const test = base.extend({
  // Whether the optional permissions are already given.
  granted: [true, { option: true, scope: "worker" }],
  // A layout to start from, as layout.json holds it, or null for a new install.
  layout: [null, { option: true }],

  shared: [async ({ granted }, use) => {
    const folder = await copyExtension(granted);
    const browser = await chromium.launchPersistentContext("", {
      channel: "chromium", viewport: { width: 1366, height: 768 }, locale: "en-US", colorScheme: "dark",
      args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
    });
    // No test may reach a real site, so the weather is answered here too.
    await browser.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      browser.asked.push(route.request().url());
      const { hostname } = new URL(route.request().url());
      const headers = { "access-control-allow-origin": "*" };
      if (hostname === "api.open-meteo.com") return route.fulfill({ json: forecast(), headers });
      if (hostname === "geocoding-api.open-meteo.com") return route.fulfill({ json: places, headers });
      if (hostname === "www.bing.com") {
        return route.request().url().includes("HPImageArchive") ? route.fulfill({ json: daily })
          : route.fulfill({ body: PICTURE, contentType: "image/svg+xml" });
      }
      return route.abort();
    });
    await use(browser);
    await browser.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }, { scope: "worker" }],

  site: [async ({}, use) => {
    const site = await startSite();
    await use(site);
    site.close();
  }, { scope: "worker" }],

  // The new tab page, which fails its test on any error the page reports.
  start: async ({ shared, layout, site }, use) => {
    const page = await cleanBrowser(shared);
    site.hits.length = 0;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.stack));
    page.on("console", (message) => {
      if (message.type() === "error" && !/net::ERR|Failed to load resource/.test(message.text())) errors.push(message.text());
    });
    if (layout) {
      // "SITE/" in a layout stands for the test site, whose port changes.
      const json = JSON.parse(JSON.stringify(layout).replaceAll("SITE/", site.url));
      await page.evaluate((saved) => chrome.storage.local.set({ layout: saved }), json);
    }
    await page.goto("chrome://newtab/");
    await page.waitForSelector(".tile, .empty");
    // Tiles still on their way in are not where a test expects them.
    await page.waitForFunction(() => !document.getAnimations().some(({ id }) => id === "enter"));
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };


// SAVED LAYOUT READER
// Reads the layout the page has saved, waiting for the first save if a new
// install has not made one yet.
export const savedLayout = (page) => page.evaluate(async () => {
  let saved;
  while (!(saved = (await chrome.storage.local.get("layout")).layout)) await new Promise((next) => setTimeout(next, 20));
  const { savedBy, ...layout } = saved;
  return layout;
});


// WEBSITE LAYOUT MAKER
// Makes a layout of website tiles, one group for each list of [name, size, row,
// col].
export const sites = (groups, options = {}) => ({
  ...options,
  groups: groups.map((tiles, i) => ({ name: "Group " + (i + 1), column: i, tiles: tiles.map(([name, size, row, col]) => ({
    id: `url:https://${name}.test/`, size, row, col, siteName: name, siteColor: "#a20025",
  })) })),
});


// TILE FINDER
// Finds a website tile on the page by its name.
export const tile = (page, name) => page.locator("#surface .tile", { has: page.locator(`.hit[href="https://${name}.test/"]`) });
