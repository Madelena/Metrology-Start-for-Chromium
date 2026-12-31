// =============================================================================
// SCHEDULER
// =============================================================================
// Keeps live tiles' data fresh: shows what was last fetched at once, refreshes
// what is old, and lets one tab fetch for all of them.

import { readLive, writeLive } from "../model/store.js";
import { count, t } from "../text.js";
import { fetchList } from "./browser.js";
import { fetchCalendar } from "./calendar.js";
import { fetchBing } from "./bing.js";
import { LiveError } from "./http.js";
import { canRead } from "./permissions.js";
import { fetchFeed } from "./rss.js";
import { addColors, fetchSharpIcon } from "./site.js";
import { fetchWeather } from "./weather.js";

const MINUTE = 60 * 1000;
const RETRY = 5 * MINUTE;

// How each kind of live key, "kind:target", is fetched, and how long it lasts.
// Those with a `site` need permission to read it, and a `quiet` one says
// nothing without it. The browser's own lists are never stored, so nothing
// about them is left behind.
const SOURCES = {
  rss: { lasts: 15 * MINUTE, site: true, fetch: fetchFeed },
  ics: { lasts: 15 * MINUTE, site: true, fetch: fetchCalendar },
  icon: { lasts: 7 * 24 * 60 * MINUTE, retry: 60 * MINUTE, site: true, quiet: true, fetch: fetchSharpIcon },
  weather: { lasts: 30 * MINUTE, fetch: fetchWeather },
  bing: { lasts: 60 * MINUTE, site: true, fetch: fetchBing },
  bookmarks: { lasts: 60 * MINUTE, local: true, fetch: (folder) => fetchList("bookmarks", folder).then(addColors) },
  topsites: { lasts: 60 * MINUTE, local: true, fetch: () => fetchList("topsites").then(addColors) },
  recent: { lasts: 60 * MINUTE, local: true, fetch: () => fetchList("recent").then(addColors) },
};

const entries = new Map();
const busy = new Set();
// Keys that changed again while they were being fetched.
const changedAgain = new Set();
let wanted = new Set();
let changed = () => {};
let channel = null;


// SOURCE FINDER
// Finds a live key's SOURCES entry and what follows its prefix.
function sourceOf(key) {
  const at = key.indexOf(":");
  return { source: SOURCES[key.slice(0, at)], target: key.slice(at + 1) };
}


// LIVE ENTRY GETTER
// Gets what is known for a live key: its `data`, when it was `fetched`, and,
// after a failure, when it `failed` and the `reason`.
export function liveEntry(key) {
  return entries.get(key) ?? {};
}


// THE KEY TRACKER
// Tracks the live keys the tiles on screen use, loading and refreshing each new
// one.
export function track(keys) {
  const fresh = [...keys].filter((key) => !wanted.has(key));
  wanted = new Set(keys);
  return Promise.all(fresh.map(async (key) => {
    if (!sourceOf(key).source.local && !entries.has(key)) {
      const saved = await readLive(key);
      if (saved) show(key, saved);
    }
    await refresh(key);
  }));
}


// ENTRY SHOWER
// Shows a live key's new entry on its tiles.
function show(key, entry) {
  entries.set(key, entry);
  changed(key);
}


// AGE CHECKER
// Checks whether an entry is old enough to fetch again.
function isOld(key, entry) {
  const { lasts, retry = RETRY } = sourceOf(key).source;
  if (entry.failed) return Date.now() - entry.failed > (entry.reason === "permission" ? 0 : retry);
  return Date.now() - (entry.fetched ?? 0) > lasts;
}


// REFRESHER
// Refreshes a live key when it is old, or always when `force` is set.
export async function refresh(key, force = false) {
  if (busy.has(key)) {
    if (force) changedAgain.add(key);
    return;
  }
  if (!force && !isOld(key, liveEntry(key))) return;
  const { source, target } = sourceOf(key);
  if (source.quiet && !await canRead(target)) return;
  busy.add(key);
  try {
    if (sourceOf(key).source.local) {
      show(key, await fetchEntry(key));
      return;
    }
    // A key another tab is fetching comes from it over the channel instead.
    await navigator.locks.request("live:" + key, { ifAvailable: !force }, async (lock) => {
      if (!lock) return;
      const saved = await readLive(key);
      if (saved && !force && !isOld(key, saved)) {
        show(key, saved);
        return;
      }
      const entry = await fetchEntry(key);
      show(key, entry);
      await writeLive(key, entry);
      channel.postMessage(key);
    });
  } finally {
    busy.delete(key);
    if (changedAgain.delete(key)) await refresh(key, true);
  }
}


// ENTRY FETCHER
// Fetches a live key, keeping the old data when that fails.
async function fetchEntry(key) {
  const { source, target } = sourceOf(key);
  try {
    if (source.site && !await canRead(target)) throw new LiveError("permission");
    return { data: await source.fetch(target, liveEntry(key).data), fetched: Date.now() };
  } catch (error) {
    if (!(error instanceof LiveError)) console.error(key.split(":", 1)[0], error);
    const { data, fetched } = liveEntry(key);
    return { data, fetched, failed: Date.now(), reason: error.reason ?? "format" };
  }
}


// KIND REFRESHER
// Refreshes every tracked key of one kind now, as when a bookmark changes.
export function refreshKind(kind) {
  for (const key of wanted) if (key.startsWith(kind + ":")) refresh(key, true);
}


// SOURCE STATUS WRITER
// Writes a source's status, such as "5 items, 3 min ago".
export function sourceStatus(key) {
  const { data, fetched, failed, reason } = liveEntry(key);
  if (busy.has(key) && !data) return t("statusLoading");
  if (failed) {
    const named = { permission: "statusPermission", network: "statusNetwork", blocked: "statusBlocked" };
    return t(named[reason] ?? "statusFormat");
  }
  if (!fetched) return t("statusNever");
  const minutes = Math.floor((Date.now() - fetched) / MINUTE);
  const age = minutes < 1 ? t("justNow") : minutes < 60 ? t("minutesAgo", minutes) : t("hoursAgo", Math.floor(minutes / 60));
  const items = data?.items ?? data?.events;
  return items ? t("statusItems", count("items", items.length), age) : t("statusUpdated", age);
}


// SCHEDULER STARTER
// Starts refreshing while the page is on screen; `listener` is called with each
// live key whose data changed.
export function startScheduler(listener) {
  changed = listener;
  channel = new BroadcastChannel("live");
  channel.onmessage = async ({ data: key }) => {
    if (wanted.has(key)) show(key, await readLive(key) ?? {});
  };
  // Refreshes whatever has grown old, unless nobody can see it.
  const check = () => {
    if (document.visibilityState === "visible") for (const key of wanted) refresh(key);
  };
  setInterval(check, MINUTE);
  document.addEventListener("visibilitychange", check);
  chrome.permissions.onAdded.addListener(check);
}
