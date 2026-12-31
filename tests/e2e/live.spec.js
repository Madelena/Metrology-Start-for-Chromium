// =============================================================================
// LIVE DATA TESTS
// =============================================================================
// Checks the feed parser against Metrology Start's fixtures, the live tiles,
// and that nothing is sent anywhere it should not be.

import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "./extension.js";

const fixtures = new URL("../fixtures/", import.meta.url);


// FIXTURE READER
// Reads a fixture file as text.
const read = (name) => readFileSync(new URL(name, fixtures), "utf8");


// EXPECTATION READER
// Reads a fixture's expected feed: its first block is the feed, the rest items.
function expected(name) {
  const [head, ...items] = read(`feed-${name}.items.txt`).replaceAll("\r", "").split(/^---$/m).map((block) =>
    Object.fromEntries([...block.matchAll(/^(\w+): ?(.*)$/gm)].map((m) => [m[1], m[2]])));
  return { title: head.title, site: head.site, items: items.map((item) => ({ ...item, published: parseInt(item.published) })) };
}


for (const name of ["rss", "rdf", "atom", "doctype"]) {
  test(`reads the ${name} fixture as Metrology Start does`, async ({ start }) => {
    const found = await start.evaluate(async (text) => (await import("/src/live/rss.js")).parseFeed(text), read(`feed-${name}.xml`));
    const wanted = expected(name);
    expect(found.title).toBe(wanted.title);
    expect(found.site).toBe(wanted.site);
    expect(found.items).toHaveLength(wanted.items.length);
    found.items.forEach((item, i) => {
      for (const key of ["title", "link", "image"]) expect(item[key]).toBe(wanted.items[i][key] ?? "");
      // Metrology Start reads "EST" as UTC, which a browser gets right.
      const zone = wanted.items[i].published === 1733659200 ? 5 * 3600 : 0;
      expect(item.published).toBe(wanted.items[i].published + zone);
      expect(item.description.slice(0, 200)).toBe((wanted.items[i].description ?? "").slice(0, 200));
    });
  });
}

test("refuses a feed that defines its own entities", async ({ start }) => {
  expect(await start.evaluate(async (text) => (await import("/src/live/rss.js")).parseFeed(text), read("feed-dtd.xml"))).toBe(null);
});

test("a picture inside a post is used when the feed names none", async ({ start }) => {
  const picture = (item) => start.evaluate(async (xml) => (await import("/src/live/rss.js")).parseFeed(xml, "https://a.test/feed").items[0].image,
    `<rss xmlns:c="urn:c"><channel><item>${item}</item></channel></rss>`);
  const post = (html) => `<description><![CDATA[${html}]]></description>`;
  expect(await picture(post('<a href="/1"><img src="https://b.test/1.jpg"></a> Words'))).toBe("https://b.test/1.jpg");
  expect(await picture(post('<img src="/count.gif" width="1" height="1"><img class="emoji" src="/smile.png"><img src="/2.jpg" width="640">'))).toBe("https://a.test/2.jpg");
  expect(await picture(post("Words") + '<c:encoded><![CDATA[<img src="/3.jpg">]]></c:encoded>')).toBe("https://a.test/3.jpg");
  expect(await picture(post('<img src="/4.jpg">') + '<enclosure url="/named.jpg"/>')).toBe("https://a.test/named.jpg");
  expect(await picture(post('<img src="data:image/gif;base64,R0"><img alt="none">'))).toBe("");
});

