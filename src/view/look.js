// =============================================================================
// LOOK
// =============================================================================
// Applies the layout's theme, tile style and background, and leaves a copy for
// src/boot.js.

import { liveEntry } from "../live/scheduler.js";
import { BING_KEY } from "../live/sources.js";
import { channels, fromChannels, hexColor, readableFill } from "../model/color.js";
import { pictureUrl } from "../model/store.js";
import { drawWallpaper } from "./wallpapers.js";

const LOOK = [
  "theme", "tileStyle", "scroll", "accent", "background", "backgroundColor",
  "backgroundShade", "tileBlur", "tileBackplate", "siteColors", "iconStyle", "searchPosition",
];

let shownPicture = null;
let look = null;


// THE LOOK SHOWER
// Shows a layout's look; `keep` is false while a dialog only previews it.
export async function showLook(layout, keep = true) {
  look = Object.fromEntries(LOOK.map((key) => [key, layout[key]]));
  // A light accent is darkened further, until white text can be read on it.
  look.fill = readableFill(fromChannels(channels(layout.accent).map((c) => c * 0.75)));
  const chosen = layout.background === "flat" ? "" : layout.backgroundPicture;
  look.wallpaper = chosen.startsWith("wallpaper:");
  globalThis.applyLook(look);
  if (keep) localStorage.setItem("look", JSON.stringify(look));
  const bing = chosen === "bing:" && liveEntry(BING_KEY).data;
  showCredit(bing);
  const address = chosen === "bing:" ? bing?.image ?? "" : chosen;
  if (address === shownPicture) return;
  shownPicture = address;
  const url = !look.wallpaper && address && await pictureUrl(address);
  // Another change may have come in while the picture was read.
  if (address !== shownPicture) return;
  const picture = document.getElementById("picture");
  picture.style.backgroundImage = url ? `url("${url}")` : "";
  picture.replaceChildren(...(look.wallpaper ? drawWallpaper(address.slice(10)) : []));
}


// CREDIT SHOWER
// Shows what Bing says about its picture, or nothing without one.
function showCredit(bing) {
  const credit = document.getElementById("credit");
  credit.textContent = bing ? bing.credit || bing.title : "";
  credit.title = bing?.title ?? "";
  credit.toggleAttribute("href", false);
  if (bing?.link) credit.href = bing.link;
}


// OWN COLOR FINDER
// Finds the color a tile has of its own, dark enough for white text, or "" when
// it takes the tile style's.
export function ownColor(tile) {
  const site = tile.color === "site" || (tile.color === "auto" && look.siteColors);
  const color = site ? tile.siteColor : hexColor(tile.color);
  return color && readableFill(color);
}


// ICON LOOK FINDER
// Finds how icons show: whether as `glass`, and the `fill` behind them, near
// enough to tell whether they can be seen. Without a tile it is for menus,
// which keep icons in color.
export function iconLook(tile) {
  const { theme, tileStyle } = document.documentElement.dataset;
  const own = tile && (ownColor(tile) || ((tileStyle !== "fluent" || tile.color === "accent") && look.fill));
  return { glass: Boolean(tile) && look.iconStyle === "glass", fill: own || (theme === "light" ? "#f9f9f9" : "#333333") };
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (look) globalThis.applyLook(look);
});
