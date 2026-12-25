// =============================================================================
// GLYPHS
// =============================================================================
// The characters that stand for things in menus and beside the names of
// automatic groups; other icons are drawn by src/view/icons.js.

import { el } from "./dom.js";

// Glyphs of Segoe MDL2 Assets, which Windows 10 and 11 come with.
const GLYPHS = {
  // What a tile opens.
  article: "\ue8a1", site: "\ue774", newTab: "\ue8a7", link: "\ue71b",
  // What can be done to it.
  customize: "\ue771", resize: "\ue740", pin: "\ue718", unpin: "\ue77a", edit: "\ue70f", rename: "\ue8ac",
  move: "\ue7c2", newGroup: "\ue8f4", remove: "\ue711", delete: "\ue74d", show: "\ue890", hide: "\ued1a", more: "\ue712",
  // Tile sizes, and ways to move.
  small: "\ue743", medium: "\ue744", wide: "\ue745", large: "\ue747",
  up: "\ue74a", down: "\ue74b", left: "\ue72b", right: "\ue72a",
  // Kinds of tiles and groups.
  widget: "\ueca5", calendar: "\ue787", weather: "\ue706", clock: "\ue823",
  auto: "\ue8fd", topsites: "\ue734", bookmarks: "\ue8b7", recent: "\ue81c",
  // Marks at the end of a menu item.
  check: "\ue73e", forward: "\ue76c",
};

// Other systems lack that font, and would show boxes for its private codes.
const HAS_GLYPHS = navigator.platform.startsWith("Win");

// What other systems' fonts have too.
const PLAIN = { check: "\u2713", forward: "\u276f" };


// THE GLYPH MAKER
// Makes the element for a glyph, or null where nothing can stand for it.
export function glyph(name) {
  const text = (HAS_GLYPHS ? GLYPHS : PLAIN)[name];
  return text ? el("span", { class: "symbol", "aria-hidden": "true", text }) : null;
}
