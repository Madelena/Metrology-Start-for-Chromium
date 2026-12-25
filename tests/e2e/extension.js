// =============================================================================
// EXTENSION FIXTURE
// =============================================================================
// Opens a browser with the extension loaded, for every test in this folder.

import { test as base, chromium, expect } from "@playwright/test";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PARTS = ["manifest.json", "start.html", "src", "styles", "icons", "_locales"];
const TYPES = { ".xml": "application/xml", ".ics": "text/calendar", ".html": "text/html", ".png": "image/png" };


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
    manifest.host_permissions = ["http://127.0.0.1/*"];
    delete manifest.optional_permissions;
    await writeFile(file, JSON.stringify(manifest));
  }
  return folder;
}


// FIXTURE SERVER STARTER
// Starts a local site with the files in tests/fixtures and a small home page.
async function startSite() {
  const server = createServer(async (request, response) => {
    const name = request.url.slice(1).split("?")[0] || "site.html";
    try {
      const body = await readFile(join(ROOT, "tests/fixtures", name.replaceAll("..", "")));
      response.writeHead(200, { "content-type": TYPES[extname(name)] ?? "text/plain" }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

export const test = base.extend({
  // Whether the optional permissions are already given.
  granted: [true, { option: true }],
  // A layout to start from, as layout.json holds it, or null for a new install.
  layout: [null, { option: true }],
  // The browser's window size.
  size: [{ width: 1366, height: 768 }, { option: true }],

  browserFor: async ({ granted, size }, use) => {
    const folder = await copyExtension(granted);
    const browser = await chromium.launchPersistentContext("", {
      channel: "chromium", viewport: size, locale: "en-US", colorScheme: "dark",
      args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`],
    });
    // No test may reach a real site; the ones that need weather answer it here.
    browser.asked = [];
    await browser.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      browser.asked.push(route.request().url());
      return route.abort();
    });
    await use(browser);
    await browser.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  },

  site: async ({}, use) => {
    const site = await startSite();
    await use(site);
    site.close();
  },

  // The new tab page, which fails its test on any error the page reports.
  start: async ({ browserFor, layout }, use) => {
    const page = await browserFor.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.stack));
    page.on("console", (message) => message.type() === "error" && !/net::ERR|Failed to load resource/.test(message.text()) && errors.push(message.text()));
    await page.goto("chrome://newtab/");
    await page.waitForSelector(".tile, .empty");
    if (layout) {
      await page.evaluate((json) => chrome.storage.local.set({ layout: json }), layout);
      await page.goto("chrome://newtab/");
      await page.waitForSelector(".tile, .empty");
    }
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };


// SAVED LAYOUT READER
// Reads the layout the page has saved.
export const savedLayout = (page) => page.evaluate(async () => (await chrome.storage.local.get("layout")).layout);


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
