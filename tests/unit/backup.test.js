// =============================================================================
// BACKUP TESTS
// =============================================================================
// Checks what src/model/backup.js puts in a file and takes back out.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readBackup, sitesToRead, writeBackup } from "../../src/model/backup.js";
import { readLayout, writeLayout } from "../../src/model/layout.js";

const { layout } = readLayout({ groups: [{ name: "One", tiles: [
  { id: "url:https://a.test/", size: 1, image: "image:kept" },
  { id: "calendar:", size: 3, feeds: [{ url: "ics:https://cal.test/secret.ics" }] },
  { id: "rss:https://b.test/feed", size: 2 },
] }] });


// PICTURE READER
// Reads any saved picture as the same tiny one.
const picture = async () => "data:image/png;base64,AAAA";


test("a backup leaves calendar links out unless asked", async () => {
  const without = JSON.stringify(await writeBackup(layout, picture));
  assert.ok(!without.includes("secret"));
  const all = JSON.stringify(await writeBackup(layout, picture, { calendars: true }));
  assert.ok(all.includes("secret"));
});

test("a backup comes back as it was, pictures included", async () => {
  const text = JSON.stringify(await writeBackup(layout, picture, { calendars: true }));
  const back = readBackup(text);
  assert.deepEqual(writeLayout(back.layout), writeLayout(layout));
  assert.deepEqual(back.images, { "image:kept": "data:image/png;base64,AAAA" });
  assert.equal(back.skipped, 0);
});

test("only pictures are taken from a backup", async () => {
  const backup = await writeBackup(layout, picture);
  backup.images = { "image:a": "data:text/html,<b>", "image:b": "https://x.test/", "other": "data:image/png;base64,AA" };
  assert.deepEqual(readBackup(JSON.stringify(backup)).images, {});
});

test("Metrology Start's own layout.json can be imported", () => {
  const text = readFileSync(new URL("../fixtures/layout-full.json", import.meta.url), "utf8");
  const back = readBackup(text);
  assert.ok(back.layout.groups.length > 0);
  assert.ok(back.skipped > 0);
});

test("other files are refused", () => {
  for (const text of ["", "{}", "[]", "null", "not json", '{"groups":1}']) assert.equal(readBackup(text), null);
});

test("the sites to ask for are the feeds and calendars", () => {
  assert.deepEqual(sitesToRead(layout), ["https://cal.test/secret.ics", "https://b.test/feed"]);
});
