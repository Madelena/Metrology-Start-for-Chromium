// =============================================================================
// BACKUP
// =============================================================================
// Turns the layout and its pictures into one file and back.

import { readLayout, writeLayout } from "./layout.js";

const APP = "metrology-start-for-chromium";


// PICTURE LISTER
// Lists the kept pictures a saved layout names.
function pictureNames(json) {
  return [...new Set(JSON.stringify(json).match(/image:[\w-]+/g) ?? [])];
}


// THE BACKUP WRITER
// Writes a backup's contents; `readPicture` gives a picture as a data URL.
// Calendar links are left out unless `calendars` is set, as they often let
// anyone who has one read the calendar.
export async function writeBackup(layout, readPicture, { calendars = false } = {}) {
  const json = writeLayout(layout);
  if (!calendars) {
    for (const tile of json.groups.flatMap((group) => group.tiles)) {
      if (tile.feeds) tile.feeds = tile.feeds.filter((feed) => !feed.url.startsWith("ics:"));
    }
  }
  const images = {};
  for (const name of pictureNames(json)) {
    const data = await readPicture(name);
    if (data) images[name] = data;
  }
  return { app: APP, version: 1, layout: json, images };
}


// THE BACKUP READER
// Reads a backup, or Metrology Start's own layout.json, from a file's text;
// returns the `layout`, its `images` and how many tiles were `skipped`, or null
// when the file is neither.
export function readBackup(text) {
  let json;
  try {
    json = JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    return null;
  }
  const own = json?.app === APP;
  const raw = own ? json.layout : json;
  if (!Array.isArray(raw?.groups)) return null;
  const { layout, skipped } = readLayout(raw);
  const images = Object.entries(own && json.images || {}).filter(([name, data]) =>
    /^image:[\w-]+$/.test(name) && /^data:image\/[\w.+-]+[;,]/.test(data));
  return { layout, skipped, images: Object.fromEntries(images) };
}


// SITE COLLECTOR
// Collects the feeds and calendars a layout reads, which need permission.
export function sitesToRead(layout) {
  return layout.groups.flatMap((group) => group.tiles).flatMap((tile) => [
    ...(tile.id.startsWith("rss:") ? [tile.id.slice(4)] : []),
    ...tile.feeds.map((feed) => feed.url.replace(/^ics:/, "")),
  ]);
}
