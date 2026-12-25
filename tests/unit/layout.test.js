// =============================================================================
// LAYOUT TESTS
// =============================================================================
// Pins how src/model/layout.js reads, clamps and writes layout.json.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstLayout, newShade, newTile, readLayout, writeLayout } from "../../src/model/layout.js";
import { calendarUrl, hostOf, originPattern, webUrl } from "../../src/model/links.js";
import { blendRemedy, contrastWithWhite, emptyMargins, faintAsGlass, siteFill, dominantColor, hexColor, PALETTE, readableFill } from "../../src/model/color.js";


// FIXTURE READER
// Reads a fixture file as JSON.
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));

test("a layout comes back the same after a round trip", () => {
  const { layout } = readLayout(fixture("layout-full.json"));
  const once = writeLayout(layout);
  assert.deepEqual(writeLayout(readLayout(once).layout), once);
  assert.deepEqual(readLayout(once).skipped, 0);
});

test("a Metrology Start layout keeps its website, feed and calendar tiles", () => {
  const { layout, skipped } = readLayout(fixture("layout-full.json"));
  const tiles = layout.groups.flatMap((g) => g.tiles);
  assert.deepEqual(tiles.map((t) => t.id), [
    "rss:https://example.com/news.xml", "calendar:", "url:https://example.com/"]);
  assert.equal(skipped, 10);
  assert.equal(tiles[0].opensSite, true);
  assert.deepEqual(tiles[0].feedLook, { showPicture: false, showDescription: true, headlineLines: 2 });
  assert.equal(tiles[1].feeds[0].url, "ics:https://calendar.example.com/ical/secret-token/basic.ics");
  assert.equal(tiles[1].label, "Team calendar");
  assert.equal(tiles[2].siteIcon, "", "a file path cannot be read here");
  assert.equal(layout.theme, "dark");
  assert.equal(layout.tileStyle, "fluent");
  assert.equal(layout.cells, 8);
});

test("nonsense is clamped rather than thrown", () => {
  for (const bad of [null, 5, "x", [], {}, { groups: 7 }, { groups: [null, { tiles: "no" }] }]) {
    assert.deepEqual(readLayout(bad).layout.groups, []);
  }
  const { layout } = readLayout({
    columns: 99, cells: 7, theme: "purple", accent: "red", scroll: "sideways",
    groups: [{ column: -4, name: 9, tiles: [
      { id: "url:example.com", size: 12, row: 3, color: "javascript:", image: "file:///c:/x.png" },
      { id: "url:javascript:alert(1)" }, { id: "rss:file:///etc/passwd" }, { id: "nope" }, null,
      { id: "weather:900,2" }, { id: "clock:Nowhere/Land" }, { id: "clock:Europe/Berlin" },
    ] }],
  });
  assert.equal(layout.columns, 6);
  assert.equal(layout.cells, 6);
  assert.equal(layout.theme, "automatic");
  assert.equal(layout.scroll, "horizontal");
  const [tile, ...rest] = layout.groups[0].tiles;
  assert.equal(tile.id, "url:https://example.com/");
  assert.deepEqual([tile.size, tile.row, tile.col, tile.color, tile.image], [3, -1, -1, "auto", ""]);
  assert.deepEqual(rest.map((t) => t.id), ["weather:", "clock:", "clock:Europe/Berlin"]);
});

test("only options that differ from their defaults are written", () => {
  const { layout } = readLayout({ groups: [{ tiles: [{ id: "url:https://a.example/", size: 1, row: 0, col: 0 }] }] });
  assert.deepEqual(writeLayout(layout).groups[0].tiles[0],
    { id: "url:https://a.example/", size: 1, live: true, row: 0, col: 0 });
  assert.deepEqual(newShade(), { on: ["darken"], darken: 45, gradient: 50, accent: 45, blur: 50 });
});

test("the first layout names no website", () => {
  const text = JSON.stringify(writeLayout(firstLayout("a")));
  assert.doesNotMatch(text, /https?:/);
});

test("automatic groups, the title and the background survive a round trip", () => {
  const groups = [{ name: "", column: 1, source: "bookmarks:12", count: 6, size: 2, hidden: ["https://b.test/"], tiles: [] }];
  const saved = writeLayout(readLayout({ title: " Home ", backgroundPicture: "wallpaper:garden", groups }).layout);
  assert.deepEqual(saved.groups, groups);
  assert.equal(saved.title, "Home");
  assert.equal(saved.backgroundPicture, "wallpaper:garden");
  const picture = (backgroundPicture) => readLayout({ backgroundPicture }).layout.backgroundPicture;
  assert.equal(picture("bing:"), "bing:");
  assert.equal(picture("wallpaper:nope"), "");
  assert.equal(picture("garden"), "");
  assert.equal(readLayout({ groups: [{ source: "evil:", count: 7 }] }).layout.groups.length, 0);
});

test("tiles that listed bookmarks or sites become automatic groups", () => {
  const { layout, skipped } = readLayout({ groups: [
    { name: "Mixed", column: 1, tiles: [{ id: "clock:" }, { id: "topsites:", size: 3 }, { id: "bookmarks:5", label: "Work" }] },
    { name: "Closed", tiles: [{ id: "recent:" }] },
  ] });
  assert.equal(skipped, 0);
  assert.deepEqual(layout.groups.map((g) => [g.name, g.column, g.source, g.tiles.length]), [
    ["Mixed", 1, "", 1], ["", 1, "topsites:", 0], ["Work", 1, "bookmarks:5", 0], ["Closed", 0, "recent:", 0]]);
});

