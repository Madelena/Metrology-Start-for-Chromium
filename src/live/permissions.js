// =============================================================================
// PERMISSIONS
// =============================================================================
// Asks for and checks the permissions a feature needs, never before it is used.

import { originPattern } from "../model/links.js";

// What each automatic group and All bookmarks needs.
export const FEATURES = {
  bookmarks: ["bookmarks"],
  topsites: ["topSites"],
  recent: ["sessions", "tabs"],
};


// SITE ACCESS CHECKER
// Checks whether the extension may already read a URL's site.
export function canRead(url) {
  return chrome.permissions.contains({ origins: [originPattern(url)] });
}


// SITE ACCESS ASKER
// Asks to read the sites of `urls`, in one prompt; must be the first thing a
// click or key press does, or the browser refuses.
export function askToRead(urls) {
  const origins = [...new Set(urls.map(originPattern))];
  if (!origins.length) return Promise.resolve(true);
  return chrome.permissions.request({ origins }).catch(() => false);
}


// FEATURE CHECKER
// Checks whether a FEATURES entry has its permissions.
export function hasFeature(name) {
  return chrome.permissions.contains({ permissions: FEATURES[name] });
}


// FEATURE ASKER
// Asks for a FEATURES entry's permissions, under the same rule as askToRead.
export function askForFeature(name) {
  return chrome.permissions.request({ permissions: FEATURES[name] }).catch(() => false);
}
