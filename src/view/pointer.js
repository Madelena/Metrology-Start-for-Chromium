// =============================================================================
// POINTER EFFECTS
// =============================================================================
// Tilts a pressed tile, and lights tiles near the pointer, as styles/tiles.css
// draws them.

import { lessMotion, unit } from "./dom.js";

const REVEAL_RADIUS = 100;

let pressed = null;
let frame = 0;


// TILT RELEASER
// Releases the pressed tile, as when it is let go or starts to be dragged.
export function releaseTilt() {
  pressed?.classList.remove("pressed");
  pressed = null;
}


// TILE TILTER
// Tilts a tile toward the point pressed: more for a small tile, and at most 10
// degrees.
function tilt(tile, x, y) {
  const box = tile.getBoundingClientRect();
  const most = Math.min(10, Math.max(2, 480 * unit() / Math.max(box.width, box.height)));
  const across = (x - box.left) / box.width * 2 - 1, down = (y - box.top) / box.height * 2 - 1;
  tile.style.setProperty("--tilt-x", `${-down * most}deg`);
  tile.style.setProperty("--tilt-y", `${across * most}deg`);
  aim(tile, x, y, box);
  tile.classList.add("pressed");
  pressed = tile;
}


// REVEAL AIMER
// Aims a tile's reveal light at a point of the window.
function aim(tile, x, y, box) {
  tile.style.setProperty("--rx", `${x - box.left}px`);
  tile.style.setProperty("--ry", `${y - box.top}px`);
}


// NEARBY TILE LIGHTER
// Lights the tiles within reach of the pointer and dims the rest.
function light(surface, x, y) {
  const reach = REVEAL_RADIUS * unit();
  for (const tile of surface.querySelectorAll(".tile")) {
    const box = tile.getBoundingClientRect();
    const dx = Math.max(box.left - x, 0, x - box.right), dy = Math.max(box.top - y, 0, y - box.bottom);
    const near = Math.hypot(dx, dy) < reach;
    if (near) aim(tile, x, y, box);
    tile.classList.toggle("near", near);
  }
}


// POINTER EFFECT STARTER
// Starts both effects on the surface; tilt is left out when less motion is
// asked for, and reveal for touch.
export function startPointer(surface) {
  surface.addEventListener("pointerdown", (event) => {
    const tile = event.target.closest(".tile");
    if (!tile || event.button !== 0 || event.target.closest(".item") || lessMotion()) return;
    tilt(tile, event.clientX, event.clientY);
  });
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, releaseTilt);
  surface.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => light(surface, event.clientX, event.clientY));
  });
  surface.addEventListener("pointerleave", () => {
    cancelAnimationFrame(frame);
    for (const tile of surface.querySelectorAll(".near")) tile.classList.remove("near");
  });
}
