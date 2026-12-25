// =============================================================================
// STORE
// =============================================================================
// Saves the layout in chrome.storage.local, and pictures and live data, which
// are too big for it, in IndexedDB.

import { firstLayout, readLayout, writeLayout } from "./layout.js";
import { t } from "../text.js";

const DAY = 24 * 60 * 60 * 1000;

let database = null;
let lastSaved = "";



// =============================================================================
// LAYOUT
// =============================================================================


// LAYOUT LOADER
// Loads the saved layout, or the first one on a new install.
export async function loadLayout() {
  const { layout } = await chrome.storage.local.get("layout");
  if (!layout) return firstLayout([t("firstGroupGlance"), t("firstGroupBrowser")]);
  lastSaved = JSON.stringify(layout);
  return readLayout(layout).layout;
}


// LAYOUT SAVER
// Saves the layout for every tab.
export async function saveLayout(layout) {
  const json = writeLayout(layout);
  lastSaved = JSON.stringify(json);
  await chrome.storage.local.set({ layout: json });
}


// LAYOUT WATCHER
// Watches for a layout saved by another tab and calls `changed` with it.
export function watchLayout(changed) {
  chrome.storage.onChanged.addListener((changes, area) => {
    const layout = changes.layout?.newValue;
    // This tab's own saves come back here too.
    if (area !== "local" || !layout || JSON.stringify(layout) === lastSaved) return;
    lastSaved = JSON.stringify(layout);
    changed(readLayout(layout).layout);
  });
}



// =============================================================================
// DATABASE
// =============================================================================


// DATABASE OPENER
// Opens the database once, making its two stores the first time.
function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("metrology-start", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("images");
      request.result.createObjectStore("live");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}


// TRANSACTION RUNNER
// Runs `work` on one of the stores and returns its request's result once the
// change is safely written.
async function run(name, mode, work) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(name, mode);
    const request = work(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}


// LIVE DATA READER
// Reads what was last fetched for a live key, or undefined.
export const readLive = (key) => run("live", "readonly", (store) => store.get(key));


// LIVE DATA WRITER
// Writes what was just fetched for a live key.
export const writeLive = (key, entry) => run("live", "readwrite", (store) => store.put(entry, key));



// =============================================================================
// PICTURES
// =============================================================================
// Icons and backgrounds, named "image:" and a key in the layout.

const pictureUrls = new Map();


// PICTURE KEEPER
// Keeps a picture and returns the address the layout names it by.
export async function keepPicture(blob, key = crypto.randomUUID()) {
  await run("images", "readwrite", (store) => store.put({ blob, added: Date.now() }, key));
  return "image:" + key;
}


// PICTURE BLOB READER
// Reads a kept picture's bytes, or null when there is none.
export async function pictureBlob(address) {
  const found = await run("images", "readonly", (store) => store.get(address.slice(6)));
  return found?.blob ?? null;
}


// PICTURE URL FINDER
// Finds a URL an <img> can show for a picture's address, "" when it is gone.
export async function pictureUrl(address) {
  if (!address.startsWith("image:")) return address;
  if (!pictureUrls.has(address)) {
    const blob = await pictureBlob(address);
    pictureUrls.set(address, blob ? URL.createObjectURL(blob) : "");
  }
  return pictureUrls.get(address);
}


// UNUSED DATA PRUNER
// Prunes pictures and live data that nothing in `layout` has used for a day,
// which leaves time for an edit still open in another tab.
export async function pruneDatabase(layout, liveKeys) {
  const text = JSON.stringify(writeLayout(layout));
  const old = Date.now() - DAY;
  await run("images", "readwrite", (store) => {
    store.openCursor().onsuccess = ({ target: { result: cursor } }) => {
      if (!cursor) return;
      if (cursor.value.added < old && !text.includes("image:" + cursor.key)) cursor.delete();
      cursor.continue();
    };
  });
  await run("live", "readwrite", (store) => {
    store.openCursor().onsuccess = ({ target: { result: cursor } }) => {
      if (!cursor) return;
      const last = Math.max(cursor.value.fetched ?? 0, cursor.value.failed ?? 0);
      if (last < old && !liveKeys.has(cursor.key)) cursor.delete();
      cursor.continue();
    };
  });
}
