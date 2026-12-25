// =============================================================================
// TILE
// =============================================================================
// One tile on screen: its element, its faces and what selecting it does.

import { readableFill } from "../model/color.js";
import { tileKind, tileTarget, SIZE_NAMES } from "../model/layout.js";
import { SPANS } from "../model/arrange.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { tileFaces } from "./faces.js";
import { Flipper } from "./flip.js";
import { tileName } from "./tile-icon.js";


// TILE LINK FINDER
// Finds the page a tile opens while `face` shows, or "" when it opens none.
export function tileLink(tile, face) {
  const kind = tileKind(tile);
  if (kind === "url") return face?.link || tileTarget(tile);
  if (kind === "rss") return face?.link || new URL("/", tileTarget(tile)).href;
  return face?.link || tile.link;
}


// A tile's element and everything that keeps it up to date.
export class TileView {
  constructor(tile) {
    this.key = tile.key;
    this.plate = el("div", { class: "plate", "aria-hidden": "true" });
    this.faces = el("div", { class: "faces" });
    this.plate.append(this.faces);
    this.el = el("div", { class: "tile", "data-key": tile.key }, this.plate,
      el("div", { class: "reveal-surface" }), el("div", { class: "reveal-border" }));
    this.flipper = new Flipper(this.faces, (face) => this.showFace(face));
    this.saved = "";
  }

  // TILE UPDATER
  // Updates the tile to match the layout, rebuilding it only when something but
  // its place has changed.
  update(tile, animation) {
    this.tile = tile;
    const saved = JSON.stringify({ ...tile, row: 0, col: 0, animation });
    if (saved === this.saved) return;
    this.saved = saved;
    this.animation = animation;
    const { cols, rows } = SPANS[tile.size];
    const color = tile.color === "auto" ? tile.siteColor : tile.color === "accent" ? "" : tile.color;
    Object.assign(this.el.dataset, {
      size: SIZE_NAMES[tile.size], kind: tileKind(tile), color: tile.color === "auto" ? "auto" : "own",
    });
    this.el.style.setProperty("--cols", cols);
    this.el.style.setProperty("--rows", rows);
    if (color) this.el.style.setProperty("--tile-color", readableFill(color));
    else this.el.style.removeProperty("--tile-color");
    this.refresh();
  }

  // FACE REFRESHER
  // Refreshes the faces from the live data there is now.
  refresh() {
    this.flipper.set(tileFaces(this.tile), this.animation);
  }

  // PLACE SETTER
  // Moves the tile to a cell of its group.
  place(row, col) {
    this.el.style.setProperty("--row", row);
    this.el.style.setProperty("--col", col);
  }

  // SHOWN FACE HANDLER
  // Points the tile's link at the face now showing, and names it for screen
  // readers.
  showFace(face) {
    this.shown = face;
    // A face that asks for a permission is a button, even on a website tile.
    const link = face.ask ? "" : tileLink(this.tile, face);
    const tag = link ? "A" : "BUTTON";
    if (this.hit?.tagName !== tag) {
      const old = this.hit;
      const focused = old && old === document.activeElement;
      this.hit = el(tag, { class: "hit", tabindex: old?.getAttribute("tabindex") ?? "-1", draggable: false });
      if (old) old.replaceWith(this.hit);
      else this.plate.after(this.hit);
      if (focused) this.hit.focus();
    }
    if (link) this.hit.href = link;
    else this.hit.type = "button";
    const name = tileName(this.tile);
    this.hit.setAttribute("aria-label", face.label && face.label !== name ? `${name}, ${face.label}` : name);
    this.hit.setAttribute("aria-description", t("size_" + SIZE_NAMES[this.tile.size]));
    // The items of a list sit above the tile's own button, so they stay in the
    // accessibility tree.
    if (face.node.classList.contains("list")) this.plate.removeAttribute("aria-hidden");
    else this.plate.setAttribute("aria-hidden", "true");
  }

  // TILE DISPOSER
  // Removes the tile from the page.
  dispose() {
    this.flipper.stop();
    this.el.remove();
  }
}