test("newTile makes an unplaced Medium tile", () => {
  const tile = newTile("rss:https://example.com/feed", { label: " News " });
  assert.deepEqual([tile.size, tile.row, tile.col, tile.label], [1, -1, -1, "News"]);
});

test("URLs are read strictly", () => {
  assert.equal(webUrl("example.com/a b"), "https://example.com/a%20b");
  assert.equal(webUrl("localhost:8080/x"), "https://localhost:8080/x");
  assert.equal(webUrl(" HTTP://Example.com "), "http://example.com/");
  for (const bad of ["", "javascript:alert(1)", "file:///c:/x", "hello", "data:text/html,x", null]) {
    assert.equal(webUrl(bad), "");
  }
  assert.equal(calendarUrl("webcal://cal.example.com/a.ics"), "https://cal.example.com/a.ics");
  assert.equal(calendarUrl("http://cal.example.com/a.ics"), "");
  assert.equal(calendarUrl("http://127.0.0.1:99/a.ics"), "http://127.0.0.1:99/a.ics");
  assert.equal(hostOf("https://www.example.com/secret"), "example.com");
  assert.equal(originPattern("https://example.com:8080/feed.xml"), "https://example.com/*");
});

test("tile fills keep white text readable", () => {
  for (const color of PALETTE) assert.ok(contrastWithWhite(readableFill(color)) >= 4.5, color);
  assert.equal(readableFill("#0050ef"), "#0050ef");
  assert.equal(hexColor("#ABC"), "#aabbcc");
  assert.equal(hexColor("abc"), "");
});

test("blendRemedy finds icons that can't be told from the tile", () => {
  // Draws a 20 pixel square icon from a function that gives each pixel's color.
  const icon = (color) => Uint8ClampedArray.from({ length: 1600 }, (_, i) => color((i >> 2) % 20, Math.floor(i / 80))[i % 4]);
  const red = [200, 30, 40, 255], bright = [235, 35, 45, 255], white = [255, 255, 255, 255], clear = [0, 0, 0, 0];
  const cross = (color) => icon((x, y) => (Math.abs(x - 10) < 3 || Math.abs(y - 10) < 3 ? color : clear));
  const disc = (inside) => icon((x, y) => (Math.hypot(x - 9.5, y - 9.5) < 4 ? inside : Math.hypot(x - 9.5, y - 9.5) < 10 ? bright : clear));
  assert.equal(blendRemedy(cross(bright), "#c81e28"), "glyph");
  assert.equal(blendRemedy(cross(bright), "#333333"), "");
  assert.equal(blendRemedy(cross(white), "#f9f9f9"), "glyph");
  assert.equal(blendRemedy(disc(red), "#c81e28"), "outline");
  assert.equal(blendRemedy(disc(white), "#c81e28"), "", "a white mark inside is enough");
  assert.equal(blendRemedy(icon(() => clear), "#333333"), "");
});

test("faintAsGlass finds icons that glass would hide", () => {
  const icon = (...rgb) => Uint8ClampedArray.from({ length: 400 }, (_, i) => [...rgb, 255][i % 4]);
  assert.equal(faintAsGlass(icon(0, 0, 0), false), true);
  assert.equal(faintAsGlass(icon(0, 0, 0), true), false);
  assert.equal(faintAsGlass(icon(255, 255, 255), true), true);
  assert.equal(faintAsGlass(icon(0, 120, 215), false), false);
  assert.equal(faintAsGlass(icon(84, 51, 235), false), false, "a badge may be fainter than a glyph");
});

test("siteFill keeps colors and near blacks, but not light grays", () => {
  assert.equal(siteFill("#7a1fa2"), "#7a1fa2");
  assert.ok(contrastWithWhite(siteFill("#ffcc00")) >= 4.5);
  assert.equal(siteFill("#ffffff"), "");
  assert.ok(contrastWithWhite(siteFill("#000000")) <= 12);
});

test("Website color and Icon style survive a round trip", () => {
  const saved = writeLayout(readLayout({ iconStyle: "glass", siteColors: false, backgroundColor: "site",
    groups: [{ tiles: [{ id: "url:https://a.test/", color: "site" }] }] }).layout);
  assert.equal(saved.iconStyle, "glass");
  assert.equal(saved.siteColors, false);
  assert.equal(saved.backgroundColor, undefined);
  assert.equal(saved.groups[0].tiles[0].color, "site");
});

test("emptyMargins measures what is clear around an icon", () => {
  // A square of 8 pixels, solid where `solid` says so.
  const icon = (solid) => Array.from({ length: 64 }, (_, i) => [0, 0, 0, solid(i % 8, Math.floor(i / 8))]).flat();
  assert.deepEqual(emptyMargins(icon((x, y) => (x >= 1 && x < 6 && y >= 2 && y < 5 ? 255 : 10))), [0.25, 0.25, 0.375, 0.125]);
  assert.equal(emptyMargins(icon(() => 255)), null);
  assert.equal(emptyMargins(icon(() => 0)), null);
});

test("dominantColor ignores gray and stray pixels", () => {
  const pixels = (...runs) => runs.flatMap(([n, rgba]) => Array.from({ length: n }, () => rgba).flat());
  const white = [255, 255, 255, 255], red = [200, 30, 40, 255], clear = [0, 200, 0, 0];
  assert.equal(dominantColor(pixels([60, white], [30, red], [10, clear])), "#c81e28");
  assert.equal(dominantColor(pixels([100, white])), "");
  assert.equal(dominantColor(pixels([999, white], [1, red])), "");
});
