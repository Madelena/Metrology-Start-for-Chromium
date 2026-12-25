// =============================================================================
// LOOK
// =============================================================================
// Applies the layout's theme, tile style and background, and leaves a copy for
// src/boot.js.

import { channels, fromChannels, readableFill } from "../model/color.js";
import { pictureUrl } from "../model/store.js";

const LOOK = [
  "theme", "tileStyle", "scroll", "accent", "background", "backgroundColor",
  "backgroundShade", "tileBlur", "tileBackplate",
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

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (look) globalThis.applyLook(look);
});