test.describe("live tiles", () => {
  test.use({ layout: { groups: [{ tiles: [
    { id: "rss:SITE/news.xml", size: 2 }, { id: "rss:SITE/missing.xml", size: 2 },
    { id: "clock:Asia/Tokyo", size: 2 }, { id: "clock:", size: 1 },
    { id: "calendar:", size: 3, feeds: [{ url: "ics:SITE/today.ics" }] }, { id: "weather:39.8,-89.64", place: "Springfield", size: 3, units: "celsius" },
  ] }] } });

  test("show a feed, a calendar and the weather", async ({ start, site }) => {
    const [news, missing] = [start.locator('.tile[data-kind="rss"]').nth(0), start.locator('.tile[data-kind="rss"]').nth(1)];
    await expect(news.locator(".headline h3")).toHaveText("Harbor bridge reopens after two years of repairs");
    await expect(news.locator(".hit")).toHaveAttribute("href", site.url + "story/1");
    await expect(news.locator(".pictured")).toBeVisible();
    await expect(missing.locator(".static")).toBeVisible();
    await expect(start.locator('.tile[data-kind="clock"]').first()).toContainText(/day \u00b7 .*ahead\s*Tokyo/);
    await expect(start.locator("#surface")).not.toContainText("[object");
    await expect(start.locator('.tile[data-kind="calendar"] .event')).toHaveCount(3);
    await expect(start.locator('.tile[data-kind="calendar"] .busy').first()).toBeVisible();
    await expect(start.locator('.tile[data-kind="weather"] .face').first().locator('.forecast > div')).toHaveCount(5);
    await expect(start.locator('.tile[data-kind="weather"] .hit')).toHaveAttribute("aria-label", /Springfield, 12°, Partly cloudy/);
  });

  test("a second tab uses what the first one fetched", async ({ start, site, shared }) => {
    await expect(start.locator(".headline h3").first()).toBeVisible();
    const before = site.hits.filter((name) => name === "news.xml").length;
    const other = await shared.newPage();
    await other.goto("chrome://newtab/");
    await expect(other.locator(".headline h3").first()).toBeVisible();
    expect(site.hits.filter((name) => name === "news.xml")).toHaveLength(before);
  });

  for (const [item, page] of [["Open article", "story/1"], ["Open site", ""]]) {
    test(`a feed tile's menu has ${item}`, async ({ start, site }) => {
      const news = start.locator('.tile[data-kind="rss"]').first();
      await expect(news.locator(".headline h3")).toContainText("Harbor");
      await news.click({ button: "right" });
      await start.getByRole("menuitem", { name: item }).click();
      await expect(start).toHaveURL(site.url + page);
    });
  }

  test("a tile without an article to show only opens its site", async ({ start }) => {
    await start.locator('.tile[data-kind="rss"]').nth(1).click({ button: "right" });
    await expect(start.getByRole("menuitem", { name: "Open article" })).toBeDisabled();
    await expect(start.getByRole("menuitem", { name: "Open site" })).toBeEnabled();
    await start.keyboard.press("Escape");
    await start.locator('.tile[data-kind="weather"]').click({ button: "right" });
    await expect(start.getByRole("menuitem", { name: "Resize" })).toBeVisible();
    await expect(start.getByRole("menuitem", { name: "Open site" })).toHaveCount(0);
  });

  test("a feed tile turns to its next headline", async ({ start }) => {
    const title = start.locator('.tile[data-kind="rss"]').first().locator(".headline h3");
    await expect(title.first()).toContainText("Harbor");
    await expect(title.last()).toContainText("Museum", { timeout: 12000 });
  });

  test("a 3D flip turns the whole tile, and changes its face halfway", async ({ start }) => {
    // Holds a flip at a moment, and reads the plate's tilt and the faces shown.
    const hold = (time) => start.evaluate(async (at) => {
      const { Flipper } = await import("/src/view/flip.js");
      const box = document.querySelector('.tile[data-kind="clock"] .faces');
      const faces = ["old", "new"].map((text) => ({ node: Object.assign(document.createElement("div"), { className: "face", textContent: text }) }));
      const flipper = new Flipper(box, () => {});
      flipper.set(faces, "flip");
      flipper.stop();
      Object.assign(flipper, { faces }).turn();
      for (const a of flipper.moving) Object.assign(a, { currentTime: at }).pause();
      const flat = ["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(getComputedStyle(box.closest(".plate")).transform);
      const shown = [...box.children].filter((face) => getComputedStyle(face).opacity === "1").map((face) => face.textContent);
      flipper.moving.forEach((a) => a.cancel());
      return { flat, shown };
    }, time);
    expect(await hold(300)).toEqual({ flat: false, shown: ["old"] });
    expect(await hold(400)).toEqual({ flat: false, shown: ["new"] });
  });
});

test.describe("feeds that fail", () => {
  test.use({ layout: { groups: [{ tiles: [{ id: "rss:SITE/blocked.xml", size: 2 }, { id: "rss:SITE/missing.xml", size: 2 }] }] } });

  test("say whether the site blocks them or can't be reached", async ({ start, site }) => {
    const status = (name) => start.evaluate(async (key) => (await import("/src/live/scheduler.js")).sourceStatus(key), `rss:${site.url}${name}`);
    await expect.poll(() => status("blocked.xml")).toBe("The site blocks apps from reading this");
    await expect.poll(() => status("missing.xml")).toBe("Can't be reached right now");
  });
});

test("the code names no host but Open-Meteo's and Bing's", async () => {
  const root = new URL("../../src/", import.meta.url);
  const code = readdirSync(root, { recursive: true, withFileTypes: true }).filter((file) => file.isFile())
    .map((file) => readFileSync(`${file.parentPath}/${file.name}`, "utf8").replace(/^\s*\/\/.*$/gm, "")).join("\n");
  const hosts = [...code.matchAll(/https?:\/\/([\w.-]+\.[a-z]+)/g)].map((m) => m[1]);
  // The others are never fetched: ".invalid" can't exist, open-meteo.com is a
  // credit, and w3.org names the SVG format.
  expect([...new Set(hosts)].sort()).toEqual(["api.open-meteo.com", "geocoding-api.open-meteo.com", "never-visited.invalid", "open-meteo.com", "www.bing.com", "www.w3.org"]);
});
