// =============================================================================
// BROWSER LISTS
// =============================================================================
// Reads bookmarks, most visited sites and recently closed tabs from the
// browser, for automatic groups and for All bookmarks.

import { hasFeature } from "./permissions.js";
import { LiveError } from "./http.js";


// FAVICON URL MAKER
// Makes the URL of the icon the browser already has for a page, which needs no
// network.
export function faviconUrl(pageUrl, size = 32) {
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", size);
  return url.href;
}


// OPENABLE CHECKER
// Checks whether a tab can be sent to a URL; a bookmarklet can't run here.
export function canOpen(url) {
  return Boolean(url) && !/^(javascript|data):/i.test(url);
}


// THE LIST FETCHER
// Fetches an automatic group's list: its title, for a folder, and its items.
export async function fetchList(kind, folder) {
  if (!await hasFeature(kind)) throw new LiveError("permission");
  if (kind === "topsites") {
    return { items: (await chrome.topSites.get()).map(({ title, url }) => ({ title: title || url, url })) };
  }
  if (kind === "recent") return { items: await recentlyClosed() };
  const id = folder || await firstFolder();
  try {
    const [node] = await chrome.bookmarks.get(id);
    const items = (await chrome.bookmarks.getChildren(id)).filter((child) => canOpen(child.url));
    return { title: node.title, items: items.map(({ title, url }) => ({ title: title || url, url })) };
  } catch {
    // The folder has been deleted.
    throw new LiveError("format");
  }
}


// FIRST FOLDER FINDER
// Finds the bookmarks bar, which a new bookmarks group shows.
async function firstFolder() {
  const [root] = await chrome.bookmarks.getTree();
  return root.children[0].id;
}


// RECENTLY CLOSED READER
// Reads the closed tabs, and closed windows as one item each.
async function recentlyClosed() {
  const sessions = await chrome.sessions.getRecentlyClosed();
  return sessions.map(({ tab, window }) => {
    const first = tab ?? window.tabs?.[0];
    return {
      title: first?.title || first?.url || "",
      url: first?.url ?? "",
      session: { id: tab?.sessionId ?? window.sessionId, tabs: window?.tabs?.length ?? 1 },
    };
  }).filter(({ url }) => canOpen(url) && !/^(about:|chrome:\/\/newtab)/.test(url) && url !== location.href);
}


// FOLDER LISTER
// Lists every bookmark folder with its path, for All bookmarks and the folder
// chooser.
export async function listFolders() {
  const [root] = await chrome.bookmarks.getTree();
  const folders = [];
  // Adds a folder and those inside it.
  const visit = (node, path) => {
    const names = [...path, node.title];
    folders.push({ id: node.id, title: node.title, path: names, items: node.children.filter((c) => c.url) });
    for (const child of node.children) if (child.children) visit(child, names);
  };
  for (const node of root.children) if (node.children) visit(node, []);
  return folders;
}


// BROWSER WATCHER
// Watches for changes to what automatic groups show, calling `changed` with
// the kind; adds each watch once its permission is there.
export function watchBrowser(changed) {
  const started = new Set();
  const start = () => {
    if (chrome.bookmarks && !started.has("bookmarks")) {
      started.add("bookmarks");
      for (const event of ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered"]) {
        chrome.bookmarks[event].addListener(() => changed("bookmarks"));
      }
    }
    if (chrome.sessions && !started.has("recent")) {
      started.add("recent");
      chrome.sessions.onChanged.addListener(() => changed("recent"));
    }
  };
  start();
  chrome.permissions.onAdded.addListener(start);
}


// PAGE OPENER
// Opens a page here, or in a new tab behind this one; goes through the browser
// because a link cannot reach its own pages, such as chrome://settings.
export async function openPage(url, newTab = false) {
  if (!canOpen(url)) return;
  if (newTab) {
    chrome.tabs.create({ url, active: false });
    return;
  }
  // Another tab may have come to the front since.
  const { id } = await chrome.tabs.getCurrent();
  chrome.tabs.update(id, { url });
}
