// =============================================================================
// LOOK
// =============================================================================
// Applies the layout's theme, tile style and background, and leaves a copy for
// src/boot.js.

import { channels, fromChannels, hexColor, readableFill } from "../model/color.js";
import { pictureUrl } from "../model/store.js";

const LOOK = [
  "theme", "tileStyle", "scroll", "accent", "background", "backgroundColor",
  "backgroundShade", "tileBlur", "tileBackplate", "siteColors", "iconStyle",
];

let shownPicture = null;
let look = null;


// THE LOOK SHOWER
// Shows a layout's look; `keep` is false while a dialog only previews it.
export async function showLook(layout, keep = true) {
  look = Object.fromEntries(LOOK.map((key) => [key, layout[key]]));
  // A light accent is darkened further, until white text can be read on it.
  look.fill = readableFill(fromChannels(channels(layout.accent).map((c) => c * 0.75)));
  globalThis.applyLook(look);
  if (keep) localStorage.setItem("look", JSON.stringify(look));
  const address = layout.background === "flat" ? "" : layout.backgroundPicture;
  if (address === shownPicture) return;
  shownPicture = address;
  const url = address && await pictureUrl(address);
  // Another change may have come in while the picture was read.
  if (address !== shownPicture) return;
  document.getElementById("picture").style.backgroundImage = url ? `url("${url}")` : "";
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
